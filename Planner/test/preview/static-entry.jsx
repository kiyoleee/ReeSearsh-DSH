/**
 * Offline preview entry: mounts the real panel with an in-page API shim backed
 * by the demo state, so a single static HTML file renders without a server.
 * Intended only for screenshots (`tools/preview-render.mjs`).
 */
import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { PlanbookPage } from '../../src/client/app.jsx';
import { dictionaries } from '../../src/client/i18n.js';
import { CSS } from '../../src/client/styles.js';
import { expandDay, expandRange, focusProgress, summarize, topicOptions } from '../../src/host/agenda.js';
import { collectPeriod, periodFor } from '../../src/host/reports.js';
import fixture from '../../.build/preview-state.json';

const { state, today, topicFiles, topicFileMap } = fixture;
const lang = window.__PREVIEW_LANG__ === 'en' ? 'en' : 'zh';
if (window.__PREVIEW_THEME__ === 'dark') document.body.dataset.dsDarkTheme = 'true';

const json = (payload) =>
  new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });

const weekStart = today;
const focus = () => focusProgress(state, today, today, { start: today, end: today });

globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input.url, 'http://preview.local');
  const path = url.pathname.replace(/^\/api\/planner/, '');
  const method = String(init?.method ?? 'GET').toUpperCase();
  const params = url.searchParams;

  if (method !== 'GET') {
    // The preview never mutates: answer with the current state so the UI stays alive.
    return json({ state, today, focus: focus() });
  }
  switch (path) {
    case '/bootstrap':
      return json({ state, today, focus: focus(), stateFile: '(preview) state.json', serverTime: new Date().toISOString() });
    case '/period': {
      const days = expandRange(state, params.get('from'), params.get('to'), { today });
      return json({ days, stats: summarize(days, today), topics: topicOptions(state), today });
    }
    case '/stats': {
      const days = expandRange(state, params.get('from'), params.get('to'), { today });
      return json({ stats: summarize(days, today), topics: topicOptions(state) });
    }
    case '/day': {
      const date = params.get('date');
      return json({ date, items: expandDay(state, date, undefined, today), daily: state.daily[date] ?? null, topics: topicOptions(state) });
    }
    case '/topic/files': {
      const topic = params.get('topic');
      return json(topicFiles[topic] ?? { files: [], problem: '预览环境没有真实文件夹。' });
    }
    case '/topic/file': {
      const key = `${params.get('topic')}:${params.get('path')}`;
      return json(topicFileMap[key] ?? { path: params.get('path'), text: '', mtimeMs: 0, size: 0 });
    }
    case '/dirs':
      return json({ path: params.get('path') || 'C:\\预览', name: '预览', parent: null, home: 'C:\\预览', drives: [], entries: [] });
    case '/plan': {
      const kind = params.get('kind') === 'month' ? 'month' : 'week';
      const period = periodFor(kind, params.get('anchor'), state.settings.weekStartsOn);
      const days = expandRange(state, period.start, period.end, { today });
      const stats = summarize(days, today);
      return json({
        period,
        plan: (state.plans ?? []).find((plan) => plan.kind === period.kind && plan.start === period.start) ?? null,
        stats,
        byDay: stats.byDay,
        days: days.map((day) => ({
          date: day.date,
          weekday: day.weekday,
          total: day.items.length,
          done: day.items.filter((item) => item.status === 'done').length,
          hasLog: Boolean(day.daily),
        })),
        topics: topicOptions(state),
      });
    }
    case '/plan/list':
      return json({ plans: state.plans ?? [] });
    case '/report/preview': {
      const kind = params.get('kind') === 'month' ? 'month' : 'week';
      const period = periodFor(kind, params.get('anchor'), state.settings.weekStartsOn);
      const data = collectPeriod(state, period, today);
      const saved = state.reports.filter((report) => report.kind === period.kind && report.start === period.start);
      return json({ ...data, saved, snapshot: { generatedAt: new Date().toISOString() } });
    }
    case '/report/list':
      return json({ reports: state.reports });
    case '/backup':
      return json({ plugin: 'planner', version: 2, state });
    default:
      return new Response(JSON.stringify({ error: `preview has no route for ${path}` }), { status: 404 });
  }
};

const dict = dictionaries[lang];
const t = (key, values) => {
  const template = dict[key] ?? key;
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => (name in values ? String(values[name]) : match));
};

const style = document.createElement('style');
style.dataset.previewStyles = 'planbook';
style.textContent = CSS;
document.head.appendChild(style);

const root = createRoot(document.getElementById('app'));
root.render(h(PlanbookPage, { t, getLocale: () => lang, closePanel: () => {} }));

const NAV_LABELS = {
  today: ['今日工作台', 'Today'],
  calendar: ['日历', 'Calendar'],
  tasks: ['任务管理', 'Tasks'],
  topics: ['研究课题', 'Research topics'],
  daily: ['日报', 'Daily log'],
  reports: ['周报月报', 'Reviews'],
  settings: ['设置', 'Settings'],
};

const target = window.__PREVIEW_PAGE__;
if (target && target !== 'today') {
  const labels = NAV_LABELS[target] ?? [];
  const tryClick = (attempt) => {
    const button = [...document.querySelectorAll('.pb-nav-item')].find((node) =>
      labels.some((label) => node.textContent.includes(label)),
    );
    if (button) {
      button.click();
      window.__PREVIEW_CLICKED__ = target;
      return;
    }
    if (attempt < 60) window.setTimeout(() => tryClick(attempt + 1), 100);
  };
  window.setTimeout(() => tryClick(0), 150);
}

window.__PREVIEW_READY__ = true;
void weekStart;