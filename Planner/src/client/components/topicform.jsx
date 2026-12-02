/** Create/edit a research topic, including its Markdown folder. */
import { createElement as h, useState } from 'react';
import { IconFolder, IconWarning } from '../icons.jsx';
import { Btn, Field, Select, TextArea, TextInput } from '../ui.jsx';
import { TOPIC_STATUS_KEYS } from './topicpicker.jsx';

const PRIORITY_OPTIONS = (t) => [
  { value: '1', label: `P1 · ${t('priority.1')}` },
  { value: '2', label: `P2 · ${t('priority.2')}` },
  { value: '3', label: `P3 · ${t('priority.3')}` },
];

export function TopicForm({ topic, t, today, onSave, onBrowseFolder, onClose }) {
  const [name, setName] = useState(topic?.name ?? '');
  const [description, setDescription] = useState(topic?.description ?? '');
  const [goal, setGoal] = useState(topic?.goal ?? '');
  const [status, setStatus] = useState(topic?.status ?? 'planning');
  const [priority, setPriority] = useState(String(topic?.priority ?? 2));
  const [startDate, setStartDate] = useState(topic?.startDate || today);
  const [folder, setFolder] = useState(topic?.folder ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim()) {
      setError(t('topic.nameRequired'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSave({
        ...(topic ? { id: topic.id } : {}),
        name: name.trim(),
        description: description.trim(),
        goal: goal.trim(),
        status,
        priority: Number(priority),
        startDate: startDate || '',
        folder: folder.trim(),
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  return h(
    'div',
    null,
    error ? h('div', { className: 'pb-notice warn', style: { marginBottom: 10 } }, h(IconWarning, { size: 13 }), ' ', error) : null,
    h(Field, { label: t('topic.name'), required: true }, h(TextInput, {
      value: name,
      autoFocus: true,
      onChange: (event) => setName(event.target.value),
      placeholder: t('topic.namePlaceholder'),
    })),
    h(Field, { label: t('topic.description') }, h(TextArea, {
      value: description,
      rows: 3,
      onChange: (event) => setDescription(event.target.value),
    })),
    h(Field, { label: t('topic.goal') }, h(TextArea, {
      value: goal,
      rows: 2,
      onChange: (event) => setGoal(event.target.value),
    })),
    h(
      'div',
      { className: 'pb-form-grid' },
      h(Field, { label: t('topic.status') }, h(Select, {
        value: status,
        options: TOPIC_STATUS_KEYS.map((key) => ({ value: key, label: t(`topic.status.${key}`) })),
        onChange: (event) => setStatus(event.target.value),
      })),
      h(Field, { label: t('common.priority') }, h(Select, {
        value: priority,
        options: PRIORITY_OPTIONS(t),
        onChange: (event) => setPriority(event.target.value),
      })),
    ),
    h(Field, { label: t('topic.start') }, h(TextInput, {
      type: 'date',
      value: startDate,
      onChange: (event) => setStartDate(event.target.value),
    })),
    h(
      Field,
      { label: t('topic.folder'), wide: true, hint: t('topic.folderHint') },
      h(
        'div',
        { className: 'pb-folder-field' },
        h('div', { className: 'pb-folder-value' }, h(IconFolder, { size: 14 }), h('code', null, folder || t('topic.folderNone'))),
        h(
          'button',
          {
            type: 'button',
            className: 'pb-btn sm',
            onClick: () => onBrowseFolder?.(folder, (picked) => setFolder(picked)),
          },
          t('topic.chooseFolder'),
        ),
      ),
    ),
    h(
      'div',
      { className: 'pb-modal-actions' },
      h(Btn, { onClick: onClose, disabled: busy }, t('common.cancel')),
      h(Btn, { variant: 'primary', onClick: submit, disabled: busy }, busy ? t('common.saving') : t('common.save')),
    ),
  );
}