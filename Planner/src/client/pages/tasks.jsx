/** Tasks: a dense, filterable table over one date range plus every recurring-plan rule. */
import { createElement as h, useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { TopicLabel, TopicSelect } from '../components/topicpicker.jsx';
import {
  addDays,
  dayDiff,
  daysInMonth,
  formatDate,
  formatTime,
  shortDate,
  todayISO,
  weekdayOf,
  weekdayShort,
} from '../dates.js';
import {
  IconClock,
  IconEdit,
  IconJournal,
  IconMore,
  IconPause,
  IconPlay,
  IconPlus,
  IconRefresh,
  IconRepeat,
  IconSearch,
  IconTrash,
  IconWarning,
} from '../icons.jsx';
import {
  Btn,
  Card,
  Empty,
  IconBtn,
  MenuItem,
  PageShell,
  Popover,
  PriorityMark,
  Seg,
  Spinner,
  StatusMenu,
  TextArea,
  TextInput,
  Toolbar,
} from '../ui.jsx';

/** The host rejects any /period query longer than this. */
const MAX_DAYS = 92;
const DEFAULT_SPAN = 30;
const SCOPE_KEYS = ['all', 'routine', 'task', 'open', 'done'];

function messageOf(failure) {
  return failure instanceof Error ? failure.message : String(failure);
}

/** P1 → P2 → P3 → unprioritised (9), matching the host's day ordering. */
function priorityRank(priority) {
  const value = Number(priority) || 0;
  return value >= 1 && value <= 3 ? value : 9;
}

function firstLine(text) {
  return String(text ?? '').split('\n')[0].slice(0, 96);
}

/** Rule dates, ignoring the enabled flag so a paused plan still shows its schedule. */
function ruleOccursOn(routine, iso) {
  if (!routine?.start || iso < routine.start) return false;
  if (routine.end && iso > routine.end) return false;
  const rule = routine.recurrence ?? { kind: 'daily' };
  switch (rule.kind) {
    case 'daily':
      return true;
    case 'weekly':
      return Array.isArray(rule.weekdays) && rule.weekdays.includes(weekdayOf(iso));
    case 'monthly': {
      const target = Math.min(Number(rule.dayOfMonth) || 1, daysInMonth(iso));
      return Number(iso.slice(8, 10)) === target;
    }
    case 'interval': {
      const step = Math.max(1, Number(rule.everyDays) || 1);
      return dayDiff(routine.start, iso) % step === 0;
    }
    default:
      return false;
  }
}

/** Next few rule dates at or after `from`, bounded by the plan's end date. */
function nextOccurrences(routine, from, count = 3) {
  if (!routine?.start) return [];
  const begin = from > routine.start ? from : routine.start;
  if (routine.end && routine.end < begin) return [];
  const hardStop = addDays(begin, 365);
  const limit = routine.end && routine.end < hardStop ? routine.end : hardStop;
  const dates = [];
  let cursor = begin;
  while (dates.length < count && cursor <= limit) {
    if (ruleOccursOn(routine, cursor)) dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

function ruleSummary(routine, t) {
  const rule = routine.recurrence ?? { kind: 'daily' };
  if (rule.kind === 'daily') return t('tasks.ruleDaily');
  if (rule.kind === 'weekly') {
    const days = (rule.weekdays ?? [])
      .slice()
      .sort((a, b) => a - b)
      .map((weekday) => t(`weekday.short.${weekday}`));
    if (days.length === 0) return t('tasks.ruleUnknown');
    return t('tasks.ruleWeekly', { days: days.join(t('tasks.weekdayJoin')) });
  }
  if (rule.kind === 'monthly') return t('tasks.ruleMonthly', { day: Number(rule.dayOfMonth) || 1 });
  if (rule.kind === 'interval') return t('tasks.ruleInterval', { days: Math.max(1, Number(rule.everyDays) || 1) });
  return t('tasks.ruleUnknown');
}

export function TasksPage({ state, settings, today, locale, t, actions, revision, route, navigate }) {
  const anchor = today || todayISO();
  const dateFormat = settings?.dateFormat ?? 'zh';
  const timeFormat = settings?.timeFormat ?? '24h';
  const topics = state?.topics ?? [];

  const [search, setSearch] = useState('');
  const [scope, setScope] = useState('all');
  const [topicId, setTopicId] = useState(null);
  const [from, setFrom] = useState(() => addDays(anchor, -(DEFAULT_SPAN - 1)));
  const [to, setTo] = useState(() => anchor);
  const [view, setView] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedKey, setExpandedKey] = useState('');
  const [deferSignal, setDeferSignal] = useState(0);

  const missingRange = !from || !to;
  const reversedRange = Boolean(from && to && from > to);
  const rangeBlocked = missingRange || reversedRange;
  const rangeIssue = missingRange ? t('tasks.rangeMissing') : reversedRange ? t('tasks.rangeInvalid') : '';
  const span = rangeBlocked ? 0 : dayDiff(from, to) + 1;
  const tooLong = span > MAX_DAYS;
  const fetchFrom = tooLong ? addDays(to, -(MAX_DAYS - 1)) : from;
  const fetchTo = to;

  const load = useCallback(async () => {
    if (rangeBlocked) {
      setView(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await api.period(fetchFrom, fetchTo);
      setView(result);
    } catch (failure) {
      setError(messageOf(failure));
      setView(null);
    } finally {
      setLoading(false);
    }
  }, [rangeBlocked, fetchFrom, fetchTo]);

  useEffect(() => {
    load();
  }, [load, revision]);

  const allItems = useMemo(() => {
    const days = view?.days ?? [];
    return days.flatMap((day) => day.items ?? []);
  }, [view]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const selectedTopic = topicId || '';
    const items = allItems.filter((item) => {
      if (scope === 'routine' && item.kind !== 'routine') return false;
      if (scope === 'task' && item.kind !== 'task') return false;
      // “未完成” means anything still not finished: planned, in progress or declared missed.
      if (scope === 'open' && (item.status === 'done' || item.status === 'canceled')) return false;
      if (scope === 'done' && item.status !== 'done') return false;
      if (selectedTopic && item.topicId !== selectedTopic) return false;
      if (needle) {
        const haystack = `${item.title}\n${item.note}\n${item.topicName}\n${item.description}\n${item.date}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
    return items.sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      // Within a day: P1 → P2 → P3 → unprioritised, then by time.
      const ap = priorityRank(a.priority);
      const bp = priorityRank(b.priority);
      if (ap !== bp) return ap - bp;
      const at = a.time ?? '99:99';
      const bt = b.time ?? '99:99';
      if (at !== bt) return at < bt ? -1 : 1;
      if (a.kind !== b.kind) return a.kind === 'routine' ? -1 : 1;
      return String(a.title).localeCompare(String(b.title), 'zh');
    });
  }, [allItems, scope, topicId, search]);

  const stats = view?.stats;
  const planned = stats?.total ?? 0;
  const done = stats?.done ?? 0;
  const open = (stats?.todo ?? 0) + (stats?.doing ?? 0);
  const canceled = stats?.canceled ?? 0;

  const routines = useMemo(
    () =>
      (state?.routines ?? [])
        .filter((routine) => !routine.deletedAt)
        .sort(
          (a, b) =>
            (a.active === false ? 1 : 0) - (b.active === false ? 1 : 0) ||
            (a.start < b.start ? 1 : a.start > b.start ? -1 : 0),
        ),
    [state?.routines],
  );

  const toggleRow = (key) => {
    setDeferSignal(0);
    setExpandedKey((value) => (value === key ? '' : key));
  };

  const openRow = (key, defer) => {
    setDeferSignal(defer ? (value) => value + 1 : 0);
    setExpandedKey(key);
  };

  const resetFilters = () => {
    setSearch('');
    setScope('all');
    setTopicId(null);
    setFrom(addDays(anchor, -(DEFAULT_SPAN - 1)));
    setTo(anchor);
  };

  const toggleRoutine = async (routine) => {
    try {
      await actions.toggleRoutine(routine, routine.active === false);
    } catch {
      /* the shell already reported the failure */
    }
  };

  const confirmDeleteRoutine = (routine, purge) => {
    actions.confirm(
      purge ? t('routine.purgeConfirm') : t('routine.delete'),
      purge ? t('routine.purgeBody') : t('routine.deleteKeepBody'),
      async () => {
        try {
          await actions.deleteRoutine(routine, purge);
        } catch {
          /* the shell already reported the failure */
        }
      },
      { danger: true, confirmLabel: purge ? t('routine.deletePurge') : t('routine.deleteKeep') },
    );
  };

  const scopeOptions = SCOPE_KEYS.map((key) => ({ value: key, label: t(`tasks.scope.${key}`) }));

  const rowMenu = (item) =>
    h(Popover, {
      align: 'right',
      width: 190,
      trigger: ({ toggle }) =>
        h(
          IconBtn,
          {
            label: t('common.more'),
            variant: 'ghost',
            size: 'sm',
            onClick: (event) => {
              event.stopPropagation();
              toggle();
            },
          },
          h(IconMore, { size: 15 }),
        ),
      children: ({ close }) =>
        [
          h(
            MenuItem,
            {
              key: 'note',
              icon: h(IconJournal, { size: 13 }),
              onClick: () => {
                close();
                openRow(item.key, false);
              },
            },
            item.note ? t('tasks.openNote') : t('task.addNote'),
          ),
          h(
            MenuItem,
            {
              key: 'defer',
              icon: h(IconClock, { size: 13 }),
              onClick: () => {
                close();
                openRow(item.key, true);
              },
            },
            t('task.defer'),
          ),
          h(
            MenuItem,
            {
              key: 'edit',
              icon: h(IconEdit, { size: 13 }),
              onClick: () => {
                close();
                actions.editItem(item);
              },
            },
            t('common.edit'),
          ),
          h(
            MenuItem,
            {
              key: 'delete',
              tone: 'danger',
              icon: h(IconTrash, { size: 13 }),
              onClick: () => {
                close();
                actions.confirmDeleteItem(item);
              },
            },
            t('task.delete'),
          ),
        ],
    });

  const renderRow = (item) => {
    const topic = topics.find((entry) => entry.id === item.topicId) ?? null;
    return h(
      'tbody',
      { key: item.key },
      h(
        'tr',
        {
          className: `pb-task-row${expandedKey === item.key ? ' open' : ''}`,
          'aria-expanded': expandedKey === item.key,
          onClick: () => toggleRow(item.key),
        },
        h(
          'td',
          { className: 'narrow', onClick: (event) => event.stopPropagation() },
          h(StatusMenu, {
            status: item.status,
            t,
            onPick: (status) => actions.setItemStatus(item, status).catch(() => {}),
          }),
        ),
        h(
          'td',
          null,
          h(
            'div',
            { className: 'pb-task-title-cell' },
            h('span', { className: 'pb-task-table-title', title: item.title }, item.title),
            h(
              'span',
              { className: `pb-badge ${item.kind === 'routine' ? 'violet' : 'muted'}` },
              item.kind === 'routine' ? t('tasks.kindRoutine') : t('tasks.kindTask'),
            ),
            item.overdue ? h('span', { className: 'pb-badge coral' }, t('task.overdue')) : null,
            item.movedTo
              ? h(
                  'span',
                  { className: 'pb-badge amber' },
                  t('task.deferred', { date: formatDate(item.movedTo, dateFormat, locale) }),
                )
              : null,
          ),
          item.note
            ? h(
                'div',
                { className: 'pb-task-sub' },
                h(IconJournal, { size: 11 }),
                h('span', { className: 'pb-note-preview' }, firstLine(item.note)),
              )
            : null,
          item.deferredFrom
            ? h(
                'div',
                { className: 'pb-task-sub' },
                t('task.deferredTimes', { count: item.deferredCount || 1 }),
              )
            : null,
        ),
        h('td', null, h(TopicLabel, { topic, t })),
        h(
          'td',
          { className: 'narrow' },
          h('div', { className: 'pb-cell-date' }, formatDate(item.date, dateFormat, locale)),
          item.time ? h('div', { className: 'pb-cell-time' }, formatTime(item.time, timeFormat)) : null,
        ),
        h(
          'td',
          { className: 'narrow' },
          item.priority ? h(PriorityMark, { priority: item.priority, t }) : h('span', { className: 'pb-muted' }, '—'),
        ),
        h(
          'td',
          { className: 'narrow', onClick: (event) => event.stopPropagation() },
          rowMenu(item),
        ),
      ),
      expandedKey === item.key
        ? h(DetailRow, { key: 'detail', item, t, actions, deferSignal })
        : null,
    );
  };

  const subtitle = h(
    'span',
    { className: 'pb-sub-line' },
    h(
      'span',
      null,
      view
        ? t('tasks.summary', { planned, done, open })
        : error
          ? t('common.error')
          : t('common.loading'),
    ),
    view
      ? h('span', { className: 'pb-sub-dot' }, '·')
      : null,
    view
      ? h('span', null, t('tasks.rangeSummary', {
          from: formatDate(view.from ?? fetchFrom, dateFormat, locale),
          to: formatDate(view.to ?? fetchTo, dateFormat, locale),
        }))
      : null,
    canceled ? h('span', { className: 'pb-badge muted' }, t('tasks.canceledCount', { count: canceled })) : null,
  );

  const headerActions = h(
    'div',
    { className: 'pb-row' },
    h(
      Btn,
      { variant: 'soft', onClick: () => actions.openRoutine(null, anchor) },
      h(IconRepeat, { size: 14 }),
      t('routine.new'),
    ),
    h(
      Btn,
      { variant: 'primary', onClick: () => actions.openTask(null, anchor) },
      h(IconPlus, { size: 15 }),
      t('tasks.addTask'),
    ),
  );

  return h(
    PageShell,
    { title: t('nav.tasks'), subtitle, actions: headerActions },
    h(
      'div',
      { className: 'pb-page pb-tasks-page' },
      rangeIssue ? h('div', { className: 'pb-notice warn' }, h(IconWarning, { size: 14 }), ' ', rangeIssue) : null,
      tooLong
        ? h('div', { className: 'pb-notice warn' }, h(IconWarning, { size: 14 }), ' ', t('tasks.rangeTooLong', { days: MAX_DAYS }))
        : null,
      h(
        Card,
        { className: 'pb-tasks-card' },
        h(
          Toolbar,
          { className: 'pb-tasks-toolbar' },
          h(
            'div',
            { className: 'pb-search' },
            h(IconSearch, { size: 14 }),
            h(TextInput, {
              value: search,
              placeholder: t('tasks.searchPlaceholder'),
              'aria-label': t('tasks.searchPlaceholder'),
              onChange: (event) => setSearch(event.target.value),
            }),
          ),
          h(Seg, {
            value: scope,
            options: scopeOptions,
            label: t('tasks.scopeLabel'),
            size: 'sm',
            onChange: setScope,
          }),
          h(
            'div',
            { className: 'pb-toolbar-field' },
            h(TopicSelect, {
              value: topicId ?? '',
              onChange: (next) => setTopicId(next),
              topics,
              t,
              placeholder: t('tasks.topicAll'),
            }),
          ),
          h(
            'div',
            { className: 'pb-range' },
            h(TextInput, {
              type: 'date',
              value: from,
              max: to || undefined,
              'aria-label': t('tasks.rangeFrom'),
              onChange: (event) => setFrom(event.target.value),
            }),
            h('span', { className: 'pb-range-sep' }, '–'),
            h(TextInput, {
              type: 'date',
              value: to,
              min: from || undefined,
              'aria-label': t('tasks.rangeTo'),
              onChange: (event) => setTo(event.target.value),
            }),
            h(
              IconBtn,
              {
                label: t('tasks.rangeReset'),
                variant: 'ghost',
                size: 'sm',
                onClick: () => {
                  setFrom(addDays(anchor, -(DEFAULT_SPAN - 1)));
                  setTo(anchor);
                },
              },
              h(IconRefresh, { size: 13 }),
            ),
          ),
          h(
            Btn,
            { size: 'sm', variant: 'ghost', onClick: resetFilters },
            t('tasks.reset'),
          ),
          loading
            ? h('span', { className: 'pb-toolbar-status' }, h(Spinner, { size: 'sm' }), t('common.loading'))
            : null,
          h(
            'span',
            { className: 'pb-grow' },
            h('span', { className: 'pb-toolbar-count' }, t('tasks.countShown', { shown: filtered.length, total: allItems.length })),
          ),
        ),
        error
          ? h(
              'div',
              { className: 'pb-notice warn' },
              h(IconWarning, { size: 14 }),
              ' ',
              error,
              h(Btn, { size: 'sm', variant: 'ghost', onClick: load }, t('common.retry')),
            )
          : rangeBlocked
            ? h(Empty, { text: rangeIssue })
            : !view && loading
              ? h('div', { className: 'pb-centered' }, h(Spinner, null), ' ', t('common.loading'))
              : filtered.length === 0
                ? h(Empty, {
                    text: t('tasks.emptyTitle'),
                    hint: t('tasks.emptyHint'),
                    action: h(
                      Btn,
                      { size: 'sm', variant: 'primary', onClick: () => actions.openTask(null, anchor) },
                      h(IconPlus, { size: 14 }),
                      t('tasks.addTask'),
                    ),
                  })
                : h(
                    'div',
                    { className: 'pb-table-wrap' },
                    h(
                      'table',
                      { className: 'pb-table pb-tasks-table' },
                      h(
                        'thead',
                        null,
                        h(
                          'tr',
                          null,
                          h('th', { key: 'status' }, t('common.status')),
                          h('th', { key: 'title' }, t('common.title')),
                          h('th', { key: 'topic' }, t('common.topic')),
                          h('th', { key: 'when' }, t('tasks.dateTime')),
                          h('th', { key: 'priority' }, t('common.priority')),
                          h('th', { key: 'actions' }, t('common.actions')),
                        ),
                      ),
                      filtered.map((item) => renderRow(item)),
                    ),
                  ),
      ),
      h(
        Card,
        {
          title: t('tasks.routinesTitle'),
          hint: t('tasks.routinesHint'),
          actions: h(
            'div',
            { className: 'pb-row' },
            h('span', { className: 'pb-badge' }, t('tasks.routineCount', { count: routines.length })),
            h(
              Btn,
              { size: 'sm', variant: 'soft', onClick: () => actions.openRoutine(null, anchor) },
              h(IconPlus, { size: 13 }),
              t('routine.new'),
            ),
          ),
        },
        routines.length === 0
          ? h(Empty, {
              text: t('routine.noRoutines'),
              action: h(
                Btn,
                { size: 'sm', onClick: () => actions.openRoutine(null, anchor) },
                t('routine.new'),
              ),
            })
          : h(
              'div',
              { className: 'pb-tasks-routine-list' },
              routines.map((routine) => {
                const topic = topics.find((entry) => entry.id === routine.topicId) ?? null;
                const dates = nextOccurrences(routine, anchor);
                return h(
                  'div',
                  { key: routine.id, className: 'pb-tasks-routine-row' },
                  h(
                    'div',
                    { className: 'pb-tasks-routine-main' },
                    h(
                      'div',
                      { className: 'pb-tasks-routine-head' },
                      h('span', { className: 'pb-tasks-routine-name' }, routine.title),
                      routine.active === false
                        ? h('span', { className: 'pb-badge muted' }, t('routine.paused'))
                        : h('span', { className: 'pb-badge mint' }, t('routine.active')),
                      topic ? h(TopicLabel, { topic, t }) : null,
                      routine.time
                        ? h(
                            'span',
                            { className: 'pb-tasks-routine-meta-item' },
                            h(IconClock, { size: 12 }),
                            formatTime(routine.time, timeFormat),
                          )
                        : null,
                    ),
                    h('div', { className: 'pb-tasks-routine-rule' }, ruleSummary(routine, t)),
                    h(
                      'div',
                      { className: 'pb-tasks-routine-meta' },
                      h('span', null, t('tasks.ruleStart', { date: formatDate(routine.start, dateFormat, locale) })),
                      routine.end
                        ? h('span', null, t('tasks.ruleUntil', { date: formatDate(routine.end, dateFormat, locale) }))
                        : null,
                      h(
                        'span',
                        { className: 'pb-tasks-routine-next' },
                        h('span', { className: 'pb-tasks-routine-next-label' }, t('routine.nextDates')),
                        dates.length === 0
                          ? h('span', { className: 'pb-tasks-routine-next-chip' }, t('tasks.nextDatesNone'))
                          : dates.map((date) =>
                              h(
                                'span',
                                { key: date, className: 'pb-tasks-routine-next-chip' },
                                shortDate(date),
                                ' ',
                                weekdayShort(date, locale),
                              ),
                            ),
                      ),
                    ),
                    routine.active === false
                      ? h('div', { className: 'pb-tasks-routine-paused' }, t('tasks.pausedNotice'))
                      : null,
                    routine.note ? h('div', { className: 'pb-tasks-routine-note' }, routine.note) : null,
                  ),
                  h(
                    'div',
                    { className: 'pb-tasks-routine-actions' },
                    h(
                      Btn,
                      {
                        size: 'sm',
                        variant: routine.active === false ? 'soft' : 'ghost',
                        onClick: () => toggleRoutine(routine),
                      },
                      routine.active === false ? h(IconPlay, { size: 13 }) : h(IconPause, { size: 13 }),
                      routine.active === false ? t('routine.resume') : t('routine.pause'),
                    ),
                    h(Btn, { size: 'sm', onClick: () => actions.openRoutine(routine, anchor) }, t('common.edit')),
                    h(
                      Popover,
                      {
                        align: 'right',
                        width: 210,
                        trigger: ({ toggle }) =>
                          h(
                            IconBtn,
                            { label: t('common.more'), variant: 'ghost', size: 'sm', onClick: toggle },
                            h(IconMore, { size: 15 }),
                          ),
                        children: ({ close }) =>
                          [
                            h(
                              MenuItem,
                              {
                                key: 'keep',
                                icon: h(IconTrash, { size: 13 }),
                                onClick: () => {
                                  close();
                                  confirmDeleteRoutine(routine, false);
                                },
                              },
                              t('routine.deleteKeep'),
                            ),
                            h(
                              MenuItem,
                              {
                                key: 'purge',
                                tone: 'danger',
                                icon: h(IconTrash, { size: 13 }),
                                onClick: () => {
                                  close();
                                  confirmDeleteRoutine(routine, true);
                                },
                              },
                              t('routine.deletePurge'),
                            ),
                          ],
                      },
                    ),
                  ),
                );
              }),
            ),
      ),
    ),
  );
}

function DetailRow({ item, t, actions, deferSignal }) {
  const [note, setNote] = useState(item.note ?? '');
  const [baseline, setBaseline] = useState(item.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deferOpen, setDeferOpen] = useState(deferSignal > 0);
  const [deferDate, setDeferDate] = useState(() => addDays(item.date, 1));

  useEffect(() => {
    if (deferSignal > 0) setDeferOpen(true);
  }, [deferSignal]);

  const saveNote = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result =
        item.kind === 'task'
          ? await api.setTaskNote(item.taskId, note)
          : await api.instance({ routineId: item.routineId, date: item.date, note });
      actions.applyResult(result);
      setBaseline(note);
      actions.notify(t('task.noteSaved'));
    } catch (failure) {
      const message = messageOf(failure);
      setError(message);
      actions.notify(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const postpone = async () => {
    if (busy || !deferDate || deferDate === item.date) return;
    setBusy(true);
    setError('');
    try {
      await actions.deferItem(item, deferDate);
      setDeferOpen(false);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  return h(
    'tr',
    { className: 'pb-task-detail' },
    h(
      'td',
      { colSpan: 6 },
      h(
        'div',
        { className: 'pb-task-detail-body' },
        h(
          'div',
          { className: 'pb-detail-head' },
          h('span', { className: 'pb-detail-title' }, t('task.note')),
          h('span', { className: 'pb-hint' }, t('task.statusAndNote')),
        ),
        h(TextArea, {
          className: 'pb-detail-note',
          rows: 3,
          value: note,
          placeholder: t('task.notePlaceholder'),
          onChange: (event) => setNote(event.target.value),
        }),
        error ? h('div', { className: 'pb-detail-error' }, error) : null,
        h(
          'div',
          { className: 'pb-detail-actions' },
          h(
            Btn,
            {
              size: 'sm',
              variant: 'primary',
              disabled: busy || note === baseline,
              onClick: saveNote,
            },
            busy ? t('common.saving') : t('task.noteSave'),
          ),
          h('span', { className: 'pb-grow' }),
          deferOpen
            ? h(
                'div',
                { className: 'pb-defer-inline' },
                h(TextInput, {
                  type: 'date',
                  value: deferDate,
                  onChange: (event) => setDeferDate(event.target.value),
                }),
                h(
                  Btn,
                  { size: 'sm', variant: 'primary', disabled: busy || !deferDate || deferDate === item.date, onClick: postpone },
                  t('common.confirm'),
                ),
                h(Btn, { size: 'sm', onClick: () => setDeferOpen(false) }, t('common.cancel')),
              )
            : h(Btn, { size: 'sm', onClick: () => setDeferOpen(true) }, h(IconClock, { size: 13 }), t('task.defer')),
          h(Btn, { size: 'sm', onClick: () => actions.editItem(item) }, t('common.edit')),
          h(
            Btn,
            { size: 'sm', variant: 'danger', onClick: () => actions.confirmDeleteItem(item) },
            t('task.delete'),
          ),
        ),
      ),
    ),
  );
}