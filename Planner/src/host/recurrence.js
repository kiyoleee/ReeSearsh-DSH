/** Recurring-plan rules: validation, occurrence math and rule summaries. */
import {
  HttpError,
  cleanString,
  clamp,
  daysInMonth,
  diffDays,
  hash32,
  parseISODate,
  requireClock,
  requireISODate,
  weekdayOf,
} from './util.js';

export const RECURRENCE_KINDS = ['daily', 'weekly', 'monthly', 'interval'];
export const PRIORITIES = [0, 1, 2, 3];

function normalizeWeekdays(value) {
  if (!Array.isArray(value)) return [];
  const set = new Set();
  for (const entry of value) {
    const n = Math.trunc(Number(entry));
    if (Number.isInteger(n) && n >= 1 && n <= 7) set.add(n);
  }
  return [...set].sort((a, b) => a - b);
}

/** Validate and canonicalize a recurrence rule. */
export function normalizeRecurrence(input, fallbackStart, existing) {
  const raw = input && typeof input === 'object' ? input : {};
  const kind = RECURRENCE_KINDS.includes(raw.kind) ? raw.kind : existing?.kind ?? 'daily';
  const weekdays = normalizeWeekdays(raw.weekdays ?? existing?.weekdays);
  const dayOfMonth = clamp(Math.trunc(Number(raw.dayOfMonth ?? existing?.dayOfMonth ?? 1)), 1, 31);
  const everyDays = clamp(Math.trunc(Number(raw.everyDays ?? existing?.everyDays ?? 1)), 1, 365);

  if (kind === 'weekly' && weekdays.length === 0) {
    throw new HttpError('每周重复至少需要选择一天', 400, 'WEEKDAYS_REQUIRED');
  }

  return {
    kind,
    weekdays: kind === 'weekly' ? weekdays : [],
    dayOfMonth: kind === 'monthly' ? dayOfMonth : 1,
    everyDays: kind === 'interval' ? everyDays : 1,
  };
}

/**
 * True when `routine` produces an occurrence on the given calendar date.
 * A deleted routine keeps its history but produces nothing new.
 */
export function routineOccursOn(routine, iso) {
  if (!routine || routine.active === false || routine.deletedAt) return false;
  const start = routine.start;
  if (!parseISODate(start) || iso < start) return false;
  if (routine.end && iso > routine.end) return false;

  const rule = routine.recurrence ?? { kind: 'daily' };
  switch (rule.kind) {
    case 'daily':
      return true;
    case 'weekly':
      return Array.isArray(rule.weekdays) && rule.weekdays.includes(weekdayOf(iso));
    case 'monthly': {
      const target = Math.min(Number(rule.dayOfMonth) || 1, daysInMonth(iso));
      return Number(iso.slice(8, 10)) === target;
    }
    case 'interval': {
      const step = Math.max(1, Number(rule.everyDays) || 1);
      return diffDays(start, iso) % step === 0;
    }
    default:
      return false;
  }
}

export function occurrenceKey(routineId, iso) {
  return `${routineId}@${iso}`;
}

/** Stable, unique id for the instance a rule produces on one date. */
export function instanceId(routineId, iso) {
  return `inst_${hash32(`${routineId}|${iso}`)}${String(iso).replaceAll('-', '')}`;
}

/** Human-readable rule summary. */
export function describeRecurrence(rule, locale = 'zh') {
  if (!rule) return locale === 'zh' ? '每天' : 'Every day';
  const weekdaysZh = ['一', '二', '三', '四', '五', '六', '日'];
  const weekdaysEn = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  if (rule.kind === 'daily') return locale === 'zh' ? '每天' : 'Every day';
  if (rule.kind === 'weekly') {
    const days = (rule.weekdays ?? []).map((n) =>
      locale === 'zh' ? `周${weekdaysZh[n - 1]}` : weekdaysEn[n - 1],
    );
    return locale === 'zh' ? `每周${days.join('、')}` : `Every ${days.join(', ')}`;
  }
  if (rule.kind === 'monthly') {
    return locale === 'zh' ? `每月 ${rule.dayOfMonth} 日` : `Day ${rule.dayOfMonth} monthly`;
  }
  if (rule.kind === 'interval') {
    return locale === 'zh' ? `每 ${rule.everyDays} 天` : `Every ${rule.everyDays} days`;
  }
  return String(rule.kind);
}

export function normalizePriority(value, fallback = 0) {
  const n = Math.trunc(Number(value));
  return PRIORITIES.includes(n) ? n : fallback;
}

export function normalizeDuration(value, fallback = null) {
  if (value === null || value === '') return null;
  if (value === undefined) return fallback;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return clamp(n, 1, 24 * 60);
}

/** The editable fields of a routine, validated. */
export function normalizeRoutineInput(input, { today, existing } = {}) {
  const raw = input && typeof input === 'object' ? input : {};
  const title = cleanString(raw.title, 200) ?? existing?.title;
  if (!title) throw new HttpError('常规计划需要名称', 400, 'TITLE_REQUIRED');

  const start = raw.start !== undefined ? requireISODate(raw.start, 'start') : existing?.start ?? today;
  let end;
  if (raw.end === null || raw.end === '') end = undefined;
  else if (raw.end !== undefined) end = requireISODate(raw.end, 'end');
  else end = existing?.end;
  if (end && end < start) throw new HttpError('结束日期不能早于开始日期', 400, 'BAD_RANGE');

  const time = raw.time === null || raw.time === '' ? undefined : raw.time !== undefined ? requireClock(raw.time) : existing?.time;
  const topicId =
    raw.topicId === null || raw.topicId === ''
      ? null
      : raw.topicId !== undefined
        ? cleanString(raw.topicId, 80) ?? null
        : existing?.topicId ?? null;

  return {
    title,
    topicId,
    description: raw.description === null ? '' : raw.description !== undefined ? cleanString(raw.description, 2000) ?? '' : existing?.description ?? '',
    note: raw.note === null ? '' : raw.note !== undefined ? cleanString(raw.note, 4000) ?? '' : existing?.note ?? '',
    time,
    durationMinutes: normalizeDuration(raw.durationMinutes, existing?.durationMinutes ?? null),
    priority: normalizePriority(raw.priority, existing?.priority ?? 0),
    start,
    end,
    active: raw.active === undefined ? existing?.active ?? true : Boolean(raw.active),
    recurrence: normalizeRecurrence(raw.recurrence, start, existing?.recurrence),
  };
}

/** Fields frozen into existing instances before a rule-wide rewrite. */
export function routineSnapshot(routine) {
  return {
    title: routine.title,
    time: routine.time ?? null,
    durationMinutes: routine.durationMinutes ?? null,
    priority: routine.priority ?? 0,
    topicId: routine.topicId ?? null,
    description: routine.description ?? '',
  };
}
