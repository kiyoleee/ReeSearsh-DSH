/** Settings: display, storage, status semantics, backup/restore and about. */
import { createElement as h, useEffect, useRef, useState } from 'react';
import { IconDownload, IconFile, IconFolder, IconJournal, IconUpload, IconWarning } from '../icons.jsx';
import { Btn, Card, Field, PageShell, Seg, Select, Spinner, StatusPill, TextInput, STATUS_KEYS } from '../ui.jsx';

const WEEK_STARTS = [1, 2, 3, 4, 5, 6, 7];
const VIEW_KEYS = ['today', 'month', 'week', 'day'];
const DATE_KEYS = ['iso', 'zh', 'slash'];
const TIME_KEYS = ['24h', '12h'];

function messageOf(failure) {
  return failure instanceof Error ? failure.message : String(failure);
}

/**
 * The shell opens `actions.confirm` dialogs but exposes no action to close them again;
 * its Modal closes on Escape. Dismiss the confirmation we opened once the restore
 * succeeded, so the dialog does not linger over the restored data.
 */
function dismissTopModal() {
  if (typeof document === 'undefined' || typeof KeyboardEvent !== 'function') return;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}

export function SettingsPage({ state, settings, today, stateFile, t, actions }) {
  const current = settings ?? {};
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [stateDirDraft, setStateDirDraft] = useState(current.stateDir ?? '');
  const [topicsRootDraft, setTopicsRootDraft] = useState(current.topicsRoot ?? '');
  const [backupDirDraft, setBackupDirDraft] = useState(current.backupDir ?? '');
  const fileRef = useRef(null);
  const restoreBusy = useRef(false);

  useEffect(() => {
    setStateDirDraft(settings?.stateDir ?? '');
    setTopicsRootDraft(settings?.topicsRoot ?? '');
    setBackupDirDraft(settings?.backupDir ?? '');
  }, [settings?.stateDir, settings?.topicsRoot, settings?.backupDir]);

  const save = async (patch, key) => {
    if (saving) return;
    setSaving(key);
    setError('');
    try {
      await actions.setSettings(patch);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setSaving('');
    }
  };

  const runBackup = async () => {
    if (saving) return;
    setSaving('backup');
    setError('');
    try {
      await actions.backup();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setSaving('');
    }
  };

  const pickFile = () => fileRef.current?.click();

  const handleFile = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setReading(true);
    const reader = new FileReader();
    reader.onload = () => {
      setReading(false);
      let parsed;
      try {
        parsed = JSON.parse(String(reader.result ?? ''));
      } catch {
        setError(t('settingsPage.badBackup'));
        return;
      }
      const raw = parsed && typeof parsed === 'object' ? parsed.state ?? parsed : null;
      const looksValid = Boolean(
        raw &&
          typeof raw === 'object' &&
          (Array.isArray(raw.topics) ||
            Array.isArray(raw.routines) ||
            Array.isArray(raw.tasks) ||
            raw.daily ||
            raw.reports),
      );
      if (!looksValid) {
        setError(t('settingsPage.badBackup'));
        return;
      }
      actions.confirm(
        t('settings.restoreConfirm'),
        t('settings.restoreBody'),
        async () => {
          if (restoreBusy.current) return;
          restoreBusy.current = true;
          setSaving('restore');
          setError('');
          let restored = false;
          try {
            await actions.restore(parsed);
            restored = true;
          } catch (failure) {
            const message = messageOf(failure);
            setError(message);
            actions.notify(message, 'error');
            throw failure;
          } finally {
            restoreBusy.current = false;
            setSaving('');
          }
          if (restored) dismissTopModal();
        },
        { danger: true, confirmLabel: t('settings.restore') },
      );
    };
    reader.onerror = () => {
      setReading(false);
      setError(t('settingsPage.readFailed'));
    };
    reader.readAsText(file);
  };

  const browse = (initialPath, applyPath) => {
    actions.chooseFolder(initialPath || '', (picked) => applyPath(picked));
  };

  const sameAs = (draft, value) => String(draft ?? '').trim() === String(value ?? '');

  const topics = state?.topics ?? [];
  const routines = (state?.routines ?? []).filter((routine) => !routine.deletedAt);
  const tasks = state?.tasks ?? [];

  const aboutRow = (label, value) =>
    h(
      'div',
      { key: label, className: 'pb-about-row' },
      h('span', null, label),
      h('div', null, value),
    );

  return h(
    PageShell,
    {
      title: t('settings.title'),
      subtitle: t('settingsPage.subtitle'),
      actions: saving
        ? h('span', { className: 'pb-settings-saving' }, h(Spinner, { size: 'sm' }), t('common.saving'))
        : null,
    },
    h(
      'div',
      { className: 'pb-settings' },
      error
        ? h(
            'div',
            { className: 'pb-notice warn', role: 'alert' },
            h(IconWarning, { size: 14 }),
            h('span', { className: 'pb-grow' }, error),
            h(Btn, { size: 'sm', variant: 'ghost', onClick: () => setError('') }, t('common.dismiss')),
          )
        : null,

      /* ------------------------------------------------------- display */
      h(
        Card,
        { title: t('settings.section.display'), hint: t('settingsPage.displayHint') },
        h(
          'div',
          { className: 'pb-settings-grid' },
          h(
            Field,
            { wide: true, label: t('settings.weekStart'), hint: t('settings.weekStartHint') },
            h(Select, {
              value: String(current.weekStartsOn ?? 1),
              disabled: Boolean(saving),
              options: WEEK_STARTS.map((weekday) => ({ value: String(weekday), label: t(`weekday.${weekday}`) })),
              onChange: (event) => save({ weekStartsOn: Number(event.target.value) }, 'weekStart'),
            }),
          ),
          h(
            Field,
            { wide: true, label: t('settings.defaultView'), hint: t('settingsPage.defaultViewHint') },
            h(Select, {
              value: current.defaultView ?? 'today',
              disabled: Boolean(saving),
              options: VIEW_KEYS.map((view) => ({ value: view, label: t(`settings.defaultView.${view}`) })),
              onChange: (event) => save({ defaultView: event.target.value }, 'defaultView'),
            }),
          ),
          h(
            Field,
            { wide: true, label: t('settings.dateFormat'), hint: t('settingsPage.dateFormatHint') },
            h(Seg, {
              value: current.dateFormat ?? 'zh',
              label: t('settings.dateFormat'),
              options: DATE_KEYS.map((format) => ({ value: format, label: t(`settings.dateFormat.${format}`) })),
              onChange: (value) => save({ dateFormat: value }, 'dateFormat'),
            }),
          ),
          h(
            Field,
            { wide: true, label: t('settings.timeFormat'), hint: t('settingsPage.timeFormatHint') },
            h(Seg, {
              value: current.timeFormat ?? '24h',
              label: t('settings.timeFormat'),
              options: TIME_KEYS.map((format) => ({ value: format, label: t(`settings.timeFormat.${format}`) })),
              onChange: (value) => save({ timeFormat: value }, 'timeFormat'),
            }),
          ),
        ),
      ),

      /* ------------------------------------------------------- storage */
      h(
        Card,
        { title: t('settings.section.storage'), hint: t('settingsPage.storageHint') },
        h(
          'div',
          { className: 'pb-setting-block' },
          h('div', { className: 'pb-setting-block-title' }, t('settingsPage.stateFileNow')),
          h(
            'div',
            { className: 'pb-settings-path' },
            h(IconFile, { size: 14 }),
            h('code', null, stateFile || t('common.none')),
          ),
          h(
            'div',
            { className: 'pb-settings-current' },
            current.stateDir
              ? t('settingsPage.stateDirCurrent', { path: current.stateDir })
              : t('settingsPage.stateDirDefault'),
          ),
        ),
        h(
          'div',
          { className: 'pb-setting-block' },
          h(
            Field,
            { wide: true, label: t('settings.stateDir'), hint: t('settings.stateDirHint') },
            h(
              'div',
              { className: 'pb-settings-actions' },
              h(TextInput, {
                value: stateDirDraft,
                placeholder: t('settingsPage.stateDirPlaceholder'),
                onChange: (event) => setStateDirDraft(event.target.value),
              }),
              h(
                Btn,
                {
                  size: 'sm',
                  onClick: () => browse(stateDirDraft || current.stateDir, setStateDirDraft),
                },
                h(IconFolder, { size: 13 }),
                t('settingsPage.browse'),
              ),
              h(
                Btn,
                {
                  size: 'sm',
                  variant: 'primary',
                  disabled: Boolean(saving) || sameAs(stateDirDraft, current.stateDir),
                  onClick: () => save({ stateDir: stateDirDraft.trim() }, 'stateDir'),
                },
                saving === 'stateDir' ? t('common.saving') : t('common.save'),
              ),
            ),
          ),
        ),
        h(
          'div',
          { className: 'pb-setting-block' },
          h(
            Field,
            { wide: true, label: t('settings.topicsRoot'), hint: t('settings.topicsRootHint') },
            h(
              'div',
              { className: 'pb-settings-actions' },
              h(TextInput, {
                value: topicsRootDraft,
                placeholder: t('settingsPage.topicsRootPlaceholder'),
                onChange: (event) => setTopicsRootDraft(event.target.value),
              }),
              h(
                Btn,
                {
                  size: 'sm',
                  onClick: () => browse(topicsRootDraft || current.topicsRoot, setTopicsRootDraft),
                },
                h(IconFolder, { size: 13 }),
                t('settingsPage.browse'),
              ),
              h(
                Btn,
                {
                  size: 'sm',
                  variant: 'primary',
                  disabled: Boolean(saving) || sameAs(topicsRootDraft, current.topicsRoot),
                  onClick: () => save({ topicsRoot: topicsRootDraft.trim() }, 'topicsRoot'),
                },
                saving === 'topicsRoot' ? t('common.saving') : t('common.save'),
              ),
            ),
          ),
        ),
        h(
          'div',
          { className: 'pb-setting-block' },
          h(
            Field,
            { wide: true, label: t('settings.backupDir'), hint: t('settings.backupDirHint') },
            h(
              'div',
              { className: 'pb-settings-actions' },
              h(TextInput, {
                value: backupDirDraft,
                placeholder: t('settingsPage.backupDirPlaceholder'),
                onChange: (event) => setBackupDirDraft(event.target.value),
              }),
              h(
                Btn,
                {
                  size: 'sm',
                  variant: 'primary',
                  disabled: Boolean(saving) || sameAs(backupDirDraft, current.backupDir),
                  onClick: () => save({ backupDir: backupDirDraft.trim() }, 'backupDir'),
                },
                saving === 'backupDir' ? t('common.saving') : t('common.save'),
              ),
            ),
          ),
        ),
      ),

      /* -------------------------------------------------------- status */
      h(
        Card,
        { title: t('settings.section.status'), hint: t('settings.statusHint') },
        h(
          'div',
          { className: 'pb-status-legend' },
          STATUS_KEYS.map((key) =>
            h(
              'div',
              { key, className: 'pb-status-legend-item' },
              h('div', { className: 'pb-status-legend-head' }, h(StatusPill, { status: key, t })),
              h('p', null, t(`settingsPage.status.${key}`)),
            ),
          ),
        ),
        h(
          'div',
          { className: 'pb-notice info' },
          h(IconJournal, { size: 14 }),
          ' ',
          t('settingsPage.noteRule'),
        ),
        h('div', { className: 'pb-hint' }, t('settingsPage.occurrenceRule')),
      ),

      /* -------------------------------------------------- backup/restore */
      h(
        Card,
        { title: t('settings.section.backup'), hint: t('settingsPage.backupHint') },
        h(
          'div',
          { className: 'pb-setting-block' },
          h('div', { className: 'pb-setting-block-title' }, t('settings.backup')),
          h(
            'div',
            { className: 'pb-backup-actions' },
            h(
              Btn,
              { variant: 'soft', disabled: Boolean(saving), onClick: runBackup },
              h(IconDownload, { size: 14 }),
              saving === 'backup' ? t('settingsPage.backupBusy') : t('settings.backup'),
            ),
          ),
        ),
        h(
          'div',
          { className: 'pb-setting-block' },
          h('div', { className: 'pb-setting-block-title' }, t('settings.restore')),
          h('div', { className: 'pb-hint' }, t('settings.restoreHint')),
          h(
            'div',
            { className: 'pb-backup-actions' },
            h(
              Btn,
              { disabled: Boolean(saving) || reading, onClick: pickFile },
              h(IconUpload, { size: 14 }),
              reading ? t('settingsPage.reading') : t('settings.restore'),
            ),
            h('input', {
              ref: fileRef,
              type: 'file',
              accept: '.json,application/json',
              className: 'pb-file-input',
              onChange: handleFile,
            }),
          ),
          h('div', { className: 'pb-hint' }, t('settingsPage.restoreFileHint')),
        ),
      ),

      /* ---------------------------------------------------------- about */
      h(
        Card,
        { title: t('settings.section.about') },
        h(
          'div',
          { className: 'pb-about-rows' },
          aboutRow(t('settings.plugin'), t('panel.title')),
          aboutRow(t('settingsPage.version'), '2.0.0'),
          aboutRow(
            t('settings.storageFile'),
            h('code', { className: 'pb-about-code' }, stateFile || t('common.none')),
          ),
          aboutRow(
            t('settingsPage.dataCountsLabel'),
            t('settingsPage.dataCounts', { topics: topics.length, routines: routines.length, tasks: tasks.length }),
          ),
        ),
        h('p', { className: 'pb-about-text' }, t('settings.aboutText')),
      ),
    ),
  );
}