/**
 * Period-plan panel.
 *
 * Embedded in the 周报月报 page: the host page owns the period kind and date
 * navigation, this panel owns the plan itself (goal, self-rated objective
 * checklist, notes, linked topics) and the execution facts for the same period.
 * Plan and execution are always shown apart.
 */
import { createElement as h, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { addDays, formatDate, monthTitle, shiftMonth } from '../dates.js';
import { IconPlus, IconTrash, IconWarning } from '../icons.jsx';
import { Btn, Card, Check, Empty, Progress, Spinner, TextArea, TextInput } from '../ui.jsx';
import { TopicChips } from './topicpicker.jsx';

export function emptyPlanDraft() {
  return { goal: '', objectives: [], notes: '', topicIds: [] };
}

export function draftFromPlan(plan) {
  if (!plan) return emptyPlanDraft();
  return {
    goal: plan.goal ?? '',
    objectives: (plan.objectives ?? []).map((objective) => ({
      id: objective.id,
      text: objective.text,
      done: Boolean(objective.done),
    })),
    notes: plan.notes ?? '',
    topicIds: Array.isArray(plan.topicIds) ? plan.topicIds.slice() : [],
  };
}

export function objectiveStats(objectives) {
  const rows = (objectives ?? []).filter((objective) => String(objective.text ?? '').trim() !== '');
  const done = rows.filter((objective) => objective.done).length;
  return { total: rows.length, done, rate: rows.length === 0 ? 0 : Math.round((done / rows.length) * 100) };
}

function hasContent(draft) {
  return (
    String(draft.goal ?? '').trim() !== '' ||
    String(draft.notes ?? '').trim() !== '' ||
    (draft.objectives ?? []).some((objective) => String(objective.text ?? '').trim() !== '') ||
    (draft.topicIds ?? []).length > 0
  );
}

/**
 * @param {'week'|'month'} kind
 * @param {string} anchor any date inside the period
 */
export function PlanPanel({ kind, anchor, state, locale, t, actions, revision }) {
  const settings = state?.settings;
  const dateFormat = settings?.dateFormat ?? 'zh';
  const [view, setView] = useState(null);
  const [history, setHistory] = useState([]);
  const [draft, setDraft] = useState(emptyPlanDraft);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [newObjective, setNewObjective] = useState('');
  const lastKey = useRef('');
  const periodStart = view?.period?.start ?? '';

  useEffect(() => {
    lastKey.current = '';
    setDirty(false);
  }, [kind, anchor]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [result, list] = await Promise.all([api.plan(kind, anchor), api.listPlans(kind)]);
      setView(result);
      setHistory(list?.plans ?? []);
      const key = `${kind}|${result?.period?.start ?? ''}|${result?.plan?.updatedAt ?? ''}`;
      // Only adopt the stored plan when the user has no unsaved edits.
      if (key !== lastKey.current && !dirty) {
        lastKey.current = key;
        setDraft(draftFromPlan(result?.plan));
        setDirty(false);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setLoading(false);
    }
  }, [kind, anchor, dirty]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, anchor, revision]);

  const update = (patch) => {
    setDraft((current) => ({ ...current, ...patch }));
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const result = await actions.savePlan({
        kind,
        anchor,
        goal: draft.goal,
        objectives: draft.objectives,
        notes: draft.notes,
        topicIds: draft.topicIds,
      });
      setDraft(result?.plan ? draftFromPlan(result.plan) : emptyPlanDraft());
      setDirty(false);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!view?.plan) return;
    actions.confirm(
      t('plans.deleteConfirm', { period: view.period?.title ?? '' }),
      t('plans.deleteBody'),
      async () => {
        await actions.deletePlan(view.plan);
        setDraft(emptyPlanDraft());
        setDirty(false);
        await load();
      },
      { danger: true, confirmLabel: t('common.delete') },
    );
  };

  const addObjective = () => {
    const text = newObjective.trim();
    if (!text) return;
    update({ objectives: [...draft.objectives, { id: '', text, done: false }] });
    setNewObjective('');
  };

  const updateObjective = (index, patch) => {
    update({
      objectives: draft.objectives.map((objective, current) =>
        current === index ? { ...objective, ...patch } : objective,
      ),
    });
  };

  const removeObjective = (index) => {
    update({ objectives: draft.objectives.filter((_, current) => current !== index) });
  };

  const jump = (plan) => {
    if (typeof actions.setPlanPeriod === 'function') actions.setPlanPeriod(plan.kind, plan.start);
  };

  const stats = view?.stats;
  const objectives = objectiveStats(draft.objectives);
  const historyRows = useMemo(
    () => history.filter((plan) => plan.start !== periodStart),
    [history, periodStart],
  );

  if (loading && !view) {
    return h('div', { className: 'pb-centered' }, h(Spinner, null), ' ', t('common.loading'));
  }

  return h(
    'div',
    { className: 'pb-plan-panel' },
    error ? h('div', { className: 'pb-notice warn' }, h(IconWarning, { size: 14 }), ' ', error) : null,
    h(
      'div',
      { className: 'pb-cols' },
      h(
        'div',
        { className: 'pb-stack' },
        h(
          Card,
          { title: t('plans.goalTitle'), hint: t('plans.goalHint') },
          h(TextArea, {
            value: draft.goal,
            rows: 3,
            placeholder: t('plans.goalPlaceholder'),
            onChange: (event) => update({ goal: event.target.value }),
          }),
        ),
        h(
          Card,
          {
            title: t('plans.objectivesTitle'),
            hint: t('plans.objectivesHint'),
            actions:
              draft.objectives.length > 0
                ? h(
                    'span',
                    { className: 'pb-badge violet' },
                    t('plans.objectivesDone', { done: objectives.done, total: objectives.total }),
                  )
                : null,
          },
          h(
            'div',
            { className: 'pb-objective-list' },
            draft.objectives.length === 0
              ? h(Empty, { text: t('plans.objectivesEmpty') })
              : draft.objectives.map((objective, index) =>
                  h(
                    'div',
                    { className: `pb-objective${objective.done ? ' done' : ''}`, key: objective.id || `new-${index}` },
                    h(Check, {
                      state: objective.done ? 'done' : 'todo',
                      label: t('plans.toggleObjective'),
                      onClick: () => updateObjective(index, { done: !objective.done }),
                    }),
                    h(TextInput, {
                      value: objective.text,
                      placeholder: t('plans.objectivePlaceholder'),
                      onChange: (event) => updateObjective(index, { text: event.target.value }),
                    }),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'pb-btn icon ghost sm danger',
                        title: t('common.delete'),
                        'aria-label': t('common.delete'),
                        onClick: () => removeObjective(index),
                      },
                      h(IconTrash, { size: 13 }),
                    ),
                  ),
                ),
          ),
          h(
            'div',
            { className: 'pb-objective-add' },
            h(TextInput, {
              value: newObjective,
              placeholder: t('plans.objectivePlaceholder'),
              onChange: (event) => setNewObjective(event.target.value),
              onKeyDown: (event) => {
                if (event.key === 'Enter') addObjective();
              },
            }),
            h(
              Btn,
              { variant: 'soft', onClick: addObjective, disabled: !newObjective.trim() },
              h(IconPlus, { size: 14 }),
              t('plans.addObjective'),
            ),
          ),
        ),
        h(
          Card,
          { title: t('plans.notesTitle'), hint: t('plans.notesHint') },
          h(TextArea, {
            value: draft.notes,
            rows: 5,
            placeholder: t('plans.notesPlaceholder'),
            onChange: (event) => update({ notes: event.target.value }),
          }),
        ),
        h(
          Card,
          { title: t('plans.topicsTitle'), hint: t('plans.topicsHint') },
          h(TopicChips, {
            value: draft.topicIds,
            topics: state?.topics ?? [],
            t,
            onChange: (topicIds) => update({ topicIds }),
          }),
        ),
      ),
      h(
        'div',
        { className: 'pb-stack' },
        h(
          Card,
          {
            title: t('plans.overviewTitle'),
            hint: t('plans.overviewHint'),
            actions: h(
              'div',
              { className: 'pb-row' },
              dirty ? h('span', { className: 'pb-badge amber' }, t('plans.unsaved')) : null,
              view?.plan ? h('span', { className: 'pb-badge mint' }, t('plans.savedBadge')) : null,
            ),
          },
          h(
            'div',
            { className: 'pb-plan-actions' },
            h(
              Btn,
              {
                variant: 'primary',
                size: 'sm',
                onClick: save,
                disabled: saving || (!dirty && !hasContent(draft)),
              },
              saving ? t('common.saving') : t('plans.savePlan'),
            ),
            view?.plan
              ? h(Btn, { variant: 'danger', size: 'sm', onClick: remove }, t('common.delete'))
              : null,
          ),
          stats
            ? h(
                'div',
                { className: 'pb-plan-overview' },
                h(
                  'div',
                  { className: 'pb-plan-figures' },
                  h('div', null, h('b', null, stats.total), h('span', null, t('report.stats.total'))),
                  h('div', null, h('b', null, stats.done), h('span', null, t('report.stats.done'))),
                  h('div', null, h('b', null, stats.open), h('span', null, t('plans.openLabel'))),
                  h('div', null, h('b', null, `${stats.rate}%`), h('span', null, t('report.stats.rate'))),
                ),
                h(Progress, { value: stats.rate, tone: stats.rate >= 60 ? 'mint' : 'violet' }),
                h(
                  'div',
                  { className: 'pb-plan-objective-progress' },
                  h('span', null, t('plans.selfRated')),
                  h('b', null, `${objectives.done}/${objectives.total}`),
                ),
              )
            : null,
        ),
        h(
          Card,
          { title: t('plans.distTitle'), hint: t('plans.distHint') },
          view?.days?.length
            ? h(
                'div',
                { className: 'pb-plan-dist' },
                view.days.map((day) =>
                  h(
                    'div',
                    { className: 'pb-plan-dist-row', key: day.date },
                    h('span', { className: 'pb-plan-dist-date' }, formatDate(day.date, dateFormat, locale).replace(/\s/g, '')),
                    h('span', { className: 'pb-grow' }),
                    h('span', { className: day.total ? 'pb-plan-dist-count' : 'pb-hint' }, `${day.done}/${day.total}`),
                    day.hasLog ? h('span', { className: 'pb-badge mint' }, t('daily.marked')) : null,
                  ),
                ),
              )
            : h(Empty, { text: t('common.empty') }),
        ),
        h(
          Card,
          { title: t('plans.historyTitle'), hint: t('plans.historyHint') },
          historyRows.length === 0
            ? h(Empty, { text: t('plans.historyEmpty') })
            : h(
                'div',
                { className: 'pb-plan-history' },
                historyRows.map((plan) =>
                  h(
                    'button',
                    {
                      key: plan.id,
                      type: 'button',
                      className: 'pb-plan-history-row',
                      onClick: () => jump(plan),
                    },
                    h(
                      'span',
                      { className: 'pb-plan-history-range' },
                      plan.kind === 'month' ? monthTitle(plan.start, locale) : `${plan.start} ~ ${plan.end}`,
                    ),
                    h('span', { className: 'pb-plan-history-goal' }, plan.goal || t('plans.noGoal')),
                    h(
                      'span',
                      { className: 'pb-badge violet' },
                      t('plans.objectivesDone', {
                        done: plan.objectives.filter((objective) => objective.done).length,
                        total: plan.objectives.length,
                      }),
                    ),
                  ),
                ),
              ),
        ),
      ),
    ),
  );
}

/** Shift helper used by the host page's period navigation. */
export function shiftAnchor(kind, anchor, direction) {
  return kind === 'month' ? shiftMonth(anchor, direction) : addDays(anchor, direction * 7);
}