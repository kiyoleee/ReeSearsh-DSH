/**
 * Verify Zotero annotation coordinates land on the text they quote.
 *
 * Zotero stores annotation rects in PDF user space (bottom-left origin, Y up)
 * while the page renders top-left origin, Y down. Getting that backwards
 * places every highlight mirrored across the page midline - the reported
 * "annotations flying around" bug.
 *
 * For each Zotero annotation whose quote can be located in the PDF text
 * layer, the converted rect must overlap that text. A control conversion
 * (the naive, un-mirrored one) must FAIL the same assertion, so the test
 * cannot pass by accident.
 */
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { annotationRects } from '../src/client/annotations.js';
import { ZoteroClient } from '../src/host/zotero.js';

const zotero = new ZoteroClient({});
const SCALE = 1.5;

/** pdf.js `Util.transform`: compose two affine matrices. */
function multiply(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

/** Lowercase alphanumerics with a map back to source offsets, so quotes that
    differ only in spacing or hyphenation still match. */
function stripWithMap(text) {
  let out = '';
  const map = [];
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index];
    if (/[a-z0-9]/i.test(ch)) {
      out += ch.toLowerCase();
      map.push(index);
    } else if (/[\u4e00-\u9fff]/.test(ch)) {
      out += ch;
      map.push(index);
    }
  }
  return { out, map };
}

async function pageData(doc, pageNumber) {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: SCALE });
  const content = await page.getTextContent();
  const items = [];
  let joined = '';
  for (const item of content.items) {
    if (typeof item.str !== 'string' || item.str.trim().length === 0) continue;
    items.push({
      str: item.str,
      start: joined.length,
      end: joined.length + item.str.length,
      tx: item.transform,
      width: item.width ?? 0,
      height: item.height ?? Math.abs(item.transform[3]) ?? 10,
    });
    joined += item.str;
  }
  const { out, map } = stripWithMap(joined);
  return { viewport, items, joined, stripped: out, map };
}

/** Normalized boxes (page fractions) of every text item in the quote range. */
function itemBoxesForRange(page, from, to) {
  const covered = page.items.filter((entry) => entry.end >= from && entry.start <= to);
  const boxes = [];
  for (const item of covered) {
    const width = item.width;
    const corners = [
      [item.tx[4], item.tx[5]],
      [item.tx[4] + width, item.tx[5]],
      [item.tx[4], item.tx[5] + item.height],
      [item.tx[4] + width, item.tx[5] + item.height],
    ].map(([x, y]) => ({
      x: page.viewport.transform[0] * x + page.viewport.transform[2] * y + page.viewport.transform[4],
      y: page.viewport.transform[1] * x + page.viewport.transform[3] * y + page.viewport.transform[5],
    }));
    const xs = corners.map((point) => point.x);
    const ys = corners.map((point) => point.y);
    boxes.push({
      left: Math.min(...xs) / page.viewport.width,
      right: Math.max(...xs) / page.viewport.width,
      top: Math.min(...ys) / page.viewport.height,
      bottom: Math.max(...ys) / page.viewport.height,
    });
  }
  return boxes;
}

function overlaps(rect, box) {
  const vertical = Math.min(rect.y + rect.h, box.bottom) - Math.max(rect.y, box.top);
  const horizontal = Math.min(rect.x + rect.w, box.right) - Math.max(rect.x, box.left);
  return vertical > 0 && horizontal > 0;
}

async function checkPaper(key) {
  const detail = await zotero.item(key);
  const pdf = await zotero.pdf(detail.attachments[0].key);
  const doc = await getDocument({ data: new Uint8Array(pdf.buffer), isEvalSupported: false }).promise;
  const pages = new Map();

  const stats = { paper: key, annotations: detail.annotations.length, fixed: 0, controlPassed: 0, fixedPassed: 0, unlocatable: 0, outOfRange: 0, failures: [] };

  for (const annotation of detail.annotations) {
    if (annotation.page + 1 > doc.numPages) {
      stats.outOfRange += 1;
      continue;
    }
    if (!annotation.quote || annotation.quote.trim().length < 12 || annotation.rects.length === 0) {
      stats.unlocatable += 1;
      continue;
    }
    if (!pages.has(annotation.page + 1)) pages.set(annotation.page + 1, await pageData(doc, annotation.page + 1));
    const page = pages.get(annotation.page + 1);

    const probe = stripWithMap(annotation.quote.replace(/\s+/gu, ' ').trim()).out.slice(0, 24);
    if (probe.length < 12) {
      stats.unlocatable += 1;
      continue;
    }
    const at = page.stripped.indexOf(probe);
    if (at < 0) {
      stats.unlocatable += 1;
      continue;
    }
    const startOffset = page.map[at];
    const endOffset = page.map[Math.min(at + probe.length, page.map.length - 1)];
    const boxes = itemBoxesForRange(page, startOffset, endOffset);
    if (boxes.length === 0) {
      stats.unlocatable += 1;
      continue;
    }

    stats.fixed += 1;
    const fixed = annotationRects(annotation, page.viewport.transform, page.viewport.width, page.viewport.height);
    const control = annotation.rects.map((rect) => ({
      x: rect.x / page.viewport.width,
      y: rect.y / page.viewport.height,
      w: rect.w / page.viewport.width,
      h: rect.h / page.viewport.height,
    }));

    const fixedHit = fixed.some((rect) => boxes.some((box) => overlaps(rect, box)));
    const controlHit = control.some((rect) => boxes.some((box) => overlaps(rect, box)));
    if (fixedHit) stats.fixedPassed += 1;
    if (controlHit) stats.controlPassed += 1;
    if (!fixedHit) {
      stats.failures.push({
        id: annotation.id,
        page: annotation.page + 1,
        quote: annotation.quote.slice(0, 40),
        converted: fixed[0] && Object.fromEntries(Object.entries(fixed[0]).map(([k, v]) => [k, +v.toFixed(3)])),
        text: boxes[0] && Object.fromEntries(Object.entries(boxes[0]).map(([k, v]) => [k, +v.toFixed(3)])),
      });
    }
  }
  return stats;
}

const keys = process.argv.slice(2);
if (keys.length === 0) {
  // No pinned key in a shared checkout: take an annotated paper from the
  // reader's own library instead.
  const { pickPaperWithAnnotations } = await import('./pick-paper.mjs');
  const sample = await pickPaperWithAnnotations(zotero);
  keys.push(sample.item.key);
  console.log(`using annotated paper ${sample.item.key} (${sample.annotations.length} annotations)`);
}

let exitCode = 0;
for (const key of keys) {
  const stats = await checkPaper(key);
  console.log(
    `${stats.paper}: annotations=${stats.annotations} checked=${stats.fixed} fixed-hit=${stats.fixedPassed} ` +
    `control-hit=${stats.controlPassed} unlocatable=${stats.unlocatable} page-out-of-range=${stats.outOfRange}`,
  );
  if (stats.failures.length > 0) {
    console.log('  failures:', JSON.stringify(stats.failures.slice(0, 4), null, 2));
    exitCode = 1;
  }
  if (stats.fixed > 0 && stats.fixedPassed === stats.fixed && stats.controlPassed < stats.fixed) {
    console.log(`  PASS (control conversion fails ${stats.fixed - stats.controlPassed}/${stats.fixed}, so the check is real)`);
  } else if (stats.fixed === 0) {
    console.log('  SKIP (no locatable quotes)');
  } else {
    console.log('  FAIL');
    exitCode = 1;
  }
}
process.exit(exitCode);
