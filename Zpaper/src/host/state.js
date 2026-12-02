/** Durable, plugin-owned reading state: local highlights, notes and saved analyses. */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { clamp, stableId } from './util.js';

const STATE_VERSION = 1;
const MAX_ANNOTATIONS = 2000;
const MAX_GLOSSARY = 500;
const MAX_ARCHIVE = 200;
const MAX_ANALYSIS_CHARS = 250_000;
const TASKS = new Set(['overview', 'innovation', 'experiments', 'results', 'algorithm', 'background', 'citations', 'terms', 'custom', 'explain']);
/** Archive entry kinds and what each one can restore. */
const ARCHIVE_KINDS = new Set(['analysis', 'notes', 'glossary', 'workspace']);

function nowIso() {
  return new Date().toISOString();
}

function defaultState() {
  return { version: STATE_VERSION, papers: {}, settings: {}, updatedAt: nowIso() };
}

function finiteNumber(value, fallback = 0) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

function normalizeRect(rect) {
  const x = clamp(finiteNumber(rect?.x), 0, 1);
  const y = clamp(finiteNumber(rect?.y), 0, 1);
  const w = clamp(finiteNumber(rect?.w), 0, 1 - x);
  const h = clamp(finiteNumber(rect?.h), 0, 1 - y);
  return { x, y, w, h };
}

function normalizeAnnotation(input) {
  if (!input || typeof input !== 'object') return undefined;
  const type = input.type === 'note' ? 'note' : input.type === 'underline' ? 'underline' : 'highlight';
  const quote = String(input.quote ?? '').slice(0, 8000);
  const note = String(input.note ?? '').slice(0, 20000);
  if (quote.trim() === '' && note.trim() === '') return undefined;
  return {
    id: typeof input.id === 'string' && input.id.length > 0 ? input.id.slice(0, 80) : stableId('annotation', nowIso(), quote, Math.random()),
    source: 'local',
    type,
    color: typeof input.color === 'string' && /^#[0-9a-f]{6}$/iu.test(input.color) ? input.color : '#ffd400',
    page: Math.max(0, Math.floor(finiteNumber(input.page))),
    pageLabel: typeof input.pageLabel === 'string' ? input.pageLabel.slice(0, 40) : undefined,
    rects: Array.isArray(input.rects) ? input.rects.slice(0, 80).map(normalizeRect) : [],
    quote,
    prefix: typeof input.prefix === 'string' ? input.prefix.slice(0, 500) : '',
    suffix: typeof input.suffix === 'string' ? input.suffix.slice(0, 500) : '',
    note,
    tags: Array.isArray(input.tags) ? input.tags.slice(0, 20).map((tag) => String(tag).slice(0, 80)) : [],
    createdAt: typeof input.createdAt === 'string' ? input.createdAt : nowIso(),
    updatedAt: nowIso(),
  };
}

/** A glossary entry is created by the reader from selected text, never by a
    full-text scan, so the paper's own wording is the source of truth. */
function normalizeGlossaryEntry(input) {
  if (!input || typeof input !== 'object') return undefined;
  const term = String(input.term ?? '').trim().slice(0, 200);
  if (term === '') return undefined;
  const short = String(input.short ?? '').trim().slice(0, 40);
  return {
    id: typeof input.id === 'string' && input.id.length > 0 ? input.id.slice(0, 80) : stableId('term', term, Date.now(), Math.random()),
    term,
    short: short === term ? '' : short,
    definition: String(input.definition ?? '').slice(0, 4000),
    quote: String(input.quote ?? '').slice(0, 4000),
    page: Math.max(0, Math.floor(finiteNumber(input.page))),
    rects: Array.isArray(input.rects) ? input.rects.slice(0, 80).map(normalizeRect) : [],
    source: input.source === 'ai' ? 'ai' : 'selection',
    createdAt: typeof input.createdAt === 'string' ? input.createdAt : nowIso(),
    updatedAt: nowIso(),
  };
}

/** One archived snapshot. `payload` holds whatever the kind needs to restore. */
function normalizeArchiveEntry(input) {
  if (!input || typeof input !== 'object') return undefined;
  const kind = ARCHIVE_KINDS.has(input.kind) ? input.kind : 'analysis';
  const content = String(input.content ?? '');
  if (kind === 'analysis' && content.trim() === '') return undefined;
  return {
    id: typeof input.id === 'string' && input.id.length > 0 ? input.id.slice(0, 80) : stableId('archive', kind, nowIso(), Math.random()),
    kind,
    task: typeof input.task === 'string' ? input.task.slice(0, 40) : undefined,
    title: String(input.title ?? '').trim().slice(0, 200),
    content: content.slice(0, MAX_ANALYSIS_CHARS),
    model: typeof input.model === 'string' ? input.model.slice(0, 160) : undefined,
    payload: input.payload && typeof input.payload === 'object' ? input.payload : undefined,
    // An automatic entry is one the plugin saved on the user's behalf when a
    // newer version replaced it; manual entries are explicit saves.
    automatic: input.automatic === true,
    note: String(input.note ?? '').slice(0, 500),
    createdAt: typeof input.createdAt === 'string' ? input.createdAt : nowIso(),
  };
}

