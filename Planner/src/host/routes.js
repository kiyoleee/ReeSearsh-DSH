/** Exact `/api/planner/*` routes used by the browser half. */
import { expandDay, expandRange, focusProgress, summarize, topicOptions } from './agenda.js';
import { buildPrompt, collectPeriod, periodFor } from './reports.js';
import {
  appendProgress,
  createMarkdown,
  initTopicFolder,
  listDirectories,
  listMarkdown,
  readMarkdown,
  revealFolder,
  suggestFolderName,
  writeMarkdown,
} from './topics.js';
import { HttpError, errorResponse, jsonResponse, readJson, requireISODate, todayISO } from './util.js';

const PREFIX = '/api/planner';
const MAX_RANGE_DAYS = 92;

function queryOf(request) {
  return new URL(request.url).searchParams;
}

function text(params, name) {
  const value = params.get(name);
  if (typeof value !== 'string' || value.trim() === '') throw new HttpError(`${name} 不能为空`, 400, 'MISSING_PARAM');
  return value.trim();
}

function topicOf(store, id) {
  const topic = store.state.topics.find((t) => t.id === id);
  if (!topic) throw new HttpError('课题不存在', 404, 'TOPIC_NOT_FOUND');
  return topic;
}

function folderOf(topic) {
  if (!topic.folder) throw new HttpError('这个课题还没有选择文件夹', 400, 'FOLDER_REQUIRED');
  return topic.folder;
}

/** Small evidence snapshot stored next to a saved review. */
function snapshotOf(store, kind, anchor) {
  const period = periodFor(kind, anchor, store.state.settings.weekStartsOn);
  const data = collectPeriod(store.state, period, todayISO());
  return {
    kind: period.kind,
    start: period.start,
    end: period.end,
    stats: data.stats,
    counts: {
      daily: data.stats.dailyCount,
      topics: store.state.topics.length,
      routines: store.state.routines.filter((r) => !r.deletedAt).length,
    },
    dailyDates: data.days.filter((day) => day.daily).map((day) => day.date),
    generatedAt: new Date().toISOString(),
  };
}

function registerJson(ctx, path, methods, handler) {
  return ctx.connection.fetch.register({
    path: `${PREFIX}${path}`,
    methods,
    requestBody: 'buffered',
    fetch: async (request) => {
      try {
        return await handler(request);
      } catch (error) {
        if (error?.name === 'AbortError') return new Response(null, { status: 499 });
        return errorResponse(error);
      }
    },
  });
}

