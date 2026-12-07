/**
 * Host-half tests: recurrence math, durable store semantics, plan/execution
 * separation, deterministic reviews, Markdown safety, backup and route wiring.
 *
 * Run directly (`node test/host.test.mjs`): the sandbox forbids the child-process
 * pipes that `node --test` uses to spawn test files.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

import { expandDay, expandRange, focusProgress, summarize } from '../src/host/agenda.js';
import {
  instanceId,
  normalizeRecurrence,
  occurrenceKey,
  routineOccursOn,
} from '../src/host/recurrence.js';
import { collectPeriod, draftMarkdown, periodFor } from '../src/host/reports.js';
import { registerRoutes } from '../src/host/routes.js';
import { PlannerStore } from '../src/host/store.js';
import {
  appendProgress,
  createMarkdown,
  initTopicFolder,
  listMarkdown,
  readMarkdown,
  writeMarkdown,
} from '../src/host/topics.js';
import { addDays, endOfWeek, isoWeekNumber, startOfWeek, weekdayOf } from '../src/host/util.js';

const roots = [];
function tempRoot() {
  const dir = mkdtempSync(join(tmpdir(), 'planner-test-'));
  roots.push(dir);
  return dir;
}

after(() => {
  for (const dir of roots) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* best effort */
    }
  }
});

function freshStore(extra = {}) {
  return new PlannerStore({ stateDir: tempRoot(), ...extra });
}

function seed(store) {
  const topic = store.addTopic({ name: '论文 A', color: '#7C5CFF', status: 'active', priority: 1, goal: '完成实验' });
  const routine = store.addRoutine({
    title: '读文献',
    topicId: topic.id,
    recurrence: { kind: 'daily' },
    start: '2026-01-05',
    time: '09:00',
    durationMinutes: 45,
    priority: 2,
  });
  const task = store.addTask({
    title: '写实验脚本',
    date: '2026-01-05',
    topicId: topic.id,
    priority: 3,
    durationMinutes: 90,
  });
  return { topic, routine, task };
}

// ------------------------------------------------------------------- dates

test('date math crosses month, year and week boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(weekdayOf('2026-12-02'), 3);
  assert.equal(startOfWeek('2026-12-02', 1), '2026-11-30');
  assert.equal(endOfWeek('2026-12-02', 1), '2026-12-06');
  assert.equal(startOfWeek('2026-12-02', 7), '2026-11-29');
  assert.equal(isoWeekNumber('2026-12-31'), 53);
  assert.equal(isoWeekNumber('2026-01-01'), 1);
});

// -------------------------------------------------------------- recurrence

test('recurrence rules fire on the intended dates', () => {
  const monthly = {
    active: true,
    start: '2026-01-01',
    recurrence: { kind: 'monthly', dayOfMonth: 31 },
  };
  assert.equal(routineOccursOn(monthly, '2026-01-31'), true);
  assert.equal(routineOccursOn(monthly, '2026-02-28'), true);
  assert.equal(routineOccursOn(monthly, '2026-02-27'), false);
  assert.equal(routineOccursOn(monthly, '2026-04-30'), true);
  assert.equal(routineOccursOn(monthly, '2026-04-29'), false);

  const weekly = { active: true, start: '2026-01-05', recurrence: { kind: 'weekly', weekdays: [1, 3] } };
  assert.equal(routineOccursOn(weekly, '2026-01-05'), true); // Monday
  assert.equal(routineOccursOn(weekly, '2026-01-07'), true); // Wednesday
  assert.equal(routineOccursOn(weekly, '2026-01-06'), false);

  const interval = { active: true, start: '2026-01-02', recurrence: { kind: 'interval', everyDays: 3 } };
  assert.equal(routineOccursOn(interval, '2026-01-05'), true);
  assert.equal(routineOccursOn(interval, '2026-01-06'), false);

  assert.equal(routineOccursOn({ ...interval, active: false }, '2026-01-05'), false);
  assert.equal(routineOccursOn({ ...interval, deletedAt: '2026-01-03T00:00:00Z' }, '2026-01-05'), false);
  assert.equal(routineOccursOn({ ...interval, end: '2026-01-04' }, '2026-01-05'), false);
});

test('weekly recurrence requires a weekday', () => {
  assert.throws(
    () => normalizeRecurrence({ kind: 'weekly', weekdays: [] }, '2026-01-01'),
    (error) => error.code === 'WEEKDAYS_REQUIRED',
  );
});

// ------------------------------------------------------------------ store

test('the store persists every entity and reloads them', () => {
  const dir = tempRoot();
  const store = new PlannerStore({ stateDir: dir });
  const { topic, routine, task } = seed(store);
  store.setOccurrence({ routineId: routine.id, date: '2026-01-05', status: 'done', note: '读完 3 篇' });
  store.setDaily('2026-01-05', { done: '完成实验设计', progress: '梳理了方法', topicIds: [topic.id] });
  store.saveReport({ kind: 'week', start: '2026-01-05', end: '2026-01-11', text: '# 周报\n事实', source: 'draft' });

  const reopened = new PlannerStore({ stateDir: dir });
  assert.equal(reopened.state.version, 4);
  assert.equal(reopened.state.topics.length, 1);
  assert.equal(reopened.state.tasks[0].id, task.id);
  assert.equal(reopened.state.instances[occurrenceKey(routine.id, '2026-01-05')].status, 'done');
  assert.equal(reopened.state.instances[occurrenceKey(routine.id, '2026-01-05')].note, '读完 3 篇');
  assert.equal(reopened.state.daily['2026-01-05'].done, '完成实验设计');
  assert.equal(reopened.state.reports.length, 1);
  assert.deepEqual(reopened.counts(), { topics: 1, routines: 1, tasks: 1, instances: 1, daily: 1, plans: 0, restDays: 0, reports: 1 });
  // The document on disk is valid JSON.
  assert.equal(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).version, 4);
});

