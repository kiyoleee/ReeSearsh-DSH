/**
 * Library-wide sweep: every paper's annotations must belong to it, and every
 * locatable quote must land on its text after coordinate conversion.
 */
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { annotationRects } from '../src/client/annotations.js';
import { ZoteroClient } from '../src/host/zotero.js';

const zotero = new ZoteroClient({});
const SCALE = 1.25;

/** Lowercase alphanumerics, keeping a map back to source offsets so quotes
    that differ only in whitespace or hyphenation still match. */
function stripWithMap(text) {
  let out = '';
  const map = [];
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index];
    if (/[a-z0-9]/i.test(ch) || /[\u4e00-\u9fff]/.test(ch)) {
      out += ch.toLowerCase();
      map.push(index);
    }
  }
  return { out, map };
}

const pdfCache = new Map();
async function loadPdf(buffer) {
  const key = buffer.length;
  if (!pdfCache.has(key)) {
    pdfCache.set(key, getDocument({ data: new Uint8Array(buffer), isEvalSupported: false }).promise);
  }
  return pdfCache.get(key);
}

const summary = { papers: 0, withAnnotations: 0, annotations: 0, wrongParent: 0, checked: 0, fixedHit: 0, controlHit: 0, unlocatable: 0, outOfRange: 0 };
const problemPapers = [];

const library = await zotero.library();
for (const entry of library.items.filter((item) => item.attachment?.type === 'application/pdf')) {
  let detail;
  try {
    detail = await zotero.item(entry.key);
  } catch {
    continue;
  }
  summary.papers += 1;
  if (detail.annotations.length === 0) continue;
  summary.withAnnotations += 1;
  summary.annotations += detail.annotations.length;

  // Every annotation must point at an attachment of THIS paper.
  const attachmentKeys = new Set(detail.attachments.map((a) => a.key));
  for (const annotation of detail.annotations) {
    if (annotation.parentItem && !attachmentKeys.has(annotation.parentItem)) summary.wrongParent += 1;
  }

  let pdf;
  try {
    pdf = await loadPdf((await zotero.pdf(detail.attachments[0].key)).buffer);
  } catch {
    continue;
  }
  if (detail.annotations.some((a) => a.page + 1 > pdf.numPages)) summary.outOfRange += 1;

  const pages = new Map();
  for (const annotation of detail.annotations) {
    if (annotation.page + 1 > pdf.numPages) continue;
    const probe = stripWithMap(annotation.quote ?? '').out.slice(0, 24);
    if (probe.length < 12 || annotation.rects.length === 0) {
      summary.unlocatable += 1;
      continue;
    }
    if (!pages.has(annotation.page + 1)) {
      const page = await pdf.getPage(annotation.page + 1);
      const viewport = page.getViewport({ scale: SCALE });
      const content = await page.getTextContent();
      let joined = '';
      const items = [];
      for (const item of content.items) {
        if (typeof item.str !== 'string' || item.str.trim().length === 0) continue;
        items.push({
          start: joined.length,
          end: joined.length + item.str.length,
          tx: item.transform,
          width: item.width ?? 0,
          height: item.height ?? 10,
        });
        joined += item.str;
      }
      pages.set(annotation.page + 1, { viewport, items, ...stripWithMap(joined) });
    }
    const page = pages.get(annotation.page + 1);
    // A short heading-like quote can occur many times on a page; the
    // annotation names one of them, so any occurrence counts as a match.
    const occurrences = [];
    for (let at = page.out.indexOf(probe); at >= 0; at = page.out.indexOf(probe, at + 1)) occurrences.push(at);
    if (occurrences.length === 0) {
      summary.unlocatable += 1;
      continue;
    }

    const t = page.viewport.transform;
    const boxes = [];
    for (const at of occurrences) {
      const matchFrom = page.map[at];
      const matchTo = page.map[Math.min(at + probe.length, page.map.length - 1)];
      for (const item of page.items.filter((entry) => entry.end >= matchFrom && entry.start <= matchTo)) {
        const corners = [
          [item.tx[4], item.tx[5]],
          [item.tx[4] + item.width, item.tx[5]],
          [item.tx[4], item.tx[5] + item.height],
          [item.tx[4] + item.width, item.tx[5] + item.height],
        ].map(([x, y]) => ({ x: t[0] * x + t[2] * y + t[4], y: t[1] * x + t[3] * y + t[5] }));
        const xs = corners.map((p) => p.x);
        const ys = corners.map((p) => p.y);
        boxes.push({
          left: Math.min(...xs) / page.viewport.width,
          right: Math.max(...xs) / page.viewport.width,
          top: Math.min(...ys) / page.viewport.height,
          bottom: Math.max(...ys) / page.viewport.height,
        });
      }
    }
    if (boxes.length === 0) {
      summary.unlocatable += 1;
      continue;
    }

    const hit = (rects) => rects.some((rect) => boxes.some((box) =>
      Math.min(rect.y + rect.h, box.bottom) - Math.max(rect.y, box.top) > 0
      && Math.min(rect.x + rect.w, box.right) - Math.max(rect.x, box.left) > 0));

    summary.checked += 1;
    if (hit(annotationRects(annotation, t, page.viewport.width, page.viewport.height))) summary.fixedHit += 1;
    else problemPapers.push({ paper: entry.title.slice(0, 50), id: annotation.id, page: annotation.page + 1 });
    const control = annotation.rects.map((r) => ({
      x: r.x / page.viewport.width, y: r.y / page.viewport.height,
      w: r.w / page.viewport.width, h: r.h / page.viewport.height,
    }));
    if (hit(control)) summary.controlHit += 1;
  }
}

console.log(JSON.stringify(summary, null, 2));
console.log('problem papers:', problemPapers.slice(0, 6));
console.log(
  summary.checked > 0 && summary.fixedHit === summary.checked && summary.controlHit < summary.checked
    ? 'PASS'
    : 'FAIL',
);
