import {
  createElement as h,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api, errorMessage } from './api.js';
import {
  AlertIcon,
  ArchiveIcon,
  ArrowLeftIcon,
  BookIcon,
  ChevronDownIcon,
  DownloadIcon,
  ExternalIcon,
  FileIcon,
  HighlighterIcon,
  LinkIcon,
  NoteIcon,
  QuoteIcon,
  RefreshIcon,
  ScrollIcon,
  SparkIcon,
} from './icons.jsx';
import { LibraryView } from './library.jsx';
import {
  AnalysisPanel,
  ArchivePanel,
  BackgroundPanel,
  CitationsPanel,
  NotesPanel,
  TermsPanel,
} from './panels.jsx';
import { PdfViewer } from './pdf.jsx';
import { articleHref, formatAuthors, formatDate, humanBytes } from './util.js';
import { Markdown } from './markdown.jsx';

const TABS = [
  ['read', 'tabs.read', BookIcon],
  ['analysis', 'tabs.analysis', SparkIcon],
  ['background', 'tabs.background', QuoteIcon],
  ['citations', 'tabs.citations', LinkIcon],
  ['terms', 'tabs.terms', FileIcon],
  ['notes', 'tabs.notes', NoteIcon],
  ['archive', 'tabs.archive', ArchiveIcon],
];

function Toast({ message }) {
  if (!message) return null;
  return h(
    'div',
    {
      style: {
        position: 'absolute',
        left: '50%',
        bottom: 18,
        transform: 'translateX(-50%)',
        zIndex: 50,
        maxWidth: '80%',
        padding: '7px 12px',
        borderRadius: 8,
        background: 'var(--zr-text)',
        color: 'var(--zr-bg)',
        boxShadow: 'var(--zr-shadow)',
        fontSize: 11.5,
        textAlign: 'center',
      },
    },
    message,
  );
}

function PaperLoading({ t }) {
  return h(
    'div',
    { className: 'zr-empty', style: { minHeight: 300 } },
    h(SparkIcon, { size: 22, className: 'zr-spin' }),
    h('strong', null, t('paper.reading')),
  );
}

function NoPdf({ detail, t }) {
  return h(
    'div',
    { style: { padding: 20, overflow: 'auto', height: '100%' } },
    h(
      'div',
      { className: 'zr-empty', style: { minHeight: 120, padding: 12 } },
      h('div', { className: 'zr-empty-icon' }, h(FileIcon, { size: 20 })),
      h('strong', null, t('paper.noPdf')),
      h('p', null, t('paper.abstract')),
    ),
    detail?.item?.abstractNote
      ? h(
          'div',
          { style: { maxWidth: 720, margin: '0 auto', padding: 16, background: 'var(--zr-layer-2)', borderRadius: 10, border: '1px solid var(--zr-border)' } },
          h('div', { className: 'zr-section-title' }, t('paper.abstract')),
          h('div', { style: { fontSize: 12.5, lineHeight: 1.75 } }, detail.item.abstractNote),
        )
      : null,
  );
}

