/**
 * Browser entry for the screenshot harness: mounts the real panel against the
 * preview server (which serves the real host routes).
 */
import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { PlanbookPage } from '../../src/client/app.jsx';
import { dictionaries } from '../../src/client/i18n.js';
import { CSS } from '../../src/client/styles.js';

const params = new URLSearchParams(window.location.search);
const lang = params.get('lang') === 'en' ? 'en' : 'zh';
if (params.get('theme') === 'dark') document.body.dataset.dsDarkTheme = 'true';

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

const target = params.get('page');
if (target && target !== 'today') {
  const labels = NAV_LABELS[target] ?? [];
  const tryClick = (attempt) => {
    const button = [...document.querySelectorAll('.pb-nav-item')].find((node) =>
      labels.some((label) => node.textContent.includes(label)),
    );
    if (button) {
      button.click();
      window.__PREVIEW_PAGE_CLICKED__ = target;
      return;
    }
    if (attempt < 40) window.setTimeout(() => tryClick(attempt + 1), 100);
  };
  window.setTimeout(() => tryClick(0), 120);
}

window.__PREVIEW_READY__ = true;
