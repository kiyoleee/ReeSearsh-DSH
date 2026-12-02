/**
 * Parse and lay out the algorithm flowchart a model returns inside its answer.
 *
 * The model is asked to append a ```json block describing nodes and edges. It
 * is not trusted: an answer may omit the block, use unknown kinds, reference
 * missing node ids, or contain a cycle. Everything here degrades to "no graph"
 * rather than throwing, so a bad generation still shows its prose.
 */

const KINDS = new Set(['start', 'process', 'decision', 'io', 'end']);
const MAX_NODES = 40;

/** Pull the last fenced ```json block out of a Markdown answer. */
export function extractGraphBlock(markdown) {
  if (typeof markdown !== 'string') return undefined;
  const pattern = /```json\s*\n([\s\S]*?)```/giu;
  let last;
  let match;
  while ((match = pattern.exec(markdown)) !== null) last = match[1];
  if (last === undefined) return undefined;
  try {
    return JSON.parse(last);
  } catch {
    return undefined;
  }
}

/** Strip the JSON block from the prose so it is not rendered twice. */
export function stripGraphBlock(markdown) {
  if (typeof markdown !== 'string') return '';
  return markdown.replace(/```json\s*\n[\s\S]*?```/giu, '').replace(/\n{3,}/gu, '\n\n').trim();
}

function cleanText(value, max) {
  return String(value ?? '').replace(/\s+/gu, ' ').trim().slice(0, max);
}

/**
 * Validate one raw graph object into `{ title, nodes, edges }`.
 * @returns undefined when there is nothing usable to draw.
 */
export function normalizeGraph(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : [];
  const rawEdges = Array.isArray(raw.edges) ? raw.edges : [];

  const nodes = [];
  const seen = new Set();
  for (const entry of rawNodes) {
    if (!entry || typeof entry !== 'object') continue;
    const id = cleanText(entry.id, 40);
    const label = cleanText(entry.label, 120);
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    nodes.push({
      id,
      label,
      detail: cleanText(entry.detail, 240),
      kind: KINDS.has(entry.kind) ? entry.kind : 'process',
    });
    if (nodes.length >= MAX_NODES) break;
  }
  if (nodes.length < 2) return undefined;

  const ids = new Set(nodes.map((node) => node.id));
  const edges = [];
  const edgeKeys = new Set();
  for (const entry of rawEdges) {
    if (!entry || typeof entry !== 'object') continue;
    const from = cleanText(entry.from, 40);
    const to = cleanText(entry.to, 40);
    // Drop dangling edges rather than drawing them into nowhere.
    if (!ids.has(from) || !ids.has(to) || from === to) continue;
    const key = `${from}\u0000${to}`;
    if (edgeKeys.has(key)) continue;
    edgeKeys.add(key);
    edges.push({ from, to, label: cleanText(entry.label, 24) });
  }
  if (edges.length === 0) return undefined;

  return { title: cleanText(raw.title, 140) || undefined, nodes, edges };
}

export function parseAlgorithmGraph(markdown) {
  return normalizeGraph(extractGraphBlock(markdown));
}

/**
 * Lay the graph out on a vertical canvas.
 *
 * Nodes are ranked by their longest path from a source (so a linear algorithm
 * draws top to bottom and a branch puts its alternatives side by side), then
 * spread horizontally within each rank.
 */
export function layoutGraph(graph, options = {}) {
  const nodeWidth = options.nodeWidth ?? 168;
  const nodeHeight = options.nodeHeight ?? 46;
  const gapY = options.gapY ?? 34;
  const gapX = options.gapX ?? 26;
  const padding = options.padding ?? 20;

  const outgoing = new Map(graph.nodes.map((node) => [node.id, []]));
  const incoming = new Map(graph.nodes.map((node) => [node.id, []]));
  for (const edge of graph.edges) {
    outgoing.get(edge.from).push(edge.to);
    incoming.get(edge.to).push(edge.from);
  }

  // Longest-path ranking, with cycle protection: a node whose rank would keep
  // growing is simply left at its first computed rank.
  const rank = new Map();
  const sources = graph.nodes.filter((node) => incoming.get(node.id).length === 0).map((node) => node.id);
  const starts = sources.length > 0 ? sources : [graph.nodes[0].id];
  const queue = starts.map((id) => ({ id, depth: 0 }));
  for (const id of starts) rank.set(id, 0);
  let guard = 0;
  while (queue.length > 0 && guard < 1000) {
    guard += 1;
    const { id, depth } = queue.shift();
    for (const next of outgoing.get(id)) {
      const candidate = depth + 1;
      if ((rank.get(next) ?? -1) >= candidate) continue;
      rank.set(next, candidate);
      queue.push({ id: next, depth: candidate });
    }
  }
  // Nodes unreachable from any source (an isolated cycle) still need a slot.
  for (const node of graph.nodes) if (!rank.has(node.id)) rank.set(node.id, 0);

  const byRank = new Map();
  for (const node of graph.nodes) {
    const level = rank.get(node.id);
    if (!byRank.has(level)) byRank.set(level, []);
    byRank.get(level).push(node);
  }
  const levels = [...byRank.keys()].sort((a, b) => a - b);
  const widest = Math.max(...levels.map((level) => byRank.get(level).length));
  const canvasWidth = padding * 2 + widest * nodeWidth + (widest - 1) * gapX;

  const placed = new Map();
  let rowIndex = 0;
  for (const level of levels) {
    const row = byRank.get(level);
    const rowWidth = row.length * nodeWidth + (row.length - 1) * gapX;
    const startX = (canvasWidth - rowWidth) / 2;
    row.forEach((node, column) => {
      placed.set(node.id, {
        ...node,
        x: startX + column * (nodeWidth + gapX),
        y: padding + rowIndex * (nodeHeight + gapY),
        width: nodeWidth,
        height: nodeHeight,
      });
    });
    rowIndex += 1;
  }

  const edges = graph.edges
    .map((edge) => {
      const from = placed.get(edge.from);
      const to = placed.get(edge.to);
      if (!from || !to) return undefined;
      return {
        ...edge,
        x1: from.x + from.width / 2,
        y1: from.y + from.height,
        x2: to.x + to.width / 2,
        y2: to.y,
      };
    })
    .filter(Boolean);

  return {
    width: canvasWidth,
    height: padding * 2 + levels.length * nodeHeight + Math.max(0, levels.length - 1) * gapY,
    nodes: graph.nodes.map((node) => placed.get(node.id)),
    edges,
    title: graph.title,
  };
}

/** Truncate a label for the box, keeping the whole string in a tooltip. */
export function shortenLabel(label, max = 26) {
  const text = String(label ?? '');
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}