export function ReaderView({ t }) {
  const [status, setStatus] = useState(undefined);
  const [library, setLibrary] = useState(undefined);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState('');
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState(undefined);
  const [paperState, setPaperState] = useState(undefined);
  const [fulltext, setFulltext] = useState('');
  const [paperLoading, setPaperLoading] = useState(false);
  const [paperError, setPaperError] = useState('');
  const [tab, setTab] = useState('read');
  const [analysisTask, setAnalysisTask] = useState('overview');
  const [runRequest, setRunRequest] = useState(undefined);
  const [jumpRequest, setJumpRequest] = useState(undefined);
  const [currentPage, setCurrentPage] = useState(0);
  const [explain, setExplain] = useState(undefined);
  const [translate, setTranslate] = useState(undefined);
  const [headerOpen, setHeaderOpen] = useState(false);
  const [insightWidth, setInsightWidth] = useState(undefined);
  const [toast, setToast] = useState('');
  const paperAbortRef = useRef(undefined);
  const explainAbortRef = useRef(undefined);
  const translateAbortRef = useRef(undefined);
  const bodyRef = useRef(undefined);
  const resizeRef = useRef(undefined);

  /**
   * Drag the divider between the document and the insight panel.
   *
   * The width is clamped so neither side can be dragged away entirely, and it
   * is remembered per session in component state (double-click resets it).
   */
  const startResize = useCallback((event) => {
    event.preventDefault();
    const body = bodyRef.current;
    if (!body) return;
    const rect = body.getBoundingClientRect();
    const move = (moveEvent) => {
      const next = rect.right - moveEvent.clientX;
      // Keep at least 280px of document and 240px of panel.
      const max = Math.max(240, rect.width - 280);
      setInsightWidth(Math.min(Math.max(next, 240), max));
    };
    const stop = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', stop);
      resizeRef.current = undefined;
    };
    resizeRef.current = stop;
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', stop);
  }, []);
  const pageSaveTimer = useRef(undefined);
  const toastTimer = useRef(undefined);
  const lastPaperKeyRef = useRef('');

  const showToast = useCallback((message) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const value = await api.status();
      setStatus(value);
    } catch (reason) {
      setStatus({ ok: false, error: errorMessage(reason) });
    }
  }, []);

  const loadLibrary = useCallback(async (refresh = false) => {
    setLibraryLoading(true);
    setLibraryError('');
    try {
      const value = await api.library(refresh);
      setLibrary(value);
    } catch (reason) {
      setLibraryError(errorMessage(reason));
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
    loadLibrary();
  }, [loadStatus, loadLibrary]);

  useEffect(() => () => {
    paperAbortRef.current?.abort();
    explainAbortRef.current?.abort();
    translateAbortRef.current?.abort();
    resizeRef.current?.();
    if (pageSaveTimer.current) clearTimeout(pageSaveTimer.current);
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const openPaper = useCallback(async (key) => {
    if (!key) return;
    lastPaperKeyRef.current = key;
    paperAbortRef.current?.abort();
    explainAbortRef.current?.abort();
    const controller = new AbortController();
    paperAbortRef.current = controller;
    setPaperLoading(true);
    setPaperError('');
    setDetail(undefined);
    setPaperState(undefined);
    setFulltext('');
    setTab('read');
    setAnalysisTask('overview');
    setExplain(undefined);
    setTranslate(undefined);
    setJumpRequest(undefined);
    try {
      const [loadedDetail, loadedState] = await Promise.all([api.item(key), api.state(key)]);
      if (controller.signal.aborted) return;
      setDetail(loadedDetail);
      setPaperState(loadedState);
      setCurrentPage(loadedState?.lastPage ?? 0);
      setPaperLoading(false);
      const attachment = loadedDetail.attachments?.find((entry) => entry.available) ?? loadedDetail.attachments?.[0];
      if (attachment) {
        api.fulltext(attachment.key)
          .then((result) => {
            if (!controller.signal.aborted) setFulltext(result.content ?? '');
          })
          .catch(() => {});
      }
    } catch (reason) {
      if (controller.signal.aborted) return;
      setPaperError(errorMessage(reason));
      setPaperLoading(false);
    }
  }, []);

  const backToLibrary = () => {
    paperAbortRef.current?.abort();
    explainAbortRef.current?.abort();
    setDetail(undefined);
    setPaperState(undefined);
    setFulltext('');
    setPaperError('');
    setExplain(undefined);
    setTranslate(undefined);
  };

  const savePage = useCallback((page) => {
    setCurrentPage(page);
    if (!detail?.item?.key) return;
    if (pageSaveTimer.current) clearTimeout(pageSaveTimer.current);
    pageSaveTimer.current = setTimeout(() => {
      api.saveState(detail.item.key, { lastPage: page }).catch(() => {});
    }, 700);
  }, [detail?.item?.key]);

  const addAnnotation = async (annotation) => {
    if (!detail?.item?.key) return;
    try {
      const result = await api.addAnnotation(detail.item.key, annotation);
      setPaperState(result.state);
      showToast(t('notes.saved'));
    } catch (reason) {
      showToast(errorMessage(reason));
    }
  };

  const updateAnnotation = async (id, patch) => {
    if (!detail?.item?.key) return;
    try {
      const result = await api.updateAnnotation(detail.item.key, id, patch);
      setPaperState(result.state);
      showToast(t('notes.saved'));
    } catch (reason) {
      showToast(errorMessage(reason));
    }
  };

  const deleteAnnotation = async (id) => {
    if (!detail?.item?.key) return;
    try {
      const result = await api.deleteAnnotation(detail.item.key, id);
      setPaperState(result.state);
    } catch (reason) {
      showToast(errorMessage(reason));
    }
  };

  /** Add a glossary entry from a PDF selection: the passage is the term, and
      the definition starts empty so the reader owns the wording. */
  const addTermFromSelection = async ({ quote, page, definition }) => {
    if (!detail?.item?.key) return;
    const text = String(quote ?? '').trim();
    if (!text) {
      showToast(t('notes.noSelection'));
      return;
    }
    const term = text.split(/[。.!?\n]/u)[0].trim().slice(0, 80) || text.slice(0, 80);
    try {
      const result = await api.addTerm(detail.item.key, {
        term,
        short: '',
        quote: text,
        definition: definition ?? '',
        page: page ?? currentPage ?? 0,
      });
      setPaperState(result.state);
      showToast(t('terms.added'));
    } catch (reason) {
      showToast(errorMessage(reason));
    }
  };

  const updateTerm = async (id, entry) => {
    if (!detail?.item?.key) return;
    try {
      const result = await api.updateTerm(detail.item.key, id, entry);
      setPaperState(result.state);
      showToast(t('notes.saved'));
    } catch (reason) {
      showToast(errorMessage(reason));
    }
  };

  const deleteTerm = async (id) => {
    if (!detail?.item?.key) return;
    try {
      const result = await api.deleteTerm(detail.item.key, id);
      setPaperState(result.state);
    } catch (reason) {
      showToast(errorMessage(reason));
    }
  };

  /** Snapshot the reading state so a regeneration can never lose it. */
  const archiveNow = async (kind = 'workspace', title) => {
    if (!detail?.item?.key) return;
    try {
      const result = await api.saveArchive(detail.item.key, kind, title);
      setPaperState(result.state);
      showToast(t('archive.saved'));
    } catch (reason) {
      showToast(errorMessage(reason));
    }
  };

  const restoreArchive = async (id) => {
    if (!detail?.item?.key) return;
    try {
      const result = await api.restoreArchive(detail.item.key, id);
      setPaperState(result.state);
      showToast(t('archive.restored'));
    } catch (reason) {
      showToast(errorMessage(reason));
    }
  };

  const deleteArchive = async (id) => {
    if (!detail?.item?.key) return;
    try {
      const result = await api.deleteArchive(detail.item.key, id);
      setPaperState(result.state);
    } catch (reason) {
      showToast(errorMessage(reason));
    }
  };

  const clearArchive = async (automaticOnly) => {
    if (!detail?.item?.key) return;
    try {
      const result = await api.clearArchive(detail.item.key, automaticOnly);
      setPaperState(result.state);
    } catch (reason) {
      showToast(errorMessage(reason));
    }
  };

  const saveAnalysis = (task, content, model) => {
    setPaperState((previous) => previous
      ? {
          ...previous,
          analyses: {
            ...previous.analyses,
            [task]: { content, model, updatedAt: new Date().toISOString() },
          },
        }
      : previous);
    // The host archived the version this one replaced; pull the authoritative
    // state so the archive tab reflects it without a manual reload.
    if (detail?.item?.key) {
      api.state(detail.item.key)
        .then((fresh) => setPaperState(fresh))
        .catch(() => {});
    }
  };

  const startTask = (task) => {
    setAnalysisTask(task);
    setRunRequest({ task, nonce: Date.now() });
    setTab('analysis');
  };

  const explainQuote = async (quote) => {
    if (!detail?.item?.key) return;
    explainAbortRef.current?.abort();
    const controller = new AbortController();
    explainAbortRef.current = controller;
    setTab('terms');
    setExplain({ quote, content: '', running: true, error: '' });
    try {
      for await (const event of api.analyzeStream({
        paperKey: detail.item.key,
        task: 'explain',
        quote,
      }, controller.signal)) {
        if (event.type === 'delta') {
          setExplain((previous) => previous ? { ...previous, content: previous.content + event.text } : previous);
        } else if (event.type === 'done') {
          setExplain((previous) => previous ? { ...previous, running: false, content: event.content } : previous);
        } else if (event.type === 'error') {
          setExplain((previous) => previous ? { ...previous, running: false, error: event.message } : previous);
        }
      }
    } catch (reason) {
      if (reason?.name !== 'AbortError') {
        setExplain((previous) => previous ? { ...previous, running: false, error: errorMessage(reason) } : previous);
      }
    }
  };

  /** Translate a selection in place, without leaving the reading tab. */
  const translateQuote = async ({ quote, page, anchorX, anchorY }) => {
    if (!detail?.item?.key || !quote) return;
    translateAbortRef.current?.abort();
    const controller = new AbortController();
    translateAbortRef.current = controller;
    setTranslate({ quote, page, anchorX, anchorY, content: '', running: true, error: '' });
    try {
      for await (const event of api.analyzeStream({
        paperKey: detail.item.key,
        task: 'translate',
        quote,
      }, controller.signal)) {
        if (event.type === 'delta') {
          setTranslate((previous) => previous ? { ...previous, content: previous.content + event.text } : previous);
        } else if (event.type === 'done') {
          setTranslate((previous) => previous ? { ...previous, running: false, content: event.content } : previous);
        } else if (event.type === 'error') {
          setTranslate((previous) => previous ? { ...previous, running: false, error: event.message } : previous);
        }
      }
    } catch (reason) {
      if (reason?.name !== 'AbortError') {
        setTranslate((previous) => previous ? { ...previous, running: false, error: errorMessage(reason) } : previous);
      }
    }
  };

  const jumpTo = (annotation) => {
    setTab('read');
    setJumpRequest({ page: annotation.page ?? 0, quote: annotation.quote, nonce: Date.now() });
  };

  const annotations = useMemo(
    () => [...(paperState?.annotations ?? []), ...(detail?.annotations ?? [])],
    [paperState?.annotations, detail?.annotations],
  );

  const noteCount = annotations.length;

  const attachment = detail?.attachments?.find((entry) => entry.available) ?? detail?.attachments?.[0];
  const insightStyle = insightWidth ? { width: `${insightWidth}px` } : undefined;
  const title = detail?.item?.title ?? '';
  const authors = formatAuthors(detail?.creators, 5);
  const href = articleHref(detail?.item?.DOI, detail?.item?.url);

  /**
   * One header row, whatever the state.
   *
   * With a paper open the back control, the paper title, the paper actions and
   * the Zotero indicator share a single row: the title used to be rendered
   * twice (once here, once in the paper header) and the connection status took
   * a whole row of its own.
   */
  const header = h(
    'div',
    { className: `zr-head ${detail ? 'compact' : ''}` },
    detail
      ? h('button', {
          type: 'button',
          className: 'zr-btn icon',
          title: t('paper.back'),
          onClick: backToLibrary,
        }, h(ArrowLeftIcon, { size: 16 }))
      : h('div', { className: 'zr-logo' }, h(BookIcon, { size: 16 })),
    detail
      ? h('h1', { className: 'zr-paper-title', title }, title)
      : h(
          'div',
          { className: 'zr-head-title' },
          h('strong', null, t('library.title')),
          h('span', { className: 'zr-head-sub' }, t('library.subtitle')),
        ),
    h('div', { className: 'zr-head-spacer' }),
    h(
      'span',
      {
        className: `zr-status ${detail ? 'icon-only' : ''}`,
        title: status?.ok
          ? [status.version ? t('status.version', { version: status.version }) : '', status.totalItems ? t('status.itemCount', { count: status.totalItems }) : ''].filter(Boolean).join(' · ')
          : status?.error ?? t('status.localApiHint'),
      },
      h('span', { className: `zr-dot ${status?.ok ? '' : 'off'}` }),
      detail ? null : (status === undefined ? t('status.checking') : status.ok ? t('status.connected') : t('status.disconnected')),
    ),
    detail
      ? h(
          'div',
          { className: 'zr-head-actions' },
          href
            ? h('a', {
                className: 'zr-btn icon small',
                href,
                target: '_blank',
                rel: 'noreferrer noopener',
                title: t('citations.open'),
              }, h(ExternalIcon, { size: 13 }))
            : null,
          h('a', {
            className: 'zr-btn icon small',
            href: detail.zoteroUrl,
            title: t('paper.openInZotero'),
          }, h(BookIcon, { size: 13 })),
          h('a', {
            className: 'zr-btn icon small',
            href: api.exportUrl(detail.item.key),
            download: 'paper-notes.md',
            title: t('paper.exportNotes'),
          }, h(DownloadIcon, { size: 13 })),
          h('button', {
            type: 'button',
            className: 'zr-btn icon small',
            title: t('paper.archiveNow'),
            onClick: () => archiveNow('workspace'),
          }, h(ArchiveIcon, { size: 13 })),
          h('button', {
            type: 'button',
            className: 'zr-btn icon small',
            title: headerOpen ? t('paper.hideDetails') : t('paper.showDetails'),
            'aria-expanded': headerOpen,
            onClick: () => setHeaderOpen((value) => !value),
          }, h(ChevronDownIcon, { size: 14, className: headerOpen ? '' : 'zr-flip' })),
        )
      : h('button', {
          type: 'button',
          className: 'zr-btn icon',
          title: t('common.refresh'),
          disabled: libraryLoading,
          onClick: () => {
            loadStatus();
            loadLibrary(true);
          },
        }, h(RefreshIcon, { size: 15, className: libraryLoading ? 'zr-spin' : undefined })),
  );

  return h(
    'div',
    { className: 'zr-root' },
    header,
    paperLoading
      ? h(PaperLoading, { t })
      : paperError
        ? h(
            'div',
            { className: 'zr-empty', style: { minHeight: 300 } },
            h('div', { className: 'zr-empty-icon' }, h(AlertIcon, { size: 22 })),
            h('strong', null, t('common.error')),
            h('p', null, paperError),
            h('button', { type: 'button', className: 'zr-btn outline', onClick: () => openPaper(lastPaperKeyRef.current) }, t('common.retry')),
          )
        : detail
          ? h(
              'div',
              { className: 'zr-paper' },
              // The title and its actions live in the shared header row, so
              // this block only carries the optional detail (and disappears
              // entirely while collapsed).
              headerOpen
                ? h(
                    'div',
                    { className: 'zr-paper-head' },
                    h(
                      'div',
                      { className: 'zr-paper-meta' },
                      authors ? h('span', null, authors) : null,
                      detail.item?.year ? h('span', null, detail.item.year) : null,
                      detail.item?.itemType ? h('span', null, detail.item.itemType) : null,
                      detail.item?.DOI
                        ? h('a', { href: `https://doi.org/${detail.item.DOI}`, target: '_blank', rel: 'noreferrer noopener' }, detail.item.DOI)
                        : null,
                      detail.item?.publicationTitle ? h('span', null, detail.item.publicationTitle) : null,
                      attachment
                        ? h('span', null, `${attachment.filename}${attachment.size ? ` · ${humanBytes(attachment.size)}` : ''}`)
                        : null,
                    ),
                    (detail.tags ?? []).length > 0
                      ? h(
                          'div',
                          { className: 'zr-paper-tags' },
                          detail.tags.slice(0, 8).map((tag) => h('span', { key: tag, className: 'zr-chip' }, tag)),
                        )
                      : null,
                  )
                : null,
              h(
                'div',
                { className: 'zr-tabs' },
                TABS.map(([value, key, Icon]) =>
                  h(
                    'button',
                    {
                      key: value,
                      type: 'button',
                      className: `zr-tab ${tab === value ? 'active' : ''}`,
                      onClick: () => setTab(value),
                    },
                    h(Icon, { size: 13 }),
                    t(key),
                    value === 'notes' && noteCount > 0 ? h('span', { className: 'zr-tab-badge' }, noteCount) : null,
                  ),
                ),
              ),
              h(
                'div',
                { className: `zr-paper-body ${tab !== 'read' ? 'show-insight' : ''}`, ref: bodyRef },
                h(
                  'div',
                  { className: 'zr-doc-pane' },
                  attachment
                    ? h(PdfViewer, {
                        key: attachment.key,
                        pdfKey: attachment.key,
                        annotations,
                        initialPage: paperState?.lastPage ?? 0,
                        jumpRequest,
                        onPageChange: savePage,
                        onAddAnnotation: addAnnotation,
                        onExplain: explainQuote,
                        onAddTerm: addTermFromSelection,
                        onTranslate: translateQuote,
                        onCloseTranslate: () => setTranslate(undefined),
                        translate,
                        onUpdateAnnotation: updateAnnotation,
                        onDeleteAnnotation: deleteAnnotation,
                        t,
                      })
                    : h(NoPdf, { detail, t }),
                ),
                tab !== 'read'
                  ? h(
                      'div',
                      { className: 'zr-insight', style: insightStyle },
                      h(
                        'div',
                        {
                          className: 'zr-split-handle',
                          role: 'separator',
                          'aria-orientation': 'vertical',
                          'aria-label': t('paper.resizePanel'),
                          title: t('paper.resizePanel'),
                          onMouseDown: startResize,
                          onDoubleClick: () => setInsightWidth(undefined),
                        },
                      ),
                      h(
                        'div',
                        { className: 'zr-insight-head' },
                        h('div', { className: 'zr-insight-title' }, t(TABS.find(([value]) => value === tab)?.[1] ?? 'tabs.analysis')),
                        h(
                          'div',
                          { className: 'zr-insight-actions' },
                          h('button', {
                            type: 'button',
                            className: 'zr-btn icon small',
                            title: t('common.close'),
                            onClick: () => setTab('read'),
                          }, h('span', { style: { fontSize: 15, lineHeight: 1 } }, '×')),
                        ),
                      ),
                      h(
                        'div',
                        { className: `zr-insight-body ${tab === 'analysis' ? 'no-scroll' : ''}` },
                        tab === 'analysis'
                          ? h(AnalysisPanel, {
                              paperKey: detail.item.key,
                              state: paperState,
                              initialTask: analysisTask,
                              runRequest,
                              onTaskChange: setAnalysisTask,
                              onAnalysisSaved: saveAnalysis,
                              t,
                            })
                          : tab === 'background'
                            ? h(BackgroundPanel, {
                                paperKey: detail.item.key,
                                detail,
                                state: paperState,
                                onRunBackground: () => startTask('background'),
                                t,
                              })
                            : tab === 'citations'
                              ? h(CitationsPanel, {
                                  paperKey: detail.item.key,
                                  state: paperState,
                                  onRunCitations: () => startTask('citations'),
                                  onSearchLibrary: (value) => {
                                    setQuery(value);
                                    backToLibrary();
                                  },
                                  t,
                                })
                              : tab === 'terms'
                                ? h(TermsPanel, {
                                    paperKey: detail.item.key,
                                    state: paperState,
                                    explain,
                                    onExplainAgain: explainQuote,
                                    onAddTerm: addTermFromSelection,
                                    onUpdateTerm: updateTerm,
                                    onDeleteTerm: deleteTerm,
                                    onJumpTerm: (term) => {
                                      setTab('read');
                                      setJumpRequest({ page: 0, quote: term, nonce: Date.now() });
                                    },
                                    t,
                                  })
                                : tab === 'archive'
                                  ? h(ArchivePanel, {
                                      state: paperState,
                                      onArchiveNow: archiveNow,
                                      onRestore: restoreArchive,
                                      onDelete: deleteArchive,
                                      onClear: clearArchive,
                                      t,
                                    })
                                  : h(NotesPanel, {
                                      paperKey: detail.item.key,
                                      state: paperState,
                                      annotations,
                                      currentPage,
                                      onAddNote: addAnnotation,
                                      onUpdate: updateAnnotation,
                                      onDelete: deleteAnnotation,
                                      onJump: jumpTo,
                                      t,
                                    }),
                      ),
                    )
                  : null,
              ),
            )
          : h(LibraryView, {
              library,
              status,
              loading: libraryLoading,
              error: libraryError,
              query,
              onQueryChange: setQuery,
              onOpen: openPaper,
              onRefresh: () => {
                loadStatus();
                loadLibrary(true);
              },
              t,
            }),
    h(Toast, { message: toast }),
  );
}
