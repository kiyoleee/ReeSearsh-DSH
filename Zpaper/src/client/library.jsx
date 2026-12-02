import { createElement as h, useMemo, useState } from 'react';
import {
  AlertIcon,
  BookIcon,
  FileIcon,
  InfoIcon,
  RefreshIcon,
  SearchIcon,
} from './icons.jsx';
import { formatAuthors, humanBytes } from './util.js';

function flattenCollections(collections) {
  const byParent = new Map();
  for (const collection of collections) {
    const parent = collection.parentCollection ?? '';
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(collection);
  }
  for (const list of byParent.values()) list.sort((left, right) => left.name.localeCompare(right.name));
  const result = [];
  const walk = (parent, depth) => {
    for (const collection of byParent.get(parent) ?? []) {
      result.push({ ...collection, depth });
      walk(collection.key, depth + 1);
    }
  };
  walk('', 0);
  return result;
}

function itemMatches(item, query) {
  if (!query) return true;
  const haystack = [
    item.title,
    item.shortTitle,
    item.authorLine,
    item.abstractNote,
    item.publicationTitle,
    item.year,
    ...(item.tags ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/u)
    .filter(Boolean)
    .every((token) => haystack.includes(token));
}

function ItemRow({ item, onOpen, t }) {
  const pdf = item.attachment?.type === 'application/pdf';
  return h(
    'button',
    { type: 'button', className: 'zr-item', onClick: () => onOpen(item.key), title: item.title },
    h(
      'div',
      { className: 'zr-item-main' },
      h('div', { className: 'zr-item-title' }, item.title),
      h(
        'div',
        { className: 'zr-item-meta' },
        item.authorLine ? h('span', null, item.authorLine) : null,
        item.year ? h('span', null, item.year) : null,
        item.publicationTitle ? h('span', null, item.publicationTitle) : null,
      ),
      (item.tags ?? []).length > 0
        ? h(
            'div',
            { className: 'zr-item-tags' },
            item.tags.slice(0, 3).map((tag) => h('span', { key: tag, className: 'zr-item-tag' }, tag)),
          )
        : null,
    ),
    h(
      'div',
      { className: 'zr-item-side' },
      pdf
        ? h(
            'span',
            { className: 'zr-chip brand' },
            h(FileIcon, { size: 11 }),
            pdf && item.attachment?.size ? humanBytes(item.attachment.size) : t('library.pdf'),
          )
        : h('span', { className: 'zr-chip' }, t('library.noPdf')),
      item.numChildren > 0 ? h('span', { className: 'zr-faint zr-small' }, `${item.numChildren}`) : null,
    ),
  );
}

export function LibraryView({
  library,
  status,
  loading,
  error,
  query,
  onQueryChange,
  onOpen,
  onRefresh,
  t,
}) {
  const [collectionKey, setCollectionKey] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const collections = useMemo(() => flattenCollections(library?.collections ?? []), [library?.collections]);
  const items = library?.items ?? [];
  const hasLibrary = items.length > 0;

  const visible = useMemo(() => {
    return items.filter((item) => {
      if (collectionKey && !(item.collections ?? []).includes(collectionKey)) return false;
      if (typeFilter === 'article' && !['journalArticle', 'magazineArticle', 'newspaperArticle'].includes(item.itemType)) return false;
      if (typeFilter === 'preprint' && item.itemType !== 'preprint') return false;
      if (typeFilter === 'conference' && item.itemType !== 'conferencePaper') return false;
      if (typeFilter === 'thesis' && item.itemType !== 'thesis') return false;
      if (typeFilter === 'pdf' && item.attachment?.type !== 'application/pdf') return false;
      return itemMatches(item, query);
    });
  }, [items, collectionKey, typeFilter, query]);

  if (error && !hasLibrary) {
    return h(
      'div',
      { className: 'zr-library' },
      h(
        'div',
        { className: 'zr-empty', style: { minHeight: 300 } },
        h('div', { className: 'zr-empty-icon' }, h(AlertIcon, { size: 22 })),
        h('strong', null, t('library.connectHint')),
        h('p', null, error),
        h('button', { type: 'button', className: 'zr-btn outline', onClick: onRefresh }, h(RefreshIcon, { size: 14 }), t('common.retry')),
      ),
    );
  }

  return h(
    'div',
    { className: 'zr-library' },
    h(
      'div',
      { className: 'zr-lib-toolbar' },
      h(
        'div',
        { className: 'zr-search' },
        h(SearchIcon, { size: 14 }),
        h('input', {
          className: 'zr-input',
          value: query,
          placeholder: t('library.searchPlaceholder'),
          onChange: (event) => onQueryChange(event.target.value),
          'aria-label': t('common.search'),
        }),
      ),
      h('button', {
        type: 'button',
        className: 'zr-btn icon',
        title: t('library.refresh'),
        disabled: loading,
        onClick: onRefresh,
      }, h(RefreshIcon, { size: 15, className: loading ? 'zr-spin' : undefined })),
    ),
    !status?.ok && hasLibrary
      ? h(
          'div',
          { className: 'zr-hint', style: { margin: '8px 12px 0' } },
          h(InfoIcon, { size: 13 }),
          h('span', null, t('status.localApiHint')),
        )
      : null,
    h(
      'div',
      { className: 'zr-lib-body' },
      h(
        'div',
        { className: 'zr-collections' },
        h('div', { className: 'zr-side-title' }, t('library.collections')),
        h(
          'button',
          {
            type: 'button',
            className: `zr-collection ${collectionKey === '' ? 'active' : ''}`,
            onClick: () => setCollectionKey(''),
          },
          h(BookIcon, { size: 13 }),
          h('span', { className: 'zr-collection-name' }, t('library.allItems')),
          h('span', { className: 'zr-collection-count' }, items.length),
        ),
        collections.map((collection) =>
          h(
            'button',
            {
              key: collection.key,
              type: 'button',
              className: `zr-collection ${collectionKey === collection.key ? 'active' : ''}`,
              style: { paddingLeft: `${8 + collection.depth * 12}px` },
              onClick: () => setCollectionKey(collection.key),
              title: collection.name,
            },
            h('span', { className: 'zr-collection-name' }, collection.name),
            h('span', { className: 'zr-collection-count' }, collection.numItems ?? ''),
          ),
        ),
      ),
      h(
        'div',
        { className: 'zr-lib-results' },
        h(
          'div',
          { className: 'zr-lib-summary' },
          h('strong', null, t('library.itemsCount', { count: visible.length })),
          collectionKey ? h('span', null, '·') : null,
          collectionKey
            ? h('span', null, collections.find((entry) => entry.key === collectionKey)?.name ?? '')
            : null,
          h('span', { style: { flex: 1 } }),
          h(
            'div',
            { className: 'zr-filter-chips' },
            [
              ['all', t('common.all')],
              ['pdf', 'PDF'],
              ['article', 'Article'],
              ['preprint', 'Preprint'],
              ['conference', 'Conference'],
            ].map(([value, label]) =>
              h(
                'button',
                {
                  key: value,
                  type: 'button',
                  className: `zr-filter-chip ${typeFilter === value ? 'active' : ''}`,
                  onClick: () => setTypeFilter(value),
                },
                label,
              ),
            ),
          ),
        ),
        loading && !hasLibrary
          ? h(
              'div',
              { className: 'zr-item-list' },
              Array.from({ length: 6 }).map((_, index) =>
                h(
                  'div',
                  { key: index, className: 'zr-item' },
                  h(
                    'div',
                    { className: 'zr-item-main' },
                    h('div', { className: 'zr-skeleton', style: { height: 13, width: `${60 + (index % 3) * 10}%` } }),
                    h('div', { className: 'zr-skeleton', style: { height: 9, width: '38%', marginTop: 8 } }),
                  ),
                ),
              ),
            )
          : visible.length === 0
            ? h(
                'div',
                { className: 'zr-empty' },
                h('div', { className: 'zr-empty-icon' }, h(SearchIcon, { size: 21 })),
                h('strong', null, hasLibrary ? t('library.noResults') : t('library.noLibrary')),
                h('p', null, hasLibrary ? t('library.searchPlaceholder') : t('library.connectSteps')),
                hasLibrary ? null : h('button', { type: 'button', className: 'zr-btn outline', onClick: onRefresh }, t('common.retry')),
              )
            : h(
                'div',
                { className: 'zr-item-list' },
                visible.map((item) => h(ItemRow, { key: item.key, item, onOpen, t })),
              ),
      ),
    ),
  );
}
