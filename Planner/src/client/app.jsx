/** Planbook shell: rail navigation, focus topics, page routing, actions and modals. */
import { createElement as h, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';
import { FolderPicker } from './components/folderpicker.jsx';
import { TopicDot } from './components/topicpicker.jsx';
import { RoutineForm, TaskForm } from './components/taskform.jsx';
import { TopicForm } from './components/topicform.jsx';
import { IconCalendar, IconChevronLeft, IconHome, IconJournal, IconPlus, IconReport, IconSettings, IconTasks, IconTopics, IconWarning, PlannerIcon } from './icons.jsx';
import { CalendarPage } from './pages/calendar.jsx';
import { DailyPage } from './pages/daily.jsx';
import { ReportsPage } from './pages/reports.jsx';
import { SettingsPage } from './pages/settings.jsx';
import { TasksPage } from './pages/tasks.jsx';
import { TodayPage } from './pages/today.jsx';
import { TopicsPage } from './pages/topics.jsx';
import { Btn, Modal, Spinner, Toast } from './ui.jsx';

const NAV = [
  { id: 'today', label: 'nav.today', Page: TodayPage, icon: IconHome },
  { id: 'calendar', label: 'nav.calendar', Page: CalendarPage, icon: IconCalendar },
  { id: 'tasks', label: 'nav.tasks', Page: TasksPage, icon: IconTasks },
  { id: 'topics', label: 'nav.topics', Page: TopicsPage, icon: IconTopics },
  { id: 'daily', label: 'nav.daily', Page: DailyPage, icon: IconJournal },
  { id: 'reports', label: 'nav.reports', Page: ReportsPage, icon: IconReport },
  { id: 'settings', label: 'nav.settings', Page: SettingsPage, icon: IconSettings },
];

const PAGE_BY_ID = Object.fromEntries(NAV.map((entry) => [entry.id, entry.Page]));

function weeklyRateLabel(focus, t) {
  if (!focus) return t('common.empty');
  if (focus.weekTotal === 0) return t('topic.progressEmpty');
  return `${focus.weekDone}/${focus.weekTotal} · ${focus.rate}%`;
}

export function PlanbookPage({ t, getLocale, closePanel }) {
  const locale = (typeof getLocale === 'function' ? getLocale() : getLocale) === 'en' ? 'en' : 'zh';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState('today');
  const [params, setParams] = useState({});
  const [revision, setRevision] = useState(0);
  const [modals, setModals] = useState([]);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(0);
  const initialised = useRef(false);

  const notify = useCallback((message, tone) => {
    if (!message) return;
    setToast({ message, tone });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), tone === 'error' ? 5200 : 2600);
  }, []);

  const apply = useCallback((result) => {
    if (!result?.state) return result;
    setData((current) => ({
      state: result.state,
      today: result.today ?? current?.today ?? result.state.updatedAt?.slice(0, 10),
      focus: result.focus ?? current?.focus ?? [],
      stateFile: result.stateFile ?? current?.stateFile ?? result.state.stateFile ?? '',
      serverTime: result.serverTime ?? current?.serverTime,
    }));
    setRevision((value) => value + 1);
    return result;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const boot = await api.bootstrap();
      setData(boot);
      if (!initialised.current) {
        initialised.current = true;
        const view = boot.state?.settings?.defaultView ?? 'today';
        if (view === 'month' || view === 'week' || view === 'day') {
          setPage('calendar');
          setParams({ view });
        }
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const navigate = useCallback((nextPage, nextParams = {}) => {
    setPage(nextPage);
    setParams(nextParams);
    setRevision((value) => value + 1);
    window.requestAnimationFrame(() => {
      document.querySelector('.pb-content')?.scrollTo?.({ top: 0 });
    });
  }, []);

  const closeModal = useCallback(() => setModals((current) => current.slice(0, -1)), []);
  const openModal = useCallback((modal) => setModals((current) => [...current, modal]), []);

  const run = useCallback(
    async (work, successMessage) => {
      try {
        const result = await work();
        apply(result);
        if (successMessage) notify(successMessage);
        return result;
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure), 'error');
        throw failure;
      }
    },
    [apply, notify],
  );

  const state = data?.state;
  const topics = state?.topics ?? [];

  const openTask = useCallback((task, date) => openModal({ type: 'task', task, date }), [openModal]);
  const openRoutine = useCallback(
    (routine, date, initialScope, occurrence) =>
      openModal({ type: 'routine', routine, date, initialScope, occurrence }),
    [openModal],
  );

  // ------------------------------------------------------------- mutations

  const setItemStatus = useCallback(
    async (item, status) => {
      try {
        const result =
          item.kind === 'task'
            ? await api.setTaskStatus(item.taskId, status)
            : await api.instance({ routineId: item.routineId, date: item.date, status });
        apply(result);
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure), 'error');
        throw failure;
      }
    },
    [apply, notify],
  );

  const saveItemNote = useCallback(
    async (item, note) => {
      try {
        const result =
          item.kind === 'task'
            ? await api.setTaskNote(item.taskId, note)
            : await api.instance({ routineId: item.routineId, date: item.date, note });
        apply(result);
        notify(t('task.noteSaved'));
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure), 'error');
        throw failure;
      }
    },
    [apply, notify, t],
  );

  const deferItem = useCallback(
    async (item, date) => {
      try {
        let result;
        if (item.kind === 'task') {
          result = await api.deferTask(item.taskId, date);
        } else {
          // A recurring occurrence is tied to its date: record the postponement
          // and carry a real one-off task onto the target date.
          await api.instance({
            routineId: item.routineId,
            date: item.date,
            status: item.status === 'done' ? 'done' : 'missed',
            movedTo: date,
          });
          result = await api.addTask({
            title: item.title,
            date,
            time: item.time,
            topicId: item.topicId,
            priority: item.priority,
            durationMinutes: item.durationMinutes,
            description: item.description,
            note: item.note
              ? `${item.note}\n\n${t('task.deferredNote', { date: item.date })}`
              : t('task.deferredNote', { date: item.date }),
          });
        }
        apply(result);
        notify(t('task.deferredDone', { date }));
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure), 'error');
        throw failure;
      }
    },
    [apply, notify, t],
  );

  const editItem = useCallback(
    (item) => {
      if (item.kind === 'task') {
        const task = state?.tasks.find((entry) => entry.id === item.taskId);
        openTask(task ?? null, item.date);
      } else {
        const routine = state?.routines.find((entry) => entry.id === item.routineId);
        if (routine) openRoutine(routine, item.date, 'instance', item);
      }
    },
    [openRoutine, openTask, state],
  );

  const confirm = useCallback(
    (title, body, onConfirm, options = {}) => {
      openModal({ type: 'confirm', title, body, onConfirm, ...options });
    },
    [openModal],
  );

  const confirmDeleteItem = useCallback(
    (item) => {
      if (item.kind !== 'task') {
        const routine = state?.routines.find((entry) => entry.id === item.routineId);
        if (routine) openModal({ type: 'routineDelete', routine });
        return;
      }
      confirm(t('task.deleteConfirm'), t('task.deleteBody'), async () => {
        await run(() => api.deleteTask(item.taskId), t('task.deleted'));
      }, { danger: true, confirmLabel: t('common.delete') });
    },
    [confirm, run, t],
  );

  const saveTask = useCallback(
    async (payload) => {
      const result = payload.id ? await api.updateTask(payload) : await api.addTask(payload);
      apply(result);
      notify(payload.id ? t('common.saved') : t('task.added'));
      closeModal();
    },
    [apply, closeModal, notify, t],
  );

  const saveRoutine = useCallback(
    async (payload) => {
      const result = payload.id ? await api.updateRoutine(payload) : await api.addRoutine(payload);
      apply(result);
      notify(payload.id ? t('routine.updated') : t('routine.created'));
      closeModal();
    },
    [apply, closeModal, notify, t],
  );

  const deleteRoutine = useCallback(
    async (routine, purge) => {
      await run(() => api.deleteRoutine(routine.id, purge), t('routine.deleted'));
      closeModal();
    },
    [closeModal, run, t],
  );

  const toggleRoutine = useCallback(
    async (routine, active) => {
      await run(() => api.toggleRoutine(routine.id, active), active ? t('routine.resumed') : t('routine.pausedMsg'));
    },
    [run, t],
  );

  const saveTopic = useCallback(
    async (payload) => {
      const result = payload.id ? await api.updateTopic(payload) : await api.addTopic(payload);
      apply(result);
      notify(payload.id ? t('topic.updated') : t('topic.created'));
      closeModal();
      if (!payload.id && result.topic) navigate('topics', { topicId: result.topic.id });
    },
    [apply, closeModal, navigate, notify, t],
  );

  const deleteTopic = useCallback(
    (topic) => {
      confirm(
        t('topic.deleteConfirm', { name: topic.name }),
        t('topic.deleteBody'),
        async () => {
          await run(() => api.deleteTopic(topic.id), t('topic.deleted'));
          navigate('topics', {});
        },
        { danger: true, confirmLabel: t('common.delete') },
      );
    },
    [confirm, navigate, run, t],
  );

  const setTopicFocus = useCallback(
    async (topic, focus) => {
      await run(() => api.focusTopic(topic.id, focus), focus ? t('topic.focused') : t('topic.unfocused'));
    },
    [run, t],
  );

  const chooseFolder = useCallback(
    (initialPath, applyPath) => {
      openModal({ type: 'folder', initialPath, onPick: (picked) => {
        applyPath?.(picked);
        closeModal();
      } });
    },
    [closeModal, openModal],
  );

  const saveDaily = useCallback(
    async (date, payload) => {
      try {
        const result = await api.saveDaily({ date, ...payload });
        apply(result);
        notify(t('daily.saved'));
        return result;
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure), 'error');
        throw failure;
      }
    },
    [apply, notify, t],
  );

  const deleteDaily = useCallback(
    (date, after) => {
      confirm(t('daily.deleteConfirm', { date }), t('daily.deleteBody'), async () => {
        await run(() => api.deleteDaily(date), t('daily.deleted'));
        after?.();
      }, { danger: true, confirmLabel: t('common.delete') });
    },
    [confirm, run, t],
  );

  const setSettings = useCallback(
    async (patch) => {
      await run(() => api.settings(patch), t('settings.saved'));
    },
    [run, t],
  );

  const exportMarkdown = useCallback((name, text) => {
    const blob = new Blob([String(text ?? '')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${name || 'planbook'}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, []);

  const downloadJson = useCallback((name, value) => {
    const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${name || 'planbook-backup'}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, []);

  const backup = useCallback(async () => {
    try {
      const payload = await api.backup();
      downloadJson(`planbook-backup-${new Date().toISOString().slice(0, 10)}`, payload);
      notify(t('settings.backupDone'));
    } catch (failure) {
      notify(failure instanceof Error ? failure.message : String(failure), 'error');
    }
  }, [downloadJson, notify, t]);

  const restore = useCallback(
    async (payload) => {
      try {
        const result = await api.restore(payload);
        apply(result);
        const counts = result.restored ?? { topics: 0, tasks: 0 };
        notify(t('settings.restored', { topics: counts.topics, tasks: counts.tasks }));
        return result;
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure), 'error');
        throw failure;
      }
    },
    [apply, notify, t],
  );

  const toggleRestDay = useCallback(
    async (date, rest) => {
      try {
        const result = await api.setRestDay({ date, rest });
        apply(result);
        notify(rest ? t('rest.marked') : t('rest.unmarked'));
        return result;
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure), 'error');
        throw failure;
      }
    },
    [apply, notify, t],
  );

  const savePlan = useCallback(    async (payload) => {
      try {
        const result = await api.savePlan(payload);
        apply(result);
        notify(t('plans.saved'));
        return result;
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure), 'error');
        throw failure;
      }
    },
    [apply, notify, t],
  );

  const deletePlan = useCallback(
    async (plan) => {
      try {
        const result = await api.deletePlan(plan.id);
        apply(result);
        notify(t('plans.deleted'));
        return result;
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure), 'error');
        throw failure;
      }
    },
    [apply, notify, t],
  );

  const actions = useMemo(
    () => ({
      notify,
      navigate,
      closePanel,
      refresh: load,
      revision,
      openTask: (task, date) => openTask(task, date),
      openRoutine: (routine, date, scope) => openRoutine(routine, date, scope),
      openTopicModal: (topic) => openModal({ type: 'topic', topic }),
      editItem,
      setItemStatus,
      saveItemNote,
      deferItem,
      confirmDeleteItem,
      confirm,
      saveTask,
      saveRoutine,
      deleteRoutine,
      toggleRoutine,
      saveTopic,
      deleteTopic,
      setTopicFocus,
      chooseFolder,
      saveDaily,
      deleteDaily,
      savePlan,
      deletePlan,
      toggleRestDay,
      setSettings,
      exportMarkdown,
      downloadJson,
      backup,
      restore,
      applyResult: apply,
      api,
    }),
    [
      apply, backup, chooseFolder, confirm, confirmDeleteItem, deferItem, deleteDaily, deletePlan,
      toggleRestDay,
      deleteRoutine, deleteTopic, downloadJson, editItem, exportMarkdown, load, navigate, notify, openModal,
      openRoutine, openTask, restore, revision, saveDaily, saveItemNote, savePlan, saveRoutine, saveTask,
      saveTopic, setItemStatus, setSettings, setTopicFocus, toggleRoutine, closePanel,
    ],
  );

  // ---------------------------------------------------------------- modals

  const renderModal = (modal, index) => {
    const active = index === modals.length - 1;
    if (modal.type === 'task') {
      return h(
        Modal,
        {
          key: `task-${index}`,
          title: modal.task ? t('task.edit') : t('task.addTask'),
          onClose: closeModal,
          active,
        },
        h(TaskForm, {
          task: modal.task,
          defaultDate: modal.date ?? data?.today,
          topics,
          t,
          onSave: saveTask,
          onClose: closeModal,
        }),
      );
    }
    if (modal.type === 'routine') {
      return h(
        Modal,
        {
          key: `routine-${index}`,
          title: modal.routine ? t('routine.edit') : t('routine.new'),
          subtitle: modal.routine ? t('routine.scopeHint') : null,
          wide: true,
          onClose: closeModal,
          active,
        },
        h(RoutineForm, {
          routine: modal.routine,
          defaultDate: modal.date ?? data?.today,
          defaultTopicId: modal.topicId,
          topics,
          t,
          locale,
          scopeDate: modal.date ?? data?.today,
          initialScope: modal.initialScope,
          occurrence: modal.occurrence,
          onSave: saveRoutine,
          onClose: closeModal,
        }),
      );
    }
    if (modal.type === 'topic') {
      return h(
        Modal,
        { key: `topic-${index}`, title: modal.topic ? t('topic.edit') : t('topic.new'), wide: true, onClose: closeModal, active },
        h(TopicForm, {
          topic: modal.topic,
          t,
          today: data?.today,
          onSave: saveTopic,
          onBrowseFolder: chooseFolder,
          onClose: closeModal,
        }),
      );
    }
    if (modal.type === 'folder') {
      return h(
        Modal,
        { key: `folder-${index}`, title: t('topic.chooseFolder'), wide: true, onClose: closeModal, active },
        h(FolderPicker, { initialPath: modal.initialPath, t, onPick: modal.onPick, onClose: closeModal }),
      );
    }
    if (modal.type === 'confirm') {
      return h(
        Modal,
        {
          key: `confirm-${index}`,
          title: modal.title,
          onClose: closeModal,
          active,
          footer: h(
            'div',
            { className: 'pb-row', style: { width: '100%', justifyContent: 'flex-end' } },
            h(Btn, { onClick: closeModal }, t('common.cancel')),
            h(
              Btn,
              {
                variant: modal.danger ? 'danger' : 'primary',
                onClick: async () => {
                  try {
                    await modal.onConfirm();
                    // Close by identity so a stacked modal below stays intact.
                    setModals((current) => current.filter((entry) => entry !== modal));
                  } catch {
                    /* the failure was already reported; keep the dialog open */
                  }
                },
              },
              modal.confirmLabel ?? t('common.confirm'),
            ),
          ),
        },
        h('div', { className: 'pb-confirm-body' }, modal.body),
      );
    }
    if (modal.type === 'routineDelete') {
      return h(
        Modal,
        {
          key: `routineDelete-${index}`,
          title: t('routine.delete'),
          onClose: closeModal,
          active,
          footer: h(Btn, { onClick: closeModal }, t('common.cancel')),
        },
        h(
          'div',
          { className: 'pb-delete-options' },
          h(
            'button',
            {
              type: 'button',
              className: 'pb-delete-option',
              onClick: () => deleteRoutine(modal.routine, false),
            },
            h('strong', null, t('routine.deleteKeep')),
            h('span', null, t('routine.deleteKeepBody')),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'pb-delete-option danger',
              onClick: () => deleteRoutine(modal.routine, true),
            },
            h('strong', null, t('routine.deletePurge')),
            h('span', null, t('routine.deletePurgeBody')),
          ),
        ),
      );
    }
    return null;
  };

  const pageProps = {
    state,
    settings: state?.settings,
    today: data?.today,
    focus: data?.focus ?? [],
    stateFile: data?.stateFile ?? state?.stateFile ?? '',
    locale,
    t,
    actions,
    revision,
    route: { page, params },
    navigate,
  };
  const Page = PAGE_BY_ID[page] ?? TodayPage;

  const focused = (state?.topics ?? []).filter((topic) => topic.focus).sort((a, b) => a.focusOrder - b.focusOrder);

  return h(
    'div',
    { className: 'pb-root' },
    h(
      'aside',
      { className: 'pb-rail' },
      h(
        'div',
        { className: 'pb-brand' },
        h('div', { className: 'pb-brand-mark' }, h(PlannerIcon, { size: 19 })),
        h('div', null, h('div', { className: 'pb-brand-name' }, t('panel.title')), h('div', { className: 'pb-brand-tag' }, t('panel.tagline'))),
      ),
      h(
        'nav',
        { className: 'pb-nav' },
        NAV.map((entry) =>
          h(
            'button',
            {
              key: entry.id,
              type: 'button',
              className: `pb-nav-item${page === entry.id ? ' active' : ''}`,
              onClick: () => navigate(entry.id, entry.id === 'calendar' ? params : {}),
              title: t(entry.label),
            },
            h('span', { className: 'pb-nav-icon' }, h(entry.icon, { size: 16 })),
            h('span', { className: 'pb-nav-label' }, t(entry.label)),
          ),
        ),
      ),
      h('div', { className: 'pb-rail-sep' }),
      h(
        'div',
        { className: 'pb-rail-title' },
        h('span', null, t('nav.focus')),
        h('button', { type: 'button', onClick: () => navigate('topics', {}) }, t('nav.manageTopics')),
      ),
      h(
        'div',
        { className: 'pb-focus-list' },
        focused.length === 0
          ? h('div', { className: 'pb-rail-note' }, t('nav.noFocus'))
          : focused.map((topic) => {
              const progress = (data?.focus ?? []).find((entry) => entry.topicId === topic.id);
              return h(
                'button',
                {
                  key: topic.id,
                  type: 'button',
                  className: 'pb-focus-item',
                  onClick: () => navigate('topics', { topicId: topic.id }),
                  title: topic.name,
                },
                h(TopicDot, { topic, size: 9 }),
                h(
                  'div',
                  { className: 'pb-focus-body' },
                  h('div', { className: 'pb-focus-name' }, topic.name),
                  h(
                    'div',
                    { className: 'pb-focus-meta' },
                    h('span', null, progress ? weeklyRateLabel(progress, t) : t('topic.progressEmpty')),
                    progress?.todayTotal ? h('span', null, `${t('today.todayTasks')} ${progress.todayDone}/${progress.todayTotal}`) : null,
                  ),
                  h('div', { className: 'pb-focus-bar' }, h('span', { style: { width: `${progress?.rate ?? 0}%` } })),
                ),
              );
            }),
      ),
      h(
        'div',
        { className: 'pb-rail-foot' },
        h(
          Btn,
          { variant: 'ghost', size: 'sm', onClick: () => closePanel?.() },
          h(IconChevronLeft, { size: 15 }),
          h('span', null, t('nav.chat')),
        ),
        h(
          Btn,
          {
            variant: 'soft',
            size: 'sm',
            onClick: () => openTask(null, data?.today),
            title: t('task.addTask'),
          },
          h(IconPlus, { size: 15 }),
        ),
      ),
    ),
    h(
      'main',
      { className: 'pb-stage' },
      loading && !data
        ? h('div', { className: 'pb-centered' }, h(Spinner, null), ' ', t('common.loading'))
        : error && !data
          ? h(
              'div',
              { className: 'pb-centered' },
              h('div', { className: 'pb-notice warn' }, h(IconWarning, { size: 14 }), ' ', error),
              h(Btn, { variant: 'primary', onClick: load }, t('common.retry')),
            )
          : state
            ? h(Page, pageProps)
            : null,
    ),
    modals.map((modal, index) => renderModal(modal, index)),
    h(Toast, { message: toast?.message, tone: toast?.tone, onClose: () => setToast(null) }),
  );
}