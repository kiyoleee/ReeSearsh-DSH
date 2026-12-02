/**
 * Coordinate conversion for PDF annotations.
 *
 * Zotero stores `annotationPosition.rects` in PDF user space: origin at the
 * page's bottom-left, Y increasing upward, in PDF points at scale 1, and
 * independent of any rotation applied for display. The browser renders the
 * page with origin at the top-left and Y increasing downward.
 *
 * PDF.js already owns the mapping between those two spaces: every page
 * viewport carries an affine `transform` (`[a, b, c, d, e, f]`) that turns a
 * PDF point into CSS pixels of the rendered page, including rotation, a
 * cropped media box, and the display scale. We apply that same matrix here
 * instead of hard-coding a vertical flip, so rotated and offset pages land
 * correctly too.
 */

const EPSILON = 1e-6;

function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), 1);
}

/** Apply a PDF.js viewport transform `[a, b, c, d, e, f]` to one point. */
export function applyTransform(transform, x, y) {
  const [a, b, c, d, e, f] = transform;
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}

/**
 * Convert one Zotero rect into a normalized rect (fractions of the rendered
 * page). Returns `undefined` for anything unusable so the caller can skip it.
 *
 * @param rect - Zotero rect in PDF points; `x, y` is the bottom-left corner.
 * @param transform - the page viewport transform at the display scale.
 * @param pageWidth - rendered page width in CSS pixels.
 * @param pageHeight - rendered page height in CSS pixels.
 */
export function zoteroRectToNormalized(rect, transform, pageWidth, pageHeight) {
  if (!rect || !Array.isArray(transform) || transform.length < 6) return undefined;
  if (!(pageWidth > 0) || !(pageHeight > 0)) return undefined;
  const x = Number(rect.x);
  const y = Number(rect.y);
  const w = Number(rect.w);
  const h = Number(rect.h);
  if (![x, y, w, h].every(Number.isFinite) || w <= EPSILON || h <= EPSILON) return undefined;

  // Zotero's y is the bottom edge, so the top edge is y + h. Mapping all four
  // corners keeps this correct under page rotation.
  const corners = [
    applyTransform(transform, x, y + h),
    applyTransform(transform, x + w, y + h),
    applyTransform(transform, x, y),
    applyTransform(transform, x + w, y),
  ].filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  if (corners.length < 4) return undefined;

  const xs = corners.map((point) => point.x);
  const ys = corners.map((point) => point.y);
  const left = clamp01(Math.min(...xs) / pageWidth);
  const top = clamp01(Math.min(...ys) / pageHeight);
  const right = clamp01(Math.max(...xs) / pageWidth);
  const bottom = clamp01(Math.max(...ys) / pageHeight);

  const width = right - left;
  const height = bottom - top;
  if (width <= EPSILON || height <= EPSILON) return undefined;

  return { x: left, y: top, w: width, h: height };
}

/** Normalize a rect already expressed in 0..1 page fractions. */
export function localRectToNormalized(rect) {
  if (!rect) return undefined;
  const rawW = Number(rect.w);
  const rawH = Number(rect.h);
  if (!Number.isFinite(rawW) || !Number.isFinite(rawH) || rawW <= EPSILON || rawH <= EPSILON) return undefined;
  // A local rect is already in page fractions, but a stale one must not spill
  // outside the page: shrink it to fit rather than wrapping it around.
  const x = clamp01(Number(rect.x));
  const y = clamp01(Number(rect.y));
  const w = Math.min(clamp01(rawW), 1 - x);
  const h = Math.min(clamp01(rawH), 1 - y);
  if (w <= EPSILON || h <= EPSILON) return undefined;
  return { x, y, w, h };
}

/**
 * Convert every rect of one annotation, dropping the ones we cannot place.
 * @param annotation - Zotero or local annotation.
 * @param transform - page viewport transform (Zotero annotations only).
 */
export function annotationRects(annotation, transform, pageWidth, pageHeight) {
  const rects = Array.isArray(annotation?.rects) ? annotation.rects : [];
  const source = annotation?.source === 'zotero' ? 'zotero' : 'local';
  const out = [];
  for (const rect of rects) {
    const normalized = source === 'zotero'
      ? zoteroRectToNormalized(rect, transform, pageWidth, pageHeight)
      : localRectToNormalized(rect);
    if (normalized) out.push(normalized);
  }
  return out;
}
