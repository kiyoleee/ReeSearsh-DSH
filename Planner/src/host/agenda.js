/** Turn stored rules, instance records and one-off tasks into per-day agenda items. */
import { occurrenceKey, instanceId, routineOccursOn } from './recurrence.js';
import { eachDate, weekdayOf } from './util.js';

export function topicMap(state) {
  const map = new Map();
  for (const topic of state.topics ?? []) map.set(topic.id, topic);
  return map;
}

function decorate(item, topics) {
  const topic = item.topicId ? topics.get(item.topicId) : undefined;
  return {
    ...item,
    topicName: topic?.name ?? '',
    topicColor: topic?.color ?? '',
  };
}

/** True when a still-open item belongs to a day that already passed. */
function isOverdue(status, date, today) {
  return Boolean(today) && date < today && (status === 'todo' || status === 'doing');
}

function isRestDay(state, iso) {
  return Boolean(state.restDays?.[iso]);
}

function effectiveTitle(routine, record) {
  return record?.title ?? routine?.title ?? '';
}

/** date → one-off tasks, built once per range so expansion stays O(days + tasks). */
export function indexTasksByDate(tasks) {
  const map = new Map();
  for (const task of tasks ?? []) {
    const bucket = map.get(task.date);
    if (bucket) bucket.push(task);
    else map.set(task.date, [task]);
  }
  return map;
}

/** Items planned for one calendar date: one-off tasks plus recurring occurrences. */
export function expandDay(state, iso, topics = topicMap(state), today = null, taskIndex = null) {
  const items = [];
  const tasks = taskIndex ? taskIndex.get(iso) ?? [] : (state.tasks ?? []).filter((task) => task.date === iso);

  for (const task of tasks) {
    const status = task.status ?? 'todo';
    items.push(
      decorate(
        {
          key: `t:${task.id}`,
          kind: 'task',
          id: task.id,
          taskId: task.id,
          title: task.title,
          date: iso,
          time: task.time ?? null,
          durationMinutes: task.durationMinutes ?? null,
          topicId: task.topicId ?? null,
          priority: task.priority ?? 0,
          status,
          done: status === 'done',
          note: task.note ?? '',
          description: task.description ?? '',
          planNote: '',
          overridden: false,
          movedTo: null,
          overdue: isOverdue(status, iso, today),
          deferredFrom: task.deferredFrom ?? null,
          deferredCount: task.deferredCount ?? 0,
        },
        topics,
      ),
    );
  }

  // A rest day suppresses every recurring occurrence; one-off tasks stay.
  for (const routine of isRestDay(state, iso) ? [] : state.routines ?? []) {
    const key = occurrenceKey(routine.id, iso);
    const record = state.instances?.[key];
    // A deleted rule keeps its history readable but produces nothing new.
    const occurs = routineOccursOn(routine, iso);
    if (!occurs && !record) continue;
    const status = record?.status ?? 'todo';
    const movedTo = record?.movedTo ?? null;
    items.push(
      decorate(
        {
          key,
          kind: 'routine',
          id: record?.id ?? instanceId(routine.id, iso),
          instanceId: record?.id ?? instanceId(routine.id, iso),
          routineId: routine.id,
          title: effectiveTitle(routine, record),
          date: iso,
          time: record?.time ?? routine.time ?? null,
          durationMinutes: record?.durationMinutes ?? routine.durationMinutes ?? null,
          topicId: record?.topicId ?? routine.topicId ?? null,
          priority: record?.priority ?? routine.priority ?? 0,
          status,
          done: status === 'done',
          note: record?.note ?? '',
          description: record?.description ?? routine.description ?? '',
          planNote: routine.note ?? '',
          overridden: Boolean(record),
          movedTo,
          overdue: isOverdue(status, iso, today) || Boolean(movedTo && movedTo < (today ?? '')),
          deferredFrom: null,
          deferredCount: 0,
          routineActive: routine.active !== false && !routine.deletedAt,
          recurrence: routine.recurrence,
        },
        topics,
      ),
    );
  }

  // Plan order: P1 → P2 → P3 → unprioritised, then by time, then routines first.
  const rank = (priority) => {
    const value = Number(priority) || 0;
    return value >= 1 && value <= 3 ? value : 9;
  };
  items.sort((a, b) => {
    const ap = rank(a.priority);
    const bp = rank(b.priority);
    if (ap !== bp) return ap - bp;
    const at = a.time ?? '99:99';
    const bt = b.time ?? '99:99';
    if (at !== bt) return at < bt ? -1 : 1;
    if (a.kind !== b.kind) return a.kind === 'routine' ? -1 : 1;
    return a.title.localeCompare(b.title, 'zh');
  });

  return items;
}

