import {
  createElement as h,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api, errorMessage } from './api.js';
import { Markdown, plainMarkdown } from './markdown.jsx';
import {
  AlertIcon,
  ArchiveIcon,
  BookmarkIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  ExternalIcon,
  FileIcon,
  FlowIcon,
  GithubIcon,
  InfoIcon,
  LinkIcon,
  NoteIcon,
  QuoteIcon,
  RefreshIcon,
  SearchIcon,
  SendIcon,
  SparkIcon,
  StopIcon,
  TrashIcon,
  EditIcon,
  ScrollIcon,
} from './icons.jsx';
import { formatDate, humanBytes, initials } from './util.js';
import { parseAlgorithmGraph, stripGraphBlock } from './flowchart.js';
import { Flowchart } from './flowchart.jsx';

const researchCache = new Map();

function cachedResearch(kind, key) {
  const entry = researchCache.get(`${kind}:${key}`);
  if (!entry) return undefined;
  if (Date.now() - entry.time > 10 * 60 * 1000) {
    researchCache.delete(`${kind}:${key}`);
    return undefined;
  }
  return entry.value;
}

function rememberResearch(kind, key, value) {
  researchCache.set(`${kind}:${key}`, { time: Date.now(), value });
}

function useResearch(kind, paperKey, load) {
  const key = `${kind}:${paperKey}`;
  const [data, setData] = useState(() => cachedResearch(kind, paperKey));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    setData(cachedResearch(kind, paperKey));
    setError('');
  }, [kind, paperKey, revision]);

  useEffect(() => {
    if (!paperKey) return undefined;
    const cached = revision === 0 ? cachedResearch(kind, paperKey) : undefined;
    if (cached) {
      setData(cached);
      return undefined;
    }
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    Promise.resolve()
      .then(() => load(controller.signal))
      .then((value) => {
        if (cancelled) return;
        rememberResearch(kind, paperKey, value);
        setData(value);
      })
      .catch((reason) => {
        if (cancelled || reason?.name === 'AbortError') return;
        setError(errorMessage(reason));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paperKey, kind, revision]);

  return { data, loading, error, refresh: () => setRevision((value) => value + 1) };
}

function CopyButton({ text, t, className = 'zr-btn small' }) {
  const [copied, setCopied] = useState(false);
  return h(
    'button',
    {
      type: 'button',
      className,
      onClick: async () => {
        try {
          await navigator.clipboard.writeText(text ?? '');
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        } catch {
          setCopied(false);
        }
      },
    },
    copied ? h(CheckIcon, { size: 13 }) : h(CopyIcon, { size: 13 }),
    copied ? t('common.copied') : t('common.copy'),
  );
}

function SkeletonLines({ count = 4 }) {
  return h(
    'div',
    null,
    Array.from({ length: count }).map((_, index) =>
      h('div', {
        key: index,
        className: 'zr-skeleton',
        style: { height: 10, width: `${64 + (index % 3) * 11}%`, marginBottom: 8 },
      }),
    ),
  );
}

function ModelPicker({ catalog, selection, onChange, t }) {
  if (!catalog?.models?.length) return null;
  const options = catalog.models;
  const value = selection ? `${selection.provider}::${selection.model}` : '';
  return h(
    'label',
    { className: 'zr-faint zr-small', style: { display: 'flex', alignItems: 'center', gap: 4, marginLeft: 'auto' } },
    h('span', null, t('analysis.model')),
    h(
      'select',
      {
        className: 'zr-select',
        value,
        onChange: (event) => {
          const [provider, model] = event.target.value.split('::');
          onChange?.({ provider, model });
        },
      },
      options.map((model) =>
        h('option', { key: `${model.provider}::${model.id}`, value: `${model.provider}::${model.id}` }, model.name),
      ),
    ),
  );
}

export function AnalysisPanel({
  paperKey,
  state,
  initialTask,
  runRequest,
  onTaskChange,
  onAnalysisSaved,
  t,
}) {
  const [task, setTask] = useState(initialTask ?? 'overview');
  const [custom, setCustom] = useState('');
  const [models, setModels] = useState(undefined);
  const [modelChoice, setModelChoice] = useState(undefined);
  const [stream, setStream] = useState(undefined);
  const abortRef = useRef(undefined);
  const streamBoxRef = useRef(null);
  const runRef = useRef(undefined);

  useEffect(() => {
    if (initialTask) setTask(initialTask);
  }, [initialTask]);

  useEffect(() => {
    let cancelled = false;
    api.models()
      .then((catalog) => {
        if (cancelled) return;
        setModels(catalog);
        const stored = catalog.stored ?? {};
        const current = catalog.current ?? {};
        const first = catalog.models?.[0];
        const selection = stored.model
          ? { provider: stored.provider, model: stored.model }
          : current.provider && current.model
            ? { provider: current.provider, model: current.model }
            : first
              ? { provider: first.provider, model: first.id }
              : undefined;
        setModelChoice(selection);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (!stream?.running) return;
    const box = streamBoxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [stream?.content, stream?.running]);

  const saved = state?.analyses?.[task];
  const content = stream && stream.task === task ? stream.content : saved?.content ?? '';
  const running = stream?.running === true && stream.task === task;
  const failed = stream && stream.task === task ? stream.error : '';

  const run = async (nextTask = task) => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const question = nextTask === 'custom' ? custom.trim() : undefined;
    if (nextTask === 'custom' && !question) return;
    setStream({ task: nextTask, content: '', running: true, error: '', model: modelChoice });
    try {
      for await (const event of api.analyzeStream({
        paperKey,
        task: nextTask,
        question,
        provider: modelChoice?.provider,
        model: modelChoice?.model,
      }, controller.signal)) {
        if (event.type === 'start') {
          setStream((previous) => previous && previous.task === nextTask
            ? { ...previous, model: { provider: event.provider, model: event.model } }
            : previous);
        } else if (event.type === 'delta') {
          setStream((previous) => previous && previous.task === nextTask
            ? { ...previous, content: previous.content + event.text }
            : previous);
        } else if (event.type === 'done') {
          setStream((previous) => previous && previous.task === nextTask
            ? { ...previous, running: false, content: event.content }
            : previous);
          onAnalysisSaved?.(nextTask, event.content, `${event.provider}/${event.model}`);
        } else if (event.type === 'error') {
          setStream((previous) => previous && previous.task === nextTask
            ? { ...previous, running: false, error: event.message }
            : previous);
        }
      }
    } catch (reason) {
      if (reason?.name !== 'AbortError') {
        setStream((previous) => previous && previous.task === nextTask
          ? { ...previous, running: false, error: errorMessage(reason) }
          : previous);
      }
    }
  };

  runRef.current = run;

  useEffect(() => {
    if (!runRequest?.task) return;
    setTask(runRequest.task);
    onTaskChange?.(runRequest.task);
    const timer = setTimeout(() => runRef.current?.(runRequest.task), 30);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runRequest?.nonce]);

  const selectTask = (nextTask) => {
    setTask(nextTask);
    onTaskChange?.(nextTask);
  };

  const taskButtons = [
    ['overview', t('analysis.overview'), QuoteIcon],
    ['innovation', t('analysis.innovation'), SparkIcon],
    ['experiments', t('analysis.experiments'), ScrollIcon],
    ['results', t('analysis.results'), CheckIcon],
    ['algorithm', t('analysis.algorithm'), FlowIcon],
  ];
  const moreTasks = [
    ['background', t('background.title'), InfoIcon],
    ['citations', t('citations.title'), LinkIcon],
    ['terms', t('terms.title'), FileIcon],
  ];

  return h(
    'div',
    { className: 'zr-analysis' },
    h(
      'div',
      { className: 'zr-analysis-scroll' },
      h(
        'div',
        { className: 'zr-analysis-toolbar' },
        h(ModelPicker, {
          catalog: models,
          selection: modelChoice,
          t,
          onChange: async (selection) => {
            setModelChoice(selection);
            try {
              await api.saveSettings(selection);
            } catch {
              // Selection still applies to this session's next call.
            }
          },
        }),
      ),
    h(
      'div',
      { className: 'zr-task-grid' },
      taskButtons.map(([value, label, Icon]) =>
        h(
          'button',
          {
            key: value,
            type: 'button',
            className: `zr-task-btn ${task === value ? 'active' : ''}`,
            onClick: () => selectTask(value),
          },
          h(Icon, { size: 14 }),
          h('span', null, label),
        ),
      ),
    ),
    h(
      'div',
      { style: { display: 'flex', gap: 4, marginTop: 5, flexWrap: 'wrap' } },
      moreTasks.map(([value, label]) =>
        h(
          'button',
          {
            key: value,
            type: 'button',
            className: `zr-filter-chip ${task === value ? 'active' : ''}`,
            onClick: () => selectTask(value),
          },
          label,
        ),
      ),
    ),
    h(
      'div',
      { className: 'zr-hint', style: { marginTop: 9 } },
      h(InfoIcon, { size: 13 }),
      h('span', null, t(task === 'algorithm' ? 'analysis.algorithmHint' : 'analysis.hint')),
    ),
    h(
      'div',
      { style: { display: 'flex', alignItems: 'center', gap: 5, margin: '10px 0 6px' } },
      h('div', { className: 'zr-section-title', style: { margin: 0 } }, t(taskTitleKey(task))),
      h('div', { style: { flex: 1 } }),
      running
        ? h('button', { type: 'button', className: 'zr-btn small', onClick: () => abortRef.current?.abort() }, h(StopIcon, { size: 12 }), t('analysis.stop'))
        : h(
            'button',
            {
              type: 'button',
              className: 'zr-btn primary small',
              disabled: task === 'custom' && custom.trim() === '',
              onClick: () => run(task),
            },
            h(SparkIcon, { size: 13 }),
            content ? t('analysis.regenerate') : t('analysis.run'),
          ),
    ),
    running
      ? h('div', { className: 'zr-faint zr-small', style: { marginBottom: 6 } }, `${t('analysis.running')}${stream?.model ? ` · ${stream.model.provider}/${stream.model.model}` : ''}`)
      : saved?.model
        ? h('div', { className: 'zr-faint zr-small', style: { marginBottom: 6 } }, `${saved.model} · ${formatDate(saved.updatedAt)}`)
        : null,
    failed ? h('div', { className: 'zr-error-box' }, h(AlertIcon, { size: 14 }), h('span', null, failed)) : null,
    h(
      'div',
      { className: 'zr-analysis-body' },
      content
        ? h(AnswerBody, { task, content, running, t })
        : running
          ? h(SkeletonLines, { count: 5 })
          : h('div', { className: 'zr-analysis-empty' }, t('analysis.empty')),
    ),
    content && !running
      ? h(
          'div',
          { style: { display: 'flex', justifyContent: 'flex-end', marginTop: 7 } },
          h(CopyButton, { text: content, t }),
        )
      : null,
      ),
    h(
      'div',
      { className: 'zr-ask' },
      h('div', { className: 'zr-section-title' }, t('analysis.custom')),
      h('div', { className: 'zr-ask-row' },
        h('textarea', {
          className: 'zr-textarea',
          value: custom,
          placeholder: t('analysis.placeholder'),
          onChange: (event) => setCustom(event.target.value),
          onKeyDown: (event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              selectTask('custom');
              run('custom');
            }
          },
        }),
        h('button', {
          type: 'button',
          className: 'zr-btn primary icon',
          disabled: custom.trim() === '' || running,
          title: t('analysis.run'),
          onClick: () => {
            selectTask('custom');
            run('custom');
          },
        }, h(SendIcon, { size: 14 })),
      ),
      h('div', { className: 'zr-faint zr-small', style: { marginTop: 3 } }, 'Ctrl/⌘ + Enter'),
    ),
  );
}

/** Task key -> heading key. */
function taskTitleKey(task) {
  switch (task) {
    case 'algorithm': return 'analysis.algorithmTitle';
    case 'background': return 'background.title';
    case 'citations': return 'citations.title';
    case 'terms': return 'terms.title';
    case 'custom': return 'analysis.custom';
    default: return 'analysis.title';
  }
}

/** Renders an answer; the algorithm task also draws its flowchart. */
function AnswerBody({ task, content, running, t }) {
  const graph = useMemo(
    () => (task === 'algorithm' && !running ? parseAlgorithmGraph(content) : undefined),
    [task, content, running],
  );
  const prose = graph ? stripGraphBlock(content) : content;
  return h(
    'div',
    { className: running ? 'streaming' : undefined },
    graph ? h(Flowchart, { graph, t }) : null,
    h(Markdown, { text: prose }),
    running ? h('span', { className: 'zr-stream-cursor' }) : null,
  );
}

function WorkCard({ work, t }) {
  const href = work.url || (work.doi ? `https://doi.org/${work.doi}` : undefined);
  return h(
    'a',
    { className: 'zr-work-card', href, target: '_blank', rel: 'noreferrer noopener' },
    h('div', { className: 'zr-work-title' }, work.title),
    h(
      'div',
      { className: 'zr-work-meta' },
      work.year ? h('span', null, work.year) : null,
      work.venue ? h('span', null, work.venue) : null,
      work.citedBy ? h('span', null, `${work.citedBy} cites`) : null,
    ),
    work.abstract
      ? h('div', { className: 'zr-work-abstract' }, work.abstract)
      : h('div', { className: 'zr-work-abstract zr-faint' }, t('citations.abstractUnavailable')),
  );
}

export function BackgroundPanel({ paperKey, detail, state, onRunBackground, t }) {
  const { data, loading, error, refresh } = useResearch('background', paperKey, () => api.background(paperKey));
  const saved = state?.analyses?.background;
  const authors = data?.authors?.length ? data.authors : (detail?.creators ?? []).map((creator) => ({ name: creator.name, institutions: [] }));

  if (loading && !data) {
    return h('div', null, h('div', { className: 'zr-faint zr-small', style: { marginBottom: 8 } }, t('background.loading')), h(SkeletonLines, { count: 8 }));
  }
  if (error && !data) {
    return h(
      'div',
      null,
      h('div', { className: 'zr-error-box' }, h(AlertIcon, { size: 14 }), h('span', null, error)),
      h('button', { type: 'button', className: 'zr-btn outline', onClick: refresh }, h(RefreshIcon, { size: 13 }), t('common.retry')),
    );
  }

  return h(
    'div',
    null,
    !data
      ? h('div', { className: 'zr-analysis-empty', style: { marginBottom: 10 } }, t('background.noData'))
      : null,
    data
      ? h(
          'div',
          null,
          h(
            'div',
            { className: 'zr-section' },
            h('div', { className: 'zr-section-title' }, t('background.authors')),
            authors.length > 0
              ? authors.map((author, index) =>
                  h(
                    'div',
                    { className: 'zr-author', key: `${author.name}-${index}` },
                    h('div', { className: 'zr-avatar' }, initials(author.name)),
                    h(
                      'div',
                      { style: { minWidth: 0 } },
                      h('div', { className: 'zr-author-name' }, author.name),
                      (author.institutions ?? []).length > 0
                        ? h('div', { className: 'zr-author-aff' }, author.institutions.map((institution) => institution.name).join(' · '))
                        : (author.affiliations ?? []).length > 0
                          ? h('div', { className: 'zr-author-aff' }, author.affiliations.join(' · '))
                          : null,
                    ),
                  ),
                )
              : h('div', { className: 'zr-faint zr-small' }, t('common.unknown')),
          ),
          data.topic
            ? h(
                'div',
                { className: 'zr-section' },
                h('div', { className: 'zr-section-title' }, t('background.field')),
                h('div', { style: { fontSize: 12, fontWeight: 550 } }, data.topic.name),
                h('div', { className: 'zr-faint zr-small', style: { marginTop: 2 } }, [data.topic.field, data.topic.subfield].filter(Boolean).join(' · ')),
                (data.keywords ?? []).length > 0
                  ? h(
                      'div',
                      { style: { display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 } },
                      data.keywords.slice(0, 8).map((keyword) => h('span', { key: keyword, className: 'zr-chip' }, keyword)),
                    )
                  : null,
              )
            : null,
          (data.related ?? []).length > 0
            ? h(
                'div',
                { className: 'zr-section' },
                h('div', { className: 'zr-section-title' }, t('background.related')),
                data.related.slice(0, 6).map((work) => h(WorkCard, { key: work.id ?? work.title, work, t })),
              )
            : null,
          (data.repos ?? []).length > 0
            ? h(
                'div',
                { className: 'zr-section' },
                h('div', { className: 'zr-section-title' }, t('background.repos')),
                data.repos.map((repo) =>
                  h(
                    'a',
                    { key: repo.url, className: 'zr-repo', href: repo.url, target: '_blank', rel: 'noreferrer noopener' },
                    h(GithubIcon, { size: 16, className: 'zr-repo-icon' }),
                    h(
                      'div',
                      { style: { minWidth: 0 } },
                      h('div', { className: 'zr-repo-name' }, repo.name),
                      repo.description ? h('div', { className: 'zr-repo-desc' }, repo.description) : null,
                      h('div', { className: 'zr-repo-meta' }, [repo.stars ? `★ ${repo.stars}` : undefined, repo.language, repo.source === 'paper' ? '论文中给出' : undefined].filter(Boolean).join(' · ')),
                    ),
                  ),
                ),
              )
            : null,
          (data.links ?? []).length > 0
            ? h(
                'div',
                { className: 'zr-section' },
                h('div', { className: 'zr-section-title' }, t('background.links')),
                data.links.map((link) =>
                  h(
                    'a',
                    { key: link.url, href: link.url, target: '_blank', rel: 'noreferrer noopener', className: 'zr-btn small', style: { marginRight: 4, marginBottom: 4 } },
                    h(LinkIcon, { size: 12 }),
                    link.label,
                  ),
                ),
              )
            : null,
          h('div', { className: 'zr-faint zr-small', style: { marginTop: 4 } }, `${t('background.source')} · ${data.fetchedAt ? formatDate(data.fetchedAt) : ''}`),
        )
      : null,
    h(
      'div',
      { className: 'zr-section', style: { marginTop: 12 } },
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 } },
        h('div', { className: 'zr-section-title', style: { margin: 0 } }, t('background.title')),
        h('div', { style: { flex: 1 } }),
        h('button', { type: 'button', className: 'zr-btn small', onClick: refresh, title: t('common.refresh') }, h(RefreshIcon, { size: 12 })),
        h(
          'button',
          { type: 'button', className: 'zr-btn primary small', onClick: () => onRunBackground?.() },
          h(SparkIcon, { size: 13 }),
          saved ? t('analysis.regenerate') : t('background.run'),
        ),
      ),
      saved?.content
        ? h(Markdown, { text: saved.content })
        : h('div', { className: 'zr-analysis-empty' }, t('background.noData')),
    ),
  );
}

