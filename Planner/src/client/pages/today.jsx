/** Today / workbench: the day's plan, quick capture, focus topics and the daily-log entry. */
import { createElement as h, useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { TaskItem } from '../components/taskitem.jsx';
import { TopicDot } from '../components/topicpicker.jsx';
import { addDays, formatDate, formatStamp, fullDayTitle, startOfWeek } from '../dates.js';
import {
  IconArrowRight,
  IconChevronLeft,
  IconChevronRight,
  IconJournal,
  IconPlus,
  IconTarget,
  IconWarning,
} from '../icons.jsx';
import { Btn, Card, Empty, PageShell, Progress, Spinner, TextInput } from '../ui.jsx';

function greetingKey(hour) {
  if (hour < 5) return 'today.greetingNight';
  if (hour < 12) return 'today.greetingMorning';
  if (hour < 18) return 'today.greetingAfternoon';
  return 'today.greetingEvening';
}

function dayStats(items) {
  const active = items.filter((item) => item.status !== 'canceled');
  const done = items.filter((item) => item.status === 'done').length;
  const doing = items.filter((item) => item.status === 'doing').length;
  const canceled = items.filter((item) => item.status === 'canceled').length;
  const missed = items.filter((item) => item.status === 'missed').length;
  const open = items.filter((item) => item.status === 'todo' || item.status === 'doing').length;
  return {
    total: active.length,
    done,
    doing,
    missed,
    open,
    canceled,
    rate: active.length === 0 ? 0 : Math.round((done / active.length) * 100),
  };
}

export function TodayPage({ state, settings, today, focus, t, locale, actions, revision, route }) {
  const selected = route?.params?.date ?? today;
  const weekStartsOn = settings?.weekStartsOn ?? 1;
  const dateFormat = settings?.dateFormat ?? 'zh';
  const [view, setView] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);

  const weekStart = startOfWeek(selected, weekStartsOn);
  const weekEnd = addDays(weekStart, 6);
  const overdueFrom = addDays(selected, -13);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [range, week, plan] = await Promise.all([
        api.period(overdueFrom, selected),
        api.period(weekStart, weekEnd),
        api.plan('week', selected),
      ]);
      setView({ range, week, plan });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setLoading(false);
    }
  }, [overdueFrom, selected, weekStart, weekEnd]);

  useEffect(() => {
    load();
  }, [load, revision]);

  const items = useMemo(() => {
    const day = view?.range?.days?.find((entry) => entry.date === selected);
    return day?.items ?? [];
  }, [view, selected]);

  const rest = useMemo(
    () => Boolean(view?.range?.days?.find((entry) => entry.date === selected)?.rest),
    [view, selected],
  );

  const stats = useMemo(() => dayStats(items), [items]);
  const routines = items.filter((item) => item.kind === 'routine');
  const oneoffs = items.filter((item) => item.kind === 'task');
  const daily = useMemo(
    () => view?.range?.days?.find((entry) => entry.date === selected)?.daily ?? null,
    [view, selected],
  );
  const overdue = useMemo(() => {
    const days = view?.range?.days ?? [];
    return days
      .filter((day) => day.date < selected)
      .flatMap((day) => day.items.filter((item) => item.status === 'todo' || item.status === 'doing'))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  }, [view, selected]);

  const weekStats = view?.week?.stats;
  const weekPlan = view?.plan?.plan ?? null;
  const planObjectives = useMemo(() => {
    const rows = (weekPlan?.objectives ?? []).filter((objective) => String(objective.text ?? '').trim() !== '');
    const done = rows.filter((objective) => objective.done).length;
    return { total: rows.length, done, rate: rows.length === 0 ? 0 : Math.round((done / rows.length) * 100) };
  }, [weekPlan]);
  const topics = state?.topics ?? [];

  const goDay = (date) => actions.navigate('today', { date });
  const isToday = selected === today;

  const quickAdd = async () => {
    const title = quickTitle.trim();
    if (!title) return;
    setQuickBusy(true);
    try {
      const result = await api.addTask({ title, date: selected });
      actions.applyResult(result);
      setQuickTitle('');
    } catch (failure) {
      actions.notify(failure instanceof Error ? failure.message : String(failure), 'error');
    } finally {
      setQuickBusy(false);
    }
  };

  const title = h(
    'span',
    null,
    t(greetingKey(new Date().getHours())),
    h('span', { className: 'pb-greeting-name' }, ' · ', t('today.greetingSuffix')),
  );

  return h(
    PageShell,
    {
      title,
      subtitle: h(
        'span',
        { className: 'pb-sub-line' },
        h('span', null, fullDayTitle(selected, locale)),
        h('span', { className: 'pb-sub-dot' }, '·'),
        h('span', null, t('today.summary', { total: stats.total, done: stats.done })),
        !isToday ? h('span', { className: 'pb-badge violet' }, t('today.notToday')) : null,
      ),
      actions: h(
        'div',
        { className: 'pb-day-nav' },
        h(
          'button',
          { type: 'button', className: 'pb-btn icon ghost', title: t('common.yesterday'), onClick: () => goDay(addDays(selected, -1)) },
          h(IconChevronLeft, { size: 16 }),
        ),
        h(TextInput, {
          type: 'date',
          className: 'pb-date-input',
          value: selected,
          onChange: (event) => event.target.value && goDay(event.target.value),
        }),
        h(
          'button',
          { type: 'button', className: 'pb-btn icon ghost', title: t('common.tomorrow'), onClick: () => goDay(addDays(selected, 1)) },
          h(IconChevronRight, { size: 16 }),
        ),
        !isToday ? h(Btn, { variant: 'soft', size: 'sm', onClick: () => goDay(today) }, t('common.today')) : null,
        h(
          Btn,
          {
            variant: rest ? 'soft' : 'ghost',
            size: 'sm',
            title: rest ? t('rest.unmarkHint') : t('rest.markHint'),
            onClick: () => actions.toggleRestDay(selected, !rest),
          },
          rest ? t('rest.unmark') : t('rest.mark'),
        ),
        h(Btn, { variant: 'primary', onClick: () => actions.openTask(null, selected) }, h(IconPlus, { size: 15 }), t('task.addTask')),
      ),
    },
    loading && !view
      ? h('div', { className: 'pb-centered' }, h(Spinner, null), ' ', t('common.loading'))
      : error
        ? h('div', { className: 'pb-notice warn' }, h(IconWarning, { size: 14 }), ' ', error)
        : h(
            'div',
            { className: 'pb-page' },
            h(
              'div',
              { className: 'pb-stats' },
              h('div', { className: 'pb-stat accent' }, h('div', { className: 'value' }, stats.total), h('div', { className: 'label' }, t('today.stat.total'))),
              h('div', { className: 'pb-stat mint' }, h('div', { className: 'value' }, stats.done), h('div', { className: 'label' }, t('today.stat.done'))),
              h('div', { className: 'pb-stat soft' }, h('div', { className: 'value' }, stats.open), h('div', { className: 'label' }, t('today.stat.open'))),
              h('div', { className: 'pb-stat coral' }, h('div', { className: 'value' }, stats.missed || overdue.length), h('div', { className: 'label' }, t('today.stat.missed'))),
            ),
            h(
              'div',
              { className: 'pb-cols' },
              h(
                'div',
                { className: 'pb-stack' },
                h(
                  Card,
                  {
                    title: t('today.tasksTitle'),
                    hint: t('today.tasksHint'),
                    actions: h(
                      'div',
                      { className: 'pb-row' },
                      h(Progress, { value: stats.rate, thin: true, tone: 'mint' }),
                      h('span', { className: 'pb-hint', style: { marginTop: 0 } }, `${stats.done}/${stats.total}`),
                    ),
                  },
                  h(
                    'div',
                    { className: 'pb-quickadd' },
                    h(TextInput, {
                      value: quickTitle,
                      placeholder: t('today.quickAddPlaceholder'),
                      onChange: (event) => setQuickTitle(event.target.value),
                      onKeyDown: (event) => {
                        if (event.key === 'Enter') quickAdd();
                      },
                    }),
                    h(Btn, { variant: 'soft', onClick: quickAdd, disabled: quickBusy || !quickTitle.trim() }, h(IconPlus, { size: 14 })),
                  ),
                  rest
                    ? h(
                        'div',
                        { className: 'pb-rest-banner' },
                        h('span', { className: 'pb-rest-badge' }, t('rest.badge')),
                        h('span', null, t('rest.notice')),
                      )
                    : null,
                  items.length === 0
                    ? h(Empty, {
                        text: t('task.noTasks'),
                        hint: t('today.emptyHint'),
                        action: h(Btn, { size: 'sm', onClick: () => actions.openTask(null, selected) }, t('task.addTask')),
                      })
                    : h(
                        'div',
                        { className: 'pb-tasklist' },
                        routines.length
                          ? h(
                              'div',
                              { className: 'pb-taskgroup' },
                              h('div', { className: 'pb-section-title' }, h('span', null, t('today.groupRoutines')), h('span', null, routines.length)),
                              routines.map((item) => h(TaskItem, { key: item.key, item, topics, settings, t, locale, actions })),
                            )
                          : null,
                        oneoffs.length
                          ? h(
                              'div',
                              { className: 'pb-taskgroup' },
                              h('div', { className: 'pb-section-title' }, h('span', null, t('today.groupOneoffs')), h('span', null, oneoffs.length)),
                              oneoffs.map((item) => h(TaskItem, { key: item.key, item, topics, settings, t, locale, actions })),
                            )
                          : null,
                      ),
                ),
                h(
                  Card,
                  {
                    title: t('today.overdueTitle'),
                    hint: t('today.overdueHint'),
                    actions: overdue.length ? h('span', { className: 'pb-badge coral' }, overdue.length) : null,
                  },
                  overdue.length === 0
                    ? h(Empty, { text: t('today.overdueEmpty') })
                    : h(
                        'div',
                        { className: 'pb-tasklist' },
                        overdue.map((item) =>
                          h(
                            'div',
                            { key: item.key, className: 'pb-overdue-row' },
                            h(TaskItem, { item, topics, settings, t, locale, actions, showDate: true }),
                            h(
                              'button',
                              {
                                type: 'button',
                                className: 'pb-move-today',
                                onClick: () => actions.deferItem(item, selected),
                                title: t('today.moveToDate', { date: formatDate(selected, dateFormat, locale) }),
                              },
                              t('today.moveHere'),
                            ),
                          ),
                        ),
                      ),
                ),
              ),
              h(
                'div',
                { className: 'pb-stack' },
                h(
                  Card,
                  {
                    title: t('today.focusTitle'),
                    hint: t('today.focusHint'),
                    actions: h(
                      'button',
                      { type: 'button', className: 'pb-link-btn', onClick: () => actions.navigate('topics', {}) },
                      t('nav.manageTopics'),
                    ),
                  },
                  focus.length === 0
                    ? h(Empty, {
                        text: t('nav.noFocus'),
                        action: h(Btn, { size: 'sm', variant: 'soft', onClick: () => actions.navigate('topics', {}) }, t('today.focusCta')),
                      })
                    : h(
                        'div',
                        { className: 'pb-focus-cards' },
                        focus.map((entry) =>
                          h(
                            'button',
                            {
                              key: entry.topicId,
                              type: 'button',
                              className: 'pb-focus-card',
                              onClick: () => actions.navigate('topics', { topicId: entry.topicId }),
                            },
                            h(
                              'div',
                              { className: 'pb-focus-card-head' },
                              h(TopicDot, { topic: topics.find((topic) => topic.id === entry.topicId) ?? entry, size: 9 }),
                              h('span', { className: 'pb-focus-card-name' }, entry.name),
                              entry.todayTotal
                                ? h('span', { className: 'pb-badge violet' }, `${entry.todayDone}/${entry.todayTotal}`)
                                : null,
                            ),
                            h('div', { className: 'pb-focus-card-meta' }, t('today.focusWeek', { done: entry.weekDone, total: entry.weekTotal })),
                            h(Progress, { value: entry.rate, tone: entry.rate >= 60 ? 'mint' : 'violet', thin: true }),
                            h('div', { className: 'pb-focus-card-foot' }, h(IconArrowRight, { size: 13 }), t('today.openTopic')),
                          ),
                        ),
                      ),
                ),
                h(
                  Card,
                  {
                    title: t('today.dailyTitle'),
                    hint: t('today.dailyHint'),
                  },
                  daily
                    ? h(
                        'div',
                        { className: 'pb-daily-mini' },
                        h(
                          'div',
                          { className: 'pb-daily-mini-head' },
                          h(IconJournal, { size: 14 }),
                          h('span', { className: 'pb-grow' }, t('daily.updatedAt', { time: formatStamp(daily.updatedAt) })),
                          h('span', { className: 'pb-badge mint' }, t('daily.marked')),
                        ),
                        daily.done ? h('p', { className: 'pb-daily-mini-text' }, daily.done.slice(0, 240)) : null,
                        h(
                          Btn,
                          { size: 'sm', block: true, onClick: () => actions.navigate('daily', { date: selected }) },
                          t('today.editDaily'),
                        ),
                      )
                    : h(
                        'div',
                        { className: 'pb-daily-empty' },
                        h(
                          Btn,
                          { variant: 'soft', size: 'sm', onClick: () => actions.navigate('daily', { date: selected, create: true }) },
                          h(IconJournal, { size: 14 }),
                          t('today.writeDaily'),
                        ),
                      ),
                ),
                h(
                  Card,
                  { title: t('today.planTitle'), hint: t('today.planHint') },
                  weekPlan
                    ? h(
                        'div',
                        { className: 'pb-today-plan' },
                        weekPlan.goal
                          ? h('p', { className: 'pb-today-plan-goal' }, weekPlan.goal)
                          : h('p', { className: 'pb-hint' }, t('plans.noGoal')),
                        h(
                          'div',
                          { className: 'pb-today-plan-foot' },
                          h('span', null, t('today.planSelfRated', { done: planObjectives.done, total: planObjectives.total })),
                          weekPlan.topicIds?.length
                            ? h('span', { className: 'pb-badge violet' }, t('today.planTopics', { count: weekPlan.topicIds.length }))
                            : null,
                        ),
                        h(Progress, { value: planObjectives.rate, tone: 'violet', thin: true }),
                        h(
                          Btn,
                          { size: 'sm', block: true, onClick: () => actions.navigate('reports', { kind: 'week', anchor: selected, mode: 'plan' }) },
                          t('today.planOpen'),
                        ),
                      )
                    : h(
                        'div',
                        { className: 'pb-daily-empty' },
                        h('div', { className: 'pb-hint' }, t('today.planEmpty')),
                        h(
                          Btn,
                          {
                            variant: 'soft',
                            size: 'sm',
                            onClick: () => actions.navigate('reports', { kind: 'week', anchor: selected, mode: 'plan' }),
                          },
                          h(IconTarget, { size: 14 }),
                          t('today.planCreate'),
                        ),
                      ),
                ),
                h(
                  Card,
                  { title: t('today.weekTitle'), hint: weekStats ? t('today.weekHint') : '' },
                  weekStats
                    ? h(
                        'div',
                        { className: 'pb-week-brief' },
                        h(
                          'div',
                          { className: 'pb-week-figures' },
                          h('div', null, h('b', null, weekStats.done), h('span', null, t('today.stat.done'))),
                          h('div', null, h('b', null, weekStats.open), h('span', null, t('today.stat.open'))),
                          h('div', null, h('b', null, weekStats.rate + '%'), h('span', null, t('today.stat.rate'))),
                        ),
                        h(Progress, { value: weekStats.rate, tone: 'mint' }),
                        h(
                          'button',
                          { type: 'button', className: 'pb-link-btn', onClick: () => actions.navigate('reports', {}) },
                          t('today.openWeek'),
                          h(IconArrowRight, { size: 13 }),
                        ),
                      )
                    : null,
                ),
              ),
            ),
          ),
  );
}