/** Expanded agenda for an inclusive date range, plus per-day hand-written logs. */
export function expandRange(state, from, to, { limitDays = 92, today = null } = {}) {
  const topics = topicMap(state);
  const taskIndex = indexTasksByDate(state.tasks);
  return eachDate(from, to, limitDays).map((date) => ({
    date,
    weekday: weekdayOf(date),
    items: expandDay(state, date, topics, today, taskIndex),
    rest: isRestDay(state, date),
    daily: state.daily?.[date] ?? null,
  }));
}

/** Aggregated numbers for a date range. Canceled items leave the denominator. */
export function summarize(days, today = null) {
  let total = 0;
  let done = 0;
  let doing = 0;
  let todo = 0;
  let missed = 0;
  let canceled = 0;
  let overdue = 0;
  let withNotes = 0;
  let dailyCount = 0;
  const buckets = new Map();
  const byDay = [];

  const bucketFor = (item) => {
    const key = item.topicId ?? '__none__';
    if (!buckets.has(key)) {
      buckets.set(key, {
        topicId: item.topicId ?? null,
        name: item.topicName || '未归类',
        color: item.topicColor || '',
        total: 0,
        done: 0,
        doing: 0,
        missed: 0,
        canceled: 0,
      });
    }
    return buckets.get(key);
  };

  for (const day of days) {
    const dayStats = { date: day.date, total: 0, done: 0, missed: 0, canceled: 0, overdue: 0 };
    for (const item of day.items) {
      const bucket = bucketFor(item);
      if (item.status === 'canceled') {
        canceled += 1;
        bucket.canceled += 1;
        dayStats.canceled += 1;
      } else {
        total += 1;
        bucket.total += 1;
        dayStats.total += 1;
        if (item.status === 'done') {
          done += 1;
          bucket.done += 1;
          dayStats.done += 1;
        } else if (item.status === 'doing') {
          doing += 1;
          bucket.doing += 1;
        } else if (item.status === 'missed') {
          missed += 1;
          bucket.missed += 1;
          dayStats.missed += 1;
        } else {
          todo += 1;
          if (item.overdue) {
            overdue += 1;
            dayStats.overdue += 1;
          }
        }
      }
      if (item.note) withNotes += 1;
    }
    if (day.daily) dailyCount += 1;
    byDay.push(dayStats);
  }

  return {
    total,
    done,
    doing,
    todo,
    missed,
    canceled,
    overdue,
    withNotes,
    dailyCount,
    rate: total === 0 ? 0 : Math.round((done / total) * 100),
    byTopic: [...buckets.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'zh')),
    byDay,
  };
}

/** Pinned focus topics with this week's progress, shown on every page. */
export function focusProgress(state, iso, today = null, weekRange) {
  const topics = topicMap(state);
  const focused = (state.topics ?? []).filter((topic) => topic.focus).sort((a, b) => a.focusOrder - b.focusOrder);
  if (focused.length === 0) return [];
  const range = weekRange ?? { start: iso, end: iso };
  const days = expandRange(state, range.start, range.end, { today: today ?? iso });
  return focused.map((topic) => {
    const own = days.flatMap((day) => day.items).filter((item) => item.topicId === topic.id);
    const planned = own.filter((item) => item.status !== 'canceled');
    const done = planned.filter((item) => item.status === 'done');
    const todayItems = days.find((day) => day.date === iso)?.items.filter((item) => item.topicId === topic.id) ?? [];
    return {
      topicId: topic.id,
      name: topic.name,
      color: topic.color,
      folder: topic.folder,
      goal: topic.goal,
      status: topic.status,
      weekTotal: planned.length,
      weekDone: done.length,
      todayTotal: todayItems.length,
      todayDone: todayItems.filter((item) => item.status === 'done').length,
      rate: planned.length === 0 ? 0 : Math.round((done.length / planned.length) * 100),
      updatedAt: topic.updatedAt,
    };
  });
}

/** Topic option list with colors, for pickers. */
export function topicOptions(state) {
  return (state.topics ?? [])
    .slice()
    .sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name, 'zh'))
    .map((topic) => ({
      id: topic.id,
      name: topic.name,
      color: topic.color,
      status: topic.status,
      focus: topic.focus,
    }));
}
