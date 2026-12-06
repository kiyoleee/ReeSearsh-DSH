/**
 * Calendar page: the month/week/day planning surface.
 * Renders the real calendar, a selected-day panel with quick add, per-day
 * TaskItems and the daily-log entry, plus a local routine manager.
 */
import { createElement as h, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { TaskItem } from '../components/taskitem.jsx';
import { TopicDot, TopicSelect } from '../components/topicpicker.jsx';
import {
  addDays,
  formatDate,
  formatStamp,
  formatTime,
  fullDayTitle,
  isoWeekNumber,
  monthGrid,
  monthTitle,
  shiftMonth,
  todayISO,
  weekGrid,
  weekdayLabels,
  weekdayOf,
  weekdayShort,
} from '../dates.js';
import {
  IconChevronLeft,
  IconChevronRight,
  IconJournal,
  IconPlus,
  IconRepeat,
  IconWarning,
} from '../icons.jsx';
import {
  Badge,
  Btn,
  Card,
  Empty,
  IconBtn,
  Modal,
  PageShell,
  Progress,
  Seg,
  STATUS_KEYS,
  STATUS_TONES,
  Spinner,
  TextInput,
} from '../ui.jsx';

const VIEW_KEYS = ['month', 'week', 'day'];

function viewOf(value) {
  return VIEW_KEYS.includes(value) ? value : 'month';
}

/** Planned/done/open numbers; canceled items leave the denominator. */
function itemStats(items) {
  const active = items.filter((item) => item.status !== 'canceled');
  const done = active.filter((item) => item.status === 'done').length;
  const doing = active.filter((item) => item.status === 'doing').length;
  const missed = active.filter((item) => item.status === 'missed').length;
  const open = active.filter((item) => item.status === 'todo' || item.status === 'doing').length;
  return {
    total: active.length,
    done,
    doing,
    missed,
    open,
    canceled: items.length - active.length,
    rate: active.length === 0 ? 0 : Math.round((done / active.length) * 100),
  };
}

function durationText(minutes, t) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return hours > 0 ? t('unit.hoursMinutes', { hours, minutes: rest }) : t('unit.minutes', { count: rest });
}

/** Locale-aware summary of a routine recurrence rule. */
function recurrenceText(rule, t) {
  if (!rule || !rule.kind) return t('calendar.recurrenceDaily');
  if (rule.kind === 'weekly') {
    const days = (rule.weekdays ?? [])
      .map((weekday) => t(`weekday.short.${weekday}`))
      .join(t('calendar.recurrenceSeparator'));
    return days ? t('calendar.recurrenceWeekly', { days }) : t('calendar.recurrenceDaily');
  }
  if (rule.kind === 'monthly') return t('calendar.recurrenceMonthly', { day: rule.dayOfMonth ?? 1 });
  if (rule.kind === 'interval') return t('calendar.recurrenceInterval', { days: rule.everyDays ?? 1 });
  return t('calendar.recurrenceDaily');
}