export function CitationsPanel({ paperKey, state, onRunCitations, onSearchLibrary, t }) {
  const { data, loading, error, refresh } = useResearch('citations', paperKey, () => api.citations(paperKey));
  const saved = state?.analyses?.citations;
  if (loading && !data) {
    return h('div', null, h('div', { className: 'zr-faint zr-small', style: { marginBottom: 8 } }, t('citations.loading')), h(SkeletonLines, { count: 8 }));
  }
  if (error && !data) {
    return h(
      'div',
      null,
      h('div', { className: 'zr-error-box' }, h(AlertIcon, { size: 14 }), h('span', null, error)),
      h('button', { type: 'button', className: 'zr-btn outline', onClick: refresh }, h(RefreshIcon, { size: 13 }), t('common.retry')),
    );
  }

  return h(
    'div',
    null,
    h(
      'div',
      { style: { display: 'flex', alignItems: 'center', gap: 5, marginBottom: 7 } },
      h('span', { className: 'zr-chip brand' }, data?.source ?? 'OpenAlex'),
      h('span', { className: 'zr-faint zr-small' }, `${data?.references?.length ?? 0} refs`),
      h('div', { style: { flex: 1 } }),
      h('button', { type: 'button', className: 'zr-btn small', onClick: refresh, title: t('common.refresh') }, h(RefreshIcon, { size: 12 })),
    ),
    h('div', { className: 'zr-hint' }, h(InfoIcon, { size: 13 }), h('span', null, t('citations.hint'))),
    (data?.references ?? []).length > 0
      ? h(
          'div',
          { className: 'zr-section', style: { marginTop: 10 } },
          h('div', { className: 'zr-section-title' }, t('citations.references')),
          data.references.map((work) =>
            h(
              'div',
              { key: work.id ?? work.title, style: { position: 'relative' } },
              h(WorkCard, { work, t }),
              h(
                'button',
                {
                  type: 'button',
                  className: 'zr-btn small',
                  style: { position: 'absolute', right: 6, top: 6, background: 'var(--zr-layer-2)' },
                  title: t('citations.searchLibrary'),
                  onClick: () => onSearchLibrary?.(work.title),
                },
                h(SearchIcon, { size: 11 }),
              ),
            ),
          ),
        )
      : null,
    (data?.bibliography ?? []).length > 0
      ? h(
          'details',
          { className: 'zr-section', open: (data?.references ?? []).length === 0 },
          h('summary', { className: 'zr-section-title', style: { cursor: 'pointer' } }, `${t('citations.bibliography')} (${data.bibliography.length})`),
          h('div', { className: 'zr-bib', style: { marginTop: 6 } }, data.bibliography.map((entry, index) => h('div', { key: index }, entry))),
        )
      : null,
    (data?.related ?? []).length > 0
      ? h(
          'div',
          { className: 'zr-section' },
          h('div', { className: 'zr-section-title' }, t('citations.related')),
          data.related.slice(0, 5).map((work) => h(WorkCard, { key: work.id ?? work.title, work, t })),
        )
      : null,
    !data || ((data.references ?? []).length === 0 && (data.bibliography ?? []).length === 0)
      ? h('div', { className: 'zr-analysis-empty' }, t('citations.noData'))
      : null,
    h(
      'div',
      { className: 'zr-section', style: { marginTop: 12 } },
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 } },
        h('div', { className: 'zr-section-title', style: { margin: 0 } }, t('citations.title')),
        h('div', { style: { flex: 1 } }),
        h(
          'button',
          { type: 'button', className: 'zr-btn primary small', onClick: () => onRunCitations?.() },
          h(SparkIcon, { size: 13 }),
          saved ? t('analysis.regenerate') : t('citations.run'),
        ),
      ),
      saved?.content
        ? h(Markdown, { text: saved.content })
        : h('div', { className: 'zr-analysis-empty' }, t('citations.noData')),
    ),
  );
}

