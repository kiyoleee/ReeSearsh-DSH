/** Small shared helpers for the Zotero reader Host half. */
import { createHash } from 'node:crypto';

export const USER_AGENT = 'dsh-zotero-reader/0.1 (+https://deepseek-harness.local)';

export class HttpError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.body = body;
  }
}

/** Join URL parts without duplicate slashes. */
export function joinUrl(...parts) {
  return parts
    .filter((part) => part !== undefined && part !== null && part !== '')
    .map((part, index) => {
      const text = String(part);
      return index === 0 ? text.replace(/\/+$/u, '') : text.replace(/^\/+|\/+$/gu, '');
    })
    .join('/');
}

export function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export function errorResponse(error, fallbackStatus = 500) {
  const status = Number.isInteger(error?.status) ? error.status : fallbackStatus;
  const message = error instanceof Error ? error.message : String(error);
  return jsonResponse({ error: { message, code: error?.code } }, status);
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError('Request body must be valid JSON', 400);
  }
}

/** Fetch JSON with a bounded timeout and a stable User-Agent. */
export async function fetchJson(url, options = {}) {
  const {
    timeout = 15000,
    headers = {},
    signal,
    method = 'GET',
    body,
  } = options;
  const timeoutSignal = AbortSignal.timeout(timeout);
  const combined = signal === undefined ? timeoutSignal : AbortSignal.any([signal, timeoutSignal]);
  let response;
  try {
    response = await fetch(url, {
      method,
      body,
      signal: combined,
      headers: {
        accept: 'application/json',
        'user-agent': USER_AGENT,
        ...headers,
      },
    });
  } catch (error) {
    const reason = error?.name === 'TimeoutError' ? `timed out after ${timeout} ms` : error?.message ?? String(error);
    throw new HttpError(`Could not reach ${new URL(url).host}: ${reason}`, 502);
  }
  const text = await response.text();
  if (!response.ok) {
    throw new HttpError(
      `Upstream ${new URL(url).host} answered ${response.status}${text ? `: ${text.slice(0, 240)}` : ''}`,
      response.status === 429 ? 429 : 502,
      text,
    );
  }
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(`Upstream ${new URL(url).host} returned invalid JSON`, 502, text.slice(0, 240));
  }
}

/** Normalize a DOI from Zotero data or an Extra field. */
export function extractDoi(item) {
  const candidates = [item?.DOI, item?.doi, item?.extra, item?.url];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const match = candidate.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/iu);
    if (match) return match[0].replace(/[.,;]+$/u, '');
  }
  return undefined;
}

/** Pull an arXiv identifier out of common Zotero fields. */
export function extractArxiv(item) {
  const candidates = [item?.extra, item?.archiveID, item?.url, item?.DOI];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const match = candidate.match(/(?:arxiv[:\s/]+)(\d{4}\.\d{4,5})(?:v\d+)?/iu);
    if (match) return match[1];
  }
  return undefined;
}

export function creatorName(creator) {
  if (!creator) return '';
  if (creator.name) return creator.name;
  return [creator.firstName, creator.lastName].filter(Boolean).join(' ').trim();
}

export function shortAuthors(creators, limit = 3) {
  const names = (creators ?? []).map(creatorName).filter(Boolean);
  if (names.length === 0) return '';
  if (names.length <= limit) return names.join(', ');
  return `${names.slice(0, limit).join(', ')} 等`;
}

export function parseYear(value) {
  if (typeof value !== 'string') return undefined;
  const match = value.match(/(?:19|20)\d{2}/u);
  return match ? Number(match[0]) : undefined;
}

export function truncate(text, max) {
  if (typeof text !== 'string') return '';
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1))}\u2026`;
}

/** Reconstruct an OpenAlex abstract from its inverted index. */
export function reconstructAbstract(index) {
  if (!index || typeof index !== 'object') return '';
  const words = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const position of positions ?? []) {
      if (Number.isInteger(position)) words[position] = word;
    }
  }
  return words.filter(Boolean).join(' ');
}

export function stripHtml(value) {
  return String(value ?? '')
    .replace(/<[^>]+>/gu, ' ')
    .replace(/&nbsp;/gu, ' ')
    .replace(/&amp;/gu, '&')
    .replace(/&lt;/gu, '<')
    .replace(/&gt;/gu, '>')
    .replace(/&quot;/gu, '"')
    .replace(/&#39;/gu, "'")
    .replace(/\s+/gu, ' ')
    .trim();
}

export function stableId(...parts) {
  return createHash('sha1').update(parts.join('\u0000')).digest('hex').slice(0, 16);
}

export function dedupeBy(items, keyOf) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const key = keyOf(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function normalizeTitle(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

export function titleSimilarity(left, right) {
  const a = normalizeTitle(left);
  const b = normalizeTitle(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const aTokens = new Set(a.split(' '));
  const bTokens = new Set(b.split(' '));
  let overlap = 0;
  for (const token of aTokens) if (bTokens.has(token)) overlap += 1;
  const union = new Set([...aTokens, ...bTokens]).size;
  return union === 0 ? 0 : overlap / union;
}