export function CalendarPage({ state, settings, today, locale, t, actions, revision, route }) {
  const todayDate = today || todayISO();
  const weekStartsOn = settings?.weekStartsOn ?? 1;
  const dateFormat = settings?.dateFormat ?? 'zh';
  const timeFormat = settings?.timeFormat ?? '24h';
  const topics = state?.topics ?? [];

  const initialDate = route?.params?.date ?? route?.params?.anchor ?? todayDate;
  const initialView = viewOf(route?.params?.view ?? (VIEW_KEYS.includes(settings?.defaultView) ? settings.defaultView : 'month'));

  const [view, setView] = useState(initialView);
  const [anchor, setAnchor] = useState(initialDate);
  const [selected, setSelected] = useState(initialDate);
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [topicFilter, setTopicFilter] = useState(null);
  const [statuses, setStatuses] = useState(() => new Set());
  const [quickTitle, setQuickTitle] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const [routinesOpen, setRoutinesOpen] = useState(false);
  const requestSeq = useRef(0);

  const filterKey = useMemo(
    () => `${topicFilter ?? ''}|${[...statuses].sort().join(',')}`,
    [topicFilter, statuses],
  );

  // Both grids exist for every view: the month grid covers leading/trailing days,
  // the week grid feeds the seven-column view. Only `from`/`to` depend on the view.
  const range = useMemo(() => {
    const month = monthGrid(anchor, weekStartsOn);
    const week = weekGrid(anchor, weekStartsOn);
    if (view === 'week') return { from: week.start, to: week.end, weeks: month.weeks, days: week.days };
    if (view === 'day') return { from: anchor, to: anchor, weeks: month.weeks, days: week.days };
    return { from: month.start, to: month.end, weeks: month.weeks, days: week.days };
  }, [view, anchor, weekStartsOn]);

  const load = useCallback(async () => {
    const id = requestSeq.current + 1;
    requestSeq.current = id;
    setLoading(true);
    setError('');
    try {
      const result = await api.period(range.from, range.to);
      if (requestSeq.current === id) setPayload(result);
    } catch (failure) {
      if (requestSeq.current === id) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (requestSeq.current === id) setLoading(false);
    }
  }, [range.from, range.to]);

  useEffect(() => {
    load();
  }, [load, revision, view, anchor, filterKey]);

  const filteredByDate = useMemo(() => {
    const map = new Map();
    for (const day of payload?.days ?? []) {
      const items = (day.items ?? []).filter((item) => {
        if (topicFilter && item.topicId !== topicFilter) return false;
        if (statuses.size > 0 && !statuses.has(item.status)) return false;
        return true;
      });
      map.set(day.date, { date: day.date, weekday: day.weekday, daily: day.daily, rest: day.rest, items });
    }
    return map;
  }, [payload, topicFilter, statuses]);

  const restDates = useMemo(
    () => new Set((payload?.days ?? []).filter((day) => day.rest).map((day) => day.date)),
    [payload],
  );

  const rawByDate = useMemo(() => {
    const map = new Map();
    for (const day of payload?.days ?? []) map.set(day.date, day);
    return map;
  }, [payload]);

  const scopeDays = useMemo(() => {
    const days = payload?.days ?? [];
    if (view === 'day') return days.filter((day) => day.date === anchor);
    if (view === 'week') return days;
    return days.filter((day) => day.date.slice(0, 7) === anchor.slice(0, 7));
  }, [payload, view, anchor]);

  const overall = useMemo(
    () => itemStats(scopeDays.flatMap((day) => filteredByDate.get(day.date)?.items ?? [])),
    [scopeDays, filteredByDate],
  );

  const selectedItems = filteredByDate.get(selected)?.items ?? [];
  const selectedStats = itemStats(selectedItems);
  const selectedDaily = rawByDate.get(selected)?.daily ?? null;
  const selectedRest = Boolean(rawByDate.get(selected)?.rest);

  const dayItems = filteredByDate.get(anchor)?.items ?? [];
  const dayStats = itemStats(dayItems);
  const dayDaily = rawByDate.get(anchor)?.daily ?? null;

  const focusDate = view === 'month' ? selected : anchor;
  const filtersActive = Boolean(topicFilter) || statuses.size > 0;

  const toggleStatus = (key) => {
    setStatuses((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const clearFilters = () => {
    setTopicFilter(null);
    setStatuses(new Set());
  };

  const goToday = () => {
    setAnchor(todayDate);
    setSelected(todayDate);
  };

  const shiftPeriod = (delta) => {
    if (view === 'month') {
      const next = shiftMonth(anchor, delta);
      const grid = monthGrid(next, weekStartsOn);
      setAnchor(next);
      if (selected < grid.start || selected > grid.end) setSelected(next);
      return;
    }
    const next = view === 'week' ? addDays(anchor, 7 * delta) : addDays(anchor, delta);
    setAnchor(next);
    setSelected(next);
  };

  const changeView = (next) => {
    if (!VIEW_KEYS.includes(next) || next === view) return;
    const focus = view === 'month' ? selected : anchor;
    setSelected(focus);
    setAnchor(focus);
    setView(next);
  };

  const quickAdd = async (date) => {
    const title = quickTitle.trim();
    if (!title) return;
    setQuickBusy(true);
    try {
      const result = await api.addTask({ title, date });
      actions.applyResult(result);
      setQuickTitle('');
    } catch (failure) {
      actions.notify(failure instanceof Error ? failure.message : String(failure), 'error');
    } finally {
      setQuickBusy(false);
    }
  };

  const toggleRoutine = (routine) => {
    const active = routine.active !== false && !routine.deletedAt;
    Promise.resolve(actions.toggleRoutine(routine, !active)).catch(() => {});
  };

  const askDeleteRoutine = (routine) => {
    actions.confirm(
      t('calendar.deleteRoutineTitle', { title: routine.title }),
      t('calendar.deleteRoutineBody'),
      async () => {
        await actions.deleteRoutine(routine, false);
      },
      { danger: true, confirmLabel: t('common.delete') },
    );
  };

  const periodTitle =
    view === 'month'
      ? monthTitle(anchor, locale)
      : view === 'week'
        ? t('calendar.weekLabel', { week: isoWeekNumber(anchor) })
        : fullDayTitle(anchor, locale);

  const summaryKey =
    view === 'month' ? 'calendar.monthSummary' : view === 'week' ? 'calendar.weekSummary' : 'calendar.daySummary';

  const chipTitle = (item) =>
    `${item.time ? `${formatTime(item.time, timeFormat)} ` : ''}${item.title} · ${t(`status.${item.status}`)}`;

  /* ------------------------------------------------------------ month cell */

  const dayCell = (date) => {
    const items = filteredByDate.get(date)?.items ?? [];
    const visible = items.slice(0, 3);
    const extra = items.length - visible.length;
    const classes = ['pb-cal-day'];
    if (date.slice(0, 7) !== anchor.slice(0, 7)) classes.push('other');
    if (date === todayDate) classes.push('today');
    if (date === selected) classes.push('selected');
    if (restDates.has(date)) classes.push('rest');
    if (weekdayOf(date) >= 6) classes.push('weekend');
    return h(
      'div',
      {
        key: date,
        className: classes.join(' '),
        role: 'button',
        tabIndex: 0,
        'aria-pressed': date === selected,
        'aria-label': fullDayTitle(date, locale),
        onClick: () => setSelected(date),
        onKeyDown: (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setSelected(date);
          }
        },
      },
      h('span', { className: 'pb-cal-daynum' }, Number(date.slice(8, 10))),
      restDates.has(date) ? h('span', { className: 'pb-cal-rest' }, t('rest.badge')) : null,
      visible.map((item) =>
        h(
          'span',
          {
            key: item.key,
            className: `pb-cal-chip ${item.kind} ${item.status}`.trim(),
            title: chipTitle(item),
            style: item.topicColor ? { borderLeftColor: item.topicColor } : undefined,
          },
          item.kind === 'routine'
            ? h('span', { className: 'pb-cal-chip-kind' }, h(IconRepeat, { size: 10 }))
            : null,
          h('span', null, item.title),
        ),
      ),
      extra > 0
        ? h(
            'span',
            { className: 'pb-cal-chip more', title: t('calendar.moreItems', { count: extra }) },
            t('calendar.moreItemsShort', { count: extra }),
          )
        : null,
      h(
        'button',
        {
          type: 'button',
          className: 'pb-cal-dayadd',
          title: t('calendar.addTaskFor', { date: formatDate(date, dateFormat, locale) }),
          'aria-label': t('calendar.addTaskFor', { date: formatDate(date, dateFormat, locale) }),
          onClick: (event) => {
            event.stopPropagation();
            actions.openTask(null, date);
          },
        },
        h(IconPlus, { size: 12 }),
      ),
    );
  };

  /* ------------------------------------------------------------ week column */

  const weekColumn = (date) => {
    const items = filteredByDate.get(date)?.items ?? [];
    const stats = itemStats(items);
    const classes = ['pb-week-col'];
    if (date === todayDate) classes.push('today');
    if (date === selected) classes.push('selected');
    return h(
      'section',
      { key: date, className: classes.join(' '), 'aria-label': fullDayTitle(date, locale) },
      h(
        'header',
        { className: 'pb-week-col-head' },
        h(
          'button',
          {
            type: 'button',
            className: 'pb-week-col-date',
            title: fullDayTitle(date, locale),
            onClick: () => {
              setAnchor(date);
              setSelected(date);
            },
          },
          h('span', { className: 'pb-week-col-weekday' }, weekdayShort(date, locale)),
          h('span', { className: 'pb-week-col-daynum' }, Number(date.slice(8, 10))),
        ),
        h(
          'span',
          {
            className: 'pb-week-col-count',
            title: t('calendar.weekSummary', { total: stats.total, done: stats.done, rate: stats.rate }),
          },
          `${stats.done}/${stats.total}`,
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'pb-week-add',
            title: t('calendar.addTaskFor', { date: formatDate(date, dateFormat, locale) }),
            'aria-label': t('calendar.addTaskFor', { date: formatDate(date, dateFormat, locale) }),
            onClick: () => actions.openTask(null, date),
          },
          h(IconPlus, { size: 12 }),
        ),
      ),
      items.length === 0
        ? h('div', { className: 'pb-week-empty' }, t('task.noTasks'))
        : h(
            'div',
            { className: 'pb-week-col-body' },
            items.map((item) =>
              h(
                'div',
                {
                  key: item.key,
                  className: 'pb-week-item',
                  role: 'button',
                  tabIndex: 0,
                  title: t('calendar.openItem'),
                  onClick: (event) => {
                    if (event.target.closest('button')) return;
                    actions.editItem(item);
                  },
                  onKeyDown: (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      actions.editItem(item);
                    }
                  },
                },
                h(TaskItem, { item, topics, settings, t, locale, actions }),
              ),
            ),
          ),
      h(
        'button',
        {
          type: 'button',
          className: 'pb-week-addbtn',
          onClick: () => actions.openTask(null, date),
        },
        h(IconPlus, { size: 12 }),
        t('task.addTask'),
      ),
    );
  };

  /* ------------------------------------------------------------ daily block */

  const dailyBlock = (daily, date) =>
    daily
      ? h(
          'div',
          { className: 'pb-cal-daily' },
          h(
            'div',
            { className: 'pb-cal-daily-head' },
            h(IconJournal, { size: 14 }),
            h('span', { className: 'pb-grow' }, t('daily.updatedAt', { time: formatStamp(daily.updatedAt) })),
            h('span', { className: 'pb-badge mint' }, t('daily.marked')),
          ),
          daily.done ? h('p', { className: 'pb-cal-daily-text' }, daily.done.slice(0, 240)) : null,
          h(
            'div',
            { className: 'pb-row' },
            h(
              Btn,
              { size: 'sm', onClick: () => actions.navigate('daily', { date }) },
              t('calendar.openDaily'),
            ),
          ),
        )
      : h(Empty, {
          text: t('daily.none'),
          hint: t('daily.noneHint'),
          action: h(
            Btn,
            {
              size: 'sm',
              variant: 'soft',
              onClick: () => actions.navigate('daily', { date, create: true }),
            },
            t('daily.new'),
          ),
        });

  /* -------------------------------------------------------------- day panel */

  const selectedRoutines = selectedItems.filter((item) => item.kind === 'routine');
  const selectedTasks = selectedItems.filter((item) => item.kind === 'task');

  const sidePanel = h(
    'aside',
    { className: 'pb-side-panel pb-cal-side' },
    h(
      'div',
      { className: 'pb-side-head' },
      h(
        'div',
        null,
        h('div', { className: 'pb-side-title' }, fullDayTitle(selected, locale)),
        h('div', { className: 'pb-hint' }, t('calendar.dayPanelHint')),
      ),
      h(
        'div',
        { className: 'pb-row' },
        h(
          Btn,
          {
            variant: selectedRest ? 'soft' : 'ghost',
            size: 'sm',
            onClick: () => actions.toggleRestDay(selected, !selectedRest),
          },
          selectedRest ? t('rest.unmark') : t('rest.mark'),
        ),
        h(
          IconBtn,
          {
            label: t('task.addTask'),
            variant: 'soft',
            size: 'sm',
            onClick: () => actions.openTask(null, selected),
          },
          h(IconPlus, { size: 14 }),
        ),
      ),
    ),
    selectedRest
      ? h(
          'div',
          { className: 'pb-rest-banner' },
          h('span', { className: 'pb-rest-badge' }, t('rest.badge')),
          h('span', null, t('rest.notice')),
        )
      : null,
    h(
      'div',
      { className: 'pb-side-body' },
      h(
        'div',
        { className: 'pb-day-summary' },
        h('span', null, h('b', null, selectedStats.total), ' ', t('calendar.summaryPlanned')),
        h('span', null, h('b', null, selectedStats.done), ' ', t('calendar.summaryDone')),
        h('span', null, h('b', null, selectedStats.open), ' ', t('calendar.summaryOpen')),
        selectedStats.missed
          ? h('span', null, h('b', null, selectedStats.missed), ' ', t('calendar.summaryMissed'))
          : null,
      ),
      h(
        'div',
        { className: 'pb-cal-quick' },
        h(TextInput, {
          value: quickTitle,
          placeholder: t('calendar.quickAdd'),
          onChange: (event) => setQuickTitle(event.target.value),
          onKeyDown: (event) => {
            if (event.key === 'Enter') quickAdd(selected);
          },
        }),
        h(
          Btn,
          {
            variant: 'soft',
            onClick: () => quickAdd(selected),
            disabled: quickBusy || !quickTitle.trim(),
          },
          quickBusy ? h(Spinner, { size: 'sm' }) : h(IconPlus, { size: 14 }),
        ),
      ),
      selectedItems.length === 0
        ? h(Empty, {
            text: t('calendar.emptyDay'),
            hint: t('calendar.emptyDayHint'),
            action: h(
              Btn,
              { size: 'sm', onClick: () => actions.openTask(null, selected) },
              t('calendar.newTask'),
            ),
          })
        : h(
            'div',
            { className: 'pb-cal-list' },
            selectedRoutines.length
              ? h(
                  'div',
                  { className: 'pb-cal-group' },
                  h(
                    'div',
                    { className: 'pb-section-title' },
                    h('span', null, t('calendar.groupRoutines')),
                    h('span', null, String(selectedRoutines.length)),
                  ),
                  selectedRoutines.map((item) =>
                    h(TaskItem, { key: item.key, item, topics, settings, t, locale, actions, showKind: true }),
                  ),
                )
              : null,
            selectedTasks.length
              ? h(
                  'div',
                  { className: 'pb-cal-group' },
                  h(
                    'div',
                    { className: 'pb-section-title' },
                    h('span', null, t('calendar.groupTasks')),
                    h('span', null, String(selectedTasks.length)),
                  ),
                  selectedTasks.map((item) =>
                    h(TaskItem, { key: item.key, item, topics, settings, t, locale, actions, showKind: true }),
                  ),
                )
              : null,
          ),
      h(
        'div',
        { className: 'pb-cal-dailybox' },
        h(
          'div',
          { className: 'pb-cal-dailybox-head' },
          h(IconJournal, { size: 14 }),
          h('span', null, t('calendar.dailyPanelTitle')),
          selectedDaily ? h('span', { className: 'pb-badge mint' }, t('daily.marked')) : null,
        ),
        h(
          'div',
          { className: 'pb-hint' },
          selectedDaily
            ? t('daily.updatedAt', { time: formatStamp(selectedDaily.updatedAt) })
            : t('calendar.dailyHint'),
        ),
        h(
          Btn,
          {
            size: 'sm',
            className: 'block',
            variant: selectedDaily ? undefined : 'soft',
            onClick: () =>
              actions.navigate('daily', selectedDaily ? { date: selected } : { date: selected, create: true }),
          },
          selectedDaily ? t('calendar.openDaily') : t('calendar.writeDaily'),
        ),
      ),
    ),
  );

  /* ----------------------------------------------------------------- bodies */

  const legend = h(
    'div',
    { className: 'pb-cal-legend' },
    h('span', { key: 'routine' }, h('i', { className: 'routine' }), t('calendar.legendRoutine')),
    h('span', { key: 'task' }, h('i', { className: 'task' }), t('calendar.legendTask')),
    h('span', { key: 'done' }, h('i', { className: 'done' }), t('calendar.legendDone')),
    h('span', { key: 'missed' }, h('i', { className: 'missed' }), t('calendar.legendMissed')),
  );

  const monthBody = h(
    'div',
    { className: 'pb-cols' },
    h(
      'div',
      { className: 'pb-cal-main' },
      h(
        'div',
        { className: 'pb-cal-grid' },
        h(
          'div',
          { className: 'pb-cal-weekdays' },
          weekdayLabels(weekStartsOn, locale).map((label, index) =>
            h('span', { key: `${index}:${label}` }, label),
          ),
        ),
        range.weeks.map((week) =>
          h('div', { key: week[0], className: 'pb-cal-week' }, week.map((date) => dayCell(date))),
        ),
      ),
      legend,
    ),
    sidePanel,
  );

  const weekBody = h(
    'div',
    { className: 'pb-cal-week-scroll' },
    h('div', { className: 'pb-week-grid' }, range.days.map((date) => weekColumn(date))),
  );

  const dayBody = h(
    'div',
    { className: 'pb-cal-dayview' },
    h(
      Card,
      {
        title: fullDayTitle(anchor, locale),
        hint: t('calendar.daySummary', { total: dayStats.total, done: dayStats.done }),
        actions: h(
          'div',
          { className: 'pb-row' },
          h(
            Btn,
            { size: 'sm', variant: 'soft', onClick: () => actions.openRoutine(null, anchor) },
            h(IconRepeat, { size: 13 }),
            t('routine.new'),
          ),
          h(
            Btn,
            { size: 'sm', variant: 'primary', onClick: () => actions.openTask(null, anchor) },
            h(IconPlus, { size: 13 }),
            t('calendar.newTask'),
          ),
        ),
      },
      h(
        'div',
        { className: 'pb-day-summary' },
        h('span', null, h('b', null, dayStats.total), ' ', t('calendar.summaryPlanned')),
        h('span', null, h('b', null, dayStats.done), ' ', t('calendar.summaryDone')),
        h('span', null, h('b', null, dayStats.open), ' ', t('calendar.summaryOpen')),
        dayStats.missed ? h('span', null, h('b', null, dayStats.missed), ' ', t('calendar.summaryMissed')) : null,
      ),
      h(Progress, { value: dayStats.rate, tone: 'mint' }),
      h(
        'div',
        { className: 'pb-cal-quick', style: { marginTop: 12 } },
        h(TextInput, {
          value: quickTitle,
          placeholder: t('calendar.quickAdd'),
          onChange: (event) => setQuickTitle(event.target.value),
          onKeyDown: (event) => {
            if (event.key === 'Enter') quickAdd(anchor);
          },
        }),
        h(
          Btn,
          {
            variant: 'soft',
            onClick: () => quickAdd(anchor),
            disabled: quickBusy || !quickTitle.trim(),
          },
          quickBusy ? h(Spinner, { size: 'sm' }) : h(IconPlus, { size: 14 }),
        ),
      ),
      dayItems.length === 0
        ? h(Empty, {
            text: t('calendar.emptyDay'),
            hint: t('calendar.emptyDayHint'),
            action: h(
              Btn,
              { size: 'sm', onClick: () => actions.openTask(null, anchor) },
              t('calendar.newTask'),
            ),
          })
        : h(
            'div',
            { className: 'pb-cal-list' },
            dayItems.map((item) =>
              h(TaskItem, { key: item.key, item, topics, settings, t, locale, actions, showKind: true }),
            ),
          ),
    ),
    h(
      Card,
      { title: t('calendar.dailyPanelTitle'), hint: t('calendar.dailyHint') },
      dailyBlock(dayDaily, anchor),
    ),
  );

  /* ---------------------------------------------------------------- toolbar */

  const viewOptions = [
    { value: 'month', label: t('calendar.viewMonth') },
    { value: 'week', label: t('calendar.viewWeek') },
    { value: 'day', label: t('calendar.viewDay') },
  ];

  const headerActions = h(
    'div',
    { className: 'pb-row' },
    h(Seg, {
      value: view,
      options: viewOptions,
      label: t('calendar.viewLabel'),
      onChange: changeView,
    }),
    h(
      Btn,
      { variant: 'soft', onClick: () => actions.openRoutine(null, focusDate) },
      h(IconRepeat, { size: 14 }),
      t('routine.new'),
    ),
    h(
      Btn,
      { variant: 'primary', onClick: () => actions.openTask(null, focusDate) },
      h(IconPlus, { size: 15 }),
      t('calendar.newTask'),
    ),
  );

  const toolbar = h(
    'div',
    { className: 'pb-cal-toolbar' },
    h(
      'div',
      { className: 'pb-cal-month' },
      h(
        IconBtn,
        {
          label: t('calendar.prevPeriod'),
          variant: 'ghost',
          size: 'sm',
          onClick: () => shiftPeriod(-1),
        },
        h(IconChevronLeft, { size: 16 }),
      ),
      h('div', { className: 'pb-cal-month-title' }, periodTitle),
      h(
        IconBtn,
        {
          label: t('calendar.nextPeriod'),
          variant: 'ghost',
          size: 'sm',
          onClick: () => shiftPeriod(1),
        },
        h(IconChevronRight, { size: 16 }),
      ),
      h(
        Btn,
        {
          size: 'sm',
          onClick: goToday,
          disabled: anchor === todayDate && selected === todayDate,
        },
        t('common.today'),
      ),
    ),
    h(
      'div',
      { className: 'pb-cal-tools' },
      h(
        'div',
        { className: 'pb-cal-filters' },
        h(
          'label',
          { className: 'pb-cal-filter' },
          h('span', { className: 'pb-cal-filter-label' }, t('calendar.topicFilter')),
          h(
            'div',
            { className: 'pb-cal-topic' },
            h(TopicSelect, {
              value: topicFilter ?? '',
              topics,
              t,
              placeholder: t('calendar.allTopics'),
              onChange: (id) => setTopicFilter(id),
            }),
          ),
        ),
        h(
          'div',
          { className: 'pb-cal-status', role: 'group', 'aria-label': t('calendar.statusFilter') },
          h(
            'button',
            {
              type: 'button',
              className: `pb-chip${statuses.size === 0 ? ' on' : ''}`,
              'aria-pressed': statuses.size === 0,
              onClick: () => setStatuses(new Set()),
            },
            t('common.all'),
          ),
          STATUS_KEYS.map((key) =>
            h(
              'button',
              {
                key,
                type: 'button',
                className: `pb-chip${statuses.has(key) ? ' on' : ''}`,
                'aria-pressed': statuses.has(key),
                onClick: () => toggleStatus(key),
              },
              h('span', { className: `pb-status-dot ${STATUS_TONES[key]}` }),
              t(`status.${key}`),
            ),
          ),
        ),
        filtersActive
          ? h(Btn, { size: 'sm', variant: 'ghost', onClick: clearFilters }, t('calendar.clearFilters'))
          : null,
      ),
      h(
        Btn,
        { size: 'sm', variant: 'soft', onClick: () => setRoutinesOpen(true) },
        h(IconRepeat, { size: 14 }),
        t('routine.manage'),
      ),
    ),
  );

  /* ------------------------------------------------------------- neighbours */

  const routineList = (state?.routines ?? [])
    .filter((routine) => !routine.deletedAt)
    .slice()
    .sort((a, b) => (a.active === b.active ? a.title.localeCompare(b.title, 'zh') : a.active ? -1 : 1));

  const routineRow = (routine) => {
    const active = routine.active !== false && !routine.deletedAt;
    const topic = topics.find((entry) => entry.id === routine.topicId);
    return h(
      'div',
      { key: routine.id, className: `pb-routine-row${active ? '' : ' paused'}` },
      h(
        'div',
        { className: 'pb-routine-main' },
        h(
          'div',
          { className: 'pb-routine-title' },
          h(IconRepeat, { size: 13 }),
          h('span', { className: 'pb-routine-name' }, routine.title),
          h(Badge, { tone: active ? 'mint' : 'muted' }, active ? t('routine.active') : t('routine.paused')),
        ),
        h(
          'div',
          { className: 'pb-routine-meta' },
          h('span', null, recurrenceText(routine.recurrence, t)),
          routine.time ? h('span', null, formatTime(routine.time, timeFormat)) : null,
          routine.durationMinutes ? h('span', null, durationText(routine.durationMinutes, t)) : null,
          topic
            ? h(
                'span',
                { className: 'pb-routine-topic' },
                h(TopicDot, { topic, size: 7 }),
                topic.name,
              )
            : null,
          h(
            'span',
            null,
            routine.end
              ? t('calendar.routineRangeEnd', {
                  start: formatDate(routine.start, dateFormat, locale),
                  end: formatDate(routine.end, dateFormat, locale),
                })
              : t('calendar.routineRange', { start: formatDate(routine.start, dateFormat, locale) }),
          ),
        ),
      ),
      h(
        'div',
        { className: 'pb-routine-actions' },
        h(
          Btn,
          { size: 'sm', onClick: () => toggleRoutine(routine) },
          active ? t('routine.pause') : t('routine.resume'),
        ),
        h(
          Btn,
          { size: 'sm', onClick: () => actions.openRoutine(routine, focusDate) },
          t('common.edit'),
        ),
        h(
          Btn,
          { size: 'sm', variant: 'danger', onClick: () => askDeleteRoutine(routine) },
          t('common.delete'),
        ),
      ),
    );
  };

  const routinesModal = routinesOpen
    ? h(
        Modal,
        {
          key: 'calendar-routines',
          title: t('routine.manage'),
          subtitle: t('calendar.routinesHint'),
          wide: true,
          onClose: () => setRoutinesOpen(false),
          footer: h(
            'div',
            { className: 'pb-row', style: { width: '100%', justifyContent: 'space-between' } },
            h('span', { className: 'pb-hint', style: { marginTop: 0 } }, t('calendar.routineCount', { count: routineList.length })),
            h(
              'div',
              { className: 'pb-row' },
              h(Btn, { onClick: () => setRoutinesOpen(false) }, t('common.close')),
              h(
                Btn,
                { variant: 'primary', onClick: () => actions.openRoutine(null, focusDate) },
                h(IconPlus, { size: 14 }),
                t('routine.new'),
              ),
            ),
          ),
        },
        routineList.length === 0
          ? h(Empty, {
              text: t('routine.noRoutines'),
              action: h(
                Btn,
                { size: 'sm', variant: 'soft', onClick: () => actions.openRoutine(null, focusDate) },
                t('routine.new'),
              ),
            })
          : h('div', { className: 'pb-routine-list' }, routineList.map((routine) => routineRow(routine))),
      )
    : null;

  /* ------------------------------------------------------------------ render */

  const subtitle = payload
    ? h(
        'span',
        { className: 'pb-cal-sub' },
        h('span', null, t(summaryKey, { total: overall.total, done: overall.done, rate: overall.rate })),
        view !== 'day'
          ? h(
              'span',
              null,
              h('span', { className: 'pb-cal-sub-dot' }, '·'),
              ' ',
              t('calendar.visibleRange', {
                from: formatDate(range.from, dateFormat, locale),
                to: formatDate(range.to, dateFormat, locale),
              }),
            )
          : null,
        filtersActive ? h('span', { className: 'pb-badge violet' }, t('calendar.filtered')) : null,
      )
    : null;

  const body =
    !payload && loading
      ? h('div', { className: 'pb-centered' }, h(Spinner, null), ' ', t('common.loading'))
      : !payload && error
        ? h(
            'div',
            { className: 'pb-centered' },
            h('div', { className: 'pb-notice warn' }, h(IconWarning, { size: 14 }), ' ', error),
            h(Btn, { variant: 'primary', onClick: load }, t('common.retry')),
          )
        : h(
            'div',
            { className: 'pb-page' },
            toolbar,
            error
              ? h(
                  'div',
                  { className: 'pb-notice warn pb-cal-notice' },
                  h('span', null, h(IconWarning, { size: 13 }), ' ', error),
                  h(Btn, { size: 'sm', onClick: load }, t('common.retry')),
                )
              : null,
            filtersActive && payload && overall.total === 0
              ? h(
                  'div',
                  { className: 'pb-notice info pb-cal-notice' },
                  h('span', null, t('calendar.noMatches')),
                  h(Btn, { size: 'sm', variant: 'soft', onClick: clearFilters }, t('calendar.clearFilters')),
                )
              : null,
            view === 'month' ? monthBody : view === 'week' ? weekBody : dayBody,
          );

  return [
    h(
      PageShell,
      {
        key: 'calendar-shell',
        title: t('nav.calendar'),
        subtitle,
        actions: headerActions,
      },
      body,
    ),
    routinesModal,
  ];
}
