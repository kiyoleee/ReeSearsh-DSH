/**
 * Unit tests for the annotation coordinate conversion.
 *
 * The regression: Zotero rects are PDF user space (bottom-left origin, Y up),
 * but were rendered as if they were page fractions from the top-left, which
 * mirrored every highlight vertically.
 */
import assert from 'node:assert/strict';
import { annotationRects, applyTransform, localRectToNormalized, zoteroRectToNormalized } from '../src/client/annotations.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

const PAGE_W = 600;
const PAGE_H = 800;
// The transform pdf.js builds for an unrotated page at scale 1.
const PLAIN = [1, 0, 0, -1, 0, PAGE_H];

test('applies a pdf.js transform to a point', () => {
  assert.deepEqual(applyTransform(PLAIN, 0, 0), { x: 0, y: PAGE_H });
  assert.deepEqual(applyTransform(PLAIN, 100, 700), { x: 100, y: 100 });
});

function closeTo(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: expected ${expected}, got ${actual}`);
}

test('maps a Zotero rect bottom-up to a top-down page fraction', () => {
  // A 100x20 rect 700 points up the page starts 80 points from the top.
  const result = zoteroRectToNormalized({ x: 50, y: 700, w: 100, h: 20 }, PLAIN, PAGE_W, PAGE_H);
  closeTo(result.x, 50 / 600, 'x');
  closeTo(result.y, 80 / 800, 'y');
  closeTo(result.w, 100 / 600, 'w');
  closeTo(result.h, 20 / 800, 'h');
});

test('matches where the text actually is (the original bug)', () => {
  // Real values from a Zotero annotation on a 841.89pt-tall page.
  const pageHeight = 841.89;
  const pageWidth = 595.276;
  const transform = [1, 0, 0, -1, 0, pageHeight];
  const rect = { x: 86.588, y: 574.512, w: 202.549, h: 14.193 };
  const result = zoteroRectToNormalized(rect, transform, pageWidth, pageHeight);
  // Zotero's y is the bottom edge, so the top edge sits at y + h.
  closeTo(result.y, (pageHeight - (574.512 + 14.193)) / pageHeight, 'top edge');
  // The text layer put this line ~262pt from the top; the un-mirrored
  // conversion instead produced ~0.68, i.e. far down the page.
  assert.ok(result.y > 0.29 && result.y < 0.31, `expected y near 0.30, got ${result.y}`);
  assert.ok(result.h > 0.01 && result.h < 0.025, `expected a thin highlight, got ${result.h}`);
});

test('handles a page rotated 90 degrees', () => {
  // Rotated pages swap the rendered width and height.
  const rotated = [0, 1, 1, 0, 0, 0];
  const result = zoteroRectToNormalized({ x: 0, y: 0, w: 100, h: 50 }, rotated, 800, 600);
  assert.ok(result, 'rotated pages must still place a rect');
  assert.ok(result.x >= 0 && result.x + result.w <= 1.0001, 'must stay inside the page');
  assert.ok(result.y >= 0 && result.y + result.h <= 1.0001, 'must stay inside the page');
});

test('drops unusable rects instead of scattering them', () => {
  assert.equal(zoteroRectToNormalized(null, PLAIN, PAGE_W, PAGE_H), undefined);
  assert.equal(zoteroRectToNormalized({ x: 0, y: 0, w: 0, h: 10 }, PLAIN, PAGE_W, PAGE_H), undefined);
  assert.equal(zoteroRectToNormalized({ x: 0, y: 0, w: 10, h: 0 }, PLAIN, PAGE_W, PAGE_H), undefined);
  assert.equal(zoteroRectToNormalized({ x: 0, y: 0, w: 10, h: 10 }, [1, 0], PAGE_W, PAGE_H), undefined);
  assert.equal(zoteroRectToNormalized({ x: 0, y: 0, w: 10, h: 10 }, PLAIN, 0, PAGE_H), undefined);
  assert.equal(zoteroRectToNormalized({ x: NaN, y: 0, w: 10, h: 10 }, PLAIN, PAGE_W, PAGE_H), undefined);
});

test('clamps rects that fall outside the page box', () => {
  const result = zoteroRectToNormalized({ x: -50, y: -20, w: 200, h: 60 }, PLAIN, PAGE_W, PAGE_H);
  assert.equal(result.x, 0);
  assert.ok(result.y + result.h <= 1.0001);
});

test('normalizes local rects without a transform', () => {
  assert.deepEqual(localRectToNormalized({ x: 0.25, y: 0.5, w: 0.25, h: 0.1 }), { x: 0.25, y: 0.5, w: 0.25, h: 0.1 });
  assert.equal(localRectToNormalized({ x: 0, y: 0, w: 0, h: 0 }), undefined);
  // Nested rects are clamped so they never overflow their page.
  const clamped = localRectToNormalized({ x: 0.9, y: 0.95, w: 0.5, h: 0.5 });
  assert.ok(clamped.w <= 0.1 + 1e-9);
  assert.ok(clamped.h <= 0.05 + 1e-9);
});

test('annotationRects applies the right space per source', () => {
  const zotero = { source: 'zotero', rects: [{ x: 0, y: 700, w: 100, h: 20 }] };
  const local = { source: 'local', rects: [{ x: 0, y: 0.875, w: 100 / 600, h: 20 / 800 }] };
  const converted = annotationRects(zotero, PLAIN, PAGE_W, PAGE_H);
  assert.equal(converted.length, 1);
  assert.ok(Math.abs(converted[0].y - 80 / 800) < 1e-9, 'Zotero rects are mirrored into page fractions');
  // A local rect is already a page fraction and passes through untouched.
  const untouched = annotationRects(local, PLAIN, PAGE_W, PAGE_H);
  assert.equal(untouched.length, 1);
  closeTo(untouched[0].y, 0.875, 'local y');
  closeTo(untouched[0].h, 20 / 800, 'local h');
});

test('an annotation with no rects yields none', () => {
  assert.deepEqual(annotationRects({ source: 'zotero', rects: [] }, PLAIN, PAGE_W, PAGE_H), []);
  assert.deepEqual(annotationRects({ source: 'zotero' }, PLAIN, PAGE_W, PAGE_H), []);
});

console.log(`\n${passed} passed`);
