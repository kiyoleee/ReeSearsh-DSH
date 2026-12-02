/** Shared helpers for the Planbook host half: HTTP shapes, ids and local-date math. */

export class HttpError extends Error {
  constructor(message, status = 500, code) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export function errorResponse(error) {
  const status = Number.isInteger(error?.status) ? error.status : 500;
  return jsonResponse(
    { error: error instanceof Error ? error.message : String(error), code: error?.code },
    status,
  );
}

export async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : {};
  } catch {
    throw new HttpError('Request body must be valid JSON', 400, 'BAD_JSON');
  }
}

export function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function truncate(text, limit) {
  const s = typeof text === 'string' ? text : text == null ? '' : String(text);
  if (s.length <= limit) return s;
  return `${s.slice(0, limit)}\n\n…[truncated ${s.length - limit} chars]`;
}

/** A trimmed, non-empty string or undefined. */
export function cleanString(value, limit = 4000) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  return trimmed.slice(0, limit);
}

/** A trimmed string; empty input becomes '' instead of undefined. */
export function text(value, limit = 4000) {
  if (typeof value !== 'string') return '';
  return value.slice(0, limit);
}

export function nowIso() {
  return new Date().toISOString();
}

export function newId(prefix) {
  const random = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${random}`;
}

/** Stable 32-bit FNV-1a hash, used for deterministic per-date instance ids. */
export function hash32(value) {
  let hash = 0x811c9dc5;
  const source = String(value);
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

/** File-name-safe slug that keeps CJK characters. */
export function slugify(value, fallback = 'file') {
  const cleaned = String(value ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

// ------------------------------------------------------------------ dates

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Parse `YYYY-MM-DD` as a local calendar date, rejecting impossible days. */
export function parseISODate(value) {
  const match = ISO_DATE.exec(String(value ?? ''));
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1000 || year > 9999) return undefined;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return undefined;
  return date;
}

export function isISODate(value) {
  return parseISODate(value) !== undefined;
}

export function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Today's local calendar date on the Host clock. */
export function todayISO() {
  return toISODate(new Date());
}

export function requireISODate(value, name = 'date') {
  const date = parseISODate(value);
  if (!date) throw new HttpError(`${name} must be a real calendar date (YYYY-MM-DD)`, 400, 'BAD_DATE');
  return toISODate(date);
}

export function requireClock(value, name = 'time') {
  const cleaned = cleanString(value, 5);
  if (!cleaned) return undefined;
  if (!CLOCK.test(cleaned)) throw new HttpError(`${name} must be HH:mm`, 400, 'BAD_TIME');
  return cleaned;
}

export function addDays(iso, amount) {
  const date = parseISODate(iso);
  if (!date) throw new HttpError(`Invalid date: ${iso}`, 400, 'BAD_DATE');
  date.setDate(date.getDate() + Number(amount));
  return toISODate(date);
}

/** Whole days from `from` to `to` (negative when `to` precedes `from`). */
export function diffDays(from, to) {
  const a = parseISODate(from);
  const b = parseISODate(to);
  if (!a || !b) return 0;
  return Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
      Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000,
  );
}

/** ISO weekday: Monday 1 … Sunday 7. */
export function weekdayOf(iso) {
  const date = parseISODate(iso);
  if (!date) throw new HttpError(`Invalid date: ${iso}`, 400, 'BAD_DATE');
  return ((date.getDay() + 6) % 7) + 1;
}

export function daysInMonth(iso) {
  const date = parseISODate(iso);
  if (!date) throw new HttpError(`Invalid date: ${iso}`, 400, 'BAD_DATE');
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

export function startOfWeek(iso, weekStartsOn = 1) {
  const start = clamp(weekStartsOn, 1, 7);
  const offset = (weekdayOf(iso) - start + 7) % 7;
  return addDays(iso, -offset);
}

export function endOfWeek(iso, weekStartsOn = 1) {
  return addDays(startOfWeek(iso, weekStartsOn), 6);
}

export function monthRange(iso) {
  const date = parseISODate(iso);
  if (!date) throw new HttpError(`Invalid date: ${iso}`, 400, 'BAD_DATE');
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  return { start: toISODate(first), end: toISODate(last) };
}

/** Inclusive list of calendar dates, capped by `limit`. */
export function eachDate(from, to, limit = 400) {
  const out = [];
  let cursor = requireISODate(from, 'from');
  const last = requireISODate(to, 'to');
  if (cursor > last) return out;
  while (cursor <= last && out.length < limit) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return out;
}

const WEEKDAY_ZH = ['一', '二', '三', '四', '五', '六', '日'];
const WEEKDAY_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function weekdayShort(iso, locale = 'zh') {
  const index = weekdayOf(iso) - 1;
  return locale === 'zh' ? `周${WEEKDAY_ZH[index]}` : WEEKDAY_EN[index];
}

/** ISO-8601 week number. */
export function isoWeekNumber(iso) {
  const date = parseISODate(iso);
  if (!date) return 0;
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc - yearStart) / 86_400_000 + 1) / 7);
}

/** `2026-W48` — the week key used in daily records and report titles. */
export function isoWeekKey(iso) {
  const date = parseISODate(iso);
  if (!date) return '';
  const week = String(isoWeekNumber(iso)).padStart(2, '0');
  return `${date.getFullYear()}-W${week}`;
}

export function monthKey(iso) {
  return String(iso ?? '').slice(0, 7);
}
