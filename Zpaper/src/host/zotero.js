/** Read-only access to a running Zotero 7 instance through its local API. */
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HttpError,
  creatorName,
  fetchJson,
  joinUrl,
  parseYear,
  shortAuthors,
  stripHtml,
  truncate,
} from './util.js';

const LIBRARY = '/api/users/0';
const KEY_PATTERN = /^[A-Za-z0-9]{4,32}$/u;
const MAX_LIBRARY_ITEMS = 4000;

function zoteroKeyFromLink(href) {
  if (typeof href !== 'string') return undefined;
  const match = href.match(/\/items\/([A-Za-z0-9]+)(?:\/|$)/u);
  return match?.[1];
}

function yearOf(item) {
  return parseYear(item?.date) ?? parseYear(item?.parsedDate) ?? undefined;
}

function compactCreator(creator) {
  return {
    name: creatorName(creator),
    firstName: creator?.firstName,
    lastName: creator?.lastName,
    type: creator?.creatorType ?? 'author',
  };
}

function compactItem(raw) {
  const data = raw?.data ?? {};
  const attachment = raw?.links?.attachment;
  return {
    key: data.key ?? raw?.key,
    itemType: data.itemType ?? 'document',
    title: data.title || data.name || '(untitled)',
    shortTitle: data.shortTitle,
    date: data.date,
    year: yearOf(data),
    abstractNote: data.abstractNote ?? '',
    creators: (data.creators ?? []).map(compactCreator),
    authorLine: shortAuthors(data.creators ?? [], 4),
    tags: (data.tags ?? []).map((tag) => (typeof tag === 'string' ? tag : tag?.tag)).filter(Boolean),
    collections: data.collections ?? [],
    publicationTitle: data.publicationTitle ?? data.bookTitle ?? data.proceedingsTitle ?? data.repository ?? '',
    publisher: data.publisher ?? data.institution ?? data.university ?? '',
    DOI: data.DOI,
    url: data.url,
    extra: data.extra,
    archiveID: data.archiveID,
    libraryCatalog: data.libraryCatalog,
    numChildren: raw?.meta?.numChildren ?? 0,
    attachment:
      attachment && typeof attachment.href === 'string'
        ? {
            key: zoteroKeyFromLink(attachment.href),
            type: attachment.attachmentType,
            size: attachment.attachmentSize,
          }
        : undefined,
  };
}

function compactCollection(raw) {
  return {
    key: raw?.data?.key ?? raw?.key,
    name: raw?.data?.name ?? '(untitled collection)',
    parentCollection: raw?.data?.parentCollection || undefined,
    numItems: raw?.meta?.numItems ?? 0,
    numCollections: raw?.meta?.numCollections ?? 0,
  };
}

function parseAnnotationPosition(raw) {
  if (typeof raw !== 'string' || raw.length === 0) return undefined;
  try {
    const parsed = JSON.parse(raw);
    const pageIndex = Number.isInteger(parsed.pageIndex) ? parsed.pageIndex : 0;
    const rects = Array.isArray(parsed.rects)
      ? parsed.rects
          .filter((rect) => Array.isArray(rect) && rect.length >= 4)
          .map((rect) => {
            const [x1, y1, x2, y2] = rect.map(Number);
            return {
              x: Math.min(x1, x2),
              y: Math.min(y1, y2),
              w: Math.abs(x2 - x1),
              h: Math.abs(y2 - y1),
            };
          })
      : [];
    return { pageIndex, rects };
  } catch {
    return undefined;
  }
}

function annotationFromZotero(raw) {
  const data = raw?.data ?? {};
  const position = parseAnnotationPosition(data.annotationPosition);
  return {
    id: data.key ?? raw?.key,
    source: 'zotero',
    parentItem: data.parentItem,
    type: data.annotationType === 'note' ? 'note' : data.annotationType === 'underline' ? 'underline' : 'highlight',
    color: data.annotationColor || '#ffd400',
    page: position?.pageIndex ?? 0,
    pageLabel: data.annotationPageLabel,
    rects: position?.rects ?? [],
    quote: data.annotationText ?? '',
    comment: data.annotationComment ?? '',
    tags: (data.tags ?? []).map((tag) => tag?.tag ?? tag).filter(Boolean),
    createdAt: data.dateAdded,
    updatedAt: data.dateModified,
    sortIndex: data.annotationSortIndex,
    readOnly: true,
  };
}

