import { createElement as h, Fragment, useMemo } from 'react';

const SAFE_URL = /^(?:https?:|mailto:)/iu;

function safeHref(value) {
  const text = String(value ?? '').trim();
  return SAFE_URL.test(text) ? text : undefined;
}

function renderInline(text, keyBase) {
  const source = String(text ?? '');
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\[[^\]]+\]\([^)]+\)|https?:\/\/[^\s<)]+|\*[^*\n]+\*|_[^_\n]+_|~~[^~]+~~)/gu;
  const parts = [];
  let last = 0;
  let match;
  let index = 0;
  while ((match = pattern.exec(source)) !== null) {
    if (match.index > last) parts.push(source.slice(last, match.index));
    const token = match[0];
    const key = `${keyBase}-i${index++}`;
    if (token.startsWith('**') || token.startsWith('__')) {
      parts.push(h('strong', { key }, renderInline(token.slice(2, -2), key)));
    } else if (token.startsWith('`')) {
      parts.push(h('code', { key, className: 'zr-md-code' }, token.slice(1, -1)));
    } else if (token.startsWith('[')) {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/u.exec(token);
      const href = safeHref(link?.[2]);
      parts.push(
        href
          ? h('a', { key, href, target: '_blank', rel: 'noreferrer noopener' }, renderInline(link[1], key))
          : token,
      );
    } else if (token.startsWith('~~')) {
      parts.push(h('del', { key }, renderInline(token.slice(2, -2), key)));
    } else if (token.startsWith('http')) {
      const href = safeHref(token.replace(/[.,;:]+$/u, ''));
      parts.push(href ? h('a', { key, href, target: '_blank', rel: 'noreferrer noopener' }, token) : token);
    } else if (token.startsWith('*') || token.startsWith('_')) {
      parts.push(h('em', { key }, renderInline(token.slice(1, -1), key)));
    } else {
      parts.push(token);
    }
    last = match.index + token.length;
  }
  if (last < source.length) parts.push(source.slice(last));
  return parts;
}

function splitTableRow(line) {
  return line
    .trim()
    .replace(/^\|/u, '')
    .replace(/\|$/u, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line) {
  return /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?\s*$/u.test(line);
}

function parseBlocks(text) {
  const lines = String(text ?? '').replace(/\r\n/gu, '\n').split('\n');
  const blocks = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (line.trim() === '') {
      index += 1;
      continue;
    }
    const fence = /^\s*```([\w+-]*)\s*$/u.exec(line);
    if (fence) {
      const language = fence[1] ?? '';
      const body = [];
      index += 1;
      while (index < lines.length && !/^\s*```\s*$/u.test(lines[index])) {
        body.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: 'code', language, text: body.join('\n') });
      continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/u.exec(line);
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] });
      index += 1;
      continue;
    }
    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/u.test(line)) {
      blocks.push({ type: 'hr' });
      index += 1;
      continue;
    }
    if (/^\s*>/u.test(line)) {
      const body = [];
      while (index < lines.length && /^\s*>/u.test(lines[index])) {
        body.push(lines[index].replace(/^\s*>\s?/u, ''));
        index += 1;
      }
      blocks.push({ type: 'quote', text: body.join('\n') });
      continue;
    }
    if (line.includes('|') && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
      const header = splitTableRow(line);
      index += 2;
      const rows = [];
      while (index < lines.length && lines[index].includes('|') && lines[index].trim() !== '') {
        rows.push(splitTableRow(lines[index]));
        index += 1;
      }
      blocks.push({ type: 'table', header, rows });
      continue;
    }
    const listMatch = /^\s*(?:[-*+]|\d+[.)])\s+/u.exec(line);
    if (listMatch) {
      const ordered = /^\s*\d+[.)]/u.test(line);
      const items = [];
      while (index < lines.length) {
        const current = lines[index];
        const item = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/u.exec(current);
        if (!item) break;
        items.push(item[1]);
        index += 1;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }
    const paragraph = [line];
    index += 1;
    while (index < lines.length && lines[index].trim() !== '') {
      if (/^\s*(?:#{1,6}\s|```|>|[-*+]\s|\d+[.)]\s)/u.test(lines[index])) break;
      if (lines[index].includes('|') && index + 1 < lines.length && isTableSeparator(lines[index + 1])) break;
      paragraph.push(lines[index]);
      index += 1;
    }
    blocks.push({ type: 'paragraph', text: paragraph.join('\n') });
  }
  return blocks;
}

function Table({ header, rows, keyBase }) {
  return h(
    'div',
    { className: 'zr-md-table-wrap' },
    h(
      'table',
      { className: 'zr-md-table' },
      h('thead', null, h('tr', null, header.map((cell, index) => h('th', { key: `${keyBase}-h${index}` }, renderInline(cell, `${keyBase}-h${index}`))))),
      h(
        'tbody',
        null,
        rows.map((row, rowIndex) =>
          h(
            'tr',
            { key: `${keyBase}-r${rowIndex}` },
            header.map((_, cellIndex) =>
              h(
                'td',
                { key: `${keyBase}-r${rowIndex}c${cellIndex}` },
                renderInline(row[cellIndex] ?? '', `${keyBase}-r${rowIndex}c${cellIndex}`),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

/** Small, safe Markdown renderer for model output. */
export function Markdown({ text, className }) {
  const blocks = useMemo(() => parseBlocks(text), [text]);
  return h(
    'div',
    { className: `zr-markdown ${className ?? ''}` },
    blocks.map((block, index) => {
      const key = `b${index}`;
      switch (block.type) {
        case 'heading': {
          const tag = `h${Math.min(6, Math.max(1, block.level))}`;
          return h(tag, { key, className: `zr-md-h zr-md-h${block.level}` }, renderInline(block.text, key));
        }
        case 'code':
          return h(
            'pre',
            { key, className: 'zr-md-pre' },
            block.language ? h('span', { className: 'zr-md-lang' }, block.language) : null,
            h('code', null, block.text),
          );
        case 'quote':
          return h('blockquote', { key, className: 'zr-md-quote' }, renderInline(block.text, key));
        case 'hr':
          return h('hr', { key, className: 'zr-md-hr' });
        case 'list': {
          const tag = block.ordered ? 'ol' : 'ul';
          return h(
            tag,
            { key, className: 'zr-md-list' },
            block.items.map((item, itemIndex) => h('li', { key: `${key}-${itemIndex}` }, renderInline(item, `${key}-${itemIndex}`))),
          );
        }
        case 'table':
          return h(Table, { key, header: block.header, rows: block.rows, keyBase: key });
        default:
          return h('p', { key, className: 'zr-md-p' }, renderInline(block.text, key));
      }
    }),
  );
}

export function plainMarkdown(text, max = 160) {
  const normalized = String(text ?? '')
    .replace(/```[\s\S]*?```/gu, ' ')
    .replace(/[#>*_`~|]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  return normalized.length > max ? `${normalized.slice(0, max - 1)}…` : normalized;
}

export { Fragment };
