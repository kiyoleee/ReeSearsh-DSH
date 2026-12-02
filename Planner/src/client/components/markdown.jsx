/** A small, dependency-free Markdown editor and preview renderer. */
import { createElement as h, useEffect, useMemo, useRef, useState } from 'react';
import { Btn, IconBtn, Seg } from '../ui.jsx';
import { IconBold, IconCode, IconHeading, IconItalic, IconLink, IconList, IconQuote } from './md-icons.jsx';

/* ------------------------------------------------------------- inline text */

function inline(text, keyPrefix) {
  const nodes = [];
  let rest = String(text);
  let index = 0;
  // Order matters: code first, then links, then emphasis.
  const pattern = /(`[^`]+`)|(\[([^\]]+)\]\(([^)\s]+)\))|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(~~[^~]+~~)/;
  while (rest.length > 0) {
    const match = pattern.exec(rest);
    if (!match) {
      nodes.push(rest);
      break;
    }
    if (match.index > 0) nodes.push(rest.slice(0, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index++}`;
    if (token.startsWith('`')) {
      nodes.push(h('code', { key }, token.slice(1, -1)));
    } else if (token.startsWith('[')) {
      const href = String(match[4] ?? '');
      // Only safe schemes: never let user Markdown smuggle a javascript: URL.
      const safe = /^(https?:\/\/|mailto:|#|\/|\.\/|\.\.\/)/i.test(href) ? href : null;
      if (safe) {
        nodes.push(h('a', { key, href: safe, target: '_blank', rel: 'noreferrer noopener' }, match[3]));
      } else {
        nodes.push(h('span', { key }, `${match[3]} (${href})`));
      }
    } else if (token.startsWith('**')) {
      nodes.push(h('strong', { key }, token.slice(2, -2)));
    } else if (token.startsWith('~~')) {
      nodes.push(h('del', { key }, token.slice(2, -2)));
    } else {
      nodes.push(h('em', { key }, token.slice(1, -1)));
    }
    rest = rest.slice(match.index + token.length);
  }
  return nodes;
}

/* --------------------------------------------------------------- renderer */

/** Render Markdown into React nodes: no HTML injection, no external parser. */
export function renderMarkdown(source) {
  const lines = String(source ?? '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let index = 0;
  let key = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (line.trim() === '') {
      index += 1;
      continue;
    }
    if (/^```/.test(line.trim())) {
      const code = [];
      index += 1;
      while (index < lines.length && !/^```/.test(lines[index].trim())) {
        code.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push(h('pre', { key: `b${key++}` }, h('code', null, code.join('\n'))));
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push(h(`h${heading[1].length}`, { key: `b${key++}` }, ...inline(heading[2], `h${key}`)));
      index += 1;
      continue;
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      blocks.push(h('hr', { key: `b${key++}` }));
      index += 1;
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      const quote = [];
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^\s*>\s?/, ''));
        index += 1;
      }
      blocks.push(h('blockquote', { key: `b${key++}` }, ...inline(quote.join(' '), `q${key}`)));
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows = [];
      while (index < lines.length && /^\s*\|.*\|\s*$/.test(lines[index])) {
        rows.push(lines[index].trim());
        index += 1;
      }
      const cells = (row) =>
        row
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());
      const header = cells(rows[0]);
      const bodyRows = rows
        .slice(1)
        .filter((row) => !/^\|?[\s:|-]+\|?$/.test(row));
      blocks.push(
        h(
          'table',
          { key: `b${key++}` },
          h('thead', null, h('tr', null, header.map((cell, cellIndex) => h('th', { key: cellIndex }, ...inline(cell, `th${cellIndex}`))))),
          h(
            'tbody',
            null,
            bodyRows.map((row, rowIndex) =>
              h('tr', { key: rowIndex }, cells(row).map((cell, cellIndex) => h('td', { key: cellIndex }, ...inline(cell, `td${rowIndex}-${cellIndex}`)))),
            ),
          ),
        ),
      );
      continue;
    }
    const bullet = /^\s*([-*+])\s+(.*)$/.exec(line);
    const ordered = /^\s*(\d+)[.)]\s+(.*)$/.exec(line);
    if (bullet || ordered) {
      const items = [];
      const isOrdered = Boolean(ordered);
      while (index < lines.length) {
        const nextBullet = /^\s*[-*+]\s+(.*)$/.exec(lines[index]);
        const nextOrdered = /^\s*(\d+)[.)]\s+(.*)$/.exec(lines[index]);
        if (isOrdered ? !nextOrdered : !nextBullet) break;
        items.push((isOrdered ? nextOrdered[2] : nextBullet[1]).trim());
        index += 1;
      }
      blocks.push(
        h(
          isOrdered ? 'ol' : 'ul',
          { key: `b${key++}` },
          items.map((item, itemIndex) => {
            const task = /^\[( |x|X)\]\s+/.exec(item);
            if (task) {
              return h(
                'li',
                { key: itemIndex },
                h('input', { type: 'checkbox', checked: task[1].toLowerCase() === 'x', readOnly: true, className: 'pb-md-check' }),
                ...inline(item.slice(task[0].length), `li${itemIndex}`),
              );
            }
            return h('li', { key: itemIndex }, ...inline(item, `li${itemIndex}`));
          }),
        ),
      );
      continue;
    }
    const paragraph = [line];
    index += 1;
    while (index < lines.length && lines[index].trim() !== '' && !/^(#{1,6}\s|```|\s*[-*+]\s|\s*\d+[.)]\s|>|\|)/.test(lines[index])) {
      paragraph.push(lines[index]);
      index += 1;
    }
    blocks.push(h('p', { key: `b${key++}` }, ...inline(paragraph.join(' '), `p${key}`)));
  }
  return blocks;
}

