/** One agenda item (task or recurring occurrence) with inline status and note editing. */
import { createElement as h, useState } from 'react';
import { formatTime } from '../dates.js';
import { IconClock, IconEdit, IconRepeat, IconTrash, IconJournal } from '../icons.jsx';
import { Btn, Check, Popover, PriorityMark, StatusMenu, TextArea, TextInput } from '../ui.jsx';
import { TopicDot } from './topicpicker.jsx';

function metaBits(item, settings, t) {
  const bits = [];
  if (item.time) {
    bits.push(
      h('span', { className: 'pb-meta-item', key: 'time' }, h(IconClock, { size: 12 }), formatTime(item.time, settings?.timeFormat)),
    );
  }
  if (item.durationMinutes) {
    const hours = Math.floor(item.durationMinutes / 60);
    const minutes = item.durationMinutes % 60;
    bits.push(
      h(
        'span',
        { className: 'pb-meta-item', key: 'duration' },
        hours > 0 ? t('unit.hoursMinutes', { hours, minutes }) : t('unit.minutes', { count: minutes }),
      ),
    );
  }
  if (item.kind === 'routine') {
    bits.push(h('span', { className: 'pb-meta-item', key: 'routine' }, h(IconRepeat, { size: 11 }), t('task.routine')));
  }
  if (item.deferredFrom) {
    bits.push(h('span', { className: 'pb-meta-item', key: 'deferred' }, t('task.deferredTimes', { count: item.deferredCount })));
  }
  if (item.movedTo) {
    bits.push(h('span', { className: 'pb-badge amber', key: 'moved' }, t('task.deferred', { date: item.movedTo })));
  }
  if (item.overdue) {
    bits.push(h('span', { className: 'pb-badge coral', key: 'overdue' }, t('task.overdue')));
  }
  return bits;
}

export function TaskItem({ item, topics, settings, t, locale, actions, showDate, showKind }) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState(item.note ?? '');
  const [deferOpen, setDeferOpen] = useState(false);
  const topic = (topics ?? []).find((entry) => entry.id === item.topicId);

  const toggle = () => {
    actions.setItemStatus(item, item.status === 'done' ? 'todo' : 'done');
  };

  const saveNote = async () => {
    await actions.saveItemNote(item, noteDraft);
    setNoteOpen(false);
  };

  return h(
    'div',
    { className: `pb-task status-${item.status}${noteOpen ? ' note-open' : ''}` },
    h('span', { className: 'pb-task-check' }, h(Check, { state: item.status, onClick: toggle, label: t('task.changeStatus') })),
    h(
      'div',
      { className: 'pb-task-main' },
      h(
        'div',
        { className: 'pb-task-title' },
        item.priority ? h(PriorityMark, { priority: item.priority, t }) : null,
        h('span', null, item.title),
      ),
      h(
        'div',
        { className: 'pb-task-meta' },
        showKind
          ? h(
              'span',
              { className: `pb-kind${item.kind === 'routine' ? ' routine' : ''}` },
              item.kind === 'routine' ? t('task.kindRoutine') : t('task.kindTask'),
            )
          : null,
        showDate ? h('span', { className: 'pb-meta-item' }, item.date) : null,
        ...metaBits(item, settings, t),
        topic
          ? h('span', { className: 'pb-task-topic' }, h(TopicDot, { topic, size: 7 }), topic.name)
          : item.kind === 'task'
            ? h('span', { className: 'pb-meta-item' }, t('common.uncategorized'))
            : null,
        item.note && !noteOpen
          ? h(
              'button',
              {
                type: 'button',
                className: 'pb-note-link',
                onClick: () => {
                  setNoteDraft(item.note ?? '');
                  setNoteOpen(true);
                },
              },
              t('task.note'),
            )
          : null,
      ),
      item.note && !noteOpen ? h('div', { className: 'pb-task-note' }, item.note) : null,
      noteOpen
        ? h(
            'div',
            { className: 'pb-note-editor' },
            h(TextArea, {
              value: noteDraft,
              autoFocus: true,
              placeholder: t('task.notePlaceholder'),
              onChange: (event) => setNoteDraft(event.target.value),
            }),
            h('div', { className: 'pb-hint' }, t('task.statusAndNote')),
            h(
              'div',
              { className: 'pb-row' },
              h(Btn, { size: 'sm', onClick: () => setNoteOpen(false) }, t('common.cancel')),
              h(Btn, { size: 'sm', variant: 'primary', onClick: saveNote }, t('task.noteSave')),
            ),
          )
        : null,
    ),
    h(
      'div',
      { className: 'pb-task-side' },
      h(StatusMenu, { status: item.status, t, align: 'right', onPick: (status) => actions.setItemStatus(item, status) }),
      h(
        'div',
        { className: 'pb-task-tools' },
        h(
          'button',
          {
            type: 'button',
            className: 'pb-btn icon ghost sm',
            title: t('task.note'),
            'aria-label': t('task.note'),
            onClick: () => {
              setNoteDraft(item.note ?? '');
              setNoteOpen((value) => !value);
            },
          },
          h(IconJournal, { size: 13 }),
        ),
        h(
          Popover,
          {
            align: 'right',
            width: 240,
            trigger: ({ toggle: toggleDefer }) =>
              h(
                'button',
                {
                  type: 'button',
                  className: 'pb-btn icon ghost sm',
                  title: t('task.defer'),
                  'aria-label': t('task.defer'),
                  onClick: () => {
                    setDeferOpen(true);
                    toggleDefer();
                  },
                },
                h(IconClock, { size: 13 }),
              ),
            children: ({ close }) =>
              h(
                'div',
                { className: 'pb-defer-pop' },
                h('div', { className: 'pb-hint' }, t('task.deferTo')),
                h(DeferForm, {
                  item,
                  t,
                  onCancel: close,
                  onConfirm: async (date) => {
                    close();
                    setDeferOpen(false);
                    await actions.deferItem(item, date);
                  },
                }),
              ),
          },
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'pb-btn icon ghost sm',
            title: t('common.edit'),
            'aria-label': t('common.edit'),
            onClick: () => actions.editItem(item),
          },
          h(IconEdit, { size: 13 }),
        ),
        item.kind === 'task'
          ? h(
              'button',
              {
                type: 'button',
                className: 'pb-btn icon ghost sm danger',
                title: t('task.delete'),
                'aria-label': t('task.delete'),
                onClick: () => actions.confirmDeleteItem(item),
              },
              h(IconTrash, { size: 13 }),
            )
          : null,
      ),
    ),
  );
}

function DeferForm({ item, t, onCancel, onConfirm }) {
  const [date, setDate] = useState(item.date);
  return h(
    'div',
    { className: 'pb-row', style: { marginTop: 6 } },
    h(TextInput, { type: 'date', value: date, autoFocus: true, onChange: (event) => setDate(event.target.value) }),
    h(Btn, { size: 'sm', onClick: onCancel }, t('common.cancel')),
    h(
      Btn,
      {
        size: 'sm',
        variant: 'primary',
        disabled: !date || date === item.date,
        onClick: () => onConfirm(date),
      },
      t('common.confirm'),
    ),
  );
}