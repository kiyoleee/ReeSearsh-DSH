/** Weekly/monthly review page: deterministic facts, editable draft and saved history. */
import { createElement as h, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { MarkdownEditor } from '../components/markdown.jsx';
import {
  addDays,
  formatStamp,
  formatTime,
  isoWeekNumber,
  monthTitle,
  shiftMonth,
  shortDate,
  weekdayShort,
} from '../dates.js';
import {
  IconChevronLeft,
  IconChevronRight,
  IconDownload,
  IconRefresh,
  IconSpark,
  IconTrash,
  IconWarning,
} from '../icons.jsx';
import { Btn, Card, Empty, IconBtn, PageShell, Seg, Spinner, StatusPill, TextInput } from '../ui.jsx';
import { PlanPanel } from '../components/planpanel.jsx';

const STAT_ITEMS = [
  { key: 'total', label: 'report.stats.total', tone: 'violet' },
  { key: 'done', label: 'report.stats.done', tone: 'mint' },
  { key: 'doing', label: 'reports.stats.doing', tone: 'amber' },
  { key: 'todo', label: 'reports.stats.todo', tone: 'neutral' },
  { key: 'missed', label: 'report.stats.missed', tone: 'coral' },
  { key: 'canceled', label: 'report.stats.canceled', tone: 'muted' },
  { key: 'overdue', label: 'reports.stats.overdue', tone: 'coral' },
  { key: 'rate', label: 'report.stats.rate', tone: 'violet', suffix: '%' },
  { key: 'dailyCount', label: 'report.stats.daily', tone: 'mint' },
  { key: 'withNotes', label: 'reports.stats.notes', tone: 'neutral' },
];

function periodHeading(period, kind, locale, t) {
  if (!period) return '';
  if (kind === 'month') return `${monthTitle(period.start, locale)} ${t('report.month')}`;
  return `${t('reports.weekTitle', {
    year: Number(String(period.start).slice(0, 4)),
    week: isoWeekNumber(period.start),
  })} ${t('report.week')}`;
}

function sourceKey(report) {
  const source = report?.source;
  return source === 'model' || source === 'manual' ? source : 'draft';
}

function errorMessage(failure) {
  return failure instanceof Error ? failure.message : String(failure);
}

export function ReportsPage({ state, settings, today, locale, t, actions, revision, route }) {
  const [kind, setKind] = useState(route?.params?.kind === 'month' ? 'month' : 'week');
  const [anchor, setAnchor] = useState(route?.params?.anchor ?? today);
  const [mode, setMode] = useState(route?.params?.mode === 'plan' ? 'plan' : 'review');
  const [view, setView] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [previewError, setPreviewError] = useState('');
  const [history, setHistory] = useState([]);
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('draft');
  const [model, setModel] = useState('');
  const [snapshot, setSnapshot] = useState(null);
  const [reportId, setReportId] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [saving, setSaving] = useState(false);
  const [fallbackError, setFallbackError] = useState('');
  const [confirmingId, setConfirmingId] = useState('');
  const prefilledRef = useRef('');
  const openedRef = useRef(null);

  const loadPreview = useCallback(async () => {
    setPreviewLoading(true);
    setPreviewError('');
    try {
      const data = await api.preview(kind, anchor);
      setView(data);
      const key = `${kind}:${anchor}`;
      const opened = openedRef.current;
      if (opened && data?.period && opened.start === data.period.start && opened.kind === data.period.kind) {
        // The user opened a saved review for this very period: keep its text.
        openedRef.current = null;
        prefilledRef.current = key;
        return;
      }
      if (prefilledRef.current !== key) {
        prefilledRef.current = key;
        setReportId(null);
        setText(data?.draft ?? '');
        setTitle(periodHeading(data?.period, kind, locale, t));
        setSource('draft');
        setModel('');
        setSnapshot(data?.snapshot ?? null);
        setDirty(false);
        setFallbackError('');
      }
    } catch (failure) {
      const message = errorMessage(failure);
      setPreviewError(message);
      actions.notify(message, 'error');
    } finally {
      setPreviewLoading(false);
    }
  }, [actions, anchor, kind, locale, t]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview, revision]);

  useEffect(() => {
    let alive = true;
    api
      .listReports(kind)
      .then((data) => {
        if (alive) setHistory(Array.isArray(data?.reports) ? data.reports : []);
      })
      .catch((failure) => {
        if (alive) actions.notify(errorMessage(failure), 'error');
      });
    return () => {
      alive = false;
    };
  }, [actions, kind, revision]);

  const stats = view?.stats ?? null;
  const period = view?.period ?? null;
  const missing = Array.isArray(view?.missing) ? view.missing : [];
  const evidenceDays = useMemo(
    () => (view?.days ?? []).filter((entry) => (entry.items?.length ?? 0) > 0 || entry.daily),
    [view],
  );

  const changeKind = (next) => {
    if (next === kind) return;
    openedRef.current = null;
    setConfirmingId('');
    setView(null);
    setPreviewError('');
    setKind(next);
  };

  const shiftPeriod = (direction) => {
    openedRef.current = null;
    setConfirmingId('');
    setView(null);
    setAnchor(kind === 'month' ? shiftMonth(anchor, direction, true) : addDays(anchor, direction * 7));
  };

  const goCurrentPeriod = () => {
    openedRef.current = null;
    setConfirmingId('');
    setView(null);
    setAnchor(today);
  };

  const generate = async (mode) => {
    if (busy) return;
    setBusy(mode);
    setFallbackError('');
    try {
      const result = await api.generate({ kind, anchor, mode });
      if (result?.period) {
        setView((current) => ({
          ...(current ?? {}),
          period: result.period,
          days: result.days ?? current?.days ?? [],
          stats: result.stats ?? current?.stats,
          draft: result.draft ?? current?.draft ?? '',
          missing: result.missing ?? current?.missing ?? [],
          snapshot: result.snapshot ?? current?.snapshot ?? null,
        }));
      }
      setText(result?.text ?? result?.draft ?? '');
      setTitle(periodHeading(result?.period ?? period, kind, locale, t));
      setSource(result?.source === 'model' ? 'model' : 'draft');
      setModel(result?.model ?? '');
      setSnapshot(result?.snapshot ?? null);
      setReportId(null);
      setDirty(false);
      prefilledRef.current = `${kind}:${anchor}`;
      const failed = mode === 'model' && result?.source !== 'model';
      if (failed) {
        const message = result?.error || t('report.noModel');
        setFallbackError(message);
        actions.notify(t('report.fallback', { error: message }), 'error');
      }
    } catch (failure) {
      actions.notify(errorMessage(failure), 'error');
    } finally {
      setBusy('');
    }
  };

  const save = async () => {
    if (!text.trim()) {
      actions.notify(t('reports.saveEmpty'), 'error');
      return;
    }
    if (!period) {
      actions.notify(t('report.emptyPreview'), 'error');
      return;
    }
    setSaving(true);
    try {
      const result = await api.saveReport({
        ...(reportId ? { id: reportId } : {}),
        kind: period.kind,
        start: period.start,
        end: period.end,
        title: title.trim() || periodHeading(period, kind, locale, t),
        text,
        source,
        model,
        snapshot,
      });
      actions.applyResult(result);
      actions.notify(t('report.saved'));
      if (result?.report) {
        setReportId(result.report.id);
        setTitle(result.report.title ?? title);
      }
      setDirty(false);
    } catch (failure) {
      actions.notify(errorMessage(failure), 'error');
    } finally {
      setSaving(false);
    }
  };

  const removeReport = async (report) => {
    setConfirmingId('');
    try {
      const result = await api.deleteReport(report.id);
      actions.applyResult(result);
      actions.notify(t('report.deleted'));
      if (reportId === report.id) setReportId(null);
    } catch (failure) {
      actions.notify(errorMessage(failure), 'error');
    }
  };

  const openReport = (report) => {
    if (!report) return;
    setReportId(report.id);
    setTitle(report.title ?? '');
    setText(report.text ?? '');
    setSource(sourceKey(report));
    setModel(report.model ?? '');
    setSnapshot(report.snapshot ?? null);
    setDirty(false);
    setFallbackError('');
    setConfirmingId('');
    if (report.start && report.start !== anchor) {
      openedRef.current = report;
      setView(null);
      setAnchor(report.start);
    } else {
      openedRef.current = null;
      prefilledRef.current = `${kind}:${anchor}`;
    }
  };

  const exportFile = () => {
    if (!text.trim()) {
      actions.notify(t('reports.saveEmpty'), 'error');
      return;
    }
    actions.exportMarkdown(
      `planbook-${kind}-${period?.start ?? anchor}-${period?.end ?? anchor}`,
      text,
    );
  };

  const overview = h(
    Card,
    {
      title: t('report.overview'),
      hint: t('reports.overviewHint'),
      actions: period ? h('span', { className: 'pb-badge violet' }, period.label) : null,
    },
    previewLoading && !view
      ? h('div', { className: 'pb-centered' }, h(Spinner, null), ' ', t('common.loading'))
      : !stats
        ? h(Empty, {
            text: previewError || t('report.emptyPreview'),
            action: h(Btn, { size: 'sm', onClick: loadPreview }, t('common.retry')),
          })
        : h(
            'div',
            { className: 'pb-report-overview' },
            h(
              'div',
              { className: 'pb-report-stats' },
              STAT_ITEMS.map((item) =>
                h(
                  'div',
                  { key: item.key, className: `pb-report-stat ${item.tone}` },
                  h(
                    'span',
                    { className: 'value' },
                    `${stats[item.key] ?? 0}${item.suffix ?? ''}`,
                  ),
                  h('span', { className: 'label' }, t(item.label)),
                ),
              ),
            ),
            missing.length
              ? h(
                  'div',
                  { className: 'pb-notice warn pb-report-missing' },
                  h(IconWarning, { size: 13 }),
                  h(
                    'span',
                    null,
                    t('reports.missingWarning', {
                      count: missing.length,
                      dates: missing.map(shortDate).join(', '),
                    }),
                  ),
                )
              : h('div', { className: 'pb-notice pb-report-missing' }, t('reports.noMissing')),
            h('div', { className: 'pb-hint' }, t('report.factsOnly')),
          ),
  );

  const evidence = h(
    Card,
    {
      title: t('report.evidence'),
      hint: t('reports.evidenceHint'),
      actions: stats ? h('span', { className: 'pb-badge' }, t('reports.itemsCount', { count: stats.total ?? 0 })) : null,
    },
    previewLoading && !view
      ? h('div', { className: 'pb-centered' }, h(Spinner, { size: 'sm' }), ' ', t('common.loading'))
      : evidenceDays.length === 0
        ? h(Empty, { text: t('reports.evidenceEmpty') })
        : h(
            'div',
            { className: 'pb-evidence' },
            evidenceDays.map((entry) =>
              h(
                'div',
                { key: entry.date, className: 'pb-evidence-day' },
                h(
                  'div',
                  { className: 'pb-evidence-day-head' },
                  h(
                    'span',
                    { className: 'pb-evidence-date' },
                    `${shortDate(entry.date)} ${weekdayShort(entry.date, locale)}`,
                  ),
                  h('span', { className: 'pb-badge' }, t('reports.itemsCount', { count: entry.items?.length ?? 0 })),
                  entry.daily
                    ? h('span', { className: 'pb-badge mint' }, t('reports.dailyPresent'))
                    : h('span', { className: 'pb-badge muted' }, t('reports.dailyAbsent')),
                ),
                (entry.items ?? []).length === 0
                  ? h('div', { className: 'pb-evidence-empty' }, t('reports.dayEmpty'))
                  : (entry.items ?? []).map((item) =>
                      h(
                        'div',
                        { key: item.key, className: 'pb-evidence-item' },
                        h(
                          'div',
                          { className: 'pb-evidence-item-head' },
                          h(StatusPill, { status: item.status, t, size: 'sm' }),
                          h('span', { className: 'pb-evidence-title' }, item.title),
                          item.overdue ? h('span', { className: 'pb-badge coral' }, t('task.overdue')) : null,
                        ),
                        h(
                          'div',
                          { className: 'pb-evidence-item-meta' },
                          item.time ? h('span', null, formatTime(item.time, settings?.timeFormat)) : null,
                          item.topicName ? h('span', null, item.topicName) : null,
                          item.note ? h('span', null, t('report.notes')) : null,
                        ),
                        item.note ? h('div', { className: 'pb-evidence-note' }, item.note) : null,
                      ),
                    ),
              ),
            ),
          ),
  );

  const historyCard = h(
    Card,
    {
      title: t('report.history'),
      hint: t('reports.historyHint'),
      actions: history.length ? h('span', { className: 'pb-badge' }, history.length) : null,
    },
    history.length === 0
      ? h(Empty, { text: t('report.noHistory') })
      : h(
          'div',
          { className: 'pb-history' },
          history.map((report) =>
            h(
              'div',
              { key: report.id, className: 'pb-history-item' },
              h(
                'div',
                { className: 'pb-history-main' },
                h('div', { className: 'pb-history-title' }, report.title),
                h(
                  'div',
                  { className: 'pb-history-meta' },
                  h('span', null, `${shortDate(report.start)} ~ ${shortDate(report.end)}`),
                  h('span', { className: `pb-badge ${report.source === 'model' ? 'violet' : 'muted'}` }, t(`report.source.${sourceKey(report)}`)),
                  report.snapshot?.generatedAt
                    ? h('span', null, t('reports.generatedAt', { time: formatStamp(report.snapshot.generatedAt) }))
                    : null,
                  report.model ? h('span', { className: 'pb-badge violet' }, t('reports.modelBadge', { model: report.model })) : null,
                  report.id === reportId ? h('span', { className: 'pb-badge mint' }, t('reports.openedBadge')) : null,
                ),
              ),
              confirmingId === report.id
                ? h(
                    'div',
                    { className: 'pb-history-confirm' },
                    h('span', { className: 'pb-hint' }, t('report.confirmDelete')),
                    h(Btn, { size: 'sm', variant: 'danger', onClick: () => removeReport(report) }, t('common.delete')),
                    h(Btn, { size: 'sm', onClick: () => setConfirmingId('') }, t('common.cancel')),
                  )
                : h(
                    'div',
                    { className: 'pb-history-actions' },
                    h(Btn, { size: 'sm', variant: 'soft', onClick: () => openReport(report) }, t('common.open')),
                    h(
                      IconBtn,
                      {
                        label: t('common.delete'),
                        variant: 'ghost',
                        size: 'sm',
                        className: 'danger',
                        onClick: () => setConfirmingId(report.id),
                      },
                      h(IconTrash, { size: 13 }),
                    ),
                  ),
            ),
          ),
        ),
  );

  const editor = h(
    Card,
    {
      title: t('reports.editorTitle'),
      hint: t('report.editorHint'),
      pad: false,
      actions: h(
        'div',
        { className: 'pb-row' },
        view?.saved?.length
          ? h('span', { className: 'pb-badge violet' }, t('reports.savedCount', { count: view.saved.length }))
          : null,
        dirty ? h('span', { className: 'pb-badge amber' }, t('common.unsaved')) : null,
      ),
    },
    h(
      'div',
      { className: 'pb-report-editor' },
      h(
        'label',
        { className: 'pb-report-title-row' },
        h('span', { className: 'pb-report-title-label' }, t('report.title')),
        h(TextInput, {
          value: title,
          placeholder: t('reports.titlePlaceholder'),
          onChange: (event) => {
            setTitle(event.target.value);
            setDirty(true);
          },
        }),
      ),
      h('div', { className: 'pb-hint' }, t('reports.modelNotice')),
      h(MarkdownEditor, {
        value: text,
        onChange: (value) => {
          setText(value);
          setDirty(true);
        },
        t,
        minHeight: 520,
        previewDefault: false,
        placeholder: t('report.emptyPreview'),
        footer: h(
          'div',
          { className: 'pb-report-footer' },
          h('span', null, `${t('report.source')}: ${t(`report.source.${sourceKey({ source })}`)}`),
          model ? h('span', null, t('reports.modelBadge', { model })) : null,
          snapshot?.generatedAt
            ? h('span', null, t('reports.generatedAt', { time: formatStamp(snapshot.generatedAt) }))
            : null,
        ),
      }),
    ),
  );

  return h(
    PageShell,
    {
      title: t('nav.reports'),
      subtitle: h(
        'span',
        { className: 'pb-sub-line' },
        h('span', null, periodHeading(period, kind, locale, t) || t('report.emptyPreview')),
        period ? h('span', { className: 'pb-muted' }, period.label) : null,
        h('span', { className: 'pb-badge violet' }, t(kind === 'month' ? 'report.month' : 'report.week')),
      ),
      actions: h(
        'div',
        { className: 'pb-report-toolbar' },
        h(Seg, {
          value: mode,
          onChange: setMode,
          label: t('report.mode'),
          options: [
            { value: 'plan', label: t('report.modePlan') },
            { value: 'review', label: t('report.modeReview') },
          ],
        }),
        h(Seg, {
          value: kind,
          onChange: changeKind,
          label: t('report.period'),
          options: [
            { value: 'week', label: mode === 'plan' ? t('plans.week') : t('report.week') },
            { value: 'month', label: mode === 'plan' ? t('plans.month') : t('report.month') },
          ],
        }),
        h(
          IconBtn,
          { label: t('report.prevPeriod'), variant: 'ghost', size: 'sm', onClick: () => shiftPeriod(-1) },
          h(IconChevronLeft, { size: 16 }),
        ),
        h(Btn, { size: 'sm', variant: 'ghost', onClick: goCurrentPeriod }, t('report.thisPeriod')),
        h(
          IconBtn,
          { label: t('report.nextPeriod'), variant: 'ghost', size: 'sm', onClick: () => shiftPeriod(1) },
          h(IconChevronRight, { size: 16 }),
        ),
        mode === 'review'
          ? h(
              'div',
              { className: 'pb-row' },
              h(
                Btn,
                { variant: 'soft', onClick: () => generate('draft'), disabled: Boolean(busy) || previewLoading },
                busy === 'draft' ? h(Spinner, { size: 'sm' }) : h(IconRefresh, { size: 14 }),
                busy === 'draft' ? t('reports.generating') : t('report.generate'),
              ),
              h(
                Btn,
                { variant: 'soft', onClick: () => generate('model'), disabled: Boolean(busy) || previewLoading },
                busy === 'model' ? h(Spinner, { size: 'sm' }) : h(IconSpark, { size: 14 }),
                busy === 'model' ? t('report.polishing') : t('report.polish'),
              ),
              h(
                Btn,
                { variant: 'primary', onClick: save, disabled: saving || !text.trim() },
                saving ? h(Spinner, { size: 'sm' }) : null,
                saving ? t('common.saving') : t('report.save'),
              ),
              h(
                Btn,
                { onClick: exportFile, disabled: !text.trim() },
                h(IconDownload, { size: 14 }),
                t('report.export'),
              ),
            )
          : null,
      ),
    },
    mode === 'plan'
      ? h(PlanPanel, {
          kind,
          anchor,
          state,
          locale,
          t,
          revision,
          actions: { ...actions, setPlanPeriod: (nextKind, nextStart) => {
            setKind(nextKind);
            setAnchor(nextStart);
          } },
        })
      : h(
          'div',
          { className: 'pb-report-layout' },
          h('div', { className: 'pb-report-side' }, overview, evidence, historyCard),
          h(
            'div',
            { className: 'pb-report-main' },
            fallbackError
              ? h(
                  'div',
                  { className: 'pb-notice warn' },
                  h(IconWarning, { size: 14 }),
                  h('span', null, t('report.fallback', { error: fallbackError })),
                )
              : null,
            previewError
              ? h(
                  'div',
                  { className: 'pb-notice warn' },
                  h(IconWarning, { size: 14 }),
                  h('span', null, previewError),
                  h(Btn, { size: 'sm', onClick: loadPreview }, t('common.retry')),
                )
              : null,
            editor,
          ),
        ),
  );
}