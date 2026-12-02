/** Daily log page: month index, hand-written log editor and a read-only task reference. */
import { createElement as h, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { MarkdownEditor } from '../components/markdown.jsx';
import { TopicChips, TopicDot } from '../components/topicpicker.jsx';
import {
  addDays,
  endOfMonth,
  formatDate,
  formatStamp,
  formatTime,
  fullDayTitle,
  monthGrid,
  monthTitle,
  shiftMonth,
  startOfMonth,
  weekdayLabels,
  weekdayShort,
} from '../dates.js';
import { IconArrowRight, IconChevronLeft, IconChevronRight, IconPlus, IconTrash, IconWarning } from '../icons.jsx';
import { Btn, Card, Empty, IconBtn, PageShell, Spinner, StatusPill, TextInput } from '../ui.jsx';

const FIELDS = ['done', 'problems', 'progress', 'unfinished', 'tomorrow', 'notes'];

function emptyForm() {
  return {
    done: '',
    problems: '',
    progress: '',
    unfinished: '',
    tomorrow: '',
    notes: '',
    topicIds: [],
  };
}

function formFromDaily(daily) {
  if (!daily) return emptyForm();
  return {
    done: daily.done ?? '',
    problems: daily.problems ?? '',
    progress: daily.progress ?? '',
    unfinished: daily.unfinished ?? '',
    tomorrow: daily.tomorrow ?? '',
    notes: daily.notes ?? '',
    topicIds: Array.isArray(daily.topicIds) ? daily.topicIds.slice() : [],
  };
}

function hasContent(form) {
  if (FIELDS.some((key) => String(form[key] ?? '').trim() !== '')) return true;
  return (form.topicIds ?? []).length > 0;
}

function previewOf(daily) {
  if (!daily) return '';
  for (const key of FIELDS) {
    const value = String(daily[key] ?? '').trim();
    if (value) return value.replace(/\s+/g, ' ').slice(0, 80);
  }
  return '';
}

export function DailyPage({ state, settings, today, locale, t, actions, revision, route, navigate }) {
  const routeDate = route?.params?.date;
  const routeCreate = Boolean(route?.params?.create);
  const weekStartsOn = settings?.weekStartsOn ?? 1;
  const dateFormat = settings?.dateFormat ?? 'zh';

  const [date, setDate] = useState(routeDate ?? today);
  const [monthAnchor, setMonthAnchor] = useState(routeDate ?? today);
  const [creating, setCreating] = useState(routeCreate);
  const [day, setDay] = useState(null);
  const [month, setMonth] = useState(null);
  const [weekPlan, setWeekPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const stampRef = useRef('');

  const monthStart = startOfMonth(monthAnchor);
  const monthEnd = endOfMonth(monthAnchor);

  // Route params win when the shell navigates here from another page.
  useEffect(() => {
    if (!routeDate || routeDate === date) return;
    setDate(routeDate);
    setMonthAnchor(routeDate);
    setCreating(Boolean(route?.params?.create));
    // `date` is intentionally not a dependency: local date changes must not be reverted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeDate, route?.params?.create]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dayData, monthData, planData] = await Promise.all([
        api.period(date, date),
        api.period(monthStart, monthEnd),
        api.plan('week', date),
      ]);
      setDay(dayData?.days?.[0] ?? { date, items: [], daily: null });
      setMonth(monthData);
      setWeekPlan(planData?.plan ?? null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setLoading(false);
    }
  }, [date, monthStart, monthEnd]);

  useEffect(() => {
    load();
  }, [load, revision]);

  // A different date means a fresh editor; do not carry the previous draft over.
  useEffect(() => {
    setDay(null);
    setForm(emptyForm());
    setDirty(false);
    stampRef.current = '';
  }, [date]);

  // Reset the editor when the stored log changes, unless the user has unsaved edits.
  useEffect(() => {
    if (!day) return;
    const stamp = `${day.date}|${day.daily?.updatedAt ?? ''}|${day.daily?.createdAt ?? ''}`;
    if (stamp === stampRef.current) return;
    if (dirty) return;
    stampRef.current = stamp;
    setForm(formFromDaily(day.daily));
    setDirty(false);
    if (day.daily) setCreating(false);
  }, [day, dirty]);

  const daily = day?.daily ?? null;
  const hasLog = Boolean(daily);
  const showEditor = hasLog || creating;
  const items = day?.items ?? [];
  const topics = state?.topics ?? [];
  const topicById = useMemo(() => new Map(topics.map((topic) => [topic.id, topic])), [topics]);

  const logs = useMemo(() => (month?.days ?? []).filter((entry) => entry.daily).slice().reverse(), [month]);
  const logDates = useMemo(() => new Set(logs.map((entry) => entry.date)), [logs]);

  const grid = useMemo(() => monthGrid(monthAnchor, weekStartsOn), [monthAnchor, weekStartsOn]);
  const weekdays = useMemo(() => weekdayLabels(weekStartsOn, locale), [weekStartsOn, locale]);

  const goDate = useCallback(
    (next, create = false) => {
      if (!next) return;
      setDate(next);
      setMonthAnchor(next);
      setCreating(Boolean(create));
      navigate?.('daily', { date: next, ...(create ? { create: true } : {}) });
    },
    [navigate],
  );

  const updateField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setDirty(true);
  };

  const save = async () => {
    if (saving) return;
    if (!hasLog && !hasContent(form)) {
      actions.notify(t('daily.emptyBody'), 'error');
      return;
    }
    setSaving(true);
    try {
      await actions.saveDaily(date, form);
      setDirty(false);
      setCreating(true);
    } catch (failure) {
      actions.notify(failure instanceof Error ? failure.message : String(failure), 'error');
    } finally {
      setSaving(false);
    }
  };

  const removeLog = () => {
    actions.deleteDaily(date, () => {
      setForm(emptyForm());
      setDirty(false);
      setCreating(false);
      stampRef.current = '';
      setDay((current) => (current ? { ...current, daily: null } : current));
    });
  };

  const hasLogSubtitle = hasLog
    ? t('daily.updatedAt', { time: formatStamp(daily.updatedAt) })
    : t('daily.none');

  const monthCard = h(
    Card,
    { title: t('daily.indexTitle'), hint: t('daily.indexHint') },
    h(
      'div',
      { className: 'pb-mini-nav' },
      h(
        IconBtn,
        {
          label: t('daily.monthNav'),
          variant: 'ghost',
          size: 'sm',
          onClick: () => setMonthAnchor(shiftMonth(monthAnchor, -1)),
        },
        h(IconChevronLeft, { size: 14 }),
      ),
      h('span', { className: 'pb-mini-title' }, monthTitle(monthAnchor, locale)),
      h(
        IconBtn,
        {
          label: t('daily.monthNav'),
          variant: 'ghost',
          size: 'sm',
          onClick: () => setMonthAnchor(shiftMonth(monthAnchor, 1)),
        },
        h(IconChevronRight, { size: 14 }),
      ),
    ),
    h(
      'div',
      { className: 'pb-mini-cal' },
      weekdays.map((label, index) =>
        h('span', { key: `weekday-${index}`, className: 'pb-mini-weekday' }, label),
      ),
      grid.weeks.flat().map((iso) => {
        const outside = iso.slice(0, 7) !== monthAnchor.slice(0, 7);
        const classes = ['pb-mini-day'];
        if (outside) classes.push('other');
        if (iso === date) classes.push('selected');
        if (iso === today) classes.push('today');
        const marked = logDates.has(iso);
        return h(
          'button',
          {
            key: iso,
            type: 'button',
            className: classes.join(' '),
            title: `${fullDayTitle(iso, locale)}${marked ? ` · ${t('daily.marked')}` : ''}`,
            'aria-pressed': iso === date,
            onClick: () => goDate(iso, false),
          },
          h('span', { className: 'pb-mini-num' }, String(Number(iso.slice(8, 10)))),
          marked ? h('i', { className: 'pb-mini-dot', 'aria-hidden': 'true' }) : null,
        );
      }),
    ),
    h(
      'div',
      { className: 'pb-mini-legend' },
      h('i', { className: 'pb-mini-dot', 'aria-hidden': 'true' }),
      h('span', null, t('daily.markedLegend')),
    ),
    h(
      'div',
      { className: 'pb-mini-search' },
      h('span', { className: 'pb-hint' }, t('daily.searchDate')),
      h(TextInput, {
        type: 'date',
        value: date,
        title: t('daily.searchDate'),
        onChange: (event) => {
          if (event.target.value) goDate(event.target.value, false);
        },
      }),
    ),
  );

  const logsCard = h(
    Card,
    {
      title: t('daily.monthLogs'),
      hint: t('daily.count', { count: logs.length }),
    },
    logs.length === 0
      ? h(Empty, { text: t('daily.noDaily') })
      : h(
          'div',
          { className: 'pb-log-list' },
          logs.map((entry) =>
            h(
              'button',
              {
                key: entry.date,
                type: 'button',
                className: `pb-log-item${entry.date === date ? ' active' : ''}`,
                title: t('daily.openLog'),
                onClick: () => goDate(entry.date, false),
              },
              h(
                'div',
                { className: 'pb-log-item-head' },
                h(
                  'span',
                  { className: 'pb-log-item-date' },
                  `${formatDate(entry.date, dateFormat, locale)} ${weekdayShort(entry.date, locale)}`,
                ),
                h('span', { className: 'pb-badge mint' }, t('daily.marked')),
              ),
              h(
                'div',
                { className: 'pb-log-item-preview' },
                previewOf(entry.daily) || t('daily.logPreviewEmpty'),
              ),
            ),
          ),
        ),
  );

  const addForm = h(
    'div',
    null,
    h(
      'div',
      { className: 'pb-daily-fields' },
      FIELDS.map((key) =>
        h(
          'div',
          { key, className: 'pb-daily-field' },
          h(
            'div',
            { className: 'pb-daily-field-head' },
            h('span', { className: 'pb-daily-field-label' }, t(`daily.fields.${key}`)),
            h('span', { className: 'pb-hint' }, t(`daily.fields.${key}Hint`)),
          ),
          h(MarkdownEditor, {
            value: form[key],
            onChange: (value) => updateField(key, value),
            t,
            previewDefault: false,
            minHeight: 132,
            placeholder: t(`daily.fields.${key}Hint`),
          }),
        ),
      ),
    ),
    h(
      'div',
      { className: 'pb-daily-topics' },
      h('div', { className: 'pb-daily-field-label' }, t('daily.linkTopics')),
      h(TopicChips, {
        value: form.topicIds,
        onChange: (next) => {
          setForm((current) => ({ ...current, topicIds: next }));
          setDirty(true);
        },
        topics,
        t,
      }),
      topics.length === 0 ? h('div', { className: 'pb-hint' }, t('daily.noTopicHint')) : null,
    ),
    h(
      'div',
      { className: 'pb-daily-actions' },
      h(
        Btn,
        {
          variant: 'primary',
          onClick: save,
          disabled: saving || (!hasLog && !hasContent(form)),
        },
        saving ? h(Spinner, { size: 'sm' }) : null,
        saving ? t('common.saving') : t('common.save'),
      ),
      dirty ? h('span', { className: 'pb-badge amber' }, t('daily.dirty')) : null,
      h('span', { className: 'pb-hint pb-grow' }, t('daily.saveHint')),
    ),
  );

  const editorCard = showEditor
    ? h(
        Card,
        {
          title: t(hasLog ? 'daily.edit' : 'daily.new'),
          hint: hasLog
            ? t('daily.updatedAt', { time: formatStamp(daily.updatedAt) })
            : t('daily.createHint'),
          actions: h(
            'div',
            { className: 'pb-row' },
            !hasLog ? h('span', { className: 'pb-badge amber' }, t('daily.notCreated')) : null,
            hasLog
              ? h(
                  IconBtn,
                  {
                    label: t('daily.delete'),
                    variant: 'ghost',
                    size: 'sm',
                    className: 'danger',
                    onClick: removeLog,
                  },
                  h(IconTrash, { size: 14 }),
                )
              : null,
          ),
        },
        !hasLog ? h('div', { className: 'pb-notice info' }, t('daily.createsOnSave')) : null,
        addForm,
      )
    : h(
        Card,
        { title: t('daily.new'), hint: t('daily.noneHint') },
        h(Empty, {
          text: t('daily.none'),
          hint: t('daily.noneHint'),
          action: h(
            Btn,
            { variant: 'primary', onClick: () => setCreating(true) },
            h(IconPlus, { size: 15 }),
            t('daily.create'),
          ),
        }),
        h(
          'div',
          { className: 'pb-daily-create-hint' },
          h(IconWarning, { size: 13 }),
          h('span', { className: 'pb-hint' }, t('daily.createHint')),
        ),
      );

  const weekPlanCard = h(
    'div',
    { className: 'pb-daily-plan' },
    h('div', { className: 'pb-ref-meta-hint pb-hint' }, t('daily.planRefHint')),
    weekPlan
      ? h(
          'div',
          { className: 'pb-today-plan' },
          h(
            'div',
            { className: 'pb-plan-objective-progress' },
            h('span', null, t('daily.planGoal')),
            h('b', null, weekPlan.goal || t('plans.noGoal')),
          ),
          (weekPlan.objectives ?? []).length > 0
            ? h(
                'div',
                { className: 'pb-plan-objective-list pb-hint' },
                weekPlan.objectives.map((objective, index) =>
                  h('div', { key: objective.id || String(index) }, `${objective.done ? '✅' : '☐'} ${objective.text}`),
                ),
              )
            : null,
          h(
            'button',
            {
              type: 'button',
              className: 'pb-link-btn',
              onClick: () => actions.navigate('reports', { kind: 'week', anchor: date, mode: 'plan' }),
            },
            t('daily.openPlan'),
            h(IconArrowRight, { size: 13 }),
          ),
        )
      : h('div', { className: 'pb-hint' }, t('daily.planEmpty')),
  );

  const referenceCard = h(
    Card,
    {
      title: t('daily.reference'),
      hint: t('daily.referenceHint'),
      actions: items.length ? h('span', { className: 'pb-badge' }, t('daily.dayItems', { count: items.length })) : null,
    },
    h(
      'div',
      { className: 'pb-ref-notice' },
      h(IconWarning, { size: 13 }),
      h('span', null, t('daily.referenceNotice')),
    ),
    h('div', { className: 'pb-ref-meta-hint pb-hint' }, t('daily.referenceMeta')),
    weekPlanCard,
    items.length === 0
      ? h(Empty, { text: t('daily.referenceEmpty') })
      : h(
          'div',
          { className: 'pb-ref-list' },
          items.map((item) => {
            const topic = item.topicId ? topicById.get(item.topicId) : null;
            return h(
              'div',
              { key: item.key, className: 'pb-ref-item' },
              h(
                'div',
                { className: 'pb-ref-head' },
                h(StatusPill, { status: item.status, t, size: 'sm' }),
                h('span', { className: 'pb-ref-title' }, item.title),
              ),
              h(
                'div',
                { className: 'pb-ref-item-meta' },
                item.time ? h('span', null, formatTime(item.time, settings?.timeFormat)) : null,
                item.kind === 'routine' ? h('span', null, t('task.routine')) : null,
                item.topicName || topic
                  ? h(
                      'span',
                      { className: 'pb-ref-topic' },
                      topic ? h(TopicDot, { topic, size: 7 }) : null,
                      item.topicName || topic?.name,
                    )
                  : null,
                item.overdue ? h('span', { className: 'pb-badge coral' }, t('task.overdue')) : null,
              ),
              item.note
                ? h('div', { className: 'pb-ref-note' }, item.note)
                : h('div', { className: 'pb-ref-note pb-muted' }, t('task.noNote')),
            );
          }),
        ),
  );

  return h(
    PageShell,
    {
      title: fullDayTitle(date, locale),
      subtitle: h(
        'span',
        { className: 'pb-sub-line' },
        h('span', null, hasLogSubtitle),
        date !== today ? h('span', { className: 'pb-badge violet' }, t('today.notToday')) : null,
        hasLog && daily?.createdAt
          ? h('span', { className: 'pb-muted' }, t('daily.createdAt', { time: formatStamp(daily.createdAt) }))
          : null,
      ),
      actions: h(
        'div',
        { className: 'pb-day-nav' },
        h(
          IconBtn,
          { label: t('daily.prevDay'), variant: 'ghost', size: 'sm', onClick: () => goDate(addDays(date, -1)) },
          h(IconChevronLeft, { size: 16 }),
        ),
        h(TextInput, {
          type: 'date',
          className: 'pb-date-input',
          value: date,
          title: t('daily.searchDate'),
          onChange: (event) => event.target.value && goDate(event.target.value, false),
        }),
        h(
          IconBtn,
          { label: t('daily.nextDay'), variant: 'ghost', size: 'sm', onClick: () => goDate(addDays(date, 1)) },
          h(IconChevronRight, { size: 16 }),
        ),
        date !== today
          ? h(Btn, { variant: 'soft', size: 'sm', onClick: () => goDate(today, false) }, t('common.today'))
          : null,
        hasLog
          ? h(
              Btn,
              { variant: 'danger', size: 'sm', onClick: removeLog },
              h(IconTrash, { size: 13 }),
              t('daily.delete'),
            )
          : null,
      ),
    },
    loading && !month && !day
      ? h('div', { className: 'pb-centered' }, h(Spinner, null), ' ', t('common.loading'))
      : h(
          'div',
          { className: 'pb-daily-layout' },
          h('div', { className: 'pb-daily-side' }, monthCard, logsCard),
          h(
            'div',
            { className: 'pb-daily-main' },
            error ? h('div', { className: 'pb-notice warn' }, h(IconWarning, { size: 14 }), ' ', error) : null,
            !day
              ? loading
                ? h('div', { className: 'pb-centered' }, h(Spinner, null), ' ', t('common.loading'))
                : h(
                    'div',
                    { className: 'pb-daily-error' },
                    h('div', { className: 'pb-notice warn' }, h(IconWarning, { size: 14 }), ' ', error),
                    h(Btn, { size: 'sm', onClick: load }, t('common.retry')),
                  )
              : editorCard,
          ),
          h(
            'div',
            { className: 'pb-daily-ref-col' },
            day
              ? referenceCard
              : h(
                  Card,
                  { title: t('daily.reference'), hint: t('daily.referenceHint') },
                  h('div', { className: 'pb-centered' }, h(Spinner, { size: 'sm' }), ' ', t('common.loading')),
                ),
          ),
        ),
  );
}
