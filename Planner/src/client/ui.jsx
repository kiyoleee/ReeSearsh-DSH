import { createElement as h, useCallback, useEffect, useRef, useState } from 'react';
import { IconCheck, IconClose, IconChevronDown } from './icons.jsx';

export const STATUS_KEYS = ['todo', 'doing', 'done', 'missed', 'canceled'];
export const STATUS_TONES = { todo: 'neutral', doing: 'amber', done: 'mint', missed: 'coral', canceled: 'muted' };
export const PRIORITY_TONES = { 0: 'muted', 1: 'coral', 2: 'amber', 3: 'violet' };

export function Btn({ children, variant, size, type = 'button', className = '', block, ...rest }) {
  const classes = ['pb-btn'];
  if (variant) classes.push(variant);
  if (size) classes.push(size);
  if (block) classes.push('block');
  if (className) classes.push(className);
  return h('button', { type, className: classes.join(' '), ...rest }, children);
}

export function IconBtn({ label, variant, size, className = '', children, ...rest }) {
  const classes = ['pb-btn', 'icon'];
  if (variant) classes.push(variant);
  if (size) classes.push(size);
  if (className) classes.push(className);
  return h('button', { type: 'button', className: classes.join(' '), 'aria-label': label, title: label, ...rest }, children);
}

export function Seg({ value, options, onChange, label, size }) {
  return h(
    'div',
    { className: size === 'sm' ? 'pb-seg sm' : 'pb-seg', role: 'group', 'aria-label': label },
    options.map((option) =>
      h(
        'button',
        {
          key: option.value,
          type: 'button',
          className: option.value === value ? 'active' : undefined,
          'aria-pressed': option.value === value,
          title: option.title,
          onClick: () => onChange(option.value),
        },
        option.label,
      ),
    ),
  );
}

export function Field({ label, children, wide, hint, required }) {
  return h(
    'label',
    { className: wide ? 'pb-field wide' : 'pb-field' },
    h('span', null, label, required ? h('i', { className: 'pb-req' }, '*') : null),
    h('div', null, children, hint ? h('div', { className: 'pb-hint' }, hint) : null),
  );
}

export function TextInput(props) {
  return h('input', { type: 'text', className: 'pb-input', ...props });
}

export function Select({ options, placeholder, ...rest }) {
  return h(
    'select',
    { className: 'pb-select', ...rest },
    placeholder ? h('option', { value: '' }, placeholder) : null,
    options.map((option) => h('option', { key: option.value, value: option.value }, option.label)),
  );
}

export function TextArea({ rows = 4, mono, className = '', ...rest }) {
  return h('textarea', { rows, className: `pb-textarea${mono ? ' mono' : ''}${className ? ` ${className}` : ''}`, ...rest });
}

export function Check({ state, onClick, label }) {
  const cls = ['pb-check'];
  if (state === 'done') cls.push('done');
  if (state === 'doing') cls.push('doing');
  if (state === 'missed') cls.push('missed');
  if (state === 'canceled') cls.push('canceled');
  return h(
    'button',
    {
      type: 'button',
      className: cls.join(' '),
      onClick,
      'aria-label': label,
      title: label,
      'aria-pressed': state === 'done',
    },
    state === 'done' ? h(IconCheck, { size: 11 }) : null,
  );
}

export function Badge({ tone = 'neutral', children, title }) {
  return h('span', { className: `pb-badge ${tone}`, title }, children);
}

export function StatusPill({ status, t, onClick, size }) {
  const tone = STATUS_TONES[status] ?? 'neutral';
  const label = t(`status.${status}`);
  const className = `pb-status ${tone}${size === 'sm' ? ' sm' : ''}${onClick ? ' clickable' : ''}`;
  if (!onClick) return h('span', { className, title: label }, label);
  return h('button', { type: 'button', className, onClick, title: t('task.changeStatus') }, label);
}

export function PriorityMark({ priority, t }) {
  if (!priority) return null;
  return h('span', { className: `pb-prio p${priority}`, title: t(`priority.${priority}`) }, `P${priority}`);
}

export function Progress({ value, tone = 'violet', thin }) {
  const width = Math.max(0, Math.min(100, Number(value) || 0));
  return h(
    'div',
    { className: `pb-progress${thin ? ' thin' : ''}`, role: 'progressbar', 'aria-valuenow': width, 'aria-valuemin': 0, 'aria-valuemax': 100 },
    h('span', { className: tone, style: { width: `${width}%` } }),
  );
}

export function Spinner({ size }) {
  return h('span', { className: size === 'sm' ? 'pb-spinner sm' : 'pb-spinner', 'aria-hidden': 'true' });
}

export function Empty({ text, hint, action }) {
  return h(
    'div',
    { className: 'pb-empty' },
    h('div', { className: 'pb-empty-text' }, text),
    hint ? h('div', { className: 'pb-empty-hint' }, hint) : null,
    action ? h('div', { className: 'pb-empty-action' }, action) : null,
  );
}

export function Card({ title, hint, actions, children, className = '', pad, tone }) {
  return h(
    'section',
    { className: `pb-card${pad === false ? ' flush' : ''}${tone ? ` tone-${tone}` : ''}${className ? ` ${className}` : ''}` },
    title || actions
      ? h(
          'header',
          { className: 'pb-card-head' },
          h('div', null, h('div', { className: 'pb-card-title' }, title), hint ? h('div', { className: 'pb-hint' }, hint) : null),
          actions ? h('div', { className: 'pb-card-actions' }, actions) : null,
        )
      : null,
    children,
  );
}

