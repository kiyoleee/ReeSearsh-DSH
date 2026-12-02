/** Research topics: searchable list, topic detail and the Markdown folder workspace. */
import { createElement as h, useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { MarkdownEditor } from '../components/markdown.jsx';
import { TaskItem } from '../components/taskitem.jsx';
import { TOPIC_STATUS_KEYS, TOPIC_STATUS_TONES, TopicDot } from '../components/topicpicker.jsx';
import { endOfWeek, formatDate, formatStamp, shortDate, startOfWeek, todayISO } from '../dates.js';
import {
  IconArrowRight,
  IconBookmark,
  IconEdit,
  IconExternal,
  IconFile,
  IconFolder,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSpark,
  IconTrash,
  IconWarning,
} from '../icons.jsx';
import {
  Badge,
  Btn,
  Card,
  Disclosure,
  Empty,
  PageShell,
  PriorityMark,
  Progress,
  Spinner,
  TextArea,
  TextInput,
} from '../ui.jsx';

/* ------------------------------------------------------------------ helpers */

function messageOf(failure) {
  return failure instanceof Error ? failure.message : String(failure);
}

function isConflict(failure) {
  return failure?.status === 409 || failure?.code === 'FILE_CHANGED';
}

/** Focus topics first (by focusOrder), then priority, then most recently updated. */
function compareTopics(a, b) {
  const focusRank = Number(!a.focus) - Number(!b.focus);
  if (focusRank !== 0) return focusRank;
  if (a.focus && b.focus && (a.focusOrder ?? 0) !== (b.focusOrder ?? 0)) {
    return (a.focusOrder ?? 0) - (b.focusOrder ?? 0);
  }
  const priority = (a.priority ?? 2) - (b.priority ?? 2);
  if (priority !== 0) return priority;
  const updated = String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? ''));
  if (updated !== 0) return updated;
  return String(a.name ?? '').localeCompare(String(b.name ?? ''), 'zh');
}

function matchesQuery(topic, query) {
  const needle = String(query ?? '').trim().toLowerCase();
  if (!needle) return true;
  return [topic.name, topic.description, topic.goal, topic.folder].some((value) =>
    String(value ?? '').toLowerCase().includes(needle),
  );
}

function sortFiles(files) {
  return files
    .filter((file) => file && file.path)
    .slice()
    .sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')));
}

function upsertFile(files, file) {
  if (!file || !file.path) return files;
  return sortFiles([...files.filter((entry) => entry.path !== file.path), file]);
}

/* --------------------------------------------------------------------- page */

