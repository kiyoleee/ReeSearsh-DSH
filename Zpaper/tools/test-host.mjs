import { apply } from '../index.js';

const routes = new Map();
const cleanups = [];
const ctx = {
  effect(fn) {
    const dispose = fn();
    if (typeof dispose === 'function') cleanups.push(dispose);
    return dispose;
  },
  inject(_deps, callback) {
    return callback(ctx);
  },
  connection: {
    fetch: {
      register(route) {
        routes.set(route.path, route);
        return () => routes.delete(route.path);
      },
    },
  },
  webServer: {
    register(route) {
      routes.set(route.path, { fetch: async () => new Response('web') });
      return () => routes.delete(route.path);
    },
  },
  get() {
    return undefined;
  },
};

apply(ctx, { stateDir: '.tmp-host-state', requestTimeoutMs: 30000 });

async function call(path, init) {
  const route = routes.get(path.split('?')[0]);
  if (!route) throw new Error(`no route ${path}`);
  const request = new Request(`http://localhost${path}`, init);
  const response = await route.fetch(request);
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('json')) return { status: response.status, body: await response.json() };
  if (contentType.includes('pdf')) return { status: response.status, bytes: (await response.arrayBuffer()).byteLength };
  return { status: response.status, body: (await response.text()).slice(0, 500) };
}

console.log('routes:', [...routes.keys()].sort().join('\n  '));
const status = await call('/api/zotero/status');
console.log('status', status);
const library = await call('/api/zotero/library');
console.log('library', library.status, library.body.items.length, library.body.collections.length);
const key = library.body.items.find((item) => item.attachment?.type === 'application/pdf')?.key;
const item = await call(`/api/zotero/item?key=${key}`);
console.log('item', item.status, item.body.item.title, item.body.attachments.length, item.body.annotations.length);
const pdf = await call(`/api/zotero/pdf?key=${item.body.attachments[0].key}`);
console.log('pdf', pdf);
const range = await call(`/api/zotero/pdf?key=${item.body.attachments[0].key}`, { headers: { range: 'bytes=0-99' } });
console.log('range', range);
const full = await call(`/api/zotero/fulltext?key=${item.body.attachments[0].key}`);
console.log('fulltext', full.status, full.body.content.length);
const state = await call(`/api/zotero/state?paperKey=${key}`);
console.log('state', JSON.stringify(state).slice(0, 600));
const added = await call('/api/zotero/annotation', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ paperKey: key, action: 'add', annotation: { type: 'highlight', page: 0, quote: 'test quote', rects: [{ x: 0.1, y: 0.2, w: 0.2, h: 0.01 }] } }),
});
console.log('annotation add', added.status, added.body.state.annotations.length);
const removed = await call('/api/zotero/annotation', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ paperKey: key, action: 'delete', id: added.body.annotation.id }),
});
console.log('annotation delete', removed.status, removed.body.state.annotations.length);

const term = await call('/api/zotero/glossary', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ paperKey: key, action: 'add', entry: { term: 'ISA-Distill', short: 'ISA', quote: 'Information-State-Aware Distillation', page: 2 } }),
});
console.log('glossary add', term.status, term.body.state.glossary.length, term.body.entry?.term);
const termUpdated = await call('/api/zotero/glossary', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ paperKey: key, action: 'update', id: term.body.entry.id, entry: { definition: '信息状态感知蒸馏' } }),
});
console.log('glossary update', termUpdated.status, termUpdated.body.entry?.definition);
const duplicate = await call('/api/zotero/glossary', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ paperKey: key, action: 'add', entry: { term: 'isa-distill' } }),
});
console.log('glossary duplicate rejected', duplicate.status === 500 || duplicate.status >= 400 ? 'yes' : 'NO');
const termRemoved = await call('/api/zotero/glossary', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ paperKey: key, action: 'delete', id: term.body.entry.id }),
});
console.log('glossary delete', termRemoved.status, termRemoved.body.state.glossary.length);
const archiveSave = await call('/api/zotero/archive', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ paperKey: key, action: 'save', kind: 'workspace', title: 'snapshot' }),
});
console.log('archive save', archiveSave.status, archiveSave.body.state.archive.length, archiveSave.body.entry?.title);
const archiveList = await call('/api/zotero/archive', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ paperKey: key, action: 'list' }),
});
console.log('archive list', archiveList.status, archiveList.body.archive.length);
const archiveRestore = await call('/api/zotero/archive', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ paperKey: key, action: 'restore', id: archiveSave.body.entry.id }),
});
console.log('archive restore', archiveRestore.status, archiveRestore.body.restored?.kind);
const archiveDelete = await call('/api/zotero/archive', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ paperKey: key, action: 'delete', id: archiveSave.body.entry.id }),
});
console.log('archive delete', archiveDelete.status, archiveDelete.body.state.archive.length);
const background = await call(`/api/zotero/background?key=${key}`);
console.log('background', background.status, background.body.related?.length, background.body.repos?.length);
const citations = await call(`/api/zotero/citations?key=${key}`);
console.log('citations', citations.status, citations.body.references?.length, citations.body.bibliography?.length);
const markdown = await call(`/api/zotero/export?key=${key}`);
console.log('export', markdown.status, markdown.body.slice(0, 80).replace(/\n/gu, ' '));
for (const dispose of cleanups.reverse()) dispose();