/**
 * Glossary of terms the user added from selected text.
 *
 * Entries are never auto-extracted from the full text: the reader picks a
 * passage and adds it, so every term is anchored to something they read.
 */
export function TermsPanel({
  paperKey,
  state,
  explain,
  onExplainAgain,
  onAddTerm,
  onUpdateTerm,
  onDeleteTerm,
  onJumpTerm,
  t,
}) {
  const entries = state?.glossary ?? [];
  const [editing, setEditing] = useState(undefined);
  const [editText, setEditText] = useState('');

  return h(
    'div',
    null,
    explain && (explain.running || explain.content || explain.error)
      ? h(
          'div',
          { className: 'zr-section', style: { padding: 9, border: '1px solid var(--zr-border)', borderRadius: 9, background: 'var(--zr-layer)' } },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 5 } },
            h('div', { className: 'zr-section-title', style: { margin: 0 } }, t('terms.selected')),
            h('div', { style: { flex: 1 } }),
            explain.quote && !explain.running
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'zr-btn small',
                    title: t('terms.addFromSelection'),
                    onClick: () => onAddTerm?.({
                      term: explain.quote.split(/[。.!?\n]/u)[0].slice(0, 60).trim(),
                      short: '',
                      quote: explain.quote,
                      definition: explain.content ?? '',
                      page: explain.page ?? 0,
                    }),
                  },
                  h(BookmarkIcon, { size: 12 }),
                  t('terms.addFromSelection'),
                )
              : null,
          ),
          h('div', { className: 'zr-note-quote', style: { marginBottom: 7 } }, explain.quote),
          explain.error
            ? h('div', { className: 'zr-error-box' }, h(AlertIcon, { size: 14 }), h('span', null, explain.error))
            : explain.content
              ? h(Markdown, { text: explain.content })
              : h(SkeletonLines, { count: 4 }),
          h(
            'div',
            { style: { display: 'flex', justifyContent: 'flex-end', gap: 4, marginTop: 6 } },
            h('button', { type: 'button', className: 'zr-btn small', onClick: () => onExplainAgain?.(explain.quote) }, h(RefreshIcon, { size: 12 }), t('analysis.regenerate')),
          ),
        )
      : null,
    h(
      'div',
      { className: 'zr-terms-toolbar' },
      h('div', { className: 'zr-section-title', style: { margin: 0 } }, `${t('terms.title')} (${entries.length})`),
    ),
    h('div', { className: 'zr-hint' }, h(InfoIcon, { size: 13 }), h('span', null, t('terms.selectionHint'))),
    entries.length === 0
      ? h(
          'div',
          { className: 'zr-empty', style: { minHeight: 150, marginTop: 9 } },
          h('div', { className: 'zr-empty-icon' }, h(BookmarkIcon, { size: 20 })),
          h('strong', null, t('terms.empty')),
          h('p', null, t('terms.selectionHint')),
        )
      : h(
          'div',
          { className: 'zr-section', style: { marginTop: 9 } },
          entries.map((entry) =>
            h(
              'div',
              { key: entry.id, className: 'zr-term-card' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'zr-term-main',
                  onClick: () => onJumpTerm?.(entry.quote || entry.term),
                  title: t('notes.jump'),
                },
                h('span', { className: 'zr-term-abbr' }, entry.short || entry.term.slice(0, 2).toUpperCase()),
                h(
                  'span',
                  { style: { minWidth: 0, flex: 1 } },
                  h('span', { className: 'zr-term-name' }, entry.term),
                  entry.definition && editing !== entry.id
                    ? h('span', { className: 'zr-term-def', style: { display: 'block' } }, entry.definition)
                    : null,
                ),
              ),
              editing === entry.id
                ? h(
                    'div',
                    { style: { padding: '0 9px 8px' } },
                    h('textarea', {
                      className: 'zr-textarea',
                      autoFocus: true,
                      value: editText,
                      placeholder: t('terms.definition'),
                      onChange: (event) => setEditText(event.target.value),
                    }),
                    h(
                      'div',
                      { className: 'zr-note-editor-row' },
                      h('button', { type: 'button', className: 'zr-btn small', onClick: () => setEditing(undefined) }, t('common.cancel')),
                      h('button', {
                        type: 'button',
                        className: 'zr-btn primary small',
                        onClick: async () => {
                          await onUpdateTerm?.(entry.id, { definition: editText });
                          setEditing(undefined);
                        },
                      }, t('common.save')),
                    ),
                  )
                : null,
              h(
                'div',
                { className: 'zr-note-meta', style: { padding: '0 9px 7px' } },
                h('span', { className: 'zr-chip' }, t('notes.page', { page: (entry.page ?? 0) + 1 })),
                entry.source === 'ai' ? h('span', { className: 'zr-chip brand' }, 'AI') : null,
                h(
                  'span',
                  { className: 'zr-note-actions' },
                  h('button', {
                    type: 'button',
                    className: 'zr-btn icon small',
                    title: t('common.edit'),
                    onClick: () => {
                      setEditing(entry.id);
                      setEditText(entry.definition ?? '');
                    },
                  }, h(EditIcon, { size: 12 })),
                  h('button', {
                    type: 'button',
                    className: 'zr-btn icon small danger',
                    title: t('common.delete'),
                    onClick: () => onDeleteTerm?.(entry.id),
                  }, h(TrashIcon, { size: 12 })),
                ),
              ),
            ),
          ),
        ),
  );
}

