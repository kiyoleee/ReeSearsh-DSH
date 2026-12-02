/**
 * Reader chrome: the collapsible paper header, the resizable panel divider,
 * and the archive panel.
 */
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  pretendToBeVisual: true,
  url: 'http://localhost/',
});
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true });
globalThis.HTMLElement = window.HTMLElement;
globalThis.Element = window.Element;
globalThis.Node = window.Node;
globalThis.getComputedStyle = window.getComputedStyle.bind(window);
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
globalThis.DOMMatrix ??= class DOMMatrix {};
globalThis.Path2D ??= class Path2D {};
globalThis.ImageData ??= class ImageData {};
globalThis.ResizeObserver = window.ResizeObserver ?? class { observe() {} unobserve() {} disconnect() {} };
globalThis.IntersectionObserver = window.IntersectionObserver ?? class { observe() {} unobserve() {} disconnect() {} };
globalThis.MouseEvent = window.MouseEvent;
window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

const { createElement: h } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { ArchivePanel } = await import('../src/client/panels.jsx');

let passed = 0;
function ok(name) {
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

const t = (key, params) => {
  if (!params) return key;
  return Object.entries(params).reduce((text, [name, value]) => text.replace(`{${name}}`, String(value)), key);
};
const noop = () => {};

// --- Archive panel ---
const empty = renderToStaticMarkup(h(ArchivePanel, { state: { archive: [] }, onArchiveNow: noop, onRestore: noop, onDelete: noop, onClear: noop, t }));
assert.ok(empty.includes('archive.empty'), 'an empty archive shows its empty state');
assert.ok(!empty.includes('zr-archive-card'), 'no cards when empty');
ok('an empty archive renders its empty state');

const entries = [
  {
    id: 'a1', kind: 'analysis', task: 'overview', title: 'overview',
    content: '## Old overview\nthe previous text', automatic: true, createdAt: '2026-11-01T10:00:00.000Z',
  },
  {
    id: 'a2', kind: 'workspace', title: 'before rewrite',
    content: '## Analyses\nstuff', automatic: false, createdAt: '2026-11-02T10:00:00.000Z',
    payload: { analyses: {} },
  },
];
const filled = renderToStaticMarkup(h(ArchivePanel, {
  state: { archive: entries }, onArchiveNow: noop, onRestore: noop, onDelete: noop, onClear: noop, t,
}));
assert.ok((filled.match(/zr-archive-card/gu) ?? []).length === 2, 'both entries render');
assert.ok(filled.includes('analysis.overview'), 'an analysis entry is labelled with its task');
assert.ok(filled.includes('archive.kindWorkspace'), 'a workspace entry is labelled');
assert.ok(filled.includes('archive.auto'), 'an automatic entry is marked');
assert.ok(filled.includes('archive.manual'), 'a manual entry is marked');
assert.ok(filled.includes('archive.saveNow'), 'the manual-save action is offered');
assert.ok(filled.includes('archive.clearAuto'), 'clearing automatic entries is offered');
assert.ok(filled.includes('zr-archive-preview'), 'entries show a collapsed preview');
assert.ok(!filled.includes('zr-archive-actions'), 'actions stay hidden until expanded');
ok('archive entries render with kind, origin and preview');

// --- Collapsed header behaviour is asserted against the real source, since
// --- the full reader needs a loaded PDF to mount.
const { readFileSync } = await import('node:fs');
const reader = readFileSync(new URL('../src/client/reader.jsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../src/client/styles.js', import.meta.url), 'utf8');

assert.ok(reader.includes('const [headerOpen, setHeaderOpen] = useState(false)'), 'the header starts collapsed');
assert.ok(reader.includes("className: 'zr-paper-head'"), 'the detail block renders under one class');
assert.ok(/headerOpen\s*\?\s*h\(/u.test(reader.replace(/\s+/gu, ' ')), 'the detail block is conditional');
assert.ok(reader.includes('setHeaderOpen((value) => !value)'), 'the header can be toggled');
assert.ok(reader.includes('aria-expanded'), 'the toggle reports its state');
ok('the paper header is collapsible and collapsed by default');

// The title is one line now, not a two-line clamp. The header also carries a
// compact-size override, so start from the standalone rule, not the first
// mention of the class.
const titleStart = styles.indexOf('\n.zr-paper-title {');
assert.ok(titleStart > 0, 'the standalone title rule must exist');
const titleRule = styles.slice(titleStart, styles.indexOf('}', titleStart));
assert.ok(titleRule.includes('text-overflow: ellipsis'), 'the title truncates instead of wrapping');
assert.ok(titleRule.includes('white-space: nowrap'), 'the title stays on one line');
assert.ok(!titleRule.includes('line-clamp'), 'the title is no longer a multi-line clamp');
ok('the title occupies a single row');

// --- Resizable divider ---
assert.ok(reader.includes('zr-split-handle'), 'a drag handle exists');
assert.ok(reader.includes("role: 'separator'"), 'the handle exposes its role');
assert.ok(reader.includes("'aria-orientation': 'vertical'"), 'the handle reports its orientation');
assert.ok(reader.includes('const startResize = useCallback'), 'a resize handler is defined');
assert.ok(reader.includes("window.addEventListener('mousemove', move)"), 'dragging tracks the pointer');
assert.ok(reader.includes("window.removeEventListener('mouseup', stop)"), 'dragging stops on release');
assert.ok(reader.includes('setInsightWidth'), 'the dragged width is applied');
assert.ok(reader.includes('onDoubleClick'), 'double-click resets the width');
ok('the panel divider drags and resets');

// The clamp must keep both sides usable.
const clampBlock = reader.slice(reader.indexOf('const move = (moveEvent)'), reader.indexOf('const stop = ()'));
assert.ok(clampBlock.includes('rect.width - 280'), 'the document keeps at least 280px');
assert.ok(clampBlock.includes('Math.max(next, 240)'), 'the panel keeps at least 240px');
ok('the drag clamp keeps both panes usable');

console.log(`\n${passed} passed`);
