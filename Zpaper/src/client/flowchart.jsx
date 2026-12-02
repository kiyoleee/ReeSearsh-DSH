import { createElement as h } from 'react';
import { layoutGraph, shortenLabel } from './flowchart.js';

const KIND_STYLE = {
  start: { fill: 'var(--zr-flow-start-fill)', stroke: 'var(--zr-flow-start-stroke)' },
  end: { fill: 'var(--zr-flow-start-fill)', stroke: 'var(--zr-flow-start-stroke)' },
  process: { fill: 'var(--zr-flow-process-fill)', stroke: 'var(--zr-flow-process-stroke)' },
  decision: { fill: 'var(--zr-flow-decision-fill)', stroke: 'var(--zr-flow-decision-stroke)' },
  io: { fill: 'var(--zr-flow-io-fill)', stroke: 'var(--zr-flow-io-stroke)' },
};

function nodeShape(node) {
  const { x, y, width, height, kind } = node;
  const cx = x + width / 2;
  const cy = y + height / 2;
  if (kind === 'decision') {
    // A diamond needs more vertical room than a box.
    const dx = width / 2;
    const dy = height / 2 + 8;
    return `${cx},${cy - dy} ${cx + dx},${cy} ${cx},${cy + dy} ${cx - dx},${cy}`;
  }
  if (kind === 'start' || kind === 'end') {
    const rx = height / 2;
    return `M ${x + rx} ${y} H ${x + width - rx} A ${rx} ${rx} 0 0 1 ${x + width - rx} ${y + height} H ${x + rx} A ${rx} ${rx} 0 0 1 ${x + rx} ${y} Z`;
  }
  const radius = 8;
  return `M ${x + radius} ${y} H ${x + width - radius} Q ${x + width} ${y} ${x + width} ${y + radius} V ${y + height - radius} Q ${x + width} ${y + height} ${x + width - radius} ${y + height} H ${x + radius} Q ${x} ${y + height} ${x} ${y + height - radius} V ${y + radius} Q ${x} ${y} ${x + radius} ${y} Z`;
}

function edgePath(edge) {
  const midY = (edge.y1 + edge.y2) / 2;
  // A cubic segment that leaves the source downward and enters the target
  // from above, so long edges do not cut through the nodes between them.
  return `M ${edge.x1} ${edge.y1} C ${edge.x1} ${midY}, ${edge.x2} ${midY}, ${edge.x2} ${edge.y2}`;
}

/** Vertical flowchart drawn as inline SVG from a validated graph. */
export function Flowchart({ graph, t }) {
  const layout = layoutGraph(graph);
  if (!layout || layout.nodes.length === 0) return null;
  const markerId = `zr-flow-arrow-${Math.abs(layout.width * 31 + layout.height * 17) % 100000}`;

  return h(
    'div',
    { className: 'zr-flow' },
    layout.title ? h('div', { className: 'zr-flow-title' }, layout.title) : null,
    h(
      'div',
      { className: 'zr-flow-canvas' },
      h(
        'svg',
        {
          viewBox: `0 0 ${layout.width} ${layout.height}`,
          width: layout.width,
          height: layout.height,
          role: 'img',
          'aria-label': layout.title ? `${t('analysis.algorithmFlow')}: ${layout.title}` : t('analysis.algorithmFlow'),
        },
        h(
          'defs',
          null,
          h(
            'marker',
            {
              id: markerId,
              viewBox: '0 0 8 8',
              refX: 7,
              refY: 4,
              markerWidth: 7,
              markerHeight: 7,
              orient: 'auto-start-reverse',
            },
            h('path', { d: 'M 0 0 L 8 4 L 0 8 z', fill: 'var(--zr-flow-edge)' }),
          ),
        ),
        layout.edges.map((edge, index) =>
          h(
            'g',
            { key: `e${index}` },
            h('path', {
              d: edgePath(edge),
              fill: 'none',
              stroke: 'var(--zr-flow-edge)',
              strokeWidth: 1.5,
              markerEnd: `url(#${markerId})`,
            }),
            edge.label
              ? h(
                  'text',
                  {
                    x: (edge.x1 + edge.x2) / 2 + 6,
                    y: (edge.y1 + edge.y2) / 2,
                    className: 'zr-flow-edge-label',
                  },
                  edge.label,
                )
              : null,
          ),
        ),
        layout.nodes.map((node) => {
          const style = KIND_STYLE[node.kind] ?? KIND_STYLE.process;
          const isDiamond = node.kind === 'decision';
          return h(
            'g',
            { key: node.id, className: 'zr-flow-node' },
            h('title', null, node.detail ? `${node.label}\n${node.detail}` : node.label),
            h('path', {
              d: nodeShape(node),
              fill: style.fill,
              stroke: style.stroke,
              strokeWidth: 1.3,
            }),
            h(
              'text',
              {
                x: node.x + node.width / 2,
                y: isDiamond ? node.y + node.height / 2 + 4 : node.y + node.height / 2 + 4,
                className: 'zr-flow-label',
              },
              shortenLabel(node.label, isDiamond ? 16 : 22),
            ),
          );
        }),
      ),
    ),
    h(
      'div',
      { className: 'zr-flow-legend' },
      [['start', t('analysis.kindStart')], ['process', t('analysis.kindProcess')], ['io', t('analysis.kindIo')], ['decision', t('analysis.kindDecision')]]
        .map(([kind, label]) =>
          h(
            'span',
            { key: kind, className: 'zr-flow-legend-item' },
            h('span', { className: 'zr-flow-swatch', style: { borderColor: KIND_STYLE[kind].stroke, background: KIND_STYLE[kind].fill } }),
            label,
          ),
        ),
    ),
  );
}