/** Atomic JSON state file with a small, explicit schema. */
export class StateStore {
  constructor(config = {}) {
    const root = config.stateDir
      ? String(config.stateDir)
      : join(process.env.DSH_HOME && process.env.DSH_HOME.trim() ? process.env.DSH_HOME : join(homedir(), '.dsh'), 'zotero-reader');
    this.file = config.stateFile ? String(config.stateFile) : join(root, 'state.json');
    this.state = defaultState();
    this.writeChain = Promise.resolve();
    this.load();
  }

  load() {
    try {
      if (!existsSync(this.file)) return;
      const parsed = JSON.parse(readFileSync(this.file, 'utf8'));
      if (!parsed || typeof parsed !== 'object' || parsed.version !== STATE_VERSION) return;
      this.state = {
        version: STATE_VERSION,
        papers: parsed.papers && typeof parsed.papers === 'object' ? parsed.papers : {},
        settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {},
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : nowIso(),
      };
    } catch (error) {
      // A corrupt state file must not take the reader down; keep the file for diagnosis.
      console.warn('[zotero-reader] could not read state:', error?.message ?? error);
    }
  }

  paper(key) {
    const existing = this.state.papers[key];
    if (existing && typeof existing === 'object') {
      return {
        annotations: Array.isArray(existing.annotations) ? existing.annotations : [],
        analyses: existing.analyses && typeof existing.analyses === 'object' ? existing.analyses : {},
        glossary: Array.isArray(existing.glossary) ? existing.glossary : [],
        archive: Array.isArray(existing.archive) ? existing.archive : [],
        lastPage: Number.isInteger(existing.lastPage) ? existing.lastPage : 0,
        zoom: Number.isFinite(existing.zoom) ? existing.zoom : 1,
        updatedAt: existing.updatedAt ?? nowIso(),
      };
    }
    return { annotations: [], analyses: {}, glossary: [], archive: [], lastPage: 0, zoom: 1, updatedAt: nowIso() };
  }

  snapshot(key) {
    return { paperKey: key, ...this.paper(key) };
  }

  ensurePaper(key) {
    if (!this.state.papers[key] || typeof this.state.papers[key] !== 'object') {
      this.state.papers[key] = { annotations: [], analyses: {}, glossary: [], archive: [], lastPage: 0, zoom: 1, updatedAt: nowIso() };
    }
    return this.state.papers[key];
  }

  async persist() {
    const body = JSON.stringify(this.state);
    const file = this.file;
    this.writeChain = this.writeChain.catch(() => {}).then(async () => {
      const { promises: fs } = await import('node:fs');
      await fs.mkdir(dirname(file), { recursive: true });
      const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(temp, body, 'utf8');
      try {
        await fs.rename(temp, file);
      } catch (error) {
        await fs.rm(temp, { force: true });
        throw error;
      }
    });
    return this.writeChain;
  }

  /** Merge a partial state update; unknown fields are ignored. */
  async patch(key, patch = {}) {
    if (typeof key !== 'string' || key.length === 0) throw new Error('paperKey is required');
    const paper = this.ensurePaper(key);
    if (Array.isArray(patch.annotations)) {
      paper.annotations = patch.annotations
        .map(normalizeAnnotation)
        .filter(Boolean)
        .slice(0, MAX_ANNOTATIONS);
    }
    if (Number.isInteger(patch.lastPage) && patch.lastPage >= 0) paper.lastPage = patch.lastPage;
    if (Number.isFinite(patch.zoom)) paper.zoom = clamp(Number(patch.zoom), 0.25, 4);
    if (patch.settings && typeof patch.settings === 'object') {
      const settings = {};
      if (typeof patch.settings.provider === 'string') settings.provider = patch.settings.provider.slice(0, 80);
      if (typeof patch.settings.model === 'string') settings.model = patch.settings.model.slice(0, 160);
      if (Object.keys(settings).length > 0) this.state.settings = { ...this.state.settings, ...settings };
    }
    paper.updatedAt = nowIso();
    this.state.updatedAt = nowIso();
    await this.persist();
    return this.snapshot(key);
  }

