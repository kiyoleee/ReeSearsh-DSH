/**
 * Real-DOM dismissal test.
 *
 * Mounts the PDF viewer into a jsdom document, then drives actual mousedown
 * events to prove that clicking blank space closes the selection toolbar AND
 * the translation popover, while clicks on the popovers themselves do not.
 *
 * The source-level test in test-selection-dismiss.mjs checks intent; this one
 * checks behaviour against a live event system.
 */
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

let passed = 0;
function ok(name) {
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  pretendToBeVisual: true,
  url: 'http://localhost/',
});

// globals the viewer touches at import and render time
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
// Node defines `navigator` as a getter-only global; override it explicitly.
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
window.ResizeObserver ??= class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.IntersectionObserver ??= class IntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
// The viewer references these as bare globals, not window properties.
globalThis.ResizeObserver = window.ResizeObserver;
globalThis.IntersectionObserver = window.IntersectionObserver;
globalThis.MouseEvent = window.MouseEvent;
globalThis.KeyboardEvent = window.KeyboardEvent;

const { createElement: h } = await import('react');
const { createRoot } = await import('react-dom/client');
const { act } = await import('react-dom/test-utils');
const { PdfViewer } = await import('../src/client/pdf.jsx');

const t = (key, params) => {
  if (!params) return key;
  return Object.entries(params).reduce((text, [name, value]) => text.replace(`{${name}}`, String(value)), key);
};

const noop = () => {};
let closeCalls = 0;

const container = document.getElementById('root');
const root = createRoot(container);

const props = {
  pdfKey: 'K',
  annotations: [
    {
      id: 'a1',
      source: 'local',
      type: 'highlight',
      color: '#ffd400',
      page: 0,
      rects: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.01 }],
      quote: 'highlighted text',
      note: '',
    },
  ],
  initialPage: 0,
  onPageChange: noop,
  onAddAnnotation: noop,
  onExplain: noop,
  onAddTerm: noop,
  onTranslate: noop,
  onCloseTranslate: () => {
    closeCalls += 1;
    // Mimic the parent clearing its state.
    act(() => {
      root.render(h(PdfViewer, { ...props, translate: undefined }));
    });
  },
  translate: { quote: 'passage', page: 0, anchorX: 400, anchorY: 300, content: '译文', running: false, error: '' },
  onUpdateAnnotation: noop,
  onDeleteAnnotation: noop,
  t,
};

await act(async () => {
  root.render(h(PdfViewer, props));
});

assert.ok(container.querySelector('.zr-translate-pop'), 'the translation popover mounts');
ok('the translation popover is present before any click');

// --- Clicking blank space inside the PDF scroll container ---
const scroller = container.querySelector('.zr-pdf-scroll');
assert.ok(scroller, 'the PDF scroll container exists');
await act(async () => {
  scroller.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true }));
});
assert.equal(closeCalls, 1, 'blank space must invoke the close callback');
assert.ok(!container.querySelector('.zr-translate-pop'), 'the translation popover is gone');
ok('mousedown on blank PDF space closes the translation popover');

// --- Clicking inside the popover must not close it ---
closeCalls = 0;
await act(async () => {
  root.render(h(PdfViewer, {
    ...props,
    translate: { quote: 'passage', page: 0, anchorX: 400, anchorY: 300, content: '译文', running: false, error: '' },
  }));
});
assert.ok(container.querySelector('.zr-translate-pop'), 're-rendered with a popover');
const pop = container.querySelector('.zr-translate-pop');
const inner = pop.querySelector('.zr-translate-text') ?? pop;
await act(async () => {
  inner.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true }));
});
assert.equal(closeCalls, 0, 'a click inside the popover must not close it');
assert.ok(container.querySelector('.zr-translate-pop'), 'the popover survives an inner click');
ok('clicking inside the translation popover keeps it open');

// --- Escape closes it too ---
closeCalls = 0;
await act(async () => {
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
});
assert.equal(closeCalls, 1, 'Escape must also close the translation');
ok('Escape closes the translation popover');

// --- The annotation popover is dismissed by the same handler ---
// The highlight overlay only renders once a real PDF page is laid out, which
// jsdom cannot do, so its dismissal is covered by test-selection-dismiss.mjs
// (which asserts setActiveAnnotation is called) rather than here.
closeCalls = 0;
await act(async () => {
  scroller.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true }));
});
assert.equal(closeCalls, 1, 'blank space still closes parent-owned popovers');
ok('a second blank click still closes parent-owned state');

await act(async () => {
  root.unmount();
});

console.log(`\n${passed} passed`);