test('status and note are independent, per-date records stay independent', () => {
  const store = freshStore();
  const { routine, task } = seed(store);

  store.setTaskStatus(task.id, 'doing', '开始写脚本');
  assert.equal(store.state.tasks[0].status, 'doing');
  assert.equal(store.state.tasks[0].note, '开始写脚本');
  store.setTaskNote(task.id, '脚本已跑通一半');
  assert.equal(store.state.tasks[0].status, 'doing');
  store.setTaskStatus(task.id, 'done');
  assert.equal(store.state.tasks[0].note, '脚本已跑通一半');
  assert.ok(store.state.tasks[0].statusUpdatedAt);
  assert.ok(store.state.tasks[0].noteUpdatedAt);
  assert.throws(() => store.setTaskStatus(task.id, 'finished'), (error) => error.code === 'BAD_STATUS');

  store.setOccurrence({ routineId: routine.id, date: '2026-01-05', status: 'done', note: 'A 日' });
  store.setOccurrence({ routineId: routine.id, date: '2026-01-06', status: 'doing', note: 'B 日' });
  const a = store.state.instances[occurrenceKey(routine.id, '2026-01-05')];
  const b = store.state.instances[occurrenceKey(routine.id, '2026-01-06')];
  assert.equal(a.status, 'done');
  assert.equal(a.note, 'A 日');
  assert.equal(b.status, 'doing');
  assert.equal(b.note, 'B 日');
  assert.equal(a.id, instanceId(routine.id, '2026-01-05'));
  assert.notEqual(a.id, b.id);
});

// ------------------------------------------------------ recurrence scopes

test('editing one occurrence does not touch the rule or other dates', () => {
  const store = freshStore();
  const { routine } = seed(store);
  store.setOccurrence({ routineId: routine.id, date: '2026-01-06', status: 'done', note: '读到第 4 节' });

  const result = store.updateRoutine(routine.id, {
    scope: 'instance',
    date: '2026-01-06',
    title: '读文献（当天改）',
    time: '10:30',
  });
  assert.equal(result.routine.title, '读文献');
  assert.equal(result.instance.title, '读文献（当天改）');

  const day6 = expandDay(store.state, '2026-01-06', undefined, '2026-02-01');
  const day7 = expandDay(store.state, '2026-01-07', undefined, '2026-02-01');
  assert.equal(day6[0].title, '读文献（当天改）');
  assert.equal(day6[0].time, '10:30');
  assert.equal(day6[0].note, '读到第 4 节');
  assert.equal(day7[0].title, '读文献');
});

test('editing “today and future” splits the rule and keeps history', () => {
  const store = freshStore();
  const { routine } = seed(store);
  store.setOccurrence({ routineId: routine.id, date: '2026-01-06', status: 'done', note: '历史记录' });

  const result = store.updateRoutine(routine.id, {
    scope: 'future',
    date: '2026-01-08',
    title: '读论文',
    time: '11:00',
    recurrence: { kind: 'daily' },
  });
  assert.equal(store.state.routines.length, 2);
  const oldRule = store.state.routines.find((r) => r.id === routine.id);
  assert.equal(oldRule.end, '2026-01-07');
  assert.equal(result.routine.start, '2026-01-08');
  assert.equal(result.routine.title, '读论文');

  assert.equal(expandDay(store.state, '2026-01-07', undefined, '2026-02-01')[0].title, '读文献');
  const history = expandDay(store.state, '2026-01-06', undefined, '2026-02-01')[0];
  assert.equal(history.status, 'done');
  assert.equal(history.note, '历史记录');
  assert.equal(expandDay(store.state, '2026-01-08', undefined, '2026-02-01')[0].title, '读论文');
  assert.equal(expandDay(store.state, '2026-01-08', undefined, '2026-02-01')[0].time, '11:00');
});

test('editing the whole rule freezes old values into history', () => {
  const store = freshStore();
  const { routine } = seed(store);
  store.setOccurrence({ routineId: routine.id, date: '2026-01-06', status: 'missed', note: '临时有事' });
  store.updateRoutine(routine.id, { scope: 'instance', date: '2026-01-05', title: '读文献（当天改）' });
  store.updateRoutine(routine.id, { scope: 'all', title: '读论文（新）', time: '20:00' });

  const day5 = expandDay(store.state, '2026-01-05', undefined, '2026-02-01')[0];
  const day6 = expandDay(store.state, '2026-01-06', undefined, '2026-02-01')[0];
  const day9 = expandDay(store.state, '2026-01-09', undefined, '2026-02-01')[0];
  assert.equal(day5.title, '读文献（当天改）');
  assert.equal(day6.title, '读文献');
  assert.equal(day6.status, 'missed');
  assert.equal(day6.note, '临时有事');
  assert.equal(day9.title, '读论文（新）');
  assert.equal(day9.time, '20:00');
});

test('deleting a rule keeps history unless purged', () => {
  const store = freshStore();
  const { routine } = seed(store);
  store.setOccurrence({ routineId: routine.id, date: '2026-01-05', status: 'done', note: '保留' });

  store.deleteRoutine(routine.id);
  assert.equal(store.state.routines[0].deletedAt !== null, true);
  assert.equal(routineOccursOn(store.state.routines[0], '2026-01-05'), false);
  const kept = expandDay(store.state, '2026-01-05', undefined, '2026-02-01').filter((item) => item.kind === 'routine');
  assert.equal(kept.length, 1);
  assert.equal(kept[0].note, '保留');
  assert.equal(
    expandDay(store.state, '2026-01-09', undefined, '2026-02-01').filter((item) => item.kind === 'routine').length,
    0,
  );

  store.deleteRoutine(routine.id, { purge: true });
  assert.equal(store.state.routines.length, 0);
  assert.equal(
    expandDay(store.state, '2026-01-05', undefined, '2026-02-01').filter((item) => item.kind === 'routine').length,
    0,
  );
});

test('deferring a task keeps its status and records the original date', () => {
  const store = freshStore();
  const { task } = seed(store);
  store.setTaskStatus(task.id, 'doing');
  const deferred = store.deferTask(task.id, '2026-01-08');
  assert.equal(deferred.date, '2026-01-08');
  assert.equal(deferred.deferredFrom, '2026-01-05');
  assert.equal(deferred.deferredCount, 1);
  assert.equal(deferred.status, 'doing');
  assert.equal(expandDay(store.state, '2026-01-05').filter((item) => item.kind === 'task').length, 0);
  assert.equal(expandDay(store.state, '2026-01-08').filter((item) => item.kind === 'task').length, 1);

  store.deferTask(task.id, '2026-01-09');
  assert.equal(store.state.tasks[0].deferredFrom, '2026-01-05');
  assert.equal(store.state.tasks[0].deferredCount, 2);
  assert.throws(() => store.deferTask(task.id, '2026-01-09'), (error) => error.code === 'SAME_DATE');
});

// ------------------------------------------------------------------ daily