function attachmentCandidate(raw) {
  const data = raw?.data ?? {};
  if (data.itemType !== 'attachment') return false;
  if (data.trashed) return false;
  const contentType = String(data.contentType ?? '').toLowerCase();
  const filename = String(data.filename ?? '');
  return contentType === 'application/pdf' || extname(filename).toLowerCase() === '.pdf' || contentType.includes('pdf');
}

function filePathFromFileUrl(href) {
  if (typeof href !== 'string' || !href.startsWith('file://')) return undefined;
  try {
    return fileURLToPath(href);
  } catch {
    return undefined;
  }
}

export class ZoteroClient {
  constructor(config = {}) {
    this.apiBase = String(config.apiBase ?? 'http://127.0.0.1:23119').replace(/\/+$/u, '');
    this.dataDir = config.dataDir && String(config.dataDir).trim()
      ? String(config.dataDir)
      : join(homedir(), 'Zotero');
    this.timeout = Number(config.requestTimeoutMs) > 0 ? Number(config.requestTimeoutMs) : 15000;
    this.libraryCache = undefined;
    this.libraryTime = 0;
    this.itemCache = new Map();
    this.fulltextCache = new Map();
    this.pdfCache = new Map();
  }

  async api(path, signal) {
    const url = joinUrl(this.apiBase, LIBRARY, path);
    return fetchJson(url, { timeout: this.timeout, signal });
  }

  async allPages(path, signal, max = MAX_LIBRARY_ITEMS) {
    const items = [];
    const separator = path.includes('?') ? '&' : '?';
    for (let start = 0; start < max; start += 100) {
      const page = await this.api(`${path}${separator}limit=100&start=${start}`, signal);
      if (!Array.isArray(page) || page.length === 0) break;
      items.push(...page);
      if (page.length < 100 || items.length >= max) break;
    }
    return items.slice(0, max);
  }

  async status(signal) {
    const url = joinUrl(this.apiBase, LIBRARY, 'items/top?limit=1');
    const timeoutSignal = AbortSignal.timeout(Math.min(this.timeout, 6000));
    const combined = signal === undefined ? timeoutSignal : AbortSignal.any([signal, timeoutSignal]);
    let response;
    try {
      response = await fetch(url, {
        signal: combined,
        headers: { accept: 'application/json', 'user-agent': 'dsh-zotero-reader/0.1' },
      });
    } catch (error) {
      return {
        ok: false,
        error: error?.name === 'TimeoutError' ? 'Zotero did not answer in time' : error?.message ?? String(error),
        apiBase: this.apiBase,
        dataDir: this.dataDir,
      };
    }
    if (!response.ok) {
      return {
        ok: false,
        error: `Zotero answered HTTP ${response.status}`,
        status: response.status,
        apiBase: this.apiBase,
        dataDir: this.dataDir,
      };
    }
    let libraryName;
    try {
      const page = await response.json();
      libraryName = page?.[0]?.library?.name;
    } catch {
      // The headers still establish a live local API.
    }
    return {
      ok: true,
      version: response.headers.get('x-zotero-version') ?? undefined,
      connectorVersion: response.headers.get('x-zotero-connector-api-version') ?? undefined,
      totalItems: Number(response.headers.get('total-results') ?? 0) || undefined,
      libraryName,
      apiBase: this.apiBase,
      dataDir: this.dataDir,
    };
  }

  async library({ force = false, signal } = {}) {
    const now = Date.now();
    if (!force && this.libraryCache && now - this.libraryTime < 60_000) return this.libraryCache;
    const [top, collections] = await Promise.all([
      this.allPages('items/top?sort=dateAdded&direction=desc', signal),
      this.allPages('collections', signal, 1000),
    ]);
    const items = top.map(compactItem).filter((item) => item.key);
    const result = {
      items,
      collections: collections.map(compactCollection).filter((collection) => collection.key),
      fetchedAt: new Date().toISOString(),
      total: items.length,
    };
    this.libraryCache = result;
    this.libraryTime = now;
    return result;
  }

