/**
 * End-to-end analysis run against a mock model, using a paper from the local
 * Zotero library. Set ZR_TEST_PAPER to pin one; otherwise a paper with a
 * readable PDF is picked automatically.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { PaperAnalyzer } from '../src/host/analysis.js';
import { ResearchService } from '../src/host/research.js';
import { StateStore } from '../src/host/state.js';
import { ZoteroClient } from '../src/host/zotero.js';
import { pickPaperWithPdf } from './pick-paper.mjs';

const llm = {
  listProviders: () => [{ id: 'mock', name: 'Mock' }],
  listModels: async (provider) => [{ provider, id: 'mock-model', name: 'Mock Model' }],
  async *stream(options) {
    console.log('llm options', options.provider, options.model, options.messages.length, options.maxTokens);
    yield { type: 'text-delta', index: 0, text: '## 结论\n' };
    yield { type: 'text-delta', index: 0, text: '这是一个测试分析。' };
    yield { type: 'finish', reason: { kind: 'stop' } };
  },
};
const ctx = {
  get(name) {
    if (name === 'llm') return llm;
    if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'mock', model: 'mock-model' }) };
    return undefined;
  },
};

const zotero = new ZoteroClient({});
const detail = await pickPaperWithPdf(zotero);
const key = detail.item.key;
console.log('paper', key, '-', detail.item.title.slice(0, 70));

const dir = mkdtempSync(join(import.meta.dirname, '..', '.tmp-analysis-'));
try {
  const store = new StateStore({ stateDir: dir });
  const research = new ResearchService({});
  const analyzer = new PaperAnalyzer(ctx, { zotero, store, research, config: { maxPaperChars: 60000 } });

  const events = [];
  for await (const event of analyzer.analyze({ paperKey: key, task: 'overview' })) {
    events.push(event);
  }
  console.log(events.map((event) => event.type + (event.type === 'delta' ? ':' + event.text : '')));
  console.log('saved', store.paper(key).analyses.overview?.content);
} finally {
  rmSync(dir, { recursive: true, force: true });
}