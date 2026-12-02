/**
 * Unit tests for the algorithm flowchart parser and layout.
 *
 * The model output is untrusted: it may omit the JSON block, use unknown
 * kinds, reference missing node ids, or contain a cycle. Every case must
 * degrade to "no graph" instead of throwing, and a valid graph must lay out
 * without overlapping nodes.
 */
import assert from 'node:assert/strict';
import {
  extractGraphBlock,
  layoutGraph,
  normalizeGraph,
  parseAlgorithmGraph,
  shortenLabel,
  stripGraphBlock,
} from '../src/client/flowchart.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

const ANSWER = `## 算法分析

核心算法是 ISA-Distill，流程如下。

\`\`\`json
{
  "title": "ISA-Distill",
  "nodes": [
    { "id": "s1", "label": "采样轨迹", "kind": "start" },
    { "id": "s2", "label": "估计可恢复性", "kind": "process" },
    { "id": "d1", "label": "可恢复性高？", "kind": "decision" },
    { "id": "s3", "label": "事实使用反馈", "kind": "process" },
    { "id": "s4", "label": "证据寻求反馈", "kind": "process" },
    { "id": "e1", "label": "策略优化", "kind": "end" }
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

test('extracts the JSON block from an answer', () => {
  const raw = extractGraphBlock(ANSWER);
  assert.equal(raw.title, 'ISA-Distill');
  assert.equal(raw.nodes.length, 6);
});

test('strips the block from the prose so it is not rendered twice', () => {
  const prose = stripGraphBlock(ANSWER);
  assert.ok(prose.includes('核心算法是 ISA-Distill'));
  assert.ok(!prose.includes('"nodes"'), 'the raw JSON must not remain');
  assert.ok(!prose.includes('```json'));
});

test('parses a valid answer into a graph', () => {
  const graph = parseAlgorithmGraph(ANSWER);
  assert.equal(graph.nodes.length, 6);
  assert.equal(graph.edges.length, 6);
  assert.equal(graph.nodes[2].kind, 'decision');
});

test('an answer without a block yields no graph', () => {
  assert.equal(parseAlgorithmGraph('只是普通文本，没有代码块。'), undefined);
  assert.equal(parseAlgorithmGraph(''), undefined);
  assert.equal(parseAlgorithmGraph(undefined), undefined);
});

test('malformed JSON yields no graph instead of throwing', () => {
  assert.equal(parseAlgorithmGraph('```json\n{ "nodes": [ }\n```'), undefined);
});

test('unknown kinds fall back to process', () => {
  const graph = normalizeGraph({
    nodes: [{ id: 'a', label: 'A', kind: 'wat' }, { id: 'b', label: 'B' }],
    edges: [{ from: 'a', to: 'b' }],
  });
  assert.equal(graph.nodes[0].kind, 'process');
});

test('dangling edges are dropped', () => {
  const graph = normalizeGraph({
    nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
    edges: [{ from: 'a', to: 'b' }, { from: 'a', to: 'nope' }, { from: 'a', to: 'a' }],
  });
  assert.deepEqual(graph.edges, [{ from: 'a', to: 'b', label: '' }]);
});

test('a graph with no usable edges yields nothing', () => {
  assert.equal(normalizeGraph({ nodes: [{ id: 'a', label: 'A' }], edges: [] }), undefined);
  assert.equal(normalizeGraph({ nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [] }), undefined);
  assert.equal(normalizeGraph(null), undefined);
  assert.equal(normalizeGraph({ nodes: 'x' }), undefined);
});

test('duplicate node ids are ignored', () => {
  const graph = normalizeGraph({
    nodes: [{ id: 'a', label: 'A' }, { id: 'a', label: 'dup' }, { id: 'b', label: 'B' }],
    edges: [{ from: 'a', to: 'b' }],
  });
  assert.equal(graph.nodes.length, 2);
  assert.equal(graph.nodes[0].label, 'A');
});

test('a cyclic graph still lays out', () => {
  const graph = normalizeGraph({
    nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }],
    edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a' }],
  });
  const layout = layoutGraph(graph);
  assert.equal(layout.nodes.length, 3);
  assert.ok(layout.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y)));
});

test('layout puts sequential steps on distinct rows', () => {
  const graph = normalizeGraph({
    nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }],
    edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }],
  });
  const layout = layoutGraph(graph);
  const byId = new Map(layout.nodes.map((node) => [node.id, node]));
  assert.ok(byId.get('a').y < byId.get('b').y, 'a must be above b');
  assert.ok(byId.get('b').y < byId.get('c').y, 'b must be above c');
});

test('layout keeps branch alternatives on the same row, side by side', () => {
  const graph = normalizeGraph({
    nodes: [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
      { id: 'd', label: 'D' },
    ],
    edges: [
      { from: 'a', to: 'b' },
      { from: 'a', to: 'c' },
      { from: 'b', to: 'd' },
      { from: 'c', to: 'd' },
    ],
  });
  const layout = layoutGraph(graph);
  const byId = new Map(layout.nodes.map((node) => [node.id, node]));
  assert.equal(byId.get('b').y, byId.get('c').y, 'siblings share a row');
  assert.notEqual(byId.get('b').x, byId.get('c').x, 'siblings do not overlap');
});

test('layout never overlaps two nodes', () => {
  const graph = normalizeGraph({
    nodes: [
      { id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' },
      { id: 'd', label: 'D' }, { id: 'e', label: 'E' }, { id: 'f', label: 'F' },
    ],
    edges: [
      { from: 'a', to: 'b' }, { from: 'a', to: 'c' }, { from: 'a', to: 'd' },
      { from: 'b', to: 'e' }, { from: 'c', to: 'e' }, { from: 'd', to: 'f' },
    ],
  });
  const layout = layoutGraph(graph);
  for (let i = 0; i < layout.nodes.length; i += 1) {
    for (let j = i + 1; j < layout.nodes.length; j += 1) {
      const a = layout.nodes[i];
      const b = layout.nodes[j];
      const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      assert.ok(overlapX <= 0 || overlapY <= 0, `nodes ${a.id} and ${b.id} overlap`);
    }
  }
});

test('layout edges connect their endpoints', () => {
  const graph = normalizeGraph({
    nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
    edges: [{ from: 'a', to: 'b' }],
  });
  const layout = layoutGraph(graph);
  assert.equal(layout.edges.length, 1);
  const [edge] = layout.edges;
  const [a, b] = layout.nodes;
  assert.equal(edge.y1, a.y + a.height, 'edge leaves the bottom of the source');
  assert.equal(edge.y2, b.y, 'edge enters the top of the target');
});

test('shortens long labels but keeps the whole string in a tooltip', () => {
  assert.equal(shortenLabel('short', 22), 'short');
  const long = 'a'.repeat(50);
  const short = shortenLabel(long, 10);
  assert.ok(short.length <= 10, `expected <=10 chars, got ${short.length}`);
  assert.ok(short.endsWith('\u2026'));
  assert.equal(shortenLabel(null, 5), '');
});

test('an oversized graph is bounded', () => {
  const nodes = Array.from({ length: 200 }, (_, index) => ({ id: `n${index}`, label: `step ${index}` }));
  const edges = nodes.slice(1).map((node, index) => ({ from: `n${index}`, to: node.id }));
  const graph = normalizeGraph({ nodes, edges });
  assert.ok(graph.nodes.length <= 40, `expected <=40 nodes, got ${graph.nodes.length}`);
});

console.log(`\n${passed} passed`);