  async addAnnotation(key, input) {
    const paper = this.ensurePaper(key);
    const annotation = normalizeAnnotation(input);
    if (!annotation) throw new Error('An annotation needs selected text or a note');
    paper.annotations = [annotation, ...paper.annotations].slice(0, MAX_ANNOTATIONS);
    paper.updatedAt = nowIso();
    this.state.updatedAt = nowIso();
    await this.persist();
    return { annotation, state: this.snapshot(key) };
  }

  async updateAnnotation(key, id, input) {
    const paper = this.ensurePaper(key);
    const index = paper.annotations.findIndex((annotation) => annotation.id === id);
    if (index < 0) throw new Error('Annotation not found');
    const previous = paper.annotations[index];
    const merged = normalizeAnnotation({ ...previous, ...input, id, createdAt: previous.createdAt });
    if (!merged) throw new Error('An annotation needs selected text or a note');
    paper.annotations[index] = merged;
    paper.updatedAt = nowIso();
    this.state.updatedAt = nowIso();
    await this.persist();
    return { annotation: merged, state: this.snapshot(key) };
  }

  async deleteAnnotation(key, id) {
    const paper = this.ensurePaper(key);
    const before = paper.annotations.length;
    paper.annotations = paper.annotations.filter((annotation) => annotation.id !== id);
    if (paper.annotations.length === before) throw new Error('Annotation not found');
    paper.updatedAt = nowIso();
    this.state.updatedAt = nowIso();
    await this.persist();
    return this.snapshot(key);
  }

  /** Glossary entries the reader added from selected text. */
  async addGlossaryEntry(key, input) {
    const paper = this.ensurePaper(key);
    const entry = normalizeGlossaryEntry(input);
    if (!entry) throw new Error('A glossary entry needs a term');
    const duplicate = paper.glossary.find(
      (existing) => existing.term.toLowerCase() === entry.term.toLowerCase(),
    );
    if (duplicate) throw new Error(`"${entry.term}" is already in the glossary`);
    paper.glossary = [...paper.glossary, entry].slice(-MAX_GLOSSARY);
    paper.updatedAt = nowIso();
    this.state.updatedAt = nowIso();
    await this.persist();
    return { entry, state: this.snapshot(key) };
  }

  async updateGlossaryEntry(key, id, input) {
    const paper = this.ensurePaper(key);
    const index = paper.glossary.findIndex((entry) => entry.id === id);
    if (index < 0) throw new Error('Glossary entry not found');
    const previous = paper.glossary[index];
    const merged = normalizeGlossaryEntry({ ...previous, ...input, id, createdAt: previous.createdAt });
    if (!merged) throw new Error('A glossary entry needs a term');
    paper.glossary[index] = merged;
    paper.updatedAt = nowIso();
    this.state.updatedAt = nowIso();
    await this.persist();
    return { entry: merged, state: this.snapshot(key) };
  }

  async deleteGlossaryEntry(key, id) {
    const paper = this.ensurePaper(key);
    const before = paper.glossary.length;
    paper.glossary = paper.glossary.filter((entry) => entry.id !== id);
    if (paper.glossary.length === before) throw new Error('Glossary entry not found');
    paper.updatedAt = nowIso();
    this.state.updatedAt = nowIso();
    await this.persist();
    return this.snapshot(key);
  }

  /** Append an archive entry, trimming the oldest when the cap is reached. */
  pushArchive(paper, entry) {
    const normalized = normalizeArchiveEntry(entry);
    if (!normalized) return undefined;
    // Automatic entries are saved on every overwrite, so skip one that repeats
    // the version already archived. A manual snapshot is an explicit request
    // and always records a new entry, even when nothing changed since.
    if (normalized.automatic) {
      const duplicate = paper.archive.find(
        (existing) => existing.kind === normalized.kind
          && existing.task === normalized.task
          && existing.content === normalized.content,
      );
      if (duplicate) return duplicate;
    }
    paper.archive = [normalized, ...paper.archive].slice(0, MAX_ARCHIVE);
    return normalized;
  }

  async saveAnalysis(key, task, content, model) {
    if (!TASKS.has(task)) throw new Error(`Unknown analysis task: ${task}`);
    if (typeof content !== 'string' || content.trim() === '') throw new Error('Analysis content is empty');
    const paper = this.ensurePaper(key);
    const previous = paper.analyses[task];
    // Keep the version being replaced, so regenerating never destroys work.
    if (previous?.content && previous.content !== content) {
      this.pushArchive(paper, {
        kind: 'analysis',
        task,
        title: task,
        content: previous.content,
        model: previous.model,
        automatic: true,
        createdAt: previous.updatedAt ?? nowIso(),
        note: 'replaced',
      });
    }
    paper.analyses = {
      ...paper.analyses,
      [task]: {
        content: content.slice(0, MAX_ANALYSIS_CHARS),
        model: typeof model === 'string' ? model.slice(0, 160) : undefined,
        updatedAt: nowIso(),
      },
    };
    paper.updatedAt = nowIso();
    this.state.updatedAt = nowIso();
    await this.persist();
    return paper.analyses[task];
  }

