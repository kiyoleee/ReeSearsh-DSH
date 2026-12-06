/**
 * Durable Planbook state owned by the host half.
 *
 * One plain-JSON document under the DSH home: research topics, recurring plan
 * rules, one-off tasks, per-date occurrence records (status + note + field
 * overrides), hand-written daily logs, saved reviews and settings.
 *
 * Invariants:
 * - A rule is not a record. Every date a rule covers keeps its own occurrence
 *   record, keyed `routineId@date`, with a deterministic stable id.
 * - Editing a rule with scope `future` splits it, so history keeps the old rule.
 * - Deleting a rule is soft by default; its history stays readable.
 * - Notes and statuses live on the record with independent timestamps.
 * - Writes are atomic (tmp + rename); a corrupt document is preserved, not lost.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import {
  HttpError,
  addDays,
  clamp,
  cleanString,
  newId,
  nowIso,
  requireClock,
  requireISODate,
  text,
  todayISO,
} from './util.js';
import {
  instanceId,
  normalizeDuration,
  normalizePriority,
  normalizeRoutineInput,
  occurrenceKey,
  routineOccursOn,
  routineSnapshot,
} from './recurrence.js';

const STATE_VERSION = 4;
const MAX_TASKS = 8000;
const MAX_ROUTINES = 500;
const MAX_TOPICS = 300;
const MAX_REPORTS = 400;
const MAX_PLANS = 600;
const MAX_REST_DAYS = 1500;
const MAX_OBJECTIVES = 30;
const MAX_INSTANCES = 40_000;
const MAX_NOTE = 8000;
const MAX_LONG = 40_000;

export const TASK_STATUSES = ['todo', 'doing', 'done', 'missed', 'canceled'];
export const TOPIC_STATUSES = ['planning', 'active', 'paused', 'done', 'archived'];
const VIEWS = ['today', 'month', 'week', 'day'];
const DATE_FORMATS = ['iso', 'zh', 'slash'];
const TIME_FORMATS = ['24h', '12h'];

function emptyState() {
  return {
    version: STATE_VERSION,
    topics: [],
    routines: [],
    tasks: [],
    instances: {},
    daily: {},
    plans: [],
    restDays: {},
    reports: [],
    settings: {
      weekStartsOn: 1,
      defaultView: 'today',
      dateFormat: 'zh',
      timeFormat: '24h',
      topicsRoot: '',
      stateDir: '',
      backupDir: '',
    },
    updatedAt: nowIso(),
  };
}

function arrayOf(value) {
  return Array.isArray(value) ? value : [];
}

function objectOf(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function isoOr(value, fallback) {
  const iso = String(value ?? '');
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : fallback;
}

function statusOf(value, fallback = 'todo') {
  return TASK_STATUSES.includes(value) ? value : fallback;
}

function topicStatusOf(value, fallback = 'active') {
  return TOPIC_STATUSES.includes(value) ? value : fallback;
}

function dailyIsEmpty(entry) {
  if (!entry) return true;
  return (
    !entry.done && !entry.problems && !entry.progress && !entry.unfinished && !entry.tomorrow && !entry.notes
  );
}

function countOf(value, max = 1_000_000) {
  return clamp(Math.trunc(Number(value) || 0), 0, max);
}

/** Objectives of a period plan: stable ids, trimmed text, explicit done flag. */
function normalizeObjectives(value) {
  return arrayOf(value)
    .filter((entry) => entry && typeof entry.text === 'string' && entry.text.trim() !== '')
    .slice(0, MAX_OBJECTIVES)
    .map((entry) => ({
      id: typeof entry.id === 'string' && entry.id ? entry.id : newId('obj'),
      text: String(entry.text).trim().slice(0, 500),
      done: Boolean(entry.done),
    }));
}

/** Reports keep a small, explicit evidence snapshot instead of a full day dump. */
function sanitizeSnapshot(input) {
  if (!input || typeof input !== 'object') return null;
  const stats = input.stats && typeof input.stats === 'object'
    ? {
        total: countOf(input.stats.total),
        done: countOf(input.stats.done),
        doing: countOf(input.stats.doing),
        todo: countOf(input.stats.todo),
        missed: countOf(input.stats.missed),
        canceled: countOf(input.stats.canceled),
        overdue: countOf(input.stats.overdue),
        withNotes: countOf(input.stats.withNotes),
        rate: clamp(Math.trunc(Number(input.stats.rate) || 0), 0, 100),
      }
    : null;
  const counts = input.counts && typeof input.counts === 'object'
    ? { daily: countOf(input.counts.daily), topics: countOf(input.counts.topics), routines: countOf(input.counts.routines) }
    : null;
  const dailyDates = arrayOf(input.dailyDates)
    .filter((date) => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date))
    .slice(0, 400);
  return { stats, counts, dailyDates, generatedAt: cleanString(input.generatedAt, 40) ?? '' };
}

export class PlannerStore {
  constructor(config = {}) {
    const home = process.env.DSH_HOME && process.env.DSH_HOME.trim() ? process.env.DSH_HOME : join(homedir(), '.dsh');
    const root = config.stateDir ? resolve(String(config.stateDir)) : join(home, 'planner');
    this.dir = root;
    this.file = config.stateFile ? resolve(String(config.stateFile)) : join(root, 'state.json');
    this.defaultWeekStart = clamp(Number(config.weekStartsOn ?? 1), 1, 7);
    this.state = emptyState();
    this.load();
  }

