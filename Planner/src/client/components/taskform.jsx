/** Task and recurring-plan forms (rendered inside a modal by the shell). */
import { createElement as h, useEffect, useRef, useState } from 'react';
import { IconWarning } from '../icons.jsx';
import { Btn, Field, Seg, Select, TextArea, TextInput } from '../ui.jsx';
import { TopicSelect } from './topicpicker.jsx';

const PRIORITY_OPTIONS = (t) => [
  { value: '0', label: t('priority.0') },
  { value: '1', label: `P1 · ${t('priority.1')}` },
  { value: '2', label: `P2 · ${t('priority.2')}` },
  { value: '3', label: `P3 · ${t('priority.3')}` },
];

const STATUS_OPTIONS = (t) => [
  { value: 'todo', label: t('status.todo') },
  { value: 'doing', label: t('status.doing') },
  { value: 'done', label: t('status.done') },
  { value: 'missed', label: t('status.missed') },
  { value: 'canceled', label: t('status.canceled') },
];

function FormError({ message }) {
  if (!message) return null;
  return h('div', { className: 'pb-notice warn', style: { marginBottom: 10 } }, h(IconWarning, { size: 13 }), ' ', message);
}

export function TaskForm({ task, defaultDate, topics, t, onSave, onClose }) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [date, setDate] = useState(task?.date ?? defaultDate);
  const [time, setTime] = useState(task?.time ?? '');
  const [duration, setDuration] = useState(task?.durationMinutes ?? '');
  const [topicId, setTopicId] = useState(task?.topicId ?? '');
  const [priority, setPriority] = useState(String(task?.priority ?? 0));
  const [status, setStatus] = useState(task?.status ?? 'todo');
  const [description, setDescription] = useState(task?.description ?? '');
  const [note, setNote] = useState(task?.note ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!title.trim()) {
      setError(t('task.titleRequired'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSave({
        ...(task ? { id: task.id } : {}),
        title: title.trim(),
        date,
        time: time || null,
        durationMinutes: duration === '' ? null : Number(duration),
        topicId: topicId || null,
        priority: Number(priority),
        status,
        description: description.trim(),
        note: note.trim(),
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
    h(FormError, { message: error }),
    h(Field, { label: t('task.title'), required: true }, h(TextInput, {
      value: title,
      autoFocus: true,
      placeholder: t('routine.titlePlaceholder'),
      onChange: (event) => setTitle(event.target.value),
      onKeyDown: (event) => {
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit();
      },
    })),
    h(
      'div',
      { className: 'pb-form-grid' },
      h(Field, { label: t('common.date') }, h(TextInput, { type: 'date', value: date, onChange: (event) => setDate(event.target.value) })),
      h(Field, { label: t('common.time') }, h(TextInput, { type: 'time', value: time, onChange: (event) => setTime(event.target.value) })),
      h(Field, { label: t('common.duration') }, h(TextInput, {
        type: 'number',
        min: 1,
        max: 1440,
        value: duration,
        placeholder: t('unit.minute'),
        onChange: (event) => setDuration(event.target.value),
      })),
      h(Field, { label: t('common.priority') }, h(Select, {
        value: priority,
        options: PRIORITY_OPTIONS(t),
        onChange: (event) => setPriority(event.target.value),
      })),
    ),
    h(Field, { label: t('common.topic') }, h(TopicSelect, {
      value: topicId,
      topics,
      t,
      onChange: (value) => setTopicId(value ?? ''),
    })),
    h(Field, { label: t('common.status') }, h(Select, {
      value: status,
      options: STATUS_OPTIONS(t),
      onChange: (event) => setStatus(event.target.value),
    })),
    h(Field, { label: t('common.description') }, h(TextArea, {
      value: description,
      rows: 3,
      placeholder: t('common.optional'),
      onChange: (event) => setDescription(event.target.value),
    })),
    h(Field, { label: t('task.note') }, h(TextArea, {
      value: note,
      rows: 2,
      placeholder: t('task.notePlaceholder'),
      onChange: (event) => setNote(event.target.value),
    })),
    h(
      'div',
      { className: 'pb-modal-actions' },
      h(Btn, { onClick: onClose, disabled: busy }, t('common.cancel')),
      h(Btn, { variant: 'primary', onClick: submit, disabled: busy }, busy ? t('common.saving') : t('common.save')),
    ),
  );
}

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

export function RoutineForm({ routine, defaultDate, defaultTopicId, topics, t, locale, scopeDate, initialScope, occurrence, onSave, onClose }) {
  const editing = Boolean(routine);
  // Editing one occurrence starts from that occurrence's own values (record
  // overrides merged with the rule), not from the rule: otherwise saving would
  // overwrite the occurrence's note/description with the plan's.
  const editingOccurrence = editing && initialScope === 'instance' && occurrence ? occurrence : null;
  const [title, setTitle] = useState(editingOccurrence?.title ?? routine?.title ?? '');
  const [topicId, setTopicId] = useState(editingOccurrence?.topicId ?? routine?.topicId ?? defaultTopicId ?? '');
  const [description, setDescription] = useState(editingOccurrence?.description ?? routine?.description ?? '');
  const [note, setNote] = useState(editingOccurrence?.note ?? routine?.note ?? '');
  const [time, setTime] = useState(editingOccurrence?.time ?? routine?.time ?? '');
  const [duration, setDuration] = useState(editingOccurrence?.durationMinutes ?? routine?.durationMinutes ?? '');
  const [priority, setPriority] = useState(String(editingOccurrence?.priority ?? routine?.priority ?? 0));
  const [kind, setKind] = useState(routine?.recurrence?.kind ?? 'daily');
  const [weekdays, setWeekdays] = useState(routine?.recurrence?.weekdays ?? [1]);
  const [dayOfMonth, setDayOfMonth] = useState(routine?.recurrence?.dayOfMonth ?? 1);
  const [everyDays, setEveryDays] = useState(routine?.recurrence?.everyDays ?? 2);
  const [start, setStart] = useState(routine?.start ?? defaultDate);
  const [end, setEnd] = useState(routine?.end ?? '');
  const [active, setActive] = useState(routine?.active !== false);
  const [scope, setScope] = useState(initialScope ?? 'all');
  const [scopeDay, setScopeDay] = useState(scopeDate ?? defaultDate);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const instanceOnly = editing && scope === 'instance';
  const previousScope = useRef(scope);

  // Switching between "this occurrence" and the rule re-seeds the editable
  // fields from the matching source, so the form always shows what it edits.
  useEffect(() => {
    if (previousScope.current === scope) return;
    previousScope.current = scope;
    const source = scope === 'instance' && occurrence ? occurrence : routine;
    if (!source) return;
    setTitle(source.title ?? '');
    setDescription(source.description ?? '');
    setNote(source.note ?? '');
    setTime(source.time ?? '');
    setDuration(source.durationMinutes ?? '');
    setPriority(String(source.priority ?? 0));
    setTopicId(source.topicId ?? '');
  }, [scope, occurrence, routine]);

  const toggleWeekday = (day) => {
    setWeekdays((current) => (current.includes(day) ? current.filter((value) => value !== day) : [...current, day].sort()));
  };

  const submit = async () => {
    if (!title.trim()) {
      setError(t('routine.titleRequired'));
      return;
    }
    if (kind === 'weekly' && weekdays.length === 0) {
      setError(t('routine.weekdaysRequired'));
      return;
    }
    if (end && end < start && !instanceOnly) {
      setError(t('routine.rangeError'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSave({
        ...(editing ? { id: routine.id } : {}),
        title: title.trim(),
        topicId: topicId || null,
        description: description.trim(),
        note: note.trim(),
        time: time || null,
        durationMinutes: duration === '' ? null : Number(duration),
        priority: Number(priority),
        active,
        start,
        end: end || null,
        recurrence: { kind, weekdays, dayOfMonth: Number(dayOfMonth), everyDays: Number(everyDays) },
        scope: editing ? scope : 'all',
        date: editing ? scopeDay : start,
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
    h(FormError, { message: error }),
    h(Field, { label: t('routine.title'), required: true }, h(TextInput, {
      value: title,
      autoFocus: true,
      placeholder: t('routine.titlePlaceholder'),
      onChange: (event) => setTitle(event.target.value),
    })),
    h(Field, { label: t('common.topic') }, h(TopicSelect, {
      value: topicId,
      topics,
      t,
      onChange: (value) => setTopicId(value ?? ''),
    })),
    h(
      'div',
      { className: 'pb-form-grid' },
      h(Field, { label: t('routine.time') }, h(TextInput, { type: 'time', value: time, onChange: (event) => setTime(event.target.value) })),
      h(Field, { label: t('routine.duration') }, h(TextInput, {
        type: 'number',
        min: 1,
        max: 1440,
        value: duration,
        placeholder: t('unit.minute'),
        onChange: (event) => setDuration(event.target.value),
      })),
      h(Field, { label: t('common.priority') }, h(Select, {
        value: priority,
        options: PRIORITY_OPTIONS(t),
        onChange: (event) => setPriority(event.target.value),
      })),
    ),
    h(Field, { label: t('routine.kind') }, h(Seg, {
      value: kind,
      onChange: setKind,
      options: [
        { value: 'daily', label: t('routine.daily') },
        { value: 'weekly', label: t('routine.weekly') },
        { value: 'monthly', label: t('routine.monthly') },
        { value: 'interval', label: t('routine.interval') },
      ],
    })),
    instanceOnly
      ? h('div', { className: 'pb-notice info' }, t('routine.scopeHint'))
      : h(
          'div',
          null,
          kind === 'weekly'
            ? h(
                Field,
                { label: t('routine.weekdays') },
                h(
                  'div',
                  { className: 'pb-weekday-picker' },
                  WEEKDAYS.map((day) =>
                    h(
                      'button',
                      {
                        key: day,
                        type: 'button',
                        className: `pb-weekday${weekdays.includes(day) ? ' on' : ''}`,
                        onClick: () => toggleWeekday(day),
                      },
                      t(`weekday.short.${day}`),
                    ),
                  ),
                ),
              )
            : null,
          kind === 'monthly'
            ? h(Field, { label: t('routine.dayOfMonth') }, h(TextInput, {
                type: 'number',
                min: 1,
                max: 31,
                value: dayOfMonth,
                onChange: (event) => setDayOfMonth(event.target.value),
              }))
            : null,
          kind === 'interval'
            ? h(
                Field,
                { label: t('routine.everyDays'), hint: t('routine.intervalHint') },
                h('div', { className: 'pb-row' }, h(TextInput, {
                  type: 'number',
                  min: 1,
                  max: 365,
                  value: everyDays,
                  style: { width: 90 },
                  onChange: (event) => setEveryDays(event.target.value),
                }), h('span', { className: 'pb-hint' }, t('routine.everyDaysUnit'))),
              )
            : null,
          h(
            'div',
            { className: 'pb-form-grid' },
            h(Field, { label: t('routine.start') }, h(TextInput, { type: 'date', value: start, onChange: (event) => setStart(event.target.value) })),
            h(Field, { label: t('routine.end'), hint: t('routine.endHint') }, h(TextInput, { type: 'date', value: end, onChange: (event) => setEnd(event.target.value) })),
          ),
        ),
    editing
      ? h(
          'div',
          { className: 'pb-scope-box' },
          h(Field, { label: t('routine.scope') }, h(Seg, {
            value: scope,
            onChange: setScope,
            options: [
              { value: 'instance', label: t('routine.scope.instance') },
              { value: 'future', label: t('routine.scope.future') },
              { value: 'all', label: t('routine.scope.all') },
            ],
          })),
          scope !== 'all'
            ? h(Field, { label: t('routine.scopeDate') }, h(TextInput, {
                type: 'date',
                value: scopeDay,
                onChange: (event) => setScopeDay(event.target.value),
              }))
            : null,
          h('div', { className: 'pb-hint' }, t('routine.scopeHint')),
        )
      : null,
    h(Field, { label: instanceOnly ? t('routine.noteInstance') : t('routine.note') }, h(TextArea, {
      value: note,
      rows: 2,
      placeholder: t('routine.notePlaceholder'),
      onChange: (event) => setNote(event.target.value),
    })),
    h(Field, { label: t('common.description') }, h(TextArea, {
      value: description,
      rows: 2,
      placeholder: t('common.optional'),
      onChange: (event) => setDescription(event.target.value),
    })),
    h(
      'label',
      { className: 'pb-switch-row' },
      h('input', { type: 'checkbox', checked: active, onChange: (event) => setActive(event.target.checked) }),
      h('span', null, t('routine.active')),
    ),
    h(
      'div',
      { className: 'pb-modal-actions' },
      h(Btn, { onClick: onClose, disabled: busy }, t('common.cancel')),
      h(Btn, { variant: 'primary', onClick: submit, disabled: busy }, busy ? t('common.saving') : t('common.save')),
    ),
  );
}