test('daily logs are manual, structured and removable', () => {
  const store = freshStore();
  const { topic } = seed(store);
  assert.equal(store.setDaily('2026-01-05', {}), null);
  assert.equal(store.state.daily['2026-01-05'], undefined);

  const created = store.setDaily('2026-01-05', {
    done: '做完 A',
    problems: 'B 卡住了',
    progress: '方法可行',
    unfinished: 'C',
    tomorrow: 'D',
    notes: '备注',
    topicIds: [topic.id, 'missing'],
  });
  assert.deepEqual(created.topicIds, [topic.id]);
  assert.equal(created.done, '做完 A');
  assert.ok(created.createdAt);

  const updated = store.setDaily('2026-01-05', { done: '做完 A 和 B' });
  assert.equal(updated.createdAt, created.createdAt);
  assert.equal(updated.problems, '');

  store.deleteDaily('2026-01-05');
  assert.equal(store.state.daily['2026-01-05'], undefined);
  assert.throws(() => store.deleteDaily('2026-01-05'), (error) => error.code === 'DAILY_NOT_FOUND');
});

test('a version-1 document migrates without inventing completions', () => {
  const dir = tempRoot();
  const file = join(dir, 'state.json');
  writeFileSync(
    file,
    JSON.stringify({
      version: 1,
      topics: [{ id: 'topic_old', name: '旧课题', status: 'paused' }],
      routines: [
        {
          id: 'routine_old',
          title: '旧计划',
          start: '2026-01-01',
          active: true,
          recurrence: { kind: 'daily' },
        },
      ],
      tasks: [{ id: 'task_old', title: '旧任务', date: '2026-01-02', done: true, note: '旧备注' }],
      occurrences: { 'routine_old@2026-01-02': { status: 'skipped', note: '跳过了' } },
      daily: { '2026-01-02': { text: '手写的日报正文' } },
      settings: { weekStartsOn: 2 },
      reports: [],
    }),
    'utf8',
  );
  const store = new PlannerStore({ stateFile: file });
  assert.equal(store.state.version, 4);
  assert.equal(store.state.topics[0].status, 'paused');
  assert.equal(store.state.tasks[0].status, 'done');
  assert.equal(store.state.instances['routine_old@2026-01-02'].status, 'canceled');
  assert.equal(store.state.daily['2026-01-02'].notes, '手写的日报正文');
  assert.equal(store.state.daily['2026-01-02'].done, '');
  assert.equal(store.state.settings.weekStartsOn, 2);
  assert.ok(readdirSync(dir).some((name) => name.startsWith('state.json.migrated-from-v1-')));
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).version, 4);
});

// ------------------------------------------------------------ period plans

test('period plans are upserted per week or month and feed the review', () => {
  const store = freshStore();
  const { topic } = seed(store);

  // An entirely empty plan is not stored at all.
  assert.equal(store.savePlan({ kind: 'week', start: '2026-01-05', end: '2026-01-11' }), null);
  assert.equal(store.state.plans.length, 0);

  const plan = store.savePlan({
    kind: 'week',
    start: '2026-01-05',
    end: '2026-01-11',
    goal: '完成重排模块第一版',
    objectives: [{ text: '跑通离线评测' }, { text: '整理消融表格', done: true }, { text: '   ' }],
    notes: '注意长尾类目',
    topicIds: [topic.id, 'missing-topic'],
  });
  assert.ok(plan);
  assert.equal(store.state.plans.length, 1);
  assert.equal(plan.objectives.length, 2, 'blank objectives are dropped');
  assert.ok(plan.objectives[0].id, 'objectives get stable ids');
  assert.deepEqual(plan.topicIds, [topic.id]);

  const updated = store.savePlan({
    kind: 'week',
    start: '2026-01-05',
    end: '2026-01-11',
    goal: '改过的目标',
    objectives: plan.objectives,
    notes: '注意长尾类目',
  });
  assert.equal(updated.id, plan.id, 'same period upserts instead of duplicating');
  assert.equal(updated.createdAt, plan.createdAt);
  assert.equal(store.state.plans.length, 1);

  assert.equal(store.planFor('week', '2026-01-05').goal, '改过的目标');
  assert.equal(store.planFor('month', '2026-01-05'), null);
  store.savePlan({ kind: 'month', start: '2026-01-01', end: '2026-01-31', goal: '本月目标' });
  assert.equal(store.listPlans('week').length, 1);
  assert.equal(store.listPlans('month').length, 1);
  assert.equal(store.listPlans().length, 2);
  assert.equal(store.counts().plans, 2);

  const week = collectPeriod(store.state, periodFor('week', '2026-01-05', 1), '2026-01-12');
  assert.ok(week.plan, 'the review sees the plan');
  assert.match(week.draft, /本周计划目标：改过的目标/);
  assert.match(week.draft, /目标清单自评完成：\*\*1\/2\*\*/);
  assert.match(week.draft, /☐ 跑通离线评测/);
  assert.match(week.draft, /✅ 整理消融表格/);
  assert.match(week.draft, /计划备注：注意长尾类目/);

  const noPlanWeek = collectPeriod(store.state, periodFor('week', '2026-03-02', 1), '2026-03-09');
  assert.equal(noPlanWeek.plan, null);
  assert.match(noPlanWeek.draft, /本周没有创建计划/);

  // Clearing every field removes the stored plan again.
  const cleared = store.savePlan({ kind: 'month', start: '2026-01-01', end: '2026-01-31', goal: '', objectives: [] });
  assert.equal(cleared, null);
  assert.equal(store.listPlans('month').length, 0);

  store.deletePlan(plan.id);
  assert.equal(store.state.plans.length, 0);
  assert.throws(() => store.deletePlan('plan_missing'), (error) => error.code === 'PLAN_NOT_FOUND');
  assert.throws(
    () => store.savePlan({ kind: 'week', start: '2026-01-11', end: '2026-01-05', goal: 'x' }),
    (error) => error.code === 'BAD_RANGE',
  );
});

test('a version-2 document without plans migrates cleanly', () => {
  const dir = tempRoot();
  const file = join(dir, 'state.json');
  writeFileSync(
    file,
    JSON.stringify({
      version: 2,
      topics: [{ id: 'topic_two', name: '已有课题', status: 'active' }],
      routines: [],
      tasks: [],
      instances: {},
      daily: {},
      reports: [],
      settings: { weekStartsOn: 1 },
    }),
    'utf8',
  );
  const store = new PlannerStore({ stateFile: file });
  assert.equal(store.state.version, 4);
  assert.deepEqual(store.state.plans, []);
  assert.equal(store.state.topics.length, 1);
  assert.ok(readdirSync(dir).some((name) => name.startsWith('state.json.migrated-from-v2-')));
});