/**
 * Archive browser.
 *
 * Every regenerated analysis keeps the version it replaced, so this panel is
 * where lost text can be found again. Entries can be previewed, restored,
 * copied, deleted, or cleared in bulk.
 */
export function ArchivePanel({ state, onArchiveNow, onRestore, onDelete, onClear, t }) {
  const entries = state?.archive ?? [];
  const [expanded, setExpanded] = useState(undefined);
  const [filter, setFilter] = useState('all');

  const visible = useMemo(() => {
    if (filter === 'all') return entries;
    if (filter === 'auto') return entries.filter((entry) => entry.automatic);
    if (filter === 'manual') return entries.filter((entry) => !entry.automatic);
    return entries.filter((entry) => entry.kind === filter);
  }, [entries, filter]);

  const kindLabel = (entry) => {
    if (entry.kind === 'analysis') {
      const key = TASK_LABELS[entry.task];
      return key ? t(key) : entry.task ?? t('archive.kindAnalysis');
    }
    if (entry.kind === 'notes') return t('archive.kindNotes');
    if (entry.kind === 'glossary') return t('archive.kindGlossary');
    return t('archive.kindWorkspace');
  };

  return h(
    'div',
    null,
    h(
      'div',
      { className: 'zr-archive-toolbar' },
      h(
        'button',
        { type: 'button', className: 'zr-btn primary small', onClick: () => onArchiveNow?.('workspace') },
        h(ArchiveIcon, { size: 13 }),
        t('archive.saveNow'),
      ),
      h('div', { style: { flex: 1 } }),
      entries.length > 0
        ? h('button', {
            type: 'button',
            className: 'zr-btn small',
            title: t('archive.clearAutoHint'),
            onClick: () => onClear?.(true),
          }, t('archive.clearAuto'))
        : null,
    ),
    h('div', { className: 'zr-hint' }, h(InfoIcon, { size: 13 }), h('span', null, t('archive.hint'))),
    entries.length === 0
      ? h(
          'div',
          { className: 'zr-empty', style: { minHeight: 150, marginTop: 9 } },
          h('div', { className: 'zr-empty-icon' }, h(ArchiveIcon, { size: 20 })),
          h('strong', null, t('archive.empty')),
          h('p', null, t('archive.emptyHint')),
        )
      : h(
          'div',
          null,
          h(
            'div',
            { className: 'zr-notes-toolbar', style: { marginTop: 9 } },
            [['all', t('common.all')], ['auto', t('archive.filterAuto')], ['manual', t('archive.filterManual')], ['workspace', t('archive.kindWorkspace')]]
              .map(([value, label]) =>
                h(
                  'button',
                  {
                    key: value,
                    type: 'button',
                    className: `zr-filter-chip ${filter === value ? 'active' : ''}`,
                    onClick: () => setFilter(value),
                  },
                  label,
                ),
              ),
            h('div', { style: { flex: 1 } }),
            h('span', { className: 'zr-faint zr-small' }, visible.length),
          ),
          visible.map((entry) => {
            const open = expanded === entry.id;
            return h(
              'div',
              { key: entry.id, className: 'zr-archive-card' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'zr-archive-main',
                  onClick: () => setExpanded(open ? undefined : entry.id),
                },
                h(
                  'div',
                  { className: 'zr-archive-title' },
                  h('span', { className: 'zr-archive-kind' }, kindLabel(entry)),
                  entry.automatic
                    ? h('span', { className: 'zr-chip' }, t('archive.auto'))
                    : h('span', { className: 'zr-chip brand' }, t('archive.manual')),
                ),
                h('div', { className: 'zr-archive-meta' }, formatDate(entry.createdAt) ?? entry.createdAt),
                open ? null : h('div', { className: 'zr-archive-preview' }, plainMarkdown(entry.content, 120)),
              ),
              open
                ? h(
                    'div',
                    { className: 'zr-archive-body' },
                    h(Markdown, { text: entry.content }),
                    h(
                      'div',
                      { className: 'zr-archive-actions' },
                      h(CopyButton, { text: entry.content, t }),
                      h('button', {
                        type: 'button',
                        className: 'zr-btn primary small',
                        onClick: () => onRestore?.(entry.id),
                      }, h(RefreshIcon, { size: 12 }), t('archive.restore')),
                      h('button', {
                        type: 'button',
                        className: 'zr-btn small danger',
                        onClick: () => onDelete?.(entry.id),
                      }, h(TrashIcon, { size: 12 }), t('common.delete')),
                    ),
                  )
                : null,
            );
          }),
        ),
  );
}