/* ------------------------------------------------------------------ popover */

export function useDismiss(ref, onDismiss, active = true) {
  useEffect(() => {
    if (!active) return undefined;
    const onDown = (event) => {
      if (!ref.current) return;
      if (ref.current.contains(event.target)) return;
      onDismiss();
    };
    const onKey = (event) => {
      if (event.key === 'Escape') onDismiss();
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [ref, onDismiss, active]);
}

/** Anchored popover: `trigger({open, toggle})` renders the button. */
export function Popover({ trigger, children, align = 'left', width = 190, className = '' }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(wrap, close, open);
  return h(
    'div',
    { className: `pb-pop-wrap ${className}`, ref: wrap },
    trigger({ open, toggle: () => setOpen((value) => !value), close }),
    open
      ? h(
          'div',
          { className: `pb-pop ${align}`, style: { width }, role: 'menu' },
          typeof children === 'function' ? children({ close }) : children,
        )
      : null,
  );
}

export function MenuItem({ children, onClick, tone, icon, selected }) {
  return h(
    'button',
    {
      type: 'button',
      role: 'menuitem',
      className: `pb-menu-item${tone ? ` ${tone}` : ''}${selected ? ' selected' : ''}`,
      onClick,
    },
    icon ? h('span', { className: 'pb-menu-icon' }, icon) : null,
    h('span', { className: 'pb-menu-label' }, children),
    selected ? h(IconCheck, { size: 13 }) : null,
  );
}

export function StatusMenu({ status, onPick, t, children, align = 'left' }) {
  return h(Popover, {
    align,
    trigger: ({ toggle }) =>
      children ? children({ toggle, status }) : h(StatusPill, { status, t, onClick: toggle }),
    children: ({ close }) =>
      STATUS_KEYS.map((key) =>
        h(MenuItem, {
          key,
          selected: key === status,
          onClick: () => {
            close();
            onPick(key);
          },
          icon: h('span', { className: `pb-status-dot ${STATUS_TONES[key]}` }),
        }, t(`status.${key}`)),
      ),
  });
}

/* -------------------------------------------------------------------- modal */

export function Modal({ title, subtitle, onClose, children, footer, wide, active = true, bodyClass = '' }) {
  const panel = useRef(null);
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    if (panel.current) panel.current.focus();
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose, active]);

  return h(
    'div',
    { className: 'pb-mask', onMouseDown: (event) => event.target === event.currentTarget && active && onClose() },
    h(
      'div',
      {
        className: `pb-modal${wide ? ' wide' : ''}`,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': title,
        tabIndex: -1,
        ref: panel,
      },
      h(
        'header',
        { className: 'pb-modal-head' },
        h('div', null, h('div', { className: 'pb-modal-title' }, title), subtitle ? h('div', { className: 'pb-hint' }, subtitle) : null),
        h(IconBtn, { label: 'Close', variant: 'ghost', size: 'sm', onClick: onClose }, h(IconClose, { size: 15 })),
      ),
      h('div', { className: `pb-modal-body ${bodyClass}`.trim() }, children),
      footer ? h('footer', { className: 'pb-modal-foot' }, footer) : null,
    ),
  );
}

export function Toast({ message, tone, onClose }) {
  if (!message) return null;
  return h(
    'div',
    { className: `pb-toast${tone ? ` ${tone}` : ''}`, role: 'status' },
    h('span', null, message),
    onClose ? h(IconBtn, { label: 'Close', variant: 'ghost', size: 'sm', onClick: onClose }, h(IconClose, { size: 12 })) : null,
  );
}

/** Disclosure row: header always visible, details lazy. */
export function Disclosure({ summary, children, defaultOpen = false, className = '' }) {
  const [open, setOpen] = useState(defaultOpen);
  return h(
    'div',
    { className: `pb-disclosure${open ? ' open' : ''}${className ? ` ${className}` : ''}` },
    h(
      'button',
      { type: 'button', className: 'pb-disclosure-head', onClick: () => setOpen((value) => !value), 'aria-expanded': open },
      h('span', { className: 'pb-disclosure-caret' }, h(IconChevronDown, { size: 13 })),
      h('span', { className: 'pb-disclosure-summary' }, summary),
    ),
    open ? h('div', { className: 'pb-disclosure-body' }, children) : null,
  );
}

export function Toolbar({ children, className = '' }) {
  return h('div', { className: `pb-toolbar ${className}`.trim() }, children);
}

/** Standard page frame: title row + scrollable content. */
export function PageShell({ title, subtitle, actions, children, contentClass = '' }) {
  return [
    h(
      'div',
      { className: 'pb-top', key: 'top' },
      h('div', { className: 'pb-top-main' }, h('h1', { className: 'pb-title' }, title), subtitle ? h('div', { className: 'pb-sub' }, subtitle) : null),
      actions ? h('div', { className: 'pb-top-actions' }, actions) : null,
    ),
    h('div', { className: `pb-content ${contentClass}`.trim(), key: 'content' }, children),
  ];
}