test('a version-3 document (plans, no rest days) migrates to v4 keeping its data', () => {
  const dir = tempRoot();
  const file = join(dir, 'state.json');
  writeFileSync(
    file,
    JSON.stringify({
      version: 3,
      topics: [{ id: 'topic_three', name: '已有课题', status: 'active' }],
      routines: [],
      tasks: [{ id: 'task_three', title: '旧任务', date: '2026-03-02', status: 'todo' }],
      instances: { 'routine_x@2026-03-02': { id: 'inst_x', note: '旧备注' } },
      daily: { '2026-03-02': { done: '旧日报' } },
      plans: [{ id: 'plan_three', kind: 'week', start: '2026-03-02', end: '2026-03-08', goal: '旧目标', objectives: [] }],
      reports: [],
      settings: { weekStartsOn: 1 },
    }),
    'utf8',
  );
  const store = new PlannerStore({ stateFile: file });
  assert.equal(store.state.version, 4);
  assert.deepEqual(store.state.restDays, {});
  assert.equal(store.state.tasks[0].title, '旧任务');
  assert.equal(store.state.instances['routine_x@2026-03-02'].note, '旧备注');
  assert.equal(store.state.daily['2026-03-02'].done, '旧日报');
  assert.equal(store.state.plans[0].goal, '旧目标');
  assert.ok(readdirSync(dir).some((name) => name.startsWith('state.json.migrated-from-v3-')));
  assert.equal(store.isRestDay('2026-03-02'), false);
});

// ------------------------------------------------------------ stats/agenda

test('agenda merges tasks and rules with status, overdue and topic data', () => {
  const store = freshStore();
  const { topic, routine, task } = seed(store);
  store.setOccurrence({ routineId: routine.id, date: '2026-01-05', status: 'done' });
  store.setOccurrence({ routineId: routine.id, date: '2026-01-06', status: 'canceled' });
  store.setOccurrence({ routineId: routine.id, date: '2026-01-07', status: 'doing' });

  const items = expandDay(store.state, '2026-01-05', undefined, '2026-01-08');
  assert.equal(items.length, 2);
  assert.equal(items.find((item) => item.kind === 'task').title, '写实验脚本');
  assert.equal(items.find((item) => item.kind === 'routine').status, 'done');
  assert.equal(items.every((item) => item.topicName === '论文 A'), true);

  const days = expandRange(store.state, '2026-01-05', '2026-01-08', { today: '2026-01-08' });
  const stats = summarize(days, '2026-01-08');
  assert.equal(stats.total, 4); // 3 open occurrences + 1 task; canceled excluded
  assert.equal(stats.done, 1);
  assert.equal(stats.doing, 1);
  assert.equal(stats.canceled, 1);
  assert.equal(stats.todo, 2);
  assert.equal(stats.overdue, 1); // the 01-05 task is still open on 01-08
  assert.equal(stats.rate, 25);
  assert.equal(stats.byTopic[0].name, '论文 A');
  assert.equal(stats.byDay.length, 4);
});

test('editing one occurrence only touches the fields it sends', () => {
  const store = freshStore();
  const { routine } = seed(store);
  store.setOccurrence({
    routineId: routine.id,
    date: '2026-01-05',
    status: 'doing',
    note: '读到第三章',
    description: '第三章的对照实验',
  });

  const result = store.updateRoutine(routine.id, {
    scope: 'instance',
    date: '2026-01-05',
    time: '20:00',
    note: '读到第三章',
  });
  assert.equal(result.instance.note, '读到第三章');
  assert.equal(result.instance.description, '第三章的对照实验', 'description is preserved');
  assert.equal(result.instance.time, '20:00');

  // A partial patch keeps the stored note and description too.
  store.updateRoutine(routine.id, { scope: 'instance', date: '2026-01-05', title: '读文献（重读）' });
  const occurrence = expandDay(store.state, '2026-01-05', undefined, '2026-01-08').find(
    (item) => item.kind === 'routine',
  );
  assert.equal(occurrence.title, '读文献（重读）');
  assert.equal(occurrence.note, '读到第三章');
  assert.equal(occurrence.description, '第三章的对照实验');
});

test('a rest day suppresses recurring occurrences but keeps one-off tasks', () => {
  const store = freshStore();
  seed(store);
  store.setRestDay('2026-01-05', true);
  assert.equal(store.isRestDay('2026-01-05'), true);

  const day = expandRange(store.state, '2026-01-05', '2026-01-05', { today: '2026-01-05' })[0];
  assert.equal(day.rest, true);
  assert.deepEqual(day.items.map((item) => item.kind), ['task'], 'no routine occurrence on a rest day');
  assert.ok(day.items.some((item) => item.title === '写实验脚本'));

  // Neighbouring days keep producing their occurrences.
  const next = expandRange(store.state, '2026-01-06', '2026-01-06', { today: '2026-01-06' })[0];
  assert.equal(next.rest, false);
  assert.ok(next.items.some((item) => item.kind === 'routine'));

  // Clearing the rest day restores the occurrence.
  store.setRestDay('2026-01-05', false);
  const restored = expandRange(store.state, '2026-01-05', '2026-01-05', { today: '2026-01-05' })[0];
  assert.ok(restored.items.some((item) => item.kind === 'routine'));
  assert.equal(store.counts().restDays, 0);

  // The review names the rest days so a low completion rate is not misread.
  store.setRestDay('2026-01-06', true);
  const data = collectPeriod(store.state, periodFor('week', '2026-01-05', 1), '2026-01-12');
  assert.deepEqual(data.restDays, ['2026-01-06']);
  assert.match(data.draft, /休息日：2026-01-06/);
});

test('a day is ordered P1 → P2 → P3, then by time, unprioritised last', () => {
  const store = freshStore();
  store.addTask({ title: 'P3 上午', date: '2026-02-02', time: '09:00', priority: 3 });
  store.addTask({ title: 'P1 下午', date: '2026-02-02', time: '16:00', priority: 1 });
  store.addTask({ title: '无优先级 最早', date: '2026-02-02', time: '07:30', priority: 0 });
  store.addTask({ title: 'P2 中午', date: '2026-02-02', time: '12:00', priority: 2 });
  store.addTask({ title: '无优先级 次早', date: '2026-02-02', time: '08:00' });

  const items = expandDay(store.state, '2026-02-02', undefined, '2026-02-02');
  assert.deepEqual(
    items.map((item) => item.title),
    ['P1 下午', 'P2 中午', 'P3 上午', '无优先级 最早', '无优先级 次早'],
  );

  // The same order feeds every view that renders a day (calendar, reports).
  const days = expandRange(store.state, '2026-02-02', '2026-02-02', { today: '2026-02-02' });
  assert.deepEqual(days[0].items.map((item) => item.priority), [1, 2, 3, 0, 0]);
});