  /** Archive the paper's current notes, glossary or full workspace. */
  async archiveNow(key, options = {}) {
    const paper = this.ensurePaper(key);
    const kind = ARCHIVE_KINDS.has(options.kind) ? options.kind : 'workspace';
    const entry = kind === 'notes'
      ? {
          kind,
          title: options.title || 'notes',
          content: this.notesToMarkdown(paper),
          payload: { annotations: paper.annotations },
          note: options.note,
        }
      : kind === 'glossary'
        ? {
            kind,
            title: options.title || 'glossary',
            content: this.glossaryToMarkdown(paper),
            payload: { glossary: paper.glossary },
            note: options.note,
          }
        : {
            kind: 'workspace',
            title: options.title || 'workspace',
            content: this.workspaceToMarkdown(paper),
            payload: {
              analyses: paper.analyses,
              annotations: paper.annotations,
              glossary: paper.glossary,
            },
            note: options.note,
          };
    const saved = this.pushArchive(paper, { ...entry, automatic: false });
    paper.updatedAt = nowIso();
    this.state.updatedAt = nowIso();
    await this.persist();
    return { entry: saved, state: this.snapshot(key) };
  }

  /**
   * Restore an archived entry.
   *
   * Restoring is itself a replace, so whatever is current is archived first;
   * an accidental restore is therefore recoverable.
   */
  async restoreArchive(key, id) {
    const paper = this.ensurePaper(key);
    const entry = paper.archive.find((candidate) => candidate.id === id);
    if (!entry) throw new Error('Archive entry not found');
    const payload = entry.payload ?? {};

    if (entry.kind === 'analysis') {
      const task = entry.task ?? 'custom';
      const current = paper.analyses[task];
      if (current?.content && current.content !== entry.content) {
        this.pushArchive(paper, {
          kind: 'analysis',
          task,
          title: task,
          content: current.content,
          model: current.model,
          automatic: true,
          createdAt: current.updatedAt ?? nowIso(),
          note: 'replaced by restore',
        });
      }
      paper.analyses = {
        ...paper.analyses,
        [task]: { content: entry.content, model: entry.model, updatedAt: nowIso() },
      };
    } else if (entry.kind === 'notes') {
      if (Array.isArray(payload.annotations)) paper.annotations = payload.annotations.map(normalizeAnnotation).filter(Boolean);
      else throw new Error('This archive entry has no note data to restore');
    } else if (entry.kind === 'glossary') {
      if (Array.isArray(payload.glossary)) paper.glossary = payload.glossary.map(normalizeGlossaryEntry).filter(Boolean);
      else throw new Error('This archive entry has no glossary data to restore');
    } else {
      if (!payload.analyses && !payload.annotations && !payload.glossary) {
        throw new Error('This archive entry has no workspace data to restore');
      }
      if (payload.annotations) paper.annotations = payload.annotations.map(normalizeAnnotation).filter(Boolean);
      if (payload.glossary) paper.glossary = payload.glossary.map(normalizeGlossaryEntry).filter(Boolean);
      if (payload.analyses) paper.analyses = { ...payload.analyses };
    }
    paper.updatedAt = nowIso();
    this.state.updatedAt = nowIso();
    await this.persist();
    return { restored: entry, state: this.snapshot(key) };
  }

  async deleteArchive(key, id) {
    const paper = this.ensurePaper(key);
    const before = paper.archive.length;
    paper.archive = paper.archive.filter((entry) => entry.id !== id);
    if (paper.archive.length === before) throw new Error('Archive entry not found');
    paper.updatedAt = nowIso();
    this.state.updatedAt = nowIso();
    await this.persist();
    return this.snapshot(key);
  }

  async clearArchive(key, options = {}) {
    const paper = this.ensurePaper(key);
    paper.archive = options.automaticOnly
      ? paper.archive.filter((entry) => !entry.automatic)
      : [];
    paper.updatedAt = nowIso();
    this.state.updatedAt = nowIso();
    await this.persist();
    return this.snapshot(key);
  }

