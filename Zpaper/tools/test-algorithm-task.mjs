/**
 * End-to-end check of the algorithm task: prompt assembly, streaming, and the
 * flowchart the reader will render from the saved answer.
 *
 * Uses a paper from the local Zotero library (set ZR_TEST_PAPER to pin one).
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { PaperAnalyzer } from '../src/host/analysis.js';
import { ResearchService } from '../src/host/research.js';
import { StateStore } from '../src/host/state.js';
import { ZoteroClient } from '../src/host/zotero.js';
import { normalizeGraph } from '../src/client/flowchart.js';
import { pickPaperWithPdf } from './pick-paper.mjs';

const MODEL_ANSWER = `核心算法是 ISA-Distill，包含可恢复性估计与两类教师反馈。

\`\`\`json
{
  "title": "ISA-Distill",
  "nodes": [
    { "id": "s1", "label": "采样学生轨迹", "kind": "start" },
    { "id": "s2", "label": "估计事实可恢复性", "kind": "process" },
    { "id": "d1", "label": "可恢复性高吗", "kind": "decision" },
    { "id": "s3", "label": "事实使用反馈", "kind": "process" },
    { "id": "s4", "label": "证据寻求反馈", "kind": "process" },
    { "id": "e1", "label": "加权策略优化", "kind": "end" }
  ],
  "edges": [
    { "from": "s1", "to": "s2" },
    { "from": "s2", "to": "d1" },
    { "from": "d1", "to": "s3", "label": "是" },
    { "from": "d1", "to": "s4", "label": "否" },
    { "from": "s3", "to": "e1" },
    { "from": "s4", "to": "e1" }
  ]
}
\`\`\`
`;

let prompt = '';
const llm = {
  listProviders: () => [{ id: 'mock', name: 'Mock' }],
  listModels: async (provider) => [{ provider, id: 'mock-model', name: 'Mock' }],
  async *stream(options) {
    prompt = options.messages.map((message) => message.content.map((block) => block.text).join('')).join('\n');
    // Stream in two pieces to exercise partial-buffer handling.
    yield { type: 'text-delta', index: 0, text: MODEL_ANSWER.slice(0, 80) };
    yield { type: 'text-delta', index: 0, text: MODEL_ANSWER.slice(80) };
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

const sample = await pickPaperWithPdf(new ZoteroClient({}));
const PAPER = sample.item.key;
console.log(`paper ${PAPER} - ${sample.item.title.slice(0, 70)}`);

const dir = mkdtempSync(join(import.meta.dirname, '..', '.tmp-algo-'));
try {
  const store = new StateStore({ stateDir: dir });
  const analyzer = new PaperAnalyzer(ctx, {
    zotero: new ZoteroClient({}),
    store,
    research: new ResearchService({}),
    config: { maxPaperChars: 60000 },
  });

  const events = [];
  for await (const event of analyzer.analyze({ paperKey: PAPER, task: 'algorithm' })) {
    events.push(event);
  }

  assert.equal(events[0].type, 'start', 'must announce the model first');
  assert.ok(events.some((event) => event.type === 'delta'), 'must stream deltas');
  const done = events.find((event) => event.type === 'done');
  assert.ok(done, 'must finish with done');
  assert.equal(done.saved, true, 'the algorithm answer must be saved');
  console.log('ok 1 - algorithm analysis streams and saves');
  console.log(`     model=${done.provider}/${done.model} chars=${done.content.length}`);

  // The prompt must ask for the structured block, or the diagram cannot exist.
  assert.ok(prompt.includes('"nodes"'), 'prompt must request a nodes array');
  assert.ok(prompt.includes('"edges"'), 'prompt must request an edges array');
  assert.ok(/decision/u.test(prompt), 'prompt must document the decision kind');
  console.log('ok 2 - prompt requests the structured flow graph');

  // The prompt must carry method sections, not the whole bibliography.
  assert.ok(prompt.includes('论文正文节选'), 'prompt must include paper text');
  assert.ok(!/\[\d{1,3}\]\s*[A-Z][a-z]+,.*\d{4}\..*doi:/u.test(prompt), 'prompt must not be the bibliography');
  console.log('ok 3 - prompt carries method sections');

  // The saved answer must yield a drawable graph.
  const saved = store.paper(PAPER).analyses.algorithm;
  assert.ok(saved?.content, 'saved answer must exist');
  const graph = normalizeGraph(JSON.parse(saved.content.match(/```json\s*\n([\s\S]*?)```/u)[1]));
  assert.equal(graph.nodes.length, 6);
  assert.equal(graph.edges.length, 6);
  const decisions = graph.nodes.filter((node) => node.kind === 'decision');
  assert.equal(decisions.length, 1);
  const branchEdges = graph.edges.filter((edge) => edge.from === decisions[0].id);
  assert.equal(branchEdges.length, 2, 'a decision must branch');
  assert.deepEqual(branchEdges.map((edge) => edge.label).sort(), ['否', '是']);
  console.log('ok 4 - the saved answer yields a drawable flowchart');
  console.log(`     nodes=${graph.nodes.map((n) => n.id).join(',')}`);

  const markdown = store.exportMarkdown({ item: { key: PAPER, title: 'T' }, creators: [] });
  assert.ok(markdown.includes('algorithm'), 'the export must include the algorithm analysis');
  console.log('ok 5 - the algorithm analysis appears in the Markdown export');

  // --- translation of a selection ---
  const translateEvents = [];
  for await (const event of analyzer.analyze({
    paperKey: PAPER,
    task: 'translate',
    quote: 'We introduce Information-State-Aware Distillation (ISA-Distill)',
  })) {
    translateEvents.push(event);
  }
  const translateDone = translateEvents.find((event) => event.type === 'done');
  assert.ok(translateDone, 'translation must finish');
  assert.equal(translateDone.saved, false, 'a selection translation must not overwrite an analysis slot');
  assert.equal(translateDone.task, 'translate');
  console.log('ok 6 - a selection translation streams without saving');

  const translatePrompt = prompt;
  assert.ok(translatePrompt.includes('翻译'), 'the prompt must ask for a translation');
  assert.ok(
    translatePrompt.includes('Information-State-Aware Distillation (ISA-Distill)'),
    'the prompt must contain the selected passage',
  );
  assert.ok(
    !store.paper(PAPER).analyses.translate,
    'no translate slot may be created in the saved analyses',
  );
  console.log('ok 7 - the translation prompt carries the passage and saves nothing');
} finally {
  rmSync(dir, { recursive: true, force: true });
}