test('focus topics keep their order and weekly progress', () => {
  const store = freshStore();
  const first = store.addTopic({ name: '课题一', focus: true });
  const second = store.addTopic({ name: '课题二' });
  assert.equal(store.state.topics.find((t) => t.id === first.id).focus, false);
  store.setTopicFocus(first.id, true);
  store.setTopicFocus(second.id, true);
  const focus = focusProgress(store.state, '2026-01-05', '2026-01-05', { start: '2026-01-05', end: '2026-01-11' });
  assert.deepEqual(focus.map((entry) => entry.name), ['课题一', '课题二']);
  store.setTopicFocus(first.id, false);
  assert.equal(store.state.topics.find((t) => t.id === second.id).focusOrder, 1);
});

// ---------------------------------------------------------------- reports

test('periods cover weeks and months across year boundaries', () => {
  const week = periodFor('week', '2026-01-01', 1);
  assert.equal(week.start, '2025-12-29');
  assert.equal(week.end, '2026-01-04');
  assert.match(week.title, /2026 年第 1 周/);
  const month = periodFor('month', '2026-02-15', 1);
  assert.equal(month.start, '2026-02-01');
  assert.equal(month.end, '2026-02-28');
  assert.equal(month.title, '2026 年 2 月');
});

test('the deterministic review reports facts and names missing records', () => {
  const store = freshStore();
  const { routine, task } = seed(store);
  store.setOccurrence({ routineId: routine.id, date: '2026-01-05', status: 'done', note: '读完第 2 章' });
  store.setOccurrence({ routineId: routine.id, date: '2026-01-06', status: 'missed', note: '开会占用' });
  store.setDaily('2026-01-05', { done: '完成实验设计', problems: '样本不足' });
  store.setTaskStatus(task.id, 'missed', '时间不够');

  const period = periodFor('week', '2026-01-05', 1);
  const data = collectPeriod(store.state, period, '2026-01-12');
  assert.equal(data.stats.total, 8); // 7 daily occurrences + 1 task
  assert.equal(data.stats.done, 1);
  assert.equal(data.stats.missed, 2);
  assert.equal(data.stats.dailyCount, 1);
  assert.deepEqual(data.missing, []);
  assert.match(data.draft, /## 七、数据来源与缺失记录/);
  assert.match(data.draft, /读完第 2 章/);
  assert.match(data.draft, /完成实验设计/);
  assert.match(data.draft, /样本不足/);
  // Past days that were never closed are reported as overdue, not completed.
  assert.match(data.draft, /⚠️ 逾期未完成 · 01-07/);
  assert.match(data.draft, /未开始 \*\*5\*\* 项/);
  assert.match(data.draft, /✅ 已完成/);
  assert.match(data.draft, /（其中逾期未完成/);
  assert.match(data.draft, /每天都有任务或日报记录/);
  // Planned-but-not-done work is never written as an achievement.
  assert.doesNotMatch(data.draft, /读文献.*已完成工作/);
});

test('an empty period is reported as missing records, not filled in', () => {
  const store = freshStore();
  const period = periodFor('week', '2026-05-04', 1);
  const data = collectPeriod(store.state, period, '2026-05-11');
  assert.equal(data.stats.total, 0);
  assert.equal(data.missing.length, 7);
  assert.match(data.draft, /没有任何任务或日报记录/);
  assert.match(data.draft, /以下 7 天没有任务，也没有日报/);
  assert.match(data.draft, /没有已完成且带备注的任务记录/);
});

test('a review with no completed work says so instead of inventing results', () => {
  const store = freshStore();
  seed(store);
  const period = periodFor('week', '2026-01-05', 1);
  const data = collectPeriod(store.state, period, '2026-01-12');
  assert.equal(data.stats.done, 0);
  assert.match(data.draft, /没有已完成且带备注的任务记录/);
  assert.match(data.draft, /没有记录问题或未完成原因/);
});

// ----------------------------------------------------------------- routes

function fakeContext() {
  const routes = new Map();
  // Mirrors the host registry: exact fetch routes are keyed by path alone, so a
  // second registration for the same path throws in the real application.
  const seenPaths = new Set();
  const ctx = {
    routes,
    seenPaths,
    connection: {
      fetch: {
        register(definition) {
          if (seenPaths.has(definition.path)) {
            throw new Error(`connection: exact Fetch route ${JSON.stringify(definition.path)} is already registered`);
          }
          seenPaths.add(definition.path);
          for (const method of definition.methods) routes.set(`${definition.path} ${method}`, definition);
          return () => {
            for (const method of definition.methods) routes.delete(`${definition.path} ${method}`);
          };
        },
      },
    },
  };
  return ctx;
}

async function callRoute(ctx, path, { method = 'GET', body } = {}) {
  const [routePath] = path.split('?');
  const definition = ctx.routes.get(`/api/planner${routePath} ${method}`);
  assert.ok(definition, `route ${method} ${routePath} is registered`);
  assert.ok(definition.methods.includes(method), `${path} accepts ${method}`);
  const request = new Request(`http://localhost/api/planner${path}`, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const response = await definition.fetch(request);
  return { status: response.status, payload: await response.json() };
}

test('HTTP routes expose the plan and validate input', async () => {
  const store = freshStore();
  const ctx = fakeContext();
  registerRoutes(ctx, { store, writer: { complete: async () => ({ text: '# 模型草稿', model: 'stub/model' }) } });

  const boot = await callRoute(ctx, '/bootstrap');
  assert.equal(boot.status, 200);
  assert.equal(boot.payload.state.version, 4);
  assert.deepEqual(boot.payload.focus, []);

  const created = await callRoute(ctx, '/task', {
    method: 'POST',
    body: { title: '写摘要', date: '2026-01-05', priority: 3, topicId: null },
  });
  assert.equal(created.status, 200);
  assert.equal(created.payload.state.tasks.length, 1);

  const bad = await callRoute(ctx, '/task/status', {
    method: 'POST',
    body: { id: created.payload.task.id, status: 'finished' },
  });
  assert.equal(bad.status, 400);
  assert.equal(bad.payload.code, 'BAD_STATUS');

  const period = await callRoute(ctx, '/period?from=2026-01-01&to=2026-01-31');
  assert.equal(period.status, 200);
  assert.equal(period.payload.days.length, 31);
  assert.equal(period.payload.stats.total, 1);

  const tooWide = await callRoute(ctx, '/period?from=2026-01-01&to=2026-12-31');
  assert.equal(tooWide.status, 400);
  assert.equal(tooWide.payload.code, 'RANGE_TOO_LARGE');

  const draft = await callRoute(ctx, '/report/generate', {
    method: 'POST',
    body: { kind: 'week', anchor: '2026-01-05', mode: 'draft' },
  });
  assert.equal(draft.status, 200);
  assert.equal(draft.payload.source, 'draft');
  assert.match(draft.payload.text, /数据来源与缺失记录/);
  assert.ok(draft.payload.snapshot);

  const modeled = await callRoute(ctx, '/report/generate', {
    method: 'POST',
    body: { kind: 'week', anchor: '2026-01-05', mode: 'model' },
  });
  assert.equal(modeled.status, 200);
  assert.equal(modeled.payload.source, 'model');
  assert.equal(modeled.payload.text, '# 模型草稿');

  const saved = await callRoute(ctx, '/report/save', {
    method: 'POST',
    body: {
      kind: 'week',
      start: '2026-01-05',
      end: '2026-01-11',
      title: '第 2 周',
      text: modeled.payload.text,
      source: 'model',
      model: 'stub/model',
      snapshot: modeled.payload.snapshot,
    },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.payload.state.reports.length, 1);
  assert.ok(saved.payload.state.reports[0].snapshot.stats);

  const backup = await callRoute(ctx, '/backup');
  assert.equal(backup.payload.plugin, 'planner');
  const restored = await callRoute(ctx, '/restore', { method: 'POST', body: backup.payload });
  assert.equal(restored.status, 200);
  assert.equal(restored.payload.restored.tasks, 1);
  const empty = await callRoute(ctx, '/restore', { method: 'POST', body: {} });
  assert.equal(empty.status, 400);
  assert.equal(empty.payload.code, 'BAD_BACKUP');
});

test('every registered route answers without a server error', async () => {
  const folder = tempRoot();
  const store = new PlannerStore({ stateDir: tempRoot() });
  const topic = store.addTopic({ name: '课题', folder });
  const routine = store.addRoutine({ title: '每日', recurrence: { kind: 'daily' }, start: '2026-01-01' });
  const task = store.addTask({ title: '任务', date: '2026-01-05' });
  store.setDaily('2026-01-05', { done: 'x' });
  store.saveReport({ kind: 'week', start: '2026-01-05', end: '2026-01-11', text: '# r' });
  writeFileSync(join(folder, 'README.md'), '# 初始\n', 'utf8');

  const ctx = fakeContext();
  registerRoutes(ctx, { store, writer: { complete: async () => ({ text: '# 模型', model: 'stub' }) } });

  const calls = [
    ['GET', '/health'],
    ['GET', '/bootstrap'],
    ['GET', '/period?from=2026-01-01&to=2026-01-31'],
    ['GET', '/stats?from=2026-01-01&to=2026-01-31'],
    ['GET', '/day?date=2026-01-05'],
    ['GET', `/topic/files?topic=${topic.id}`],
    ['GET', `/topic/file?topic=${topic.id}&path=README.md`],
    ['GET', '/dirs'],
    ['GET', '/report/preview?kind=week&anchor=2026-01-05'],
    ['GET', '/report/list'],
    ['GET', '/backup'],
    ['POST', '/task', { title: '新任务', date: '2026-01-06' }],
    ['POST', '/task/update', { id: task.id, title: '改名' }],
    ['POST', '/task/status', { id: task.id, status: 'doing' }],
    ['POST', '/task/note', { id: task.id, note: '备注' }],
    ['POST', '/task/defer', { id: task.id, date: '2026-01-07' }],
    ['POST', '/routine', { title: '每周', start: '2026-01-01', recurrence: { kind: 'weekly', weekdays: [1] } }],
    ['POST', '/routine/update', { id: routine.id, scope: 'instance', date: '2026-01-05', title: '当天' }],
    ['POST', '/instance', { routineId: routine.id, date: '2026-01-06', status: 'doing', note: '进行中' }],
    ['POST', '/routine/toggle', { id: routine.id, active: false }],
    ['POST', '/daily', { date: '2026-01-06', done: '写了日报' }],
    ['POST', '/topic', { name: '第二课题' }],
    ['POST', '/topic/update', { id: topic.id, goal: '目标' }],
    ['POST', '/topic/focus', { id: topic.id, focus: true }],
    ['POST', '/topic/suggest-folder', { name: '新课题' }],
    ['POST', '/topic/file/create', { topic: topic.id, path: 'notes/new.md' }],
    ['POST', '/topic/file', { topic: topic.id, path: 'README.md', text: '# 改' }],
    ['POST', '/topic/append', { topic: topic.id, date: '2026-01-05', text: '进展' }],
    ['POST', '/report/generate', { kind: 'week', anchor: '2026-01-05', mode: 'draft' }],
    ['POST', '/report/generate', { kind: 'week', anchor: '2026-01-05', mode: 'model' }],
    ['GET', '/plan?kind=week&anchor=2026-01-05'],
    ['POST', '/plan/save', { kind: 'week', anchor: '2026-01-05', goal: '本周目标' }],
    ['GET', '/plan/list?kind=week'],
    ['POST', '/settings', { weekStartsOn: 2 }],
  ];

  for (const [method, path, body] of calls) {
    const result = await callRoute(ctx, path, { method, body });
    assert.ok(result.status < 500, `${method} ${path} → ${result.status} ${JSON.stringify(result.payload).slice(0, 120)}`);
  }

  // Mutating routes actually changed the plan.
  assert.equal(store.state.settings.weekStartsOn, 2);
  assert.equal(store.state.daily['2026-01-06'].done, '写了日报');
  assert.ok(store.state.instances[`${routine.id}@2026-01-06`]);
  assert.equal(store.state.routines.find((entry) => entry.id === routine.id).active, false);
  assert.equal(store.state.topics.find((entry) => entry.id === topic.id).focus, true);
  assert.equal(store.state.plans.length, 1);

  // Destructive routes last, so the assertions above still see their data.
  assert.ok((await callRoute(ctx, '/daily/delete', { method: 'POST', body: { date: '2026-01-06' } })).status < 500);
  assert.ok((await callRoute(ctx, '/report/delete', { method: 'POST', body: { id: store.state.reports[0].id } })).status < 500);
  assert.ok((await callRoute(ctx, '/task/delete', { method: 'POST', body: { id: task.id } })).status < 500);
  assert.ok((await callRoute(ctx, '/routine/delete', { method: 'POST', body: { id: routine.id } })).status < 500);
  assert.ok((await callRoute(ctx, '/topic/delete', { method: 'POST', body: { id: topic.id } })).status < 500);
});

test('a multi-year plan stays fast to expand, save and reload', () => {
  const dir = tempRoot();
  const store = new PlannerStore({ stateDir: dir });
  const topic = store.addTopic({ name: '长期课题', status: 'active' });

  // Seed a long-running plan directly (one write) to measure the read paths.
  for (let index = 0; index < 3000; index += 1) {
    const date = addDays('2024-01-01', index % 900);
    store.state.tasks.push({
      id: `task_${index}`,
      title: `任务 ${index}`,
      date,
      time: index % 4 === 0 ? '09:00' : null,
      durationMinutes: index % 3 === 0 ? 60 : null,
      topicId: topic.id,
      priority: index % 4,
      description: '',
      status: ['todo', 'doing', 'done', 'missed', 'canceled'][index % 5],
      note: index % 7 === 0 ? '备注' : '',
      noteUpdatedAt: null,
      statusUpdatedAt: null,
      deferredFrom: null,
      deferredCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }
  for (let index = 0; index < 60; index += 1) {
    store.state.routines.push({
      id: `routine_${index}`,
      title: `常规 ${index}`,
      topicId: topic.id,
      description: '',
      note: '',
      time: '08:00',
      durationMinutes: 30,
      priority: 2,
      start: '2024-01-01',
      end: null,
      active: true,
      deletedAt: null,
      recurrence: { kind: index % 2 === 0 ? 'daily' : 'weekly', weekdays: [1, 3, 5], dayOfMonth: 1, everyDays: 2 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    for (let day = 0; day < 40; day += 1) {
      const date = addDays('2026-01-01', day);
      store.state.instances[`routine_${index}@${date}`] = {
        id: `inst_${index}_${day}`,
        routineId: `routine_${index}`,
        date,
        status: 'done',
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
        updatedAt: new Date().toISOString(),
      };
    }
  }

  const saveStart = Date.now();
  store.save();
  const saveMs = Date.now() - saveStart;

  const expandStart = Date.now();
  const days = expandRange(store.state, '2026-01-01', '2026-03-01', { today: '2026-03-01' });
  const expandMs = Date.now() - expandStart;
  const stats = summarize(days, '2026-03-01');

  const reloadStart = Date.now();
  const reloaded = new PlannerStore({ stateDir: dir });
  const reloadMs = Date.now() - reloadStart;

  const snapshotBytes = JSON.stringify(reloaded.snapshot()).length;
  assert.equal(days.length, 60);
  assert.ok(stats.total > 0);
  // Generous bounds: they catch accidental quadratic work, not CI jitter.
  assert.ok(expandMs < 1500, `60-day expansion took ${expandMs}ms`);
  assert.ok(saveMs < 4000, `saving ${store.state.tasks.length} tasks took ${saveMs}ms`);
  assert.ok(reloadMs < 6000, `reloading took ${reloadMs}ms`);
  assert.equal(reloaded.state.tasks.length, 3000);
  assert.equal(reloaded.state.routines.length, 60);
  assert.ok(snapshotBytes < 8_000_000, `snapshot is ${(snapshotBytes / 1024 / 1024).toFixed(2)} MiB`);
  console.log(
    `  (perf: expand ${expandMs}ms, save ${saveMs}ms, reload ${reloadMs}ms, snapshot ${(snapshotBytes / 1024 / 1024).toFixed(2)} MiB)`,
  );
});

test('the host plugin mounts its API routes and health endpoint', async () => {
  const stateDir = tempRoot();
  // Keep the plugin's activation log inside this test's temp home.
  process.env.DSH_HOME = stateDir;
  const module = await import('../index.js');
  assert.equal(module.name, 'planner');
  assert.deepEqual(module.inject, ['connection']);

  const apiRoutes = [];
  const webRoutes = [];
  const registeredPaths = new Set();
  const webCtx = {
    effect: (fn) => {
      fn();
      return () => {};
    },
    webServer: {
      register(definition) {
        webRoutes.push(definition);
        return () => {};
      },
    },
  };
  const ctx = {
    connection: {
      fetch: {
        register(definition) {
          if (registeredPaths.has(definition.path)) {
            throw new Error(`connection: exact Fetch route ${JSON.stringify(definition.path)} is already registered`);
          }
          registeredPaths.add(definition.path);
          apiRoutes.push(definition);
          return () => {};
        },
      },
    },
    effect: (fn) => {
      fn();
      return () => {};
    },
    inject: (services, callback) => {
      if (services.includes('webServer')) callback(webCtx);
    },
    get: () => undefined,
  };

  module.apply(ctx, { stateDir });

  for (const path of ['/api/planner/bootstrap', '/api/planner/period', '/api/planner/task', '/api/planner/instance', '/api/planner/daily', '/api/planner/topic/file', '/api/planner/report/generate', '/api/planner/settings', '/api/planner/backup']) {
    assert.ok(apiRoutes.some((definition) => definition.path === path), `${path} registered`);
  }
  const health = webRoutes.find((definition) => definition.path === '/planner/health');
  assert.ok(health, 'health route registered');

  let body = '';
  await health.handler({}, {
    writeHead() {
      return this;
    },
    end(value) {
      body = String(value ?? '');
    },
  });
  const payload = JSON.parse(body);
  assert.equal(payload.ok, true);
  assert.equal(payload.plugin, 'planner');
  assert.equal(payload.counts.tasks, 0);
  assert.match(payload.stateFile, /state\.json$/);
});

test('one path can serve GET and POST without shadowing the other', async () => {
  const folder = tempRoot();
  const store = new PlannerStore({ stateDir: tempRoot() });
  const topic = store.addTopic({ name: '课题', folder });
  writeFileSync(join(folder, 'README.md'), '# 初始\n', 'utf8');
  const ctx = fakeContext();
  registerRoutes(ctx, { store, writer: { complete: async () => ({ text: 'x', model: 'm' }) } });

  const read = await callRoute(ctx, `/topic/file?topic=${topic.id}&path=README.md`);
  assert.equal(read.status, 200);
  assert.match(read.payload.text, /初始/);

  const written = await callRoute(ctx, '/topic/file', {
    method: 'POST',
    body: { topic: topic.id, path: 'README.md', text: '# 更新\n', expectedMtime: read.payload.mtimeMs },
  });
  assert.equal(written.status, 200);
  assert.equal(readFileSync(join(folder, 'README.md'), 'utf8'), '# 更新\n');

  const conflict = await callRoute(ctx, '/topic/file', {
    method: 'POST',
    body: { topic: topic.id, path: 'README.md', text: '# 覆盖\n', expectedMtime: read.payload.mtimeMs },
  });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.payload.code, 'FILE_CHANGED');
  assert.equal(readFileSync(join(folder, 'README.md'), 'utf8'), '# 更新\n');

  const files = await callRoute(ctx, `/topic/files?topic=${topic.id}`);
  assert.equal(files.payload.files.length, 1);
  assert.equal(files.payload.files[0].path, 'README.md');
});

// ------------------------------------------------------- markdown / topics

function markdownFixture() {
  const dir = tempRoot();
  const store = new PlannerStore({ stateDir: tempRoot() });
  const topic = store.addTopic({ name: '课题', folder: dir });
  return { dir, store, topic };
}

test('topic Markdown files can be listed, created, read and written safely', () => {
  const { dir, store, topic } = markdownFixture();
  const created = createMarkdown(dir, 'README.md', {
    template: (item) => `# ${item.name}\n\n目标\n`,
    topic,
  });
  assert.equal(created.path, 'README.md');
  assert.match(created.text, /^# 课题/);
  assert.equal(store.state.topics.length, 1);

  const read = readMarkdown(dir, 'README.md');
  assert.match(read.text, /目标/);
  assert.ok(read.mtimeMs > 0);

  const written = writeMarkdown(dir, 'notes/ideas.md', '# 想法\n', { expectedMtime: undefined });
  assert.equal(written.path, 'notes/ideas.md');
  assert.equal(listMarkdown(dir).length, 2);

  // A concurrent external edit is a conflict, not a silent overwrite.
  writeFileSync(join(dir, 'README.md'), '# 外部修改\n', 'utf8');
  assert.throws(
    () => writeMarkdown(dir, 'README.md', '# 我的修改\n', { expectedMtime: read.mtimeMs - 5000 }),
    (error) => error.code === 'FILE_CHANGED',
  );

  assert.throws(() => writeMarkdown(dir, '../escape.md', 'x'), (error) => error.code === 'OUTSIDE_FOLDER');
  assert.throws(() => readMarkdown(dir, 'C:/Windows/win.md'), (error) => error.code === 'ABSOLUTE_FILE_PATH');
  assert.throws(() => readMarkdown(dir, 'script.js'), (error) => error.code === 'UNSUPPORTED_FILE');
  assert.throws(() => readMarkdown(dir, 'missing.md'), (error) => error.code === 'FILE_NOT_FOUND');
  assert.throws(() => createMarkdown(dir, 'README.md', { template: 'x' }), (error) => error.code === 'FILE_EXISTS');
});

test('the suggested topic structure and progress append work', () => {
  const { dir, topic } = markdownFixture();
  const initialized = initTopicFolder(topic);
  assert.deepEqual(initialized.created, ['README.md', 'progress.md', 'research-notes.md', 'experiments.md']);
  assert.ok(existsSync(join(dir, 'weekly-records')));
  assert.match(readFileSync(join(dir, 'README.md'), 'utf8'), /# 课题/);
  const again = initTopicFolder(topic);
  assert.equal(again.created.length, 0);
  assert.equal(again.skipped.length, 4);

  const appended = appendProgress(dir, { text: '完成了第一组实验', date: '2026-01-05' });
  assert.match(appended.text, /## 2026-01-05 周一/);
  const appendedTwice = appendProgress(dir, { text: '补齐对照', date: '2026-01-05' });
  assert.equal((appendedTwice.text.match(/## 2026-01-05/g) ?? []).length, 1);
});

// ------------------------------------------------------------- settings

test('storage relocation keeps the previous file and settings validate', () => {
  const store = freshStore();
  seed(store);
  const previous = store.file;
  const target = join(tempRoot(), 'moved-state');
  store.setSettings({ stateDir: target });
  assert.equal(store.file, join(target, 'state.json'));
  assert.ok(existsSync(store.file));
  assert.equal(JSON.parse(readFileSync(store.file, 'utf8')).tasks.length, 1);
  assert.ok(readdirSync(join(previous, '..')).some((name) => name.includes('.moved-')));
  assert.ok(existsSync(previous));
  assert.throws(() => store.setSettings({ defaultView: 'year' }), (error) => error.code === 'BAD_VIEW');
  assert.throws(() => store.setSettings({ dateFormat: 'unix' }), (error) => error.code === 'BAD_FORMAT');
});

test('an invalid storage path leaves the settings untouched', () => {
  const store = freshStore();
  const before = store.file;
  assert.throws(() => store.setSettings({ stateDir: 'relative/path' }), (error) => error.code === 'PATH_NOT_ABSOLUTE');
  assert.equal(store.state.settings.stateDir, '');
  assert.equal(store.file, before);
});

test('archived topics cannot become focus topics, reports validate their range', () => {
  const store = freshStore();
  const archived = store.addTopic({ name: '归档课题', status: 'archived' });
  assert.throws(() => store.setTopicFocus(archived.id, true), (error) => error.code === 'TOPIC_NOT_FOCUSABLE');
  assert.throws(
    () => store.saveReport({ kind: 'week', start: '2026-01-10', end: '2026-01-05', text: '# x' }),
    (error) => error.code === 'BAD_RANGE',
  );
  assert.throws(
    () => store.saveReport({ kind: 'week', start: '2026-01-05', end: '2026-01-11', text: '   ' }),
    (error) => error.code === 'EMPTY_REPORT',
  );
  const report = store.saveReport({
    kind: 'week',
    start: '2026-01-05',
    end: '2026-01-11',
    text: '# 周报',
    snapshot: { stats: { total: 3, done: 2, rate: 67 }, dailyDates: ['2026-01-06', 'not-a-date'], counts: { daily: 1 } },
  });
  assert.equal(report.snapshot.stats.total, 3);
  assert.deepEqual(report.snapshot.dailyDates, ['2026-01-06']);
  assert.equal(report.snapshot.counts.daily, 1);
});