  notesToMarkdown(paper) {
    const lines = [];
    for (const annotation of [...paper.annotations].sort((a, b) => a.page - b.page)) {
      lines.push(`### Page ${annotation.page + 1} · ${annotation.type}`, '');
      if (annotation.quote) lines.push(`> ${annotation.quote.replace(/\n/gu, '\n> ')}`, '');
      if (annotation.note) lines.push(annotation.note, '');
    }
    return lines.join('\n') || '_No notes._';
  }

  glossaryToMarkdown(paper) {
    if (paper.glossary.length === 0) return '_No glossary entries._';
    const cell = (value) => String(value ?? '').replace(/\|/gu, '\\|').replace(/\n+/gu, ' ').trim();
    const lines = ['| Term | Short | Definition | Page |', '| --- | --- | --- | --- |'];
    for (const entry of paper.glossary) {
      lines.push(`| ${cell(entry.term)} | ${cell(entry.short)} | ${cell(entry.definition)} | ${entry.page + 1} |`);
    }
    return lines.join('\n');
  }

  workspaceToMarkdown(paper) {
    const lines = [];
    const analyses = Object.entries(paper.analyses);
    if (analyses.length > 0) {
      lines.push('## Analyses', '');
      for (const [task, analysis] of analyses) lines.push(`### ${task}`, '', analysis.content, '');
    }
    if (paper.glossary.length > 0) lines.push('## Glossary', '', this.glossaryToMarkdown(paper), '');
    if (paper.annotations.length > 0) lines.push('## Notes', '', this.notesToMarkdown(paper), '');
    return lines.join('\n') || '_Nothing saved yet._';
  }

  async setSettings(settings) {
    if (!settings || typeof settings !== 'object') return this.state.settings;
    const next = { ...this.state.settings };
    if (typeof settings.provider === 'string') next.provider = settings.provider.slice(0, 80);
    if (typeof settings.model === 'string') next.model = settings.model.slice(0, 160);
    this.state.settings = next;
    this.state.updatedAt = nowIso();
    await this.persist();
    return next;
  }

  exportMarkdown(detail, zoteroAnnotations = []) {
    const key = detail?.item?.key;
    if (!key) return '';
    const paper = this.paper(key);
    const item = detail.item;
    const lines = [`# ${item.title}`, ''];
    const authors = (detail.creators ?? []).map((creator) => creator.name).filter(Boolean);
    if (authors.length > 0) lines.push(`**Authors:** ${authors.join(', ')}`, '');
    if (item.year) lines.push(`**Year:** ${item.year}`, '');
    if (item.DOI) lines.push(`**DOI:** ${item.DOI}`, '');
    if (item.url) lines.push(`**URL:** ${item.url}`, '');
    lines.push(`**Zotero:** ${item.key}`, '', '---', '', '## Highlights & notes', '');
    if (paper.annotations.length === 0) {
      lines.push('_No local highlights or notes._', '');
    }
    for (const annotation of [...paper.annotations].sort((a, b) => a.page - b.page)) {
      lines.push(`### Page ${annotation.page + 1} · ${annotation.type}`, '');
      if (annotation.quote) lines.push(`> ${annotation.quote.replace(/\n/gu, '\n> ')}`, '');
      if (annotation.note) lines.push(annotation.note, '');
      lines.push(`<sub>${annotation.color} · ${annotation.createdAt}</sub>`, '');
    }
    if (zoteroAnnotations.length > 0) {
      lines.push('## Zotero annotations (read-only)', '');
      for (const annotation of zoteroAnnotations) {
        lines.push(`### Page ${annotation.page + 1} · ${annotation.type}`, '');
        if (annotation.quote) lines.push(`> ${annotation.quote.replace(/\n/gu, '\n> ')}`, '');
        if (annotation.comment) lines.push(annotation.comment, '');
      }
    }
    if (paper.glossary.length > 0) {
      lines.push('## Glossary', '');
      lines.push('| Term | Short | Definition | Page |', '| --- | --- | --- | --- |');
      for (const entry of [...paper.glossary].sort((a, b) => a.page - b.page)) {
        const cell = (value) => String(value ?? '').replace(/\|/gu, '\\|').replace(/\n+/gu, ' ').trim();
        lines.push(`| ${cell(entry.term)} | ${cell(entry.short)} | ${cell(entry.definition)} | ${entry.page + 1} |`);
      }
      lines.push('');
    }
    const analyses = Object.entries(paper.analyses);
    if (analyses.length > 0) {
      lines.push('## Saved AI analyses', '');
      for (const [task, analysis] of analyses) {
        lines.push(`### ${task} (${analysis.updatedAt})`, '', analysis.content, '');
      }
    }
    return lines.join('\n');
  }
}
