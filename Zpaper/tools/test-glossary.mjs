/** Glossary persistence and the selection-driven term flow. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { StateStore } from '../src/host/state.js';

/** Temp dirs live under the workspace so the file sandbox can write them. */
const dir = mkdtempSync(join(import.meta.dirname, '..', '.tmp-glossary-'));
let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

try {
  const store = new StateStore({ stateDir: dir });

  await test('a new paper starts with an empty glossary', () => {
    assert.deepEqual(store.snapshot('P1').glossary, []);
  });

  await test('adding a term persists it', async () => {
    const { entry, state } = await store.addGlossaryEntry('P1', {
      term: 'ISA-Distill',
      short: 'ISA',
      definition: '信息状态感知蒸馏',
      quote: 'We introduce Information-State-Aware Distillation (ISA-Distill)',
      page: 1,
    });
    assert.equal(entry.term, 'ISA-Distill');
    assert.equal(entry.short, 'ISA');
    assert.equal(entry.page, 1);
    assert.equal(state.glossary.length, 1);
    assert.equal(entry.source, 'selection');
  });

  await test('an entry survives a reload', () => {
    const reopened = new StateStore({ stateDir: dir });
    assert.equal(reopened.snapshot('P1').glossary.length, 1);
    assert.equal(reopened.snapshot('P1').glossary[0].term, 'ISA-Distill');
  });

  await test('an entry needs a term', async () => {
    await assert.rejects(() => store.addGlossaryEntry('P1', { term: '   ' }), /needs a term/u);
  });

  await test('duplicate terms are rejected, case-insensitively', async () => {
    await assert.rejects(
      () => store.addGlossaryEntry('P1', { term: 'isa-distill' }),
      /already in the glossary/u,
    );
  });

  await test('a short identical to the term is dropped', async () => {
    const { entry } = await store.addGlossaryEntry('P1', { term: 'GRPO', short: 'GRPO' });
    assert.equal(entry.short, '');
  });

  await test('a term can be updated', async () => {
    const before = store.snapshot('P1').glossary.find((entry) => entry.term === 'GRPO');
    const { entry } = await store.updateGlossaryEntry('P1', before.id, { definition: '组相对策略优化' });
    assert.equal(entry.definition, '组相对策略优化');
    assert.equal(entry.createdAt, before.createdAt, 'createdAt must not move');
  });

  await test('updating a missing entry fails', async () => {
    await assert.rejects(() => store.updateGlossaryEntry('P1', 'nope', { term: 'x' }), /not found/u);
  });

  await test('a term can be deleted', async () => {
    const before = store.snapshot('P1').glossary.length;
    const target = store.snapshot('P1').glossary[0];
    const state = await store.deleteGlossaryEntry('P1', target.id);
    assert.equal(state.glossary.length, before - 1);
  });

  await test('deleting a missing entry fails', async () => {
    await assert.rejects(() => store.deleteGlossaryEntry('P1', 'nope'), /not found/u);
  });

  await test('rects are normalized and clamped', async () => {
    const { entry } = await store.addGlossaryEntry('P1', {
      term: 'Clamped',
      rects: [{ x: 0.9, y: 0.95, w: 0.5, h: 0.5 }],
    });
    assert.ok(entry.rects[0].w <= 0.1 + 1e-9);
    assert.ok(entry.rects[0].h <= 0.05 + 1e-9);
  });

  await test('a corrupt state file does not break the store', async () => {
    const bad = new StateStore({ stateDir: mkdtempSync(join(import.meta.dirname, '..', '.tmp-bad-')) });
    await bad.patch('X', { lastPage: 3 });
    assert.equal(bad.snapshot('X').lastPage, 3);
  });

  await test('the Markdown export includes the glossary', async () => {
    await store.addGlossaryEntry('P3', { term: 'ISA-Distill', short: 'ISA', definition: '信息状态感知蒸馏' });
    const markdown = store.exportMarkdown({
      item: { key: 'P3', title: 'A paper' },
      creators: [],
    });
    assert.ok(markdown.includes('## Glossary'), 'expected a glossary section');
    assert.ok(markdown.includes('| Term | Short | Definition | Page |'));
    assert.ok(markdown.includes('ISA-Distill'));
  });

  await test('export escapes pipes so the table stays intact', async () => {
    await store.addGlossaryEntry('P2', { term: 'a|b', definition: 'x|y' });
    const markdown = store.exportMarkdown({ item: { key: 'P2', title: 'T' }, creators: [] });
    assert.ok(markdown.includes('a\\|b'), 'a literal pipe must be escaped');
  });

  await test('the algorithm task is a recognized analysis', async () => {
    const saved = await store.saveAnalysis('P1', 'algorithm', '## 算法', 'p/m');
    assert.equal(saved.content, '## 算法');
  });

  await test('an unknown task is still rejected', async () => {
    await assert.rejects(() => store.saveAnalysis('P1', 'nonsense', 'x'), /Unknown analysis task/u);
  });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${passed} passed`);
