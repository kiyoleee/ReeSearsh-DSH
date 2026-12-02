/** Topic pickers shared by the pages. */
import { createElement as h } from 'react';

export const TOPIC_STATUS_KEYS = ['planning', 'active', 'paused', 'done', 'archived'];
export const TOPIC_STATUS_TONES = {
  planning: 'violet',
  active: 'mint',
  paused: 'amber',
  done: 'muted',
  archived: 'muted',
};

export function TopicDot({ topic, size = 8 }) {
  return h('span', {
    className: 'pb-topic-dot',
    style: {
      width: size,
      height: size,
      borderRadius: '50%',
      background: topic?.color || 'var(--pb-accent)',
      display: 'inline-block',
      flex: 'none',
    },
  });
}

export function TopicLabel({ topic, t, fallback }) {
  if (!topic) return h('span', { className: 'pb-muted' }, fallback ?? t('common.uncategorized'));
  return h(
    'span',
    { className: 'pb-task-topic' },
    h(TopicDot, { topic }),
    h('span', null, topic.name),
  );
}

/** Native select over topics, sorted by priority then name. */
export function TopicSelect({ value, onChange, topics, t, placeholder, includeAll, allLabel }) {
  const sorted = (topics ?? [])
    .slice()
    .sort((a, b) => (a.priority ?? 2) - (b.priority ?? 2) || a.name.localeCompare(b.name, 'zh'));
  return h(
    'select',
    { className: 'pb-select', value: value ?? '', onChange: (event) => onChange(event.target.value || null) },
    includeAll
      ? h('option', { value: '' }, allLabel ?? t('common.all'))
      : h('option', { value: '' }, placeholder ?? t('common.uncategorized')),
    sorted.map((topic) =>
      h(
        'option',
        { key: topic.id, value: topic.id },
        `${topic.name}${topic.status && topic.status !== 'active' ? ` · ${t(`topic.status.${topic.status}`)}` : ''}`,
      ),
    ),
  );
}

/** Multi-select chips used by the daily log's topic links. */
export function TopicChips({ value, onChange, topics, t }) {
  const ids = new Set(value ?? []);
  return h(
    'div',
    { className: 'pb-row' },
    (topics ?? []).length === 0
      ? h('span', { className: 'pb-hint' }, t('topic.empty'))
      : topics.map((topic) =>
          h(
            'button',
            {
              key: topic.id,
              type: 'button',
              className: `pb-chip${ids.has(topic.id) ? ' on' : ''}`,
              onClick: () => {
                const next = new Set(ids);
                if (next.has(topic.id)) next.delete(topic.id);
                else next.add(topic.id);
                onChange([...next]);
              },
            },
            h(TopicDot, { topic, size: 7 }),
            topic.name,
          ),
        ),
  );
}