  async rawItem(key, signal) {
    if (!KEY_PATTERN.test(String(key ?? ''))) throw new HttpError('Invalid Zotero item key', 400);
    const cached = this.itemCache.get(key);
    if (cached && Date.now() - cached.time < 30_000) return cached.value;
    const raw = await this.api(`items/${encodeURIComponent(key)}`, signal);
    if (!raw || raw.data === undefined) throw new HttpError(`Zotero item ${key} was not found`, 404);
    this.itemCache.set(key, { time: Date.now(), value: raw });
    return raw;
  }

  async children(key, signal) {
    return this.allPages(`items/${encodeURIComponent(key)}/children?sort=dateAdded&direction=asc`, signal, 500);
  }

  attachmentPath(attachment) {
    const data = attachment?.data ?? {};
    const enclosure = filePathFromFileUrl(attachment?.links?.enclosure?.href);
    if (enclosure) return enclosure;
    const raw = String(data.path ?? '');
    if (raw.startsWith('storage:')) {
      const filename = raw.slice('storage:'.length);
      return join(this.dataDir, 'storage', data.key, filename);
    }
    if (data.key && data.filename) {
      return join(this.dataDir, 'storage', data.key, data.filename);
    }
    return undefined;
  }

  async item(key, { signal } = {}) {
    const raw = await this.rawItem(key, signal);
    const parent = raw?.data?.parentItem;
    if (parent && raw?.data?.itemType === 'attachment') return this.item(parent, { signal });

    const children = await this.children(key, signal);
    const attachments = [];
    const notes = [];
    const annotations = [];

    for (const child of children) {
      const data = child?.data ?? {};
      if (data.itemType === 'note') {
        notes.push({
          id: data.key,
          title: data.title || 'Note',
          text: stripHtml(data.note ?? ''),
          html: data.note ?? '',
          createdAt: data.dateAdded,
          updatedAt: data.dateModified,
          source: 'zotero',
        });
      } else if (attachmentCandidate(child)) {
        const path = this.attachmentPath(child);
        let size = child?.links?.enclosure?.length ?? 0;
        if (path && existsSync(path)) {
          try {
            size = (await stat(path)).size;
          } catch {
            // Keep the metadata size when the file is unreadable.
          }
        }
        attachments.push({
          key: data.key,
          title: data.title || data.filename || 'PDF',
          filename: data.filename ?? (path ? basename(path) : 'paper.pdf'),
          contentType: data.contentType ?? 'application/pdf',
          size,
          path,
          available: path ? existsSync(path) : false,
          linkMode: data.linkMode,
        });
      }
    }

    // Zotero's local API accepts `parentItem` but ignores it: every query
    // returns the whole annotation set. Fetch once and filter here, otherwise
    // a paper shows other papers' highlights.
    const attachmentKeys = new Set(attachments.map((attachment) => attachment.key));
    try {
      const annotationItems = await this.allPages('items?itemType=annotation', signal, 2000);
      for (const child of annotationItems) {
        const data = child?.data;
        if (data?.itemType !== 'annotation') continue;
        if (!attachmentKeys.has(data.parentItem)) continue;
        annotations.push(annotationFromZotero(child));
      }
    } catch {
      // An annotation read failure must not hide the readable PDF.
    }

    const item = compactItem(raw);
    return {
      item,
      abstractNote: raw?.data?.abstractNote ?? '',
      creators: (raw?.data?.creators ?? []).map(compactCreator),
      attachments,
      notes,
      annotations,
      collections: raw?.data?.collections ?? [],
      tags: (raw?.data?.tags ?? []).map((tag) => tag?.tag ?? tag).filter(Boolean),
      zoteroUrl: `zotero://select/library/items/${item.key}`,
    };
  }