/* ---------------------------------------------------------------- editor */

function wrapSelection(textarea, before, after = before, placeholder = '') {
  if (!textarea) return;
  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? start;
  const value = textarea.value;
  const selected = value.slice(start, end) || placeholder;
  const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
  textarea.value = next;
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
  const cursor = start + before.length + selected.length;
  textarea.setSelectionRange(cursor, cursor);
  textarea.focus();
}

function prefixLines(textarea, prefix) {
  if (!textarea) return;
  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? start;
  const value = textarea.value;
  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  const block = value.slice(lineStart, end);
  const next = block
    .split('\n')
    .map((line) => `${prefix}${line}`)
    .join('\n');
  const updated = value.slice(0, lineStart) + next + value.slice(end);
  textarea.value = updated;
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
  textarea.focus();
}

/**
 * Controlled Markdown editor with toolbar, optional live preview, and an
 * optional footer. The parent owns the text and save state.
 */
export function MarkdownEditor({
  value,
  onChange,
  t,
  toolbarExtra,
  footer,
  minHeight,
  previewDefault = true,
  textareaRef,
  placeholder,
}) {
  const [mode, setMode] = useState(previewDefault ? 'split' : 'write');
  const localRef = useRef(null);
  const ref = textareaRef ?? localRef;
  const nodes = useMemo(() => (mode === 'write' ? null : renderMarkdown(value)), [value, mode]);

  useEffect(() => {
    if (mode === 'write' && ref.current) ref.current.focus();
  }, [mode, ref]);

  const tools = [
    { icon: IconBold, label: t('md.bold'), run: () => wrapSelection(ref.current, '**', '**', t('md.bold')) },
    { icon: IconItalic, label: t('md.italic'), run: () => wrapSelection(ref.current, '*', '*', t('md.italic')) },
    { icon: IconHeading, label: t('md.heading'), run: () => prefixLines(ref.current, '## ') },
    { icon: IconList, label: t('md.list'), run: () => prefixLines(ref.current, '- ') },
    { icon: IconQuote, label: t('md.quote'), run: () => prefixLines(ref.current, '> ') },
    { icon: IconCode, label: t('md.code'), run: () => wrapSelection(ref.current, '`', '`', 'code') },
    { icon: IconLink, label: t('md.link'), run: () => wrapSelection(ref.current, '[', '](https://)', 'text') },
  ];

  return h(
    'div',
    { className: 'pb-md' },
    h(
      'div',
      { className: 'pb-md-toolbar' },
      tools.map((tool) =>
        h(IconBtn, { key: tool.label, label: tool.label, variant: 'ghost', size: 'sm', onClick: tool.run }, h(tool.icon, { size: 14 })),
      ),
      toolbarExtra ? h('span', { className: 'pb-row', style: { marginLeft: 4 } }, toolbarExtra) : null,
      h(Seg, {
        size: 'sm',
        value: mode,
        onChange: setMode,
        options: [
          { value: 'write', label: t('md.write') },
          { value: 'split', label: t('md.preview') },
        ],
      }),
    ),
    h(
      'div',
      { className: `pb-md-body${mode === 'write' ? ' single' : ''}` },
      h('textarea', {
        ref,
        className: 'pb-md-text',
        value,
        placeholder,
        style: minHeight ? { minHeight } : undefined,
        spellCheck: false,
        onChange: (event) => onChange(event.target.value),
      }),
      mode !== 'write' ? h('div', { className: 'pb-md-preview' }, nodes) : null,
    ),
    footer ? h('div', { className: 'pb-md-status' }, footer) : null,
  );
}

export { wrapSelection, prefixLines };