export function registerRoutes(ctx, { store, writer }) {
  const disposers = [];
  const route = (path, methods, handler) => disposers.push(registerJson(ctx, path, methods, handler));

  const today = () => todayISO();

  /** Every mutation answers with the whole state: the plan is small and the client stays in sync. */
  const withState = (extra = {}) =>
    jsonResponse({
      ...extra,
      state: store.snapshot(),
      today: today(),
      focus: focusProgress(store.state, today(), today()),
    });

  // ----------------------------------------------------------------- state
  route('/health', ['GET'], async () =>
    jsonResponse({ ok: true, plugin: 'planner', stateFile: store.file, counts: store.counts() }),
  );

  route('/bootstrap', ['GET'], async () =>
    withState({
      serverTime: new Date().toISOString(),
      stateFile: store.file,
      focus: focusProgress(store.state, today(), today()),
    }),
  );

  route('/period', ['GET'], async (request) => {
    const params = queryOf(request);
    const from = requireISODate(text(params, 'from'), 'from');
    const to = requireISODate(text(params, 'to'), 'to');
    const dayCount = Math.max(1, Math.round((Date.parse(`${to}T00:00:00`) - Date.parse(`${from}T00:00:00`)) / 86_400_000) + 1);
    if (dayCount > MAX_RANGE_DAYS) throw new HttpError(`一次最多查询 ${MAX_RANGE_DAYS} 天`, 400, 'RANGE_TOO_LARGE');
    const days = expandRange(store.state, from, to, { limitDays: MAX_RANGE_DAYS, today: today() });
    return jsonResponse({
      from,
      to,
      today: today(),
      days,
      stats: summarize(days, today()),
      topics: topicOptions(store.state),
    });
  });

  route('/stats', ['GET'], async (request) => {
    const params = queryOf(request);
    const from = requireISODate(text(params, 'from'), 'from');
    const to = requireISODate(text(params, 'to'), 'to');
    const days = expandRange(store.state, from, to, { limitDays: MAX_RANGE_DAYS, today: today() });
    return jsonResponse({ from, to, stats: summarize(days, today()), topics: topicOptions(store.state) });
  });

  route('/day', ['GET'], async (request) => {
    const params = queryOf(request);
    const date = requireISODate(text(params, 'date'), 'date');
    return jsonResponse({
      date,
      items: expandDay(store.state, date, undefined, today()),
      daily: store.state.daily[date] ?? null,
      topics: topicOptions(store.state),
    });
  });

  // ----------------------------------------------------------------- tasks
  route('/task', ['POST'], async (request) => {
    const body = await readJson(request);
    return withState({ task: store.addTask(body) });
  });
  route('/task/update', ['POST'], async (request) => {
    const body = await readJson(request);
    return withState({ task: store.updateTask(String(body.id ?? ''), body) });
  });
  route('/task/status', ['POST'], async (request) => {
    const body = await readJson(request);
    return withState({
      task: store.setTaskStatus(String(body.id ?? ''), String(body.status ?? ''), body.note),
    });
  });
  route('/task/note', ['POST'], async (request) => {
    const body = await readJson(request);
    return withState({ task: store.setTaskNote(String(body.id ?? ''), body.note) });
  });
  route('/task/defer', ['POST'], async (request) => {
    const body = await readJson(request);
    return withState({ task: store.deferTask(String(body.id ?? ''), body.date) });
  });
  route('/task/delete', ['POST'], async (request) => {
    const body = await readJson(request);
    store.deleteTask(String(body.id ?? ''));
    return withState();
  });

  // -------------------------------------------------------------- routines
  route('/routine', ['POST'], async (request) => {
    const body = await readJson(request);
    return withState({ routine: store.addRoutine(body) });
  });
  route('/routine/update', ['POST'], async (request) => {
    const body = await readJson(request);
    const result = store.updateRoutine(String(body.id ?? ''), body);
    return withState({ routine: result.routine, instance: result.instance ?? null, previous: result.previous ?? null });
  });
  route('/routine/toggle', ['POST'], async (request) => {
    const body = await readJson(request);
    return withState({ routine: store.toggleRoutine(String(body.id ?? ''), body.active !== false) });
  });
  route('/routine/delete', ['POST'], async (request) => {
    const body = await readJson(request);
    store.deleteRoutine(String(body.id ?? ''), { purge: body.purge === true });
    return withState();
  });

  // ----------------------------------------------------------- occurrences
  route('/instance', ['POST'], async (request) => {
    const body = await readJson(request);
    const instance = store.setOccurrence({
      routineId: String(body.routineId ?? ''),
      date: body.date,
      status: body.status,
      note: body.note,
      title: body.title,
      time: body.time,
      durationMinutes: body.durationMinutes,
      priority: body.priority,
      topicId: body.topicId,
      description: body.description,
      movedTo: body.movedTo,
    });
    return withState({ instance });
  });

  // ------------------------------------------------------------- daily log
  route('/daily', ['POST'], async (request) => {
    const body = await readJson(request);
    const daily = store.setDaily(body.date, body);
    return withState({ daily });
  });
  route('/daily/delete', ['POST'], async (request) => {
    const body = await readJson(request);
    store.deleteDaily(body.date);
    return withState();
  });

  // ------------------------------------------------------------- rest days
  route('/day/rest', ['POST'], async (request) => {
    const body = await readJson(request);
    const date = requireISODate(body.date, 'date');
    const restDay = store.setRestDay(date, body.rest !== false, body.note);
    return withState({ date, rest: Boolean(restDay), restDay });
  });

  // ---------------------------------------------------------------- topics
  route('/topic', ['POST'], async (request) => {
    const body = await readJson(request);
    return withState({ topic: store.addTopic(body) });
  });
  route('/topic/update', ['POST'], async (request) => {
    const body = await readJson(request);
    if (typeof body.folder === 'string' && body.folder.trim() !== '') {
      // Validate the folder before persisting so a typo never hides progress.
      listMarkdown(body.folder);
    }
    return withState({ topic: store.updateTopic(String(body.id ?? ''), body) });
  });
  route('/topic/delete', ['POST'], async (request) => {
    const body = await readJson(request);
    store.deleteTopic(String(body.id ?? ''));
    return withState();
  });
  route('/topic/focus', ['POST'], async (request) => {
    const body = await readJson(request);
    return withState({ topic: store.setTopicFocus(String(body.id ?? ''), body.focus !== false) });
  });
  route('/topic/suggest-folder', ['POST'], async (request) => {
    const body = await readJson(request);
    return jsonResponse({ folder: suggestFolderName(String(body.name ?? '')) });
  });
  route('/topic/init', ['POST'], async (request) => {
    const body = await readJson(request);
    const topic = topicOf(store, String(body.topic ?? ''));
    return jsonResponse(initTopicFolder(topic));
  });
  route('/topic/reveal', ['POST'], async (request) => {
    const body = await readJson(request);
    const topic = topicOf(store, String(body.topic ?? ''));
    return jsonResponse(revealFolder(folderOf(topic)));
  });

  route('/topic/files', ['GET'], async (request) => {
    const params = queryOf(request);
    const topic = topicOf(store, text(params, 'topic'));
    let files = [];
    let problem;
    try {
      files = listMarkdown(folderOf(topic));
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    return jsonResponse({ topic: { id: topic.id, name: topic.name, folder: topic.folder }, files, problem });
  });

  // The host fetch registry keys routes by path alone, so GET and POST share
  // one registration and dispatch on the request method.
  route('/topic/file', ['GET', 'POST'], async (request) => {
    if (request.method === 'GET') {
      const params = queryOf(request);
      const topic = topicOf(store, text(params, 'topic'));
      return jsonResponse(readMarkdown(folderOf(topic), text(params, 'path')));
    }
    const body = await readJson(request);
    const topic = topicOf(store, String(body.topic ?? ''));
    const file = writeMarkdown(folderOf(topic), String(body.path ?? ''), body.text, {
      expectedMtime: body.expectedMtime,
    });
    return withState({ file });
  });

  route('/topic/file/create', ['POST'], async (request) => {
    const body = await readJson(request);
    const topic = topicOf(store, String(body.topic ?? ''));
    const file = createMarkdown(folderOf(topic), String(body.path ?? ''), { template: body.template, topic });
    return withState({ file });
  });

  route('/topic/append', ['POST'], async (request) => {
    const body = await readJson(request);
    const topic = topicOf(store, String(body.topic ?? ''));
    const date = requireISODate(body.date ?? today(), 'date');
    const file = appendProgress(folderOf(topic), { text: body.text, date, file: body.file });
    return withState({ file });
  });

  route('/dirs', ['GET'], async (request) => {
    const params = queryOf(request);
    return jsonResponse(listDirectories(params.get('path') ?? ''));
  });

  // ----------------------------------------------------------- period plans
  route('/plan', ['GET'], async (request) => {
    const params = queryOf(request);
    const kind = text(params, 'kind');
    if (kind !== 'week' && kind !== 'month') throw new HttpError('kind 必须是 week 或 month', 400, 'BAD_KIND');
    const anchor = requireISODate(text(params, 'anchor'), 'anchor');
    const period = periodFor(kind, anchor, store.state.settings.weekStartsOn);
    const days = expandRange(store.state, period.start, period.end, { limitDays: MAX_RANGE_DAYS, today: today() });
    const stats = summarize(days, today());
    return jsonResponse({
      period,
      plan: store.planFor(kind, period.start),
      stats,
      byDay: stats.byDay,
      days: days.map((day) => ({
        date: day.date,
        weekday: day.weekday,
        total: day.items.length,
        done: day.items.filter((item) => item.status === 'done').length,
        hasLog: Boolean(day.daily),
      })),
      topics: topicOptions(store.state),
    });
  });

  route('/plan/save', ['POST'], async (request) => {
    const body = await readJson(request);
    const kind = body.kind === 'month' ? 'month' : 'week';
    const anchor = requireISODate(body.anchor ?? today(), 'anchor');
    const period = periodFor(kind, anchor, store.state.settings.weekStartsOn);
    const plan = store.savePlan({ ...body, kind, start: period.start, end: period.end });
    return withState({ plan, period });
  });

  route('/plan/delete', ['POST'], async (request) => {
    const body = await readJson(request);
    store.deletePlan(String(body.id ?? ''));
    return withState();
  });

  route('/plan/list', ['GET'], async (request) => {
    const params = queryOf(request);
    return jsonResponse({ plans: store.listPlans(params.get('kind') ?? '') });
  });

  // --------------------------------------------------------------- reports
  route('/report/preview', ['GET'], async (request) => {
    const params = queryOf(request);
    const kind = text(params, 'kind');
    if (kind !== 'week' && kind !== 'month') throw new HttpError('kind 必须是 week 或 month', 400, 'BAD_KIND');
    const anchor = requireISODate(text(params, 'anchor'), 'anchor');
    const period = periodFor(kind, anchor, store.state.settings.weekStartsOn);
    const data = collectPeriod(store.state, period, today());
    const saved = store.state.reports.filter((report) => report.kind === period.kind && report.start === period.start);
    return jsonResponse({
      ...data,
      saved,
      snapshot: snapshotOf(store, kind, anchor),
    });
  });

  route('/report/generate', ['POST'], async (request) => {
    const body = await readJson(request);
    const kind = body.kind === 'month' ? 'month' : 'week';
    const anchor = requireISODate(body.anchor ?? today(), 'anchor');
    const mode = body.mode === 'model' ? 'model' : 'draft';
    const period = periodFor(kind, anchor, store.state.settings.weekStartsOn);
    const data = collectPeriod(store.state, period, today());
    const snapshot = snapshotOf(store, kind, anchor);
    if (mode === 'draft') {
      return jsonResponse({ ...data, text: data.draft, source: 'draft', snapshot });
    }
    try {
      const prompt = buildPrompt({ kind, period, draft: data.draft, stats: data.stats });
      const result = await writer.complete({ messages: prompt });
      return jsonResponse({
        ...data,
        text: result.text,
        model: result.model,
        source: 'model',
        snapshot: { ...snapshot, model: result.model },
      });
    } catch (error) {
      // Keep the review usable without a model: hand back the deterministic draft.
      return jsonResponse({
        ...data,
        text: data.draft,
        source: 'draft',
        fallback: true,
        error: error instanceof Error ? error.message : String(error),
        snapshot,
      });
    }
  });

  route('/report/save', ['POST'], async (request) => {
    const body = await readJson(request);
    const snapshot = body.snapshot ?? snapshotOf(store, body.kind === 'month' ? 'month' : 'week', body.start ?? today());
    return withState({ report: store.saveReport({ ...body, snapshot }) });
  });

  route('/report/delete', ['POST'], async (request) => {
    const body = await readJson(request);
    store.deleteReport(String(body.id ?? ''));
    return withState();
  });

  route('/report/list', ['GET'], async (request) => {
    const params = queryOf(request);
    const kind = params.get('kind');
    const reports = store.state.reports
      .filter((report) => (kind === 'week' || kind === 'month' ? report.kind === kind : true))
      .slice()
      .sort((a, b) => (a.start < b.start ? 1 : -1));
    return jsonResponse({ reports });
  });

  // -------------------------------------------------------------- settings
  route('/settings', ['POST'], async (request) => {
    const body = await readJson(request);
    return withState({ settings: store.setSettings(body) });
  });

  // ---------------------------------------------------------------- backup
  route('/backup', ['GET'], async () => jsonResponse(store.exportState()));
  route('/restore', ['POST'], async (request) => {
    const body = await readJson(request);
    const counts = store.restore(body);
    return withState({ restored: counts });
  });

  return () => {
    for (const dispose of disposers.reverse()) {
      try {
        dispose();
      } catch {
        /* disposal is best-effort */
      }
    }
  };
}