/** Analysis task key -> locale key, for archive labels. */
const TASK_LABELS = {
  overview: 'analysis.overview',
  innovation: 'analysis.innovation',
  experiments: 'analysis.experiments',
  results: 'analysis.results',
  algorithm: 'analysis.algorithm',
  background: 'background.title',
  citations: 'citations.title',
  terms: 'terms.title',
  custom: 'analysis.custom',
};

export function NotesPanel({
  paperKey,
  state,
  annotations,
  currentPage,
  onAddNote,
  onUpdate,
  onDelete,
  onJump,
  t,
}) {
  const [filter, setFilter] = useState('all');
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(undefined);
  const [editText, setEditText] = useState('');

  const all = useMemo(() => {
    const local = (state?.annotations ?? []).map((annotation) => ({ ...annotation, source: 'local' }));
    const zotero = (annotations ?? []).filter((annotation) => annotation.source === 'zotero');
    return [...local, ...zotero].sort((left, right) => left.page - right.page || String(left.createdAt ?? '').localeCompare(String(right.createdAt ?? '')));
  }, [state?.annotations, annotations]);

  const visible = all.filter((annotation) => {
    if (filter === 'zotero') return annotation.source === 'zotero';
    if (filter === 'local') return annotation.source !== 'zotero';
    if (filter === 'highlight') return annotation.type !== 'note';
    if (filter === 'note') return annotation.type === 'note' || Boolean(annotation.note || annotation.comment);
    return true;
  });

  const saveGeneralNote = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    await onAddNote?.({
      type: 'note',
      page: Math.max(0, currentPage ?? 0),
      rects: [],
      quote: '',
      note: text,
    });
  };

  return h(
    'div',
    null,
    h(
      'div',
      { className: 'zr-notes-toolbar' },
      ['all', 'highlight', 'note', 'zotero'].map((value) =>
        h(
          'button',
          {
            key: value,
            type: 'button',
            className: `zr-filter-chip ${filter === value ? 'active' : ''}`,
            onClick: () => setFilter(value),
          },
          value === 'all' ? t('notes.all') : value === 'highlight' ? t('notes.highlights') : value === 'note' ? t('notes.noteOnly') : 'Zotero',
        ),
      ),
      h('div', { style: { flex: 1 } }),
      h('span', { className: 'zr-faint zr-small' }, all.length),
    ),
    h('div', { className: 'zr-hint', style: { marginBottom: 9 } }, h(InfoIcon, { size: 13 }), h('span', null, t('notes.hint'))),
    h(
      'div',
      { className: 'zr-note-new' },
      h('textarea', {
        className: 'zr-textarea',
        value: draft,
        placeholder: t('notes.newPlaceholder'),
        onChange: (event) => setDraft(event.target.value),
        onKeyDown: (event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            saveGeneralNote();
          }
        },
      }),
      h(
        'div',
        { className: 'zr-note-new-row' },
        h('span', { className: 'zr-faint zr-small' }, t('notes.page', { page: (currentPage ?? 0) + 1 })),
        h('button', { type: 'button', className: 'zr-btn primary small', disabled: draft.trim() === '', onClick: saveGeneralNote }, h(NoteIcon, { size: 12 }), t('notes.addNote')),
      ),
    ),
    visible.length === 0
      ? h(
          'div',
          { className: 'zr-empty', style: { minHeight: 150 } },
          h('div', { className: 'zr-empty-icon' }, h(NoteIcon, { size: 20 })),
          h('strong', null, t('notes.empty')),
          h('p', null, t('paper.selectHint')),
        )
      : visible.map((annotation) => {
          const isEditing = editing === annotation.id;
          const quote = annotation.quote;
          const note = annotation.note || annotation.comment;
          return h(
            'div',
            { key: `${annotation.source}-${annotation.id}`, className: `zr-note-card ${annotation.source === 'zotero' ? 'zotero' : ''}` },
            quote ? h('div', { className: 'zr-note-quote', style: { borderLeftColor: annotation.color } }, quote) : null,
            isEditing
              ? h('textarea', {
                  className: 'zr-textarea',
                  autoFocus: true,
                  value: editText,
                  onChange: (event) => setEditText(event.target.value),
                  style: { marginTop: 6 },
                })
              : note
                ? h('div', { className: 'zr-note-text' }, note)
                : null,
            h(
              'div',
              { className: 'zr-note-meta' },
              h('span', { className: 'zr-chip' }, annotation.source === 'zotero' ? 'Zotero' : t('notes.local')),
              h('span', { className: 'zr-chip' }, annotation.type === 'note' ? t('common.note') : t('common.highlight')),
              h('span', null, t('notes.page', { page: annotation.page + 1 })),
              h(
                'span',
                { className: 'zr-note-actions' },
                h('button', {
                  type: 'button',
                  className: 'zr-btn icon small',
                  title: t('notes.jump'),
                  onClick: () => onJump?.(annotation),
                }, h(ExternalIcon, { size: 12 })),
                annotation.source === 'zotero'
                  ? null
                  : isEditing
                    ? h('button', {
                        type: 'button',
                        className: 'zr-btn small',
                        onClick: async () => {
                          await onUpdate?.(annotation.id, { note: editText });
                          setEditing(undefined);
                        },
                      }, t('common.save'))
                    : h('button', {
                        type: 'button',
                        className: 'zr-btn icon small',
                        title: t('common.edit'),
                        onClick: () => {
                          setEditing(annotation.id);
                          setEditText(note ?? '');
                        },
                      }, h(EditIcon, { size: 12 })),
                annotation.source === 'zotero'
                  ? null
                  : h('button', {
                      type: 'button',
                      className: 'zr-btn icon small danger',
                      title: t('common.delete'),
                      onClick: async () => {
                        if (!window.confirm(t('notes.deleteConfirm'))) return;
                        await onDelete?.(annotation.id);
                      },
                    }, h(TrashIcon, { size: 12 })),
              ),
            ),
          );
        }),
    h(
      'div',
      { style: { display: 'flex', justifyContent: 'flex-end', marginTop: 12 } },
      h(
        'a',
        { className: 'zr-btn outline small', href: api.exportUrl(paperKey), download: 'paper-notes.md' },
        h(DownloadIcon, { size: 13 }),
        t('notes.export'),
      ),
    ),
  );
}
