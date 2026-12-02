/**
 * Where the reader's entry point lives.
 *
 * The regression this guards: the launcher used to sit under the composer
 * (`conversation.composer.dock`). It now belongs in the left sidebar's panel
 * list, immediately below "Automation tasks".
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contributions, FORBIDDEN_SLOTS, PANEL_ORDER } from '../src/client/contributions.js';
import { NS } from '../src/client/namespace.js';

let passed = 0;
function ok(name) {
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

const zh = JSON.parse(readFileSync(new URL('../locale/zh.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('../locale/en.json', import.meta.url), 'utf8'));
const t = (key) => zh[key] ?? `missing:${key}`;

const PACKAGE_ID = '@local/dsh-zotero-reader';
const list = contributions(t, PACKAGE_ID);
const bySlot = Object.fromEntries(list.map((entry) => [entry.slot, entry]));

// --- the composer launcher is gone ---
for (const slot of FORBIDDEN_SLOTS) {
  assert.ok(!bySlot[slot], `must not contribute to "${slot}" anymore`);
}
const entrySource = readFileSync(new URL('../src/client/entry.jsx', import.meta.url), 'utf8');
assert.ok(!entrySource.includes('conversation.composer.dock'), 'entry.jsx must not register the composer dock');
assert.ok(!entrySource.includes('Launcher'), 'the composer launcher component must be gone');
ok('the entry point no longer sits under the composer');

// --- the left sidebar entry exists and sits below Automation tasks ---
const panel = bySlot['sidebar.panellist'];
assert.ok(panel, 'must contribute an entry to sidebar.panellist');
assert.equal(panel.options.id, PACKAGE_ID, 'the entry must use the package id as its cell id');
assert.equal(panel.cell, 'icon', 'the sidebar renders it as a glyph');
// dsh-client-ui-schedule registers "Automation tasks" at order 10.
assert.equal(panel.options.order, 10 + 1, 'order must place it directly below Automation tasks');
assert.equal(PANEL_ORDER, 11, 'documented order is 11');
ok('the left sidebar entry sits directly below Automation tasks');

// --- the sidebar entry has a real label ---
assert.equal(typeof panel.options.label, 'function', 'label must be a thunk so locale changes apply');
assert.equal(panel.options.label(), '论文阅读');
assert.equal(en['panel.label'], 'Paper reader');
assert.notEqual(panel.options.label(), 'missing:panel.label', 'the locale key must exist');
assert.equal(en['panel.hint'], 'Open the Zotero paper reader');
ok('the sidebar entry is labelled 论文阅读 / Paper reader');

// --- the entry opens the reader as a main page ---
const main = bySlot.main;
assert.ok(main, 'must contribute the main page');
assert.equal(main.options.key, PACKAGE_ID, 'the main key must match the sidebar entry id');
assert.equal(main.cell, 'view', 'the main page renders the reader');
ok('the sidebar entry opens the reader in the main panel');

// --- the right-sidebar pane variant is still offered ---
const pane = bySlot['sidebar.right.pane.tab'];
assert.ok(pane, 'the right-sidebar pane variant must remain available');
assert.equal(pane.options.key, PACKAGE_ID);
ok('the right-sidebar pane variant still works');

// --- every contribution is well formed ---
for (const entry of list) {
  assert.ok(typeof entry.slot === 'string' && entry.slot.length > 0, 'each contribution names a slot');
  assert.ok(entry.cell === 'icon' || entry.cell === 'view', `${entry.slot} has an unknown cell kind`);
  assert.ok(entry.options && typeof entry.options === 'object', `${entry.slot} carries options`);
  assert.equal(entry.options.locale, NS, `${entry.slot} binds the plugin locale namespace`);
}
assert.equal(new Set(list.map((entry) => entry.slot)).size, list.length, 'no duplicate slot contributions');
ok('all contributions are well formed and unique');

console.log(`\n${passed} passed`);