  load() {
    if (!existsSync(this.file)) {
      this.state.settings.weekStartsOn = this.defaultWeekStart;
      return;
    }
    try {
      const parsed = JSON.parse(readFileSync(this.file, 'utf8'));
      this.state = this.#normalize(parsed);
      if (Number(parsed?.version ?? 0) < STATE_VERSION) {
        this.#keepCopy(`migrated-from-v${Number(parsed?.version ?? 0)}`);
        this.save();
      }
    } catch {
      // A corrupt document must not take the plugin down: keep the bytes for
      // inspection and start from an empty plan.
      this.#keepCopy('corrupt');
      this.state = emptyState();
      this.state.settings.weekStartsOn = this.defaultWeekStart;
    }
  }

  #keepCopy(reason) {
    try {
      renameSync(this.file, `${this.file}.${reason}-${Date.now()}`);
    } catch {
      /* the file may be locked; empty state still works */
    }
  }

  /** Defensive normalization shared by load, restore and migration. */
  #normalize(parsed) {
    const state = emptyState();
    const source = objectOf(parsed);

    state.topics = arrayOf(source.topics)
      .filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string')
      .slice(0, MAX_TOPICS)
      .map((t) => ({
        id: t.id,
        name: String(t.name).slice(0, 120),
        color: cleanString(t.color, 40) ?? '',
        folder: cleanString(t.folder, 1000) ?? '',
        // v1 used active/paused/done only.
        status: topicStatusOf(t.status),
        priority: normalizePriority(t.priority, 2),
        description: cleanString(t.description, 4000) ?? '',
        goal: cleanString(t.goal, 2000) ?? '',
        startDate: isoOr(t.startDate, ''),
        focus: Boolean(t.focus),
        focusOrder: clamp(Number(t.focusOrder ?? 0), 0, 999),
        createdAt: t.createdAt ?? nowIso(),
        updatedAt: t.updatedAt ?? nowIso(),
      }));
    let focusOrder = 0;
    for (const topic of state.topics.filter((t) => t.focus).sort((a, b) => a.focusOrder - b.focusOrder)) {
      focusOrder += 1;
      topic.focusOrder = focusOrder;
    }

    state.routines = arrayOf(source.routines)
      .filter((r) => r && typeof r.id === 'string' && typeof r.title === 'string')
      .slice(0, MAX_ROUTINES)
      .map((r) => ({
        id: r.id,
        title: String(r.title).slice(0, 200),
        topicId: cleanString(r.topicId, 80) ?? null,
        description: cleanString(r.description, 2000) ?? '',
        note: cleanString(r.note, 4000) ?? '',
        time: cleanString(r.time, 5) ?? null,
        durationMinutes: normalizeDuration(r.durationMinutes, null),
        priority: normalizePriority(r.priority, 0),
        start: isoOr(r.start, todayISO()),
        end: isoOr(r.end, null),
        active: r.active !== false,
        deletedAt: r.deletedAt ?? null,
        recurrence: {
          kind: ['daily', 'weekly', 'monthly', 'interval'].includes(r.recurrence?.kind)
            ? r.recurrence.kind
            : 'daily',
          weekdays: arrayOf(r.recurrence?.weekdays).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7),
          dayOfMonth: clamp(Number(r.recurrence?.dayOfMonth ?? 1), 1, 31),
          everyDays: clamp(Number(r.recurrence?.everyDays ?? 1), 1, 365),
        },
        createdAt: r.createdAt ?? nowIso(),
        updatedAt: r.updatedAt ?? nowIso(),
      }));

    state.tasks = arrayOf(source.tasks)
      .filter((t) => t && typeof t.id === 'string' && typeof t.title === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(String(t.date)))
      .slice(0, MAX_TASKS)
      .map((t) => ({
        id: t.id,
        title: String(t.title).slice(0, 200),
        date: String(t.date),
        time: cleanString(t.time, 5) ?? null,
        durationMinutes: normalizeDuration(t.durationMinutes, null),
        topicId: cleanString(t.topicId, 80) ?? null,
        priority: normalizePriority(t.priority, 0),
        description: cleanString(t.description, 2000) ?? '',
        // v1 stored `done: boolean`.
        status: t.status ? statusOf(t.status, 'todo') : t.done ? 'done' : 'todo',
        note: cleanString(t.note, MAX_NOTE) ?? '',
        noteUpdatedAt: t.noteUpdatedAt ?? null,
        statusUpdatedAt: t.statusUpdatedAt ?? null,
        deferredFrom: isoOr(t.deferredFrom, null),
        deferredCount: clamp(Number(t.deferredCount ?? 0), 0, 999),
        createdAt: t.createdAt ?? nowIso(),
        updatedAt: t.updatedAt ?? nowIso(),
      }));

    const topicIds = new Set(state.topics.map((t) => t.id));
    state.instances = {};
    for (const [key, value] of Object.entries(objectOf(source.instances ?? source.occurrences)).slice(0, MAX_INSTANCES)) {
      if (typeof key !== 'string' || !key.includes('@') || !value || typeof value !== 'object') continue;
      const [routineId, date] = key.split('@');
      if (!routineId || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) continue;
      const record = {
        id: typeof value.id === 'string' ? value.id : instanceId(routineId, date),
        routineId,
        date,
        // v1 stored done/skipped; skipped becomes canceled, not done.
        status: value.status ? statusOf(value.status === 'skipped' ? 'canceled' : value.status, 'todo') : null,
        note: cleanString(value.note, MAX_NOTE) ?? '',
        title: cleanString(value.title, 200) ?? null,
        time: cleanString(value.time, 5) ?? null,
        durationMinutes: normalizeDuration(value.durationMinutes, null),
        priority: value.priority === null || value.priority === undefined ? null : normalizePriority(value.priority, 0),
        topicId: typeof value.topicId === 'string' && topicIds.has(value.topicId) ? value.topicId : null,
        description: cleanString(value.description, 2000) ?? '',
        movedTo: isoOr(value.movedTo, null),
        noteUpdatedAt: value.noteUpdatedAt ?? null,
        statusUpdatedAt: value.statusUpdatedAt ?? null,
        updatedAt: value.updatedAt ?? nowIso(),
      };
      if (!record.status && !record.note && !record.movedTo && record.title === null && record.time === null) continue;
      state.instances[key] = record;
    }

    state.daily = {};
    for (const [date, value] of Object.entries(objectOf(source.daily))) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !value || typeof value !== 'object') continue;
      const entry = {
        id: typeof value.id === 'string' ? value.id : newId('daily'),
        date,
        // v1 kept one free-form text block; keep it as notes instead of
        // relabelling it as completed work.
        done: cleanString(value.done, MAX_LONG) ?? (typeof value.text === 'string' ? '' : ''),
        problems: cleanString(value.problems, MAX_LONG) ?? '',
        progress: cleanString(value.progress, MAX_LONG) ?? '',
        unfinished: cleanString(value.unfinished, MAX_LONG) ?? '',
        tomorrow: cleanString(value.tomorrow, MAX_LONG) ?? '',
        notes: cleanString(value.notes, MAX_LONG) ?? cleanString(value.text, MAX_LONG) ?? '',
        topicIds: arrayOf(value.topicIds).filter((id) => topicIds.has(id)),
        createdAt: value.createdAt ?? nowIso(),
        updatedAt: value.updatedAt ?? nowIso(),
      };
      if (!dailyIsEmpty(entry)) state.daily[date] = entry;
    }

    state.reports = arrayOf(source.reports)
      .filter((r) => r && typeof r.id === 'string')
      .slice(0, MAX_REPORTS)
      .map((r) => ({
        id: r.id,
        kind: r.kind === 'month' ? 'month' : 'week',
        start: isoOr(r.start, ''),
        end: isoOr(r.end, ''),
        title: String(r.title ?? '').slice(0, 200),
        text: String(r.text ?? ''),
        source: ['draft', 'model', 'manual'].includes(r.source) ? r.source : 'manual',
        model: cleanString(r.model, 160) ?? '',
        snapshot: r.snapshot && typeof r.snapshot === 'object' ? r.snapshot : null,
        createdAt: r.createdAt ?? nowIso(),
        updatedAt: r.updatedAt ?? nowIso(),
      }));

    state.plans = arrayOf(source.plans)
      .filter((p) => p && typeof p.id === 'string' && (p.kind === 'week' || p.kind === 'month'))
      .slice(0, MAX_PLANS)
      .map((p) => ({
        id: p.id,
        kind: p.kind === 'month' ? 'month' : 'week',
        start: isoOr(p.start, ''),
        end: isoOr(p.end, ''),
        goal: cleanString(p.goal, 2000) ?? '',
        objectives: normalizeObjectives(p.objectives),
        notes: cleanString(p.notes, MAX_LONG) ?? '',
        topicIds: arrayOf(p.topicIds).map((id) => cleanString(id, 80)).filter((id) => id && topicIds.has(id)),
        createdAt: p.createdAt ?? nowIso(),
        updatedAt: p.updatedAt ?? nowIso(),
      }))
      .filter((p) => p.start !== '');
    // One plan per (kind, start): keep the most recently updated.
    const byPeriod = new Map();
    for (const plan of state.plans.sort((a, b) => String(a.updatedAt).localeCompare(String(b.updatedAt)))) {
      byPeriod.set(`${plan.kind}|${plan.start}`, plan);
    }
    state.plans = [...byPeriod.values()];

    // Rest days: a date map; the day suppresses its recurring occurrences.
    state.restDays = {};
    for (const [key, value] of Object.entries(objectOf(source.restDays)).slice(0, MAX_REST_DAYS)) {
      const iso = isoOr(key, '');
      if (!iso) continue;
      state.restDays[iso] = {
        date: iso,
        note: cleanString(value?.note, MAX_NOTE) ?? '',
        createdAt: value?.createdAt ?? nowIso(),
        updatedAt: value?.updatedAt ?? nowIso(),
      };
    }

    const settings = objectOf(source.settings);
    state.settings = {
      weekStartsOn: clamp(Number(settings.weekStartsOn ?? 1), 1, 7),
      defaultView: VIEWS.includes(settings.defaultView) ? settings.defaultView : 'today',
      dateFormat: DATE_FORMATS.includes(settings.dateFormat) ? settings.dateFormat : 'zh',
      timeFormat: TIME_FORMATS.includes(settings.timeFormat) ? settings.timeFormat : '24h',
      topicsRoot: cleanString(settings.topicsRoot, 1000) ?? '',
      stateDir: cleanString(settings.stateDir, 1000) ?? '',
      backupDir: cleanString(settings.backupDir, 1000) ?? '',
    };
    state.updatedAt = source.updatedAt ?? nowIso();
    return state;
  }

  save() {
    this.state.updatedAt = nowIso();
    this.state.tasks = this.state.tasks.slice(-MAX_TASKS);
    this.state.reports = this.state.reports.slice(-MAX_REPORTS);
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    renameSync(tmp, this.file);
  }

  snapshot() {
    return { ...this.state, stateFile: this.file };
  }

  /** Full export used by the backup route. */
  exportState() {
    return {
      plugin: 'planner',
      exportedAt: nowIso(),
      version: STATE_VERSION,
      state: this.state,
    };
  }

  /** Replace the whole plan with a validated backup, keeping the old file. */
  restore(input) {
    const raw = objectOf(input?.state ?? input);
    if (!raw || typeof raw !== 'object') throw new HttpError('备份文件格式不正确', 400, 'BAD_BACKUP');
    const looksLikePlan =
      Array.isArray(raw.topics) || Array.isArray(raw.routines) || Array.isArray(raw.tasks) || raw.daily || raw.reports;
    if (!looksLikePlan) throw new HttpError('备份文件里没有计划本数据', 400, 'BAD_BACKUP');
    const next = this.#normalize(raw);
    if (existsSync(this.file)) {
      try {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        writeFileSync(`${this.file}.before-restore-${stamp}`, readFileSync(this.file, 'utf8'), 'utf8');
      } catch {
        /* the backup copy is best-effort */
      }
    }
    this.state = next;
    this.save();
    return this.counts();
  }

  counts() {
    return {
      topics: this.state.topics.length,
      routines: this.state.routines.filter((r) => !r.deletedAt).length,
      tasks: this.state.tasks.length,
      instances: Object.keys(this.state.instances).length,
      daily: Object.keys(this.state.daily).length,
      plans: this.state.plans.length,
      restDays: Object.keys(this.state.restDays ?? {}).length,
      reports: this.state.reports.length,
    };
  }

  // ---------------------------------------------------------------- topics

  #topic(id) {
    const topic = this.state.topics.find((t) => t.id === id);
    if (!topic) throw new HttpError('课题不存在', 404, 'TOPIC_NOT_FOUND');
    return topic;
  }

  #topicId(value) {
    if (value === null || value === undefined || value === '') return null;
    const id = String(value);
    if (!this.state.topics.some((t) => t.id === id)) {
      throw new HttpError('选择的课题不存在', 400, 'TOPIC_NOT_FOUND');
    }
    return id;
  }

  addTopic(input = {}) {
    const name = cleanString(input.name, 120);
    if (!name) throw new HttpError('课题需要一个名称', 400, 'NAME_REQUIRED');
    if (this.state.topics.length >= MAX_TOPICS) throw new HttpError('课题数量已达上限', 400, 'TOPIC_LIMIT');
    const topic = {
      id: newId('topic'),
      name,
      color: cleanString(input.color, 40) ?? '',
      folder: cleanString(input.folder, 1000) ?? '',
      status: topicStatusOf(input.status, 'planning'),
      priority: normalizePriority(input.priority, 2),
      description: cleanString(input.description, 4000) ?? '',
      goal: cleanString(input.goal, 2000) ?? '',
      startDate: input.startDate ? requireISODate(input.startDate, 'startDate') : todayISO(),
      focus: false,
      focusOrder: 0,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.state.topics.push(topic);
    this.save();
    return topic;
  }

  updateTopic(id, patch = {}) {
    const topic = this.#topic(id);
    if (patch.name !== undefined) {
      const name = cleanString(patch.name, 120);
      if (!name) throw new HttpError('课题需要一个名称', 400, 'NAME_REQUIRED');
      topic.name = name;
    }
    if (patch.color !== undefined) topic.color = cleanString(patch.color, 40) ?? '';
    if (patch.folder !== undefined) topic.folder = cleanString(patch.folder, 1000) ?? '';
    if (patch.description !== undefined) topic.description = cleanString(patch.description, 4000) ?? '';
    if (patch.goal !== undefined) topic.goal = cleanString(patch.goal, 2000) ?? '';
    if (patch.startDate !== undefined) topic.startDate = patch.startDate ? requireISODate(patch.startDate, 'startDate') : '';
    if (patch.priority !== undefined) topic.priority = normalizePriority(patch.priority, topic.priority);
    if (patch.status !== undefined) {
      if (!TOPIC_STATUSES.includes(patch.status)) throw new HttpError('未知的课题状态', 400, 'BAD_STATUS');
      topic.status = patch.status;
      if (patch.status === 'archived' || patch.status === 'done') {
        topic.focus = false;
        topic.focusOrder = 0;
      }
    }
    topic.updatedAt = nowIso();
    this.#renumberFocus();
    this.save();
    return topic;
  }

  setTopicFocus(id, focus) {
    const topic = this.#topic(id);
    topic.focus = Boolean(focus);
    if (topic.focus && (topic.status === 'archived' || topic.status === 'done')) {
      throw new HttpError('已完成或已归档的课题不能设为当前重点', 400, 'TOPIC_NOT_FOCUSABLE');
    }
    // A newly pinned topic joins the end of the current focus list.
    topic.focusOrder = topic.focus ? 9999 : 0;
    topic.updatedAt = nowIso();
    this.#renumberFocus();
    this.save();
    return topic;
  }

  #renumberFocus() {
    const focused = this.state.topics.filter((t) => t.focus).sort((a, b) => a.focusOrder - b.focusOrder);
    focused.forEach((topic, index) => {
      topic.focusOrder = index + 1;
    });
  }

  deleteTopic(id) {
    this.#topic(id);
    this.state.topics = this.state.topics.filter((t) => t.id !== id);
    for (const routine of this.state.routines) if (routine.topicId === id) routine.topicId = null;
    for (const task of this.state.tasks) if (task.topicId === id) task.topicId = null;
    for (const instance of Object.values(this.state.instances)) if (instance.topicId === id) instance.topicId = null;
    for (const entry of Object.values(this.state.daily)) entry.topicIds = entry.topicIds.filter((t) => t !== id);
    this.save();
  }

  // -------------------------------------------------------------- routines

  #routine(id) {
    const routine = this.state.routines.find((r) => r.id === id);
    if (!routine) throw new HttpError('常规计划不存在', 404, 'ROUTINE_NOT_FOUND');
    return routine;
  }

  addRoutine(input = {}) {
    const fields = normalizeRoutineInput(input, { today: todayISO() });
    if (fields.topicId) this.#topicId(fields.topicId);
    if (this.state.routines.length >= MAX_ROUTINES) throw new HttpError('常规计划数量已达上限', 400, 'ROUTINE_LIMIT');
    const routine = {
      id: newId('routine'),
      ...fields,
      deletedAt: null,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.state.routines.push(routine);
    this.save();
    return routine;
  }

  /**
   * Update a rule with an explicit scope.
   * - instance: override one date only
   * - future:   close the old rule and start a new one on `date`
   * - all:      rewrite the rule, freezing old values into existing records
   */
  updateRoutine(id, patch = {}) {
    const routine = this.#routine(id);
    const scope = ['instance', 'future', 'all'].includes(patch.scope) ? patch.scope : 'all';

    if (scope === 'instance') {
      const date = requireISODate(patch.date, 'date');
      const existing = this.state.instances[occurrenceKey(id, date)];
      if (!existing && !routineOccursOn(routine, date)) {
        throw new HttpError('该日期不属于这个常规计划', 400, 'NOT_AN_OCCURRENCE');
      }
      const record = this.#instance(routine, date);
      this.#applyInstanceFields(record, patch);
      record.updatedAt = nowIso();
      this.save();
      return { routine, instance: record };
    }

    if (scope === 'future') {
      const date = requireISODate(patch.date ?? '', 'date');
      if (date <= routine.start) {
        // Splitting at (or before) the rule start is the same as rewriting it.
        const fields = normalizeRoutineInput(patch, { today: todayISO(), existing: routine });
        this.#freezeExistingInstances(routine);
        if (fields.topicId) this.#topicId(fields.topicId);
        Object.assign(routine, fields, { updatedAt: nowIso() });
        this.save();
        return { routine, previous: null };
      }
      // The new rule inherits the old end date unless the form supplies one.
      const fields = normalizeRoutineInput({ ...patch, start: date }, { today: todayISO(), existing: routine });
      if (fields.topicId) this.#topicId(fields.topicId);
      routine.end = addDays(date, -1);
      routine.updatedAt = nowIso();
      const created = {
        id: newId('routine'),
        ...fields,
        start: date,
        end: fields.end ?? null,
        deletedAt: null,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.state.routines.push(created);
      this.save();
      return { routine: created, previous: routine };
    }

    const fields = normalizeRoutineInput(patch, { today: todayISO(), existing: routine });
    if (fields.topicId) this.#topicId(fields.topicId);
    this.#freezeExistingInstances(routine);
    Object.assign(routine, fields, { updatedAt: nowIso() });
    this.save();
    return { routine, previous: null };
  }

  /** Freeze the pre-edit title/time/… into records that never overrode them. */
  #freezeExistingInstances(routine) {
    const snapshot = routineSnapshot(routine);
    for (const record of Object.values(this.state.instances)) {
      if (record.routineId !== routine.id) continue;
      if (record.title === null) record.title = snapshot.title;
      if (record.time === null) record.time = snapshot.time;
      if (record.durationMinutes === null) record.durationMinutes = snapshot.durationMinutes;
      if (record.priority === null) record.priority = snapshot.priority;
      if (record.description === '' && snapshot.description) record.description = snapshot.description;
      record.updatedAt = nowIso();
    }
  }

  toggleRoutine(id, active) {
    const routine = this.#routine(id);
    routine.active = Boolean(active);
    routine.updatedAt = nowIso();
    this.save();
    return routine;
  }

  deleteRoutine(id, { purge = false } = {}) {
    const routine = this.#routine(id);
    const prefix = `${id}@`;
    if (purge) {
      this.state.routines = this.state.routines.filter((r) => r.id !== id);
    } else {
      routine.deletedAt = nowIso();
      routine.active = false;
      routine.updatedAt = nowIso();
    }
    for (const key of Object.keys(this.state.instances)) {
      if (!key.startsWith(prefix)) continue;
      if (purge) delete this.state.instances[key];
      else {
        const record = this.state.instances[key];
        if (!record.status && !record.note && !record.movedTo && record.title === null && record.time === null) {
          delete this.state.instances[key];
        }
      }
    }
    this.save();
  }

  // ----------------------------------------------------------------- tasks

  #task(id) {
    const task = this.state.tasks.find((t) => t.id === id);
    if (!task) throw new HttpError('任务不存在', 404, 'TASK_NOT_FOUND');
    return task;
  }

  addTask(input = {}) {
    const title = cleanString(input.title, 200);
    if (!title) throw new HttpError('任务需要一个名称', 400, 'TITLE_REQUIRED');
    const date = requireISODate(input.date ?? todayISO(), 'date');
    const task = {
      id: newId('task'),
      title,
      date,
      time: input.time ? requireClock(input.time) : null,
      durationMinutes: normalizeDuration(input.durationMinutes, null),
      topicId: this.#topicId(input.topicId),
      priority: normalizePriority(input.priority, 0),
      description: cleanString(input.description, 2000) ?? '',
      status: statusOf(input.status, 'todo'),
      note: cleanString(input.note, MAX_NOTE) ?? '',
      noteUpdatedAt: input.note ? nowIso() : null,
      statusUpdatedAt: nowIso(),
      deferredFrom: null,
      deferredCount: 0,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.state.tasks.push(task);
    this.save();
    return task;
  }

  updateTask(id, patch = {}) {
    const task = this.#task(id);
    if (patch.title !== undefined) {
      const title = cleanString(patch.title, 200);
      if (!title) throw new HttpError('任务需要一个名称', 400, 'TITLE_REQUIRED');
      task.title = title;
    }
    if (patch.date !== undefined) task.date = requireISODate(patch.date, 'date');
    if (patch.time !== undefined) task.time = patch.time ? requireClock(patch.time) : null;
    if (patch.durationMinutes !== undefined) task.durationMinutes = normalizeDuration(patch.durationMinutes, null);
    if (patch.topicId !== undefined) task.topicId = this.#topicId(patch.topicId);
    if (patch.priority !== undefined) task.priority = normalizePriority(patch.priority, task.priority);
    if (patch.description !== undefined) task.description = cleanString(patch.description, 2000) ?? '';
    if (patch.status !== undefined) {
      if (!TASK_STATUSES.includes(patch.status)) throw new HttpError('未知的任务状态', 400, 'BAD_STATUS');
      this.#setTaskStatus(task, patch.status);
    }
    if (patch.note !== undefined) {
      task.note = cleanString(patch.note, MAX_NOTE) ?? '';
      task.noteUpdatedAt = nowIso();
    }
    task.updatedAt = nowIso();
    this.save();
    return task;
  }

  #setTaskStatus(task, status) {
    if (task.status === status) return;
    task.status = status;
    task.statusUpdatedAt = nowIso();
  }

  setTaskStatus(id, status, note) {
    const task = this.#task(id);
    if (!TASK_STATUSES.includes(status)) throw new HttpError('未知的任务状态', 400, 'BAD_STATUS');
    this.#setTaskStatus(task, status);
    if (note !== undefined) {
      task.note = cleanString(note, MAX_NOTE) ?? '';
      task.noteUpdatedAt = nowIso();
    }
    task.updatedAt = nowIso();
    this.save();
    return task;
  }

  setTaskNote(id, note) {
    const task = this.#task(id);
    task.note = cleanString(note, MAX_NOTE) ?? '';
    task.noteUpdatedAt = nowIso();
    task.updatedAt = nowIso();
    this.save();
    return task;
  }

  deferTask(id, date) {
    const task = this.#task(id);
    const next = requireISODate(date, 'date');
    if (next === task.date) throw new HttpError('延期日期与当前日期相同', 400, 'SAME_DATE');
    task.deferredFrom = task.deferredFrom ?? task.date;
    task.deferredCount = clamp(Number(task.deferredCount ?? 0) + 1, 0, 999);
    task.date = next;
    task.updatedAt = nowIso();
    this.save();
    return task;
  }

  deleteTask(id) {
    this.#task(id);
    this.state.tasks = this.state.tasks.filter((t) => t.id !== id);
    this.save();
  }

  // ----------------------------------------------------------- occurrences

  #instance(routine, date) {
    const key = occurrenceKey(routine.id, date);
    let record = this.state.instances[key];
    if (!record) {
      record = {
        id: instanceId(routine.id, date),
        routineId: routine.id,
        date,
        status: null,
        note: '',
        title: null,
        time: null,
        durationMinutes: null,
        priority: null,
        topicId: null,
        description: '',
        movedTo: null,
        noteUpdatedAt: null,
        statusUpdatedAt: null,
        updatedAt: nowIso(),
      };
      this.state.instances[key] = record;
    }
    return record;
  }

  #applyInstanceFields(record, fields) {
    if (fields.status !== undefined) {
      if (fields.status === null || fields.status === '') {
        record.status = null;
      } else {
        if (!TASK_STATUSES.includes(fields.status)) throw new HttpError('未知的任务状态', 400, 'BAD_STATUS');
        if (record.status !== fields.status) record.statusUpdatedAt = nowIso();
        record.status = fields.status;
      }
    }
    if (fields.note !== undefined) {
      record.note = cleanString(fields.note, MAX_NOTE) ?? '';
      record.noteUpdatedAt = nowIso();
    }
    if (fields.title !== undefined) record.title = cleanString(fields.title, 200) ?? null;
    if (fields.time !== undefined) record.time = fields.time ? requireClock(fields.time) : null;
    if (fields.durationMinutes !== undefined) record.durationMinutes = normalizeDuration(fields.durationMinutes, null);
    if (fields.priority !== undefined) record.priority = fields.priority === null ? null : normalizePriority(fields.priority, 0);
    if (fields.topicId !== undefined) record.topicId = this.#topicId(fields.topicId);
    if (fields.description !== undefined) record.description = cleanString(fields.description, 2000) ?? '';
    if (fields.movedTo !== undefined) record.movedTo = fields.movedTo ? requireISODate(fields.movedTo, 'movedTo') : null;
  }

  /** Mark one recurring occurrence and/or attach its note or field override. */
  setOccurrence({ routineId, date, ...fields }) {
    const routine = this.#routine(String(routineId ?? ''));
    const iso = requireISODate(date, 'date');
    const existing = this.state.instances[occurrenceKey(routine.id, iso)];
    if (!existing && !routineOccursOn(routine, iso)) {
      throw new HttpError('该日期不属于这个常规计划', 400, 'NOT_AN_OCCURRENCE');
    }
    const record = this.#instance(routine, iso);
    this.#applyInstanceFields(record, fields);
    record.updatedAt = nowIso();
    this.save();
    return record;
  }

  // ------------------------------------------------------------- daily log

  setDaily(date, input = {}) {
    const iso = requireISODate(date, 'date');
    const previous = this.state.daily[iso];
    const entry = {
      id: previous?.id ?? newId('daily'),
      date: iso,
      done: cleanString(input.done, MAX_LONG) ?? '',
      problems: cleanString(input.problems, MAX_LONG) ?? '',
      progress: cleanString(input.progress, MAX_LONG) ?? '',
      unfinished: cleanString(input.unfinished, MAX_LONG) ?? '',
      tomorrow: cleanString(input.tomorrow, MAX_LONG) ?? '',
      notes: cleanString(input.notes, MAX_LONG) ?? '',
      topicIds: arrayOf(input.topicIds)
        .map((id) => cleanString(id, 80))
        .filter((id) => id && this.state.topics.some((t) => t.id === id)),
      createdAt: previous?.createdAt ?? nowIso(),
      updatedAt: nowIso(),
    };
    if (dailyIsEmpty(entry)) delete this.state.daily[iso];
    else this.state.daily[iso] = entry;
    this.save();
    return this.state.daily[iso] ?? null;
  }

  deleteDaily(date) {
    const iso = requireISODate(date, 'date');
    if (!this.state.daily[iso]) throw new HttpError('这一天没有日报', 404, 'DAILY_NOT_FOUND');
    delete this.state.daily[iso];
    this.save();
  }

  // ----------------------------------------------------------- period plans

  planFor(kind, start) {
    if (kind !== 'week' && kind !== 'month') throw new HttpError('kind 必须是 week 或 month', 400, 'BAD_KIND');
    const iso = requireISODate(start, 'start');
    return this.state.plans.find((plan) => plan.kind === kind && plan.start === iso) ?? null;
  }

  listPlans(kind) {
    return this.state.plans
      .filter((plan) => (kind === 'week' || kind === 'month' ? plan.kind === kind : true))
      .slice()
      .sort((a, b) => (a.start < b.start ? 1 : -1));
  }

  /**
   * Create or update the single plan for one week/month. Saving an entirely
   * empty plan removes it, so the history only holds plans the user actually
   * wrote something into.
   */
  savePlan(input = {}) {
    const kind = input.kind === 'month' ? 'month' : 'week';
    const start = requireISODate(input.start, 'start');
    const end = requireISODate(input.end, 'end');
    if (end < start) throw new HttpError('计划周期的结束日期不能早于开始日期', 400, 'BAD_RANGE');
    const goal = cleanString(input.goal, 2000) ?? '';
    const notes = cleanString(input.notes, MAX_LONG) ?? '';
    const objectives = normalizeObjectives(input.objectives);
    const topicIds = arrayOf(input.topicIds)
      .map((id) => cleanString(id, 80))
      .filter((id) => id && this.state.topics.some((topic) => topic.id === id));
    const existing = this.state.plans.find((plan) => plan.kind === kind && plan.start === start);
    const empty = goal === '' && notes === '' && objectives.length === 0 && topicIds.length === 0;

    if (empty) {
      if (existing) {
        this.state.plans = this.state.plans.filter((plan) => plan !== existing);
        this.save();
      }
      return null;
    }

    if (existing) {
      Object.assign(existing, { end, goal, notes, objectives, topicIds, updatedAt: nowIso() });
      this.save();
      return existing;
    }
    if (this.state.plans.length >= MAX_PLANS) throw new HttpError('计划数量已达上限', 400, 'PLAN_LIMIT');
    const plan = {
      id: newId('plan'),
      kind,
      start,
      end,
      goal,
      notes,
      objectives,
      topicIds,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.state.plans.push(plan);
    this.save();
    return plan;
  }

  deletePlan(id) {
    const before = this.state.plans.length;
    this.state.plans = this.state.plans.filter((plan) => plan.id !== id);
    if (this.state.plans.length === before) throw new HttpError('计划不存在', 404, 'PLAN_NOT_FOUND');
    this.save();
  }

  // --------------------------------------------------------------- rest days

  isRestDay(date) {
    const iso = requireISODate(date, 'date');
    return Boolean(this.state.restDays?.[iso]);
  }

  /** Mark or clear a rest day; idempotent so a toggle can call it freely. */
  setRestDay(date, rest = true, note = '') {
    const iso = requireISODate(date, 'date');
    if (!rest) {
      if (!this.state.restDays[iso]) return null;
      delete this.state.restDays[iso];
      this.save();
      return null;
    }
    const previous = this.state.restDays[iso];
    if (!previous && Object.keys(this.state.restDays).length >= MAX_REST_DAYS) {
      throw new HttpError('休息日数量已达上限', 400, 'REST_DAY_LIMIT');
    }
    this.state.restDays[iso] = {
      date: iso,
      note: cleanString(note, MAX_NOTE) ?? previous?.note ?? '',
      createdAt: previous?.createdAt ?? nowIso(),
      updatedAt: nowIso(),
    };
    this.save();
    return this.state.restDays[iso];
  }

  restDaysIn(from, to) {
    return Object.keys(this.state.restDays ?? {})
      .filter((date) => date >= from && date <= to)
      .sort();
  }
  // --------------------------------------------------------------- reports

  saveReport(input = {}) {
    const kind = input.kind === 'month' ? 'month' : 'week';
    const start = requireISODate(input.start, 'start');
    const end = requireISODate(input.end, 'end');
    if (end < start) throw new HttpError('报告周期的结束日期不能早于开始日期', 400, 'BAD_RANGE');
    const body = text(input.text, 120_000);
    if (!body.trim()) throw new HttpError('报告内容为空', 400, 'EMPTY_REPORT');
    const title = cleanString(input.title, 200) ?? `${start} ~ ${end}`;
    const source = ['draft', 'model', 'manual'].includes(input.source) ? input.source : 'manual';
    const snapshot = sanitizeSnapshot(input.snapshot);
    if (input.id) {
      const report = this.state.reports.find((r) => r.id === input.id);
      if (report) {
        Object.assign(report, {
          kind,
          start,
          end,
          title,
          text: body,
          source,
          model: cleanString(input.model, 160) ?? report.model,
          snapshot: snapshot ?? report.snapshot,
          updatedAt: nowIso(),
        });
        this.save();
        return report;
      }
    }
    const report = {
      id: newId('report'),
      kind,
      start,
      end,
      title,
      text: body,
      source,
      model: cleanString(input.model, 160) ?? '',
      snapshot,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.state.reports.push(report);
    this.save();
    return report;
  }

  deleteReport(id) {
    const before = this.state.reports.length;
    this.state.reports = this.state.reports.filter((r) => r.id !== id);
    if (this.state.reports.length === before) throw new HttpError('报告不存在', 404, 'REPORT_NOT_FOUND');
    this.save();
  }

  // -------------------------------------------------------------- settings

  setSettings(patch = {}) {
    const settings = this.state.settings;
    if (patch.weekStartsOn !== undefined) settings.weekStartsOn = clamp(Math.trunc(Number(patch.weekStartsOn)), 1, 7);
    if (patch.defaultView !== undefined) {
      if (!VIEWS.includes(patch.defaultView)) throw new HttpError('未知的默认视图', 400, 'BAD_VIEW');
      settings.defaultView = patch.defaultView;
    }
    if (patch.dateFormat !== undefined) {
      if (!DATE_FORMATS.includes(patch.dateFormat)) throw new HttpError('未知的日期格式', 400, 'BAD_FORMAT');
      settings.dateFormat = patch.dateFormat;
    }
    if (patch.timeFormat !== undefined) {
      if (!TIME_FORMATS.includes(patch.timeFormat)) throw new HttpError('未知的时间格式', 400, 'BAD_FORMAT');
      settings.timeFormat = patch.timeFormat;
    }
    if (patch.topicsRoot !== undefined) settings.topicsRoot = cleanString(patch.topicsRoot, 1000) ?? '';
    if (patch.backupDir !== undefined) settings.backupDir = cleanString(patch.backupDir, 1000) ?? '';
    if (patch.stateDir !== undefined) {
      const next = cleanString(patch.stateDir, 1000) ?? '';
      if (next) {
        this.#relocate(next);
        settings.stateDir = resolve(next);
      } else {
        settings.stateDir = '';
      }
    }
    this.save();
    return settings;
  }

  /** Move the state document to a new folder, keeping the previous file. */
  #relocate(folder) {
    if (!isAbsolute(folder)) throw new HttpError('存储位置必须是绝对路径', 400, 'PATH_NOT_ABSOLUTE');
    const targetDir = resolve(folder);
    const target = join(targetDir, 'state.json');
    if (target === this.file) return;
    try {
      mkdirSync(targetDir, { recursive: true });
      writeFileSync(target, JSON.stringify(this.state, null, 2), 'utf8');
      if (existsSync(this.file)) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        writeFileSync(`${this.file}.moved-${stamp}`, readFileSync(this.file, 'utf8'), 'utf8');
      }
    } catch (error) {
      throw new HttpError(
        `无法写入新的存储位置：${error instanceof Error ? error.message : String(error)}`,
        400,
        'STORAGE_UNWRITABLE',
      );
    }
    this.dir = targetDir;
    this.file = target;
  }
}