  async fulltext(attachmentKey, { signal } = {}) {
    if (!KEY_PATTERN.test(String(attachmentKey ?? ''))) throw new HttpError('Invalid Zotero attachment key', 400);
    if (this.fulltextCache.has(attachmentKey)) return this.fulltextCache.get(attachmentKey);
    try {
      const result = await this.api(`items/${encodeURIComponent(attachmentKey)}/fulltext`, signal);
      const content = typeof result?.content === 'string' ? result.content : '';
      const value = {
        content,
        indexedChars: result?.indexedChars ?? content.length,
        totalChars: result?.totalChars ?? content.length,
      };
      this.fulltextCache.set(attachmentKey, value);
      if (this.fulltextCache.size > 40) {
        const oldest = this.fulltextCache.keys().next().value;
        this.fulltextCache.delete(oldest);
      }
      return value;
    } catch (error) {
      if (error?.status === 404) {
        const fallback = { content: '', indexedChars: 0, totalChars: 0 };
        this.fulltextCache.set(attachmentKey, fallback);
        return fallback;
      }
      throw error;
    }
  }

  async pdf(attachmentKey, { signal } = {}) {
    if (!KEY_PATTERN.test(String(attachmentKey ?? ''))) throw new HttpError('Invalid Zotero attachment key', 400);
    if (this.pdfCache.has(attachmentKey)) return this.pdfCache.get(attachmentKey);
    const raw = await this.rawItem(attachmentKey, signal);
    if (!attachmentCandidate(raw)) throw new HttpError('The requested item is not a PDF attachment', 400);
    const path = this.attachmentPath(raw);
    if (!path || !existsSync(path)) throw new HttpError('The PDF file is missing from local Zotero storage', 404);
    const buffer = await readFile(path);
    if (buffer.length < 5 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new HttpError('The Zotero attachment is not a valid PDF file', 422);
    }
    const value = { buffer, filename: raw?.data?.filename ?? basename(path), path, size: buffer.length };
    this.pdfCache.set(attachmentKey, value);
    if (this.pdfCache.size > 4) {
      const oldest = this.pdfCache.keys().next().value;
      this.pdfCache.delete(oldest);
    }
    return value;
  }

  /** Compact citations parsed from the paper's bibliography, used when APIs lack references. */
  static parseBibliography(fulltext) {
    if (typeof fulltext !== 'string' || fulltext.length < 200) return [];
    const normalized = fulltext.replace(/\r\n/gu, '\n');
    const heading = /(?:^|\n)\s*(?:references|bibliography|works cited|参考文献)\s*\n/iu;
    const match = heading.exec(normalized);
    if (!match) return [];
    const start = match.index + match[0].length;
    const tail = normalized.slice(start).split(/\n\s*(?:appendix|supplementary|附录)\b/iu)[0] ?? '';

    // ACM/IEEE PDFs commonly flatten the whole bibliography into one long
    // line while keeping the numeric markers, so split on those markers
    // before falling back to line-based entries.
    const flattened = tail.replace(/\s+/gu, ' ').trim();
    const markers = [...flattened.matchAll(/\[(\d{1,3})\]\s/gu)];
    if (markers.length >= 2) {
      const entries = [];
      for (let index = 0; index < markers.length; index += 1) {
        const from = markers[index].index ?? 0;
        const to = index + 1 < markers.length ? markers[index + 1].index ?? flattened.length : flattened.length;
        const entry = flattened
          .slice(from, to)
          .replace(/^\[\d{1,3}\]\s*/u, '')
          .trim();
        if (entry.length > 25) entries.push(truncate(entry, 900));
        if (entries.length >= 80) break;
      }
      if (entries.length >= 2) return entries;
    }

    const lines = tail
      .split(/\n+/u)
      .map((line) => line.replace(/\s+/gu, ' ').trim())
      .filter((line) => line.length > 20 && !/^\[?\d+\]?$/u.test(line));
    const entries = [];
    let current = '';
    for (const line of lines) {
      const startsNew = /^(?:\[?\d+\]?|[A-Z][A-Za-z'’-]+,\s)/u.test(line) && current.length > 0;
      if (startsNew) {
        if (current.length > 25) entries.push(truncate(current, 700));
        current = line;
      } else {
        current = `${current} ${line}`.trim();
      }
      if (entries.length >= 60) break;
    }
    if (current.length > 25) entries.push(truncate(current, 700));
    return entries;
  }
}