export function TopicsPage({ state, settings, today, focus, locale, t, actions, revision, route, navigate }) {
  const topics = state?.topics ?? [];
  const routeTopicId = route?.params?.topicId ?? null;
  const dateFormat = settings?.dateFormat ?? 'zh';
  const weekStartsOn = settings?.weekStartsOn ?? 1;
  const anchor = today || todayISO();
  const weekStart = startOfWeek(anchor, weekStartsOn);
  const weekEnd = endOfWeek(anchor, weekStartsOn);

  const [selectedId, setSelectedId] = useState(routeTopicId);
  const [query, setQuery] = useState('');

  const [files, setFiles] = useState([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [filesError, setFilesError] = useState('');
  const [filesProblem, setFilesProblem] = useState('');
  const [filesNonce, setFilesNonce] = useState(0);

  const [doc, setDoc] = useState(null);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);

  const [showNewFile, setShowNewFile] = useState(false);
  const [newPath, setNewPath] = useState('');
  const [creating, setCreating] = useState(false);

  const [appendText, setAppendText] = useState('');
  const [appending, setAppending] = useState(false);

  const [initBusy, setInitBusy] = useState(false);

  const [weekItems, setWeekItems] = useState([]);
  const [weekLoading, setWeekLoading] = useState(false);

  // `route.params` is only replaced by a navigation, so it is a reliable signal
  // (unlike every re-render caused by a mutation result).
  const routeParams = route?.params;
  useEffect(() => {
    if (routeParams?.topicId) setSelectedId(routeParams.topicId);
  }, [routeParams]);

  const selected = useMemo(() => {
    const found = topics.find((topic) => topic.id === selectedId);
    if (found) return found;
    return topics.slice().sort(compareTopics)[0] ?? null;
  }, [topics, selectedId]);
  const topicId = selected?.id ?? '';
  const focusIds = useMemo(() => new Set((focus ?? []).map((entry) => entry.topicId)), [focus]);

  const groups = useMemo(() => {
    const ordered = topics.filter((topic) => matchesQuery(topic, query)).slice().sort(compareTopics);
    return TOPIC_STATUS_KEYS.map((status) => ({
      status,
      items: ordered.filter((topic) => (topic.status ?? 'planning') === status),
    })).filter((group) => group.items.length > 0);
  }, [topics, query]);

  const matchCount = useMemo(() => groups.reduce((total, group) => total + group.items.length, 0), [groups]);
  const focusCount = useMemo(() => topics.filter((topic) => topic.focus).length, [topics]);
  const dirty = Boolean(doc && doc.text !== doc.base);

  // The file list follows the selected topic and every host mutation.
  useEffect(() => {
    if (!topicId) {
      setFiles([]);
      setFilesProblem('');
      setFilesError('');
      return undefined;
    }
    let alive = true;
    setFilesLoading(true);
    setFilesError('');
    api
      .topicFiles(topicId)
      .then((result) => {
        if (!alive) return;
        setFiles(sortFiles(Array.isArray(result?.files) ? result.files : []));
        setFilesProblem(typeof result?.problem === 'string' ? result.problem : '');
      })
      .catch((failure) => {
        if (!alive) return;
        setFiles([]);
        setFilesProblem('');
        setFilesError(messageOf(failure));
      })
      .finally(() => {
        if (alive) setFilesLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [topicId, revision, filesNonce]);

  // Switching topics closes the open document; it is per topic folder.
  useEffect(() => {
    setFiles([]);
    setDoc(null);
    setDocError('');
    setConflict(false);
    setShowNewFile(false);
    setNewPath('');
    setAppendText('');
  }, [topicId]);

  // This week's real occurrences, used for the topic progress figures.
  useEffect(() => {
    let alive = true;
    setWeekLoading(true);
    api
      .period(weekStart, weekEnd)
      .then((result) => {
        if (!alive) return;
        setWeekItems((result?.days ?? []).flatMap((day) => day.items ?? []));
      })
      .catch(() => {
        if (alive) setWeekItems([]);
      })
      .finally(() => {
        if (alive) setWeekLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [weekStart, weekEnd, revision]);

  const weekStats = useMemo(() => {
    const own = weekItems.filter((item) => item.topicId === selected?.id);
    const planned = own.filter((item) => item.status !== 'canceled');
    const done = planned.filter((item) => item.status === 'done').length;
    return {
      total: planned.length,
      done,
      rate: planned.length === 0 ? 0 : Math.round((done / planned.length) * 100),
    };
  }, [weekItems, selected]);

  const recentTasks = useMemo(() => {
    return (state?.tasks ?? [])
      .filter((task) => task.topicId === selected?.id)
      .slice()
      .sort((a, b) =>
        a.date === b.date
          ? String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''))
          : a.date < b.date
            ? 1
            : -1,
      )
      .slice(0, 8)
      .map((task) => ({ ...task, kind: 'task', taskId: task.id, key: `t:${task.id}` }));
  }, [state, selected]);

  /* ------------------------------------------------------------- callbacks */

  const openFile = useCallback(
    async (path) => {
      if (!topicId || !path) return false;
      setDocLoading(true);
      setDocError('');
      setConflict(false);
      try {
        const result = await api.topicFile(topicId, path);
        setDoc({
          path: result?.path ?? path,
          text: String(result?.text ?? ''),
          base: String(result?.text ?? ''),
          mtimeMs: result?.mtimeMs,
          updatedAt: result?.updatedAt ?? '',
        });
        setShowNewFile(false);
        return true;
      } catch (failure) {
        setDocError(messageOf(failure));
        actions.notify(messageOf(failure), 'error');
        return false;
      } finally {
        setDocLoading(false);
      }
    },
    [topicId, actions],
  );

  const requestOpen = useCallback(
    (path) => {
      if (!path || path === doc?.path) return;
      if (doc && doc.text !== doc.base) {
        actions.confirm(
          t('topics.unsavedTitle'),
          t('topics.unsavedBody'),
          () => openFile(path),
          { confirmLabel: t('topics.discard') },
        );
        return;
      }
      openFile(path);
    },
    [doc, openFile, actions, t],
  );

  const saveFile = useCallback(async () => {
    if (!doc || !topicId) return;
    const snapshot = doc.text;
    setSaving(true);
    setConflict(false);
    setDocError('');
    try {
      const result = await api.saveTopicFile({
        topic: topicId,
        path: doc.path,
        text: snapshot,
        expectedMtime: doc.mtimeMs,
      });
      actions.applyResult(result);
      const file = result?.file ?? null;
      setDoc((current) =>
        current && current.path === doc.path
          ? {
              ...current,
              base: snapshot,
              mtimeMs: file?.mtimeMs ?? current.mtimeMs,
              updatedAt: file?.updatedAt ?? current.updatedAt,
            }
          : current,
      );
      actions.notify(t('common.saved'));
    } catch (failure) {
      if (isConflict(failure)) {
        setConflict(true);
        actions.notify(t('md.conflict'), 'error');
      } else {
        setDocError(messageOf(failure));
        actions.notify(messageOf(failure), 'error');
      }
    } finally {
      setSaving(false);
    }
  }, [doc, topicId, actions, t]);

  const reloadFile = useCallback(async () => {
    if (!doc) return;
    const loaded = await openFile(doc.path);
    if (loaded) actions.notify(t('topics.reloaded'));
  }, [doc, openFile, actions, t]);

  const createFile = useCallback(async () => {
    const path = newPath.trim();
    if (!topicId || !path) return;
    setCreating(true);
    try {
      const result = await api.createTopicFile({ topic: topicId, path });
      actions.applyResult(result);
      const file = result?.file ?? null;
      setFiles((current) => upsertFile(current, file));
      setDoc({
        path: file?.path ?? path,
        text: String(file?.text ?? ''),
        base: String(file?.text ?? ''),
        mtimeMs: file?.mtimeMs,
        updatedAt: file?.updatedAt ?? '',
      });
      setNewPath('');
      setShowNewFile(false);
      setDocError('');
      setConflict(false);
      actions.notify(t('topics.fileCreated', { path: file?.path ?? path }));
    } catch (failure) {
      actions.notify(messageOf(failure), 'error');
    } finally {
      setCreating(false);
    }
  }, [newPath, topicId, actions, t]);

  const append = useCallback(async () => {
    const text = appendText.trim();
    if (!topicId || !text) return;
    setAppending(true);
    try {
      const result = await api.appendTopic({ topic: topicId, date: today, text });
      actions.applyResult(result);
      const file = result?.file ?? null;
      setAppendText('');
      setFiles((current) => upsertFile(current, file));
      setDoc((current) =>
        current && file && current.path === file.path && current.text === current.base
          ? {
              ...current,
              text: String(file.text ?? current.text),
              base: String(file.text ?? current.text),
              mtimeMs: file.mtimeMs ?? current.mtimeMs,
              updatedAt: file.updatedAt ?? current.updatedAt,
            }
          : current,
      );
      actions.notify(t('md.appended'));
    } catch (failure) {
      actions.notify(messageOf(failure), 'error');
    } finally {
      setAppending(false);
    }
  }, [appendText, topicId, today, actions, t]);

  const initFolder = useCallback(async () => {
    if (!topicId) return;
    setInitBusy(true);
    try {
      const result = await api.initTopic(topicId);
      setFiles(sortFiles(Array.isArray(result?.files) ? result.files : []));
      setFilesProblem('');
      setFilesError('');
      actions.notify(t('topic.initDone', { count: (result?.created ?? []).length }));
    } catch (failure) {
      actions.notify(messageOf(failure), 'error');
    } finally {
      setInitBusy(false);
    }
  }, [topicId, actions, t]);

  const revealFolder = useCallback(async () => {
    if (!topicId) return;
    try {
      await api.revealTopic(topicId);
      actions.notify(t('topics.folderOpened'));
    } catch (failure) {
      actions.notify(messageOf(failure), 'error');
    }
  }, [topicId, actions, t]);

  const pickFolder = useCallback(() => {
    if (!selected) return;
    const initial = selected.folder || settings?.topicsRoot || '';
    actions.chooseFolder(initial, async (picked) => {
      if (!picked || picked === selected.folder) return;
      try {
        const result = await api.updateTopic({ id: selected.id, folder: picked });
        actions.applyResult(result);
        actions.notify(t('topics.folderChosen'));
      } catch (failure) {
        actions.notify(messageOf(failure), 'error');
      }
    });
  }, [selected, settings, actions, t]);

  const toggleFocus = useCallback(() => {
    if (!selected) return;
    actions.setTopicFocus(selected, !selected.focus);
  }, [selected, actions]);

  /* ---------------------------------------------------------------- render */

  const renderTopicItem = (topic) => {
    const active = topic.id === selected?.id;
    const pinned = Boolean(topic.focus) || focusIds.has(topic.id);
    return h(
      'button',
      {
        key: topic.id,
        type: 'button',
        className: active ? 'pb-topic-item active' : 'pb-topic-item',
        title: topic.name,
        onClick: () => setSelectedId(topic.id),
      },
      h(TopicDot, { topic, size: 8 }),
      h(
        'span',
        { className: 'pb-topic-itemmain' },
        h('span', { className: 'pb-topic-itemname' }, topic.name),
        h(
          'span',
          { className: 'pb-topic-itemmeta' },
          h(PriorityMark, { priority: topic.priority, t }),
          topic.folder ? h(IconFolder, { size: 11 }) : null,
          h('span', null, formatStamp(topic.updatedAt)),
        ),
      ),
      pinned
        ? h('span', { className: 'pb-topic-pin', title: t('topic.focusBadge') }, h(IconBookmark, { size: 12 }))
        : null,
    );
  };

  const listPanel = h(
    Card,
    { key: 'list', pad: false, className: 'pb-topic-panel' },
    h(
      'div',
      { className: 'pb-topic-searchbar' },
      h(IconSearch, { size: 14 }),
      h(TextInput, {
        value: query,
        placeholder: t('topics.searchPlaceholder'),
        'aria-label': t('common.search'),
        onChange: (event) => setQuery(event.target.value),
      }),
      query
        ? h(
            'button',
            { type: 'button', className: 'pb-topic-clear', onClick: () => setQuery('') },
            t('common.clear'),
          )
        : null,
    ),
    topics.length === 0
      ? h(Empty, { text: t('topic.empty') })
      : matchCount === 0
        ? h('div', { className: 'pb-empty' }, t('topics.noMatch'))
        : h(
            'div',
            { className: 'pb-topic-list' },
            groups.map((group) =>
              h(
                'div',
                { key: group.status, className: 'pb-topic-group' },
                h(
                  'div',
                  { className: 'pb-topic-grouphead' },
                  h('span', null, t(`topic.status.${group.status}`)),
                  h('span', null, String(group.items.length)),
                ),
                group.items.map(renderTopicItem),
              ),
            ),
          ),
  );

  let detailPanel;
  if (!selected) {
    detailPanel = h(
      'div',
      { key: 'detail', className: 'pb-topic-detail' },
      h(
        Card,
        null,
        h(Empty, {
          text: t('topic.empty'),
          hint: t('topic.emptyHint'),
          action: h(
            Btn,
            { variant: 'soft', onClick: () => actions.openTopicModal(null) },
            h(IconPlus, { size: 14 }),
            t('topic.new'),
          ),
        }),
      ),
    );
  } else {
    const header = h(
      'div',
      { className: 'pb-topic-head' },
      h(
        'div',
        { className: 'pb-topic-headmain' },
        h(
          'div',
          { className: 'pb-topic-title' },
          h(TopicDot, { topic: selected, size: 11 }),
          h('span', null, selected.name),
          h(
            Badge,
            { tone: TOPIC_STATUS_TONES[selected.status] ?? 'neutral' },
            t(`topic.status.${selected.status ?? 'planning'}`),
          ),
          selected.focus
            ? h(Badge, { tone: 'violet' }, h(IconBookmark, { size: 11 }), t('topic.focusBadge'))
            : null,
        ),
        h(
          'div',
          { className: 'pb-topic-subline' },
          h(PriorityMark, { priority: selected.priority, t }),
          h(
            'span',
            null,
            t('topic.start'),
            ' · ',
            selected.startDate ? formatDate(selected.startDate, dateFormat, locale) : t('common.none'),
          ),
          h(
            'span',
            null,
            t('topic.updatedAt'),
            ' · ',
            selected.updatedAt ? formatStamp(selected.updatedAt) : t('common.none'),
          ),
        ),
      ),
      h(
        'div',
        { className: 'pb-topic-actions' },
        h(
          Btn,
          { size: 'sm', variant: selected.focus ? 'primary' : 'soft', onClick: toggleFocus },
          h(IconBookmark, { size: 13 }),
          selected.focus ? t('topic.unfocus') : t('topic.focus'),
        ),
        h(
          Btn,
          { size: 'sm', onClick: () => actions.openTopicModal(selected) },
          h(IconEdit, { size: 13 }),
          t('common.edit'),
        ),
        h(
          Btn,
          { size: 'sm', variant: 'danger', onClick: () => actions.deleteTopic(selected) },
          h(IconTrash, { size: 13 }),
          t('common.delete'),
        ),
        h(
          Btn,
          { size: 'sm', onClick: pickFolder },
          h(IconFolder, { size: 13 }),
          t('topic.chooseFolder'),
        ),
        h(
          Btn,
          { size: 'sm', disabled: !selected.folder, onClick: revealFolder },
          h(IconExternal, { size: 13 }),
          t('topic.reveal'),
        ),
        h(
          Btn,
          { size: 'sm', disabled: !selected.folder || initBusy, onClick: initFolder },
          h(IconSpark, { size: 13 }),
          initBusy ? t('common.loading') : t('topic.init'),
        ),
      ),
    );

    const metaGrid = h(
      'div',
      { className: 'pb-topic-meta' },
      h(
        Card,
        { title: t('topic.overview'), hint: t('topics.overviewHint') },
        h(
          'div',
          { className: 'pb-topic-block' },
          h(
            'div',
            null,
            h('div', { className: 'pb-topic-label' }, t('topic.goal')),
            h(
              'div',
              { className: 'pb-topic-text' },
              selected.goal ? selected.goal : h('span', { className: 'pb-muted' }, t('topics.noGoal')),
            ),
          ),
          h(
            'div',
            null,
            h('div', { className: 'pb-topic-label' }, t('topic.description')),
            h(
              'div',
              { className: 'pb-topic-text' },
              selected.description
                ? selected.description
                : h('span', { className: 'pb-muted' }, t('topics.noDescription')),
            ),
          ),
          h(
            'div',
            { className: 'pb-topic-folder' },
            h(IconFolder, { size: 13 }),
            h('code', null, selected.folder || t('topic.folderNone')),
          ),
        ),
      ),
      h(
        Card,
        {
          title: t('topic.progress'),
          hint: t('topics.weekRange', { from: shortDate(weekStart), to: shortDate(weekEnd) }),
        },
        h(
          'div',
          { className: 'pb-topic-figs' },
          h('div', null, h('b', null, String(weekStats.done)), h('span', null, t('topics.doneLabel'))),
          h('div', null, h('b', null, String(weekStats.total)), h('span', null, t('topics.plannedLabel'))),
          h('div', null, h('b', null, `${weekStats.rate}%`), h('span', null, t('topics.rateLabel'))),
        ),
        h(Progress, { value: weekStats.rate, tone: weekStats.rate >= 60 ? 'mint' : 'violet' }),
        h(
          'div',
          { className: 'pb-hint' },
          weekLoading
            ? t('common.loading')
            : weekStats.total === 0
              ? t('topic.progressEmpty')
              : t('topics.weekSummary', { done: weekStats.done, total: weekStats.total }),
        ),
      ),
    );

    const tasksCard = h(
      Card,
      {
        title: t('topic.recentTasks'),
        hint: t('topics.recentHint'),
        actions: recentTasks.length
          ? h(
              'button',
              {
                type: 'button',
                className: 'pb-topic-link',
                onClick: () => navigate('tasks', { topicId: selected.id }),
              },
              t('topics.openAllTasks'),
              h(IconArrowRight, { size: 12 }),
            )
          : null,
      },
      recentTasks.length === 0
        ? h(Empty, {
            text: t('topic.noTasks'),
            action: h(
              Btn,
              { size: 'sm', variant: 'soft', onClick: () => actions.openTask(null, today) },
              t('task.addTask'),
            ),
          })
        : h(
            'div',
            { className: 'pb-topic-tasklist' },
            recentTasks.map((item) =>
              h(TaskItem, { key: item.key, item, topics, settings, t, locale, actions, showDate: true }),
            ),
          ),
    );

    const fileTiles = files.map((file) =>
      h(
        'button',
        {
          key: file.path,
          type: 'button',
          className: doc?.path === file.path ? 'pb-topic-file active' : 'pb-topic-file',
          title: file.path,
          onClick: () => requestOpen(file.path),
        },
        h(
          'span',
          { className: 'pb-topic-filepath' },
          h(IconFile, { size: 11 }),
          h('span', null, file.path),
        ),
        file.updatedAt
          ? h('span', { className: 'pb-topic-filetime' }, formatStamp(file.updatedAt))
          : null,
      ),
    );

    const markdownCard = h(
      Card,
      {
        pad: false,
        title: t('topics.markdownTitle'),
        hint: selected.folder ? t('topics.markdownHint') : t('topic.noFolder'),
        actions: h(
          'div',
          { className: 'pb-row' },
          h(Badge, { tone: 'muted' }, t('topics.fileCount', { count: files.length })),
          h(
            Btn,
            {
              size: 'sm',
              disabled: !selected.folder,
              onClick: () => setShowNewFile((value) => !value),
            },
            h(IconPlus, { size: 13 }),
            t('md.newFile'),
          ),
        ),
      },
      !selected.folder
        ? h(Empty, {
            text: t('topic.noFolder'),
            hint: t('topic.folderHint'),
            action: h(Btn, { variant: 'soft', onClick: pickFolder }, t('topic.chooseFolder')),
          })
        : [
            filesProblem
              ? h(
                  'div',
                  { key: 'problem', className: 'pb-notice warn pb-topic-problem' },
                  h(IconWarning, { size: 14 }),
                  ' ',
                  t('topics.folderProblem'),
                  filesProblem,
                  h(
                    Btn,
                    { size: 'sm', onClick: pickFolder, className: 'pb-topic-problembtn' },
                    t('topic.chooseFolder'),
                  ),
                )
              : null,
            filesError
              ? h(
                  'div',
                  { key: 'fileserror', className: 'pb-notice warn pb-topic-problem' },
                  h(IconWarning, { size: 14 }),
                  ' ',
                  filesError,
                  h(
                    Btn,
                    {
                      size: 'sm',
                      onClick: () => setFilesNonce((value) => value + 1),
                      className: 'pb-topic-problembtn',
                    },
                    t('common.retry'),
                  ),
                )
              : null,
            filesLoading && files.length === 0
              ? h(
                  'div',
                  { key: 'loading', className: 'pb-topic-files pb-topic-filesloading' },
                  h(Spinner, { size: 'sm' }),
                  ' ',
                  t('topics.filesLoading'),
                )
              : files.length === 0
                ? h(
                    'div',
                    { key: 'nofiles', className: 'pb-topic-files pb-topic-filesempty' },
                    h('span', { className: 'pb-hint' }, t('topic.noFiles')),
                    h('span', { className: 'pb-hint' }, t('topics.filesHint')),
                  )
                : h('div', { key: 'files', className: 'pb-topic-files' }, fileTiles),
            showNewFile
              ? h(
                  'div',
                  { key: 'newfile', className: 'pb-topic-newfile' },
                  h('div', { className: 'pb-topic-label' }, t('md.newFileName')),
                  h(TextInput, {
                    value: newPath,
                    autoFocus: true,
                    placeholder: t('md.filePlaceholder'),
                    onChange: (event) => setNewPath(event.target.value),
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') createFile();
                    },
                  }),
                  h(
                    'div',
                    { className: 'pb-topic-newfile-actions' },
                    h(
                      Btn,
                      {
                        size: 'sm',
                        onClick: () => {
                          setShowNewFile(false);
                          setNewPath('');
                        },
                      },
                      t('common.cancel'),
                    ),
                    h(
                      Btn,
                      {
                        size: 'sm',
                        variant: 'primary',
                        disabled: creating || !newPath.trim(),
                        onClick: createFile,
                      },
                      creating ? t('common.saving') : t('common.create'),
                    ),
                  ),
                )
              : null,
            h(
              'div',
              { key: 'editor', className: 'pb-topic-editor' },
              docError
                ? h(
                    'div',
                    { className: 'pb-notice warn' },
                    h(IconWarning, { size: 14 }),
                    ' ',
                    docError,
                  )
                : null,
              conflict
                ? h(
                    'div',
                    { className: 'pb-notice warn pb-topic-conflict' },
                    h('span', { className: 'pb-grow' }, t('md.conflict')),
                    h(
                      Btn,
                      { size: 'sm', variant: 'soft', onClick: reloadFile },
                      h(IconRefresh, { size: 13 }),
                      t('md.reload'),
                    ),
                  )
                : null,
              docLoading
                ? h('div', { className: 'pb-centered' }, h(Spinner, null), ' ', t('common.loading'))
                : doc
                  ? h(
                      'div',
                      { className: 'pb-topic-mdwrap' },
                      h(MarkdownEditor, {
                        value: doc.text,
                        onChange: (value) => setDoc((current) => (current ? { ...current, text: value } : current)),
                        t,
                        minHeight: 520,
                        placeholder: t('md.empty'),
                        toolbarExtra: h(
                          'span',
                          { className: 'pb-row' },
                          h(
                            Btn,
                            {
                              size: 'sm',
                              variant: 'primary',
                              disabled: saving || !dirty || conflict,
                              onClick: saveFile,
                            },
                            saving ? t('common.saving') : t('md.save'),
                          ),
                          h(
                            Btn,
                            { size: 'sm', onClick: reloadFile },
                            h(IconRefresh, { size: 12 }),
                            t('md.reload'),
                          ),
                        ),
                        footer: h(
                          'span',
                          { className: 'pb-topic-mdfoot' },
                          dirty
                            ? h(Badge, { tone: 'amber' }, t('md.dirty'))
                            : doc.updatedAt
                              ? h(Badge, { tone: 'mint' }, t('md.savedAt', { time: formatStamp(doc.updatedAt) }))
                              : null,
                          h('code', null, doc.path),
                        ),
                      }),
                    )
                  : h(Empty, { text: t('md.empty'), hint: t('topics.filePickHint') }),
            ),
            files.length > 0
              ? h(
                  'div',
                  { key: 'append', className: 'pb-topic-append' },
                  h(
                    Disclosure,
                    { summary: t('md.append') },
                    h(
                      'div',
                      { className: 'pb-topic-appendbox' },
                      h('div', { className: 'pb-hint' }, t('md.appendHint')),
                      h(TextArea, {
                        value: appendText,
                        rows: 3,
                        placeholder: t('md.appendPlaceholder'),
                        onChange: (event) => setAppendText(event.target.value),
                      }),
                      h(
                        'div',
                        { className: 'pb-topic-newfile-actions' },
                        h(
                          Btn,
                          {
                            size: 'sm',
                            variant: 'soft',
                            disabled: appending || !appendText.trim(),
                            onClick: append,
                          },
                          appending ? t('common.saving') : t('md.append'),
                        ),
                      ),
                    ),
                  ),
                )
              : null,
          ],
    );

    detailPanel = h(
      'div',
      { key: 'detail', className: 'pb-topic-detail' },
      header,
      metaGrid,
      tasksCard,
      markdownCard,
    );
  }

  const searching = Boolean(query.trim());
  const subtitle = h(
    'span',
    { className: 'pb-topic-subline' },
    h('span', null, t('topic.count', { count: topics.length })),
    searching ? h('span', { className: 'pb-topic-sep' }, '·') : null,
    searching ? h('span', null, t('topics.matchCount', { count: matchCount })) : null,
    focusCount ? h('span', { className: 'pb-topic-sep' }, '·') : null,
    focusCount ? h('span', null, t('topics.focusCount', { count: focusCount })) : null,
  );

  return h(
    PageShell,
    {
      title: t('nav.topics'),
      subtitle,
      actions: h(
        'div',
        { className: 'pb-row' },
        h(
          Btn,
          { variant: 'primary', onClick: () => actions.openTopicModal(null) },
          h(IconPlus, { size: 15 }),
          t('topic.new'),
        ),
      ),
    },
    h('div', { className: 'pb-topic-ws' }, listPanel, detailPanel),
  );
}
