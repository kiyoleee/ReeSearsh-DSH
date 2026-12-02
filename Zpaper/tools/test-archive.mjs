/** Archive layer: automatic versioning, manual snapshots, restore, and caps. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { StateStore } from '../src/host/state.js';

const dir = mkdtempSync(join(import.meta.dirname, '..', '.tmp-archive-'));
let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

try {
  const store = new StateStore({ stateDir: dir });

  await test('a new paper starts with an empty archive', () => {
    assert.deepEqual(store.snapshot('P').archive, []);
  });

  await test('the first save creates no archive entry', async () => {
    await store.saveAnalysis('P', 'overview', 'version 1', 'mock/m');
    assert.equal(store.snapshot('P').archive.length, 0, 'nothing was replaced yet');
  });

  await test('regenerating archives the version it replaced', async () => {
    await store.saveAnalysis('P', 'overview', 'version 2', 'mock/m');
    const archive = store.snapshot('P').archive;
    assert.equal(archive.length, 1);
    assert.equal(archive[0].content, 'version 1');
    assert.equal(archive[0].task, 'overview');
    assert.equal(archive[0].automatic, true, 'it must be marked automatic');
    assert.equal(store.paper('P').analyses.overview.content, 'version 2');
  });

  await test('repeated regeneration keeps every version', async () => {
    await store.saveAnalysis('P', 'overview', 'version 3', 'mock/m');
    await store.saveAnalysis('P', 'overview', 'version 4', 'mock/m');
    const contents = store.snapshot('P').archive.map((entry) => entry.content);
    assert.deepEqual(contents, ['version 3', 'version 2', 'version 1'], 'newest archived first');
  });

  await test('saving identical content does not archive a duplicate', async () => {
    const before = store.snapshot('P').archive.length;
    await store.saveAnalysis('P', 'overview', 'version 4', 'mock/m');
    assert.equal(store.snapshot('P').archive.length, before, 'no duplicate entry');
  });

  await test('each task archives independently', async () => {
    await store.saveAnalysis('P', 'algorithm', 'algo 1', 'mock/m');
    await store.saveAnalysis('P', 'algorithm', 'algo 2', 'mock/m');
    const algorithm = store.snapshot('P').archive.filter((entry) => entry.task === 'algorithm');
    assert.equal(algorithm.length, 1);
    assert.equal(algorithm[0].content, 'algo 1');
  });

  await test('a manual snapshot captures the workspace', async () => {
    const { entry } = await store.archiveNow('P', { kind: 'workspace', title: 'before rewrite' });
    assert.equal(entry.kind, 'workspace');
    assert.equal(entry.title, 'before rewrite');
    assert.equal(entry.automatic, false);
    assert.ok(entry.payload.analyses, 'a workspace snapshot carries the analyses');
    assert.ok(entry.content.includes('version 4'), 'its markdown includes the current analysis');
  });

  await test('restoring an analysis brings the old text back', async () => {
    const target = store.snapshot('P').archive.find((entry) => entry.content === 'version 1');
    assert.ok(target, 'version 1 must still be archived');
    const { state } = await store.restoreArchive('P', target.id);
    assert.equal(state.analyses.overview.content, 'version 1');
  });

  await test('restoring archives what it replaced, so it is reversible', async () => {
    const archive = store.snapshot('P').archive;
    assert.ok(
      archive.some((entry) => entry.content === 'version 4' && entry.automatic),
      'the version displaced by the restore must be kept',
    );
  });

  await test('restoring a workspace snapshot restores all three sections', async () => {
    await store.addGlossaryEntry('P', { term: 'later term', page: 1 });
    await store.addAnnotation('P', { type: 'note', note: 'later note', page: 2 });
    const snapshot = store.snapshot('P').archive.find((entry) => entry.kind === 'workspace');
    const { state } = await store.restoreArchive('P', snapshot.id);
    assert.equal(state.glossary.length, snapshot.payload.glossary.length, 'glossary restored');
    assert.equal(state.annotations.length, snapshot.payload.annotations.length, 'notes restored');
    assert.equal(state.analyses.overview.content, 'version 4', 'analyses restored');
  });

  await test('restoring a missing entry fails', async () => {
    await assert.rejects(() => store.restoreArchive('P', 'nope'), /not found/u);
  });

  await test('an archive entry can be deleted', async () => {
    const before = store.snapshot('P').archive.length;
    const target = store.snapshot('P').archive[0];
    const state = await store.deleteArchive('P', target.id);
    assert.equal(state.archive.length, before - 1);
  });

  await test('deleting a missing entry fails', async () => {
    await assert.rejects(() => store.deleteArchive('P', 'nope'), /not found/u);
  });

  await test('clearing automatic entries keeps manual snapshots', async () => {
    const state = await store.clearArchive('P', { automaticOnly: true });
    assert.ok(state.archive.every((entry) => !entry.automatic), 'only manual entries remain');
    assert.ok(state.archive.length > 0, 'the manual snapshot survived');
  });

  await test('clearing everything empties the archive', async () => {
    const state = await store.clearArchive('P');
    assert.deepEqual(state.archive, []);
  });

  await test('a note-only snapshot is archivable', async () => {
    const { entry } = await store.archiveNow('N', { kind: 'notes' });
    assert.equal(entry.kind, 'notes');
    assert.ok(Array.isArray(entry.payload.annotations));
  });

  await test('a glossary snapshot renders a markdown table', async () => {
    await store.addGlossaryEntry('G', { term: 'ISA', definition: 'distillation' });
    const { entry } = await store.archiveNow('G', { kind: 'glossary' });
    assert.ok(entry.content.includes('| Term | Short | Definition | Page |'));
    assert.ok(entry.content.includes('ISA'));
  });

  await test('the archive survives a reload', async () => {
    await store.archiveNow('R', { kind: 'workspace', title: 'kept' });
    const reopened = new StateStore({ stateDir: dir });
    assert.equal(reopened.snapshot('R').archive.length, 1);
    assert.equal(reopened.snapshot('R').archive[0].title, 'kept');
  });

  await test('the archive is capped, dropping the oldest', async () => {
    const small = new StateStore({ stateDir: dir });
    for (let index = 0; index < 210; index += 1) {
      await small.archiveNow('CAP', { kind: 'workspace', title: `snap ${index}` });
    }
    const archive = small.snapshot('CAP').archive;
    assert.ok(archive.length <= 200, `expected <=200 entries, got ${archive.length}`);
    assert.equal(archive[0].title, 'snap 209', 'the newest entry is kept');
    assert.ok(
      !archive.some((entry) => entry.title === 'snap 0'),
      'the oldest entries are dropped',
    );
  });

  await test('a manual snapshot always records, even without changes', async () => {
    const store2 = new StateStore({ stateDir: dir });
    await store2.archiveNow('DUP', { kind: 'workspace', title: 'first' });
    await store2.archiveNow('DUP', { kind: 'workspace', title: 'second' });
    assert.equal(store2.snapshot('DUP').archive.length, 2, 'both manual snapshots are kept');
  });

  await test('an unknown archive kind falls back to a workspace snapshot', async () => {
    const { entry } = await store.archiveNow('K', { kind: 'nonsense' });
    assert.equal(entry.kind, 'workspace');
  });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${passed} passed`);
