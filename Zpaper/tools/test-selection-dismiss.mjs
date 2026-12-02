/**
 * Selection toolbar dismissal.
 *
 * Regression: the toolbar only closed via its "×" button, because clicks
 * inside the PDF scroll container were exempted from dismissal - and blank
 * page space lives inside that container.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/client/pdf.jsx', import.meta.url), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

/** Pull the body of `clearIfOutside` so the test reads the real handler. */
function dismissHandler() {
  const start = source.indexOf('const clearIfOutside');
  assert.ok(start > 0, 'the dismissal handler must exist');
  const end = source.indexOf('};', start);
  return source.slice(start, end);
}

test('blank space inside the PDF dismisses the toolbar', () => {
  const body = dismissHandler();
  assert.ok(
    !body.includes(".closest('.zr-pdf-scroll')"),
    'the PDF scroll container must no longer be exempt from dismissal',
  );
});

test('clicks on the toolbar and popovers do NOT dismiss', () => {
  const body = dismissHandler();
  assert.ok(body.includes('.zr-sel-toolbar'), 'the selection toolbar is exempt');
  assert.ok(body.includes('.zr-anno-pop'), 'the annotation popover is exempt');
  assert.ok(body.includes('.zr-translate-pop'), 'the translation popover is exempt');
});

test('dismissal clears the selection, note draft, annotation and state', () => {
  const body = dismissHandler();
  assert.ok(body.includes('setSelection(undefined)'), 'clears the selection');
  assert.ok(body.includes('setNoteMode(false)'), 'leaves note mode');
  assert.ok(body.includes('setNoteDraft(\'\')'), 'drops the note draft');
  assert.ok(body.includes('setActiveAnnotation(undefined)'), 'closes the annotation popover');
});

test('blank space also closes the translation popover', () => {
  const body = dismissHandler();
  assert.ok(
    body.includes('onCloseTranslateRef.current?.()'),
    'the parent-owned translation popover must be closed on dismissal',
  );
});

test('the translation close callback is read through a ref, not a stale closure', () => {
  // The effect binds once; a captured prop would freeze the first callback.
  assert.ok(source.includes('const onCloseTranslateRef = useRef(onCloseTranslate)'), 'a ref is declared');
  assert.ok(source.includes('onCloseTranslateRef.current = onCloseTranslate'), 'the ref is kept current');
});

test('Escape also closes the translation popover', () => {
  const start = source.indexOf('const keyHandler');
  const body = source.slice(start, source.indexOf('};', start));
  assert.ok(body.includes('onCloseTranslateRef.current?.()'), 'Escape must close the translation too');
});

test('clicking inside the translation popover keeps it open', () => {
  const body = dismissHandler();
  assert.ok(body.includes("closest('.zr-sel-toolbar, .zr-anno-pop, .zr-translate-pop')"), 'the popover is exempt');
});

test('the handler is bound to mousedown so it fires before a new selection', () => {
  assert.ok(
    source.includes("document.addEventListener('mousedown', clearIfOutside)"),
    'mousedown binding is required for press-and-drag to work',
  );
});

test('the handler is unbound on unmount', () => {
  assert.ok(source.includes("document.removeEventListener('mousedown', clearIfOutside)"));
});

test('Escape still dismisses', () => {
  assert.ok(source.includes("event.key === 'Escape'"));
});

test('a fresh drag re-opens the toolbar on mouseup', () => {
  // Dismissal happens on mousedown; selection capture must still run after.
  assert.ok(source.includes("scroller.addEventListener('mouseup', handler)"), 'mouseup re-reads the selection');
});

console.log(`\n${passed} passed`);
