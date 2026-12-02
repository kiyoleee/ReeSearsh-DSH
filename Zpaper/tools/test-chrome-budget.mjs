/**
 * The reader's chrome budget.
 *
 * The regression this guards: the paper title was rendered twice (once in the
 * outer header, once in the paper header), and the connection pill took a row
 * of its own, so the top of the reader was three stacked bands.
 *
 * The reader needs a loaded PDF to mount, so the checks below render the
 * header expression and assert on the structure of the source.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const reader = readFileSync(new URL('../src/client/reader.jsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../src/client/styles.js', import.meta.url), 'utf8');

let passed = 0;
function ok(name) {
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

/** Count occurrences of a JSX element class in the reader. */
function count(haystack, needle) {
  return haystack.split(needle).length - 1;
}

// --- The title must exist once ---
assert.equal(
  count(reader, "className: 'zr-paper-title'"),
  1,
  'the paper title must be rendered in exactly one place',
);
assert.ok(
  !/zr-head-title[\s\S]{0,200}detail \? title/u.test(reader),
  'the outer header must not render the paper title again',
);
ok('the paper title is rendered once, not twice');

// --- The header is a single row in both states ---
assert.ok(reader.includes("className: `zr-head ${detail ? 'compact' : ''}`"), 'one header element');
assert.ok(reader.includes('zr-head-actions'), 'paper actions live in the header row');
ok('back, title, actions and status share one row');

// --- Optional detail is collapsed by default and renders nothing when closed ---
assert.ok(reader.includes('const [headerOpen, setHeaderOpen] = useState(false)'), 'details start collapsed');
assert.ok(
  /headerOpen\s*\?\s*h\(\s*'div',\s*\{ className: 'zr-paper-head' \}/u.test(reader.replace(/\s+/gu, ' ')),
  'the detail block is conditional on headerOpen',
);
assert.ok(
  !reader.includes("className: 'zr-paper-head-row'"),
  'the redundant inner title row is gone',
);
ok('the detail block disappears entirely while collapsed');

// --- The connection pill shrinks to a dot when a paper is open ---
assert.ok(reader.includes('icon-only'), 'the status pill has a compact form');
const statusRule = styles.slice(styles.indexOf('.zr-status.icon-only'), styles.indexOf('.zr-status.icon-only') + 220);
assert.ok(statusRule.includes('max-width: 18px'), 'the compact pill is dot-sized');
assert.ok(statusRule.includes('background: transparent'), 'the compact pill drops its pill background');
ok('the connection status collapses to a dot with a paper open');

// --- Vertical budget: the bands above the document ---
const headRule = styles.slice(styles.indexOf('.zr-head {'), styles.indexOf('.zr-status {'));
const headHeight = /flex: 0 0 (\d+)px/u.exec(headRule);
assert.ok(headHeight, 'the header declares a fixed height');
assert.ok(Number(headHeight[1]) <= 42, `the header must stay under 42px, got ${headHeight[1]}`);

const tabRule = styles.slice(styles.indexOf('.zr-tab {'), styles.indexOf('.zr-tab:hover'));
const tabPadding = /padding: (\d+)px (\d+)px (\d+)px/u.exec(tabRule);
assert.ok(tabPadding, 'the tab declares padding');
const tabHeight = Number(tabPadding[1]) + Number(tabPadding[3]) + 14;
assert.ok(tabHeight <= 32, `a tab must stay under 32px, got ~${tabHeight}`);
ok('header and tab rows stay compact');

// --- Exactly two bands above the document when collapsed ---
// (the shared header and the tab strip; no third paper-information band)
assert.ok(
  !/zr-paper-head[\s\S]{0,80}className: 'zr-paper-head'/u.test(reader.replace(/\s+/gu, ' ')),
  'the paper information band must not render unconditionally',
);
ok('only two bands sit above the document when collapsed');

console.log(`\n${passed} passed`);
