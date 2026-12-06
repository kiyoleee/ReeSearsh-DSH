/**
 * jsdom integration test: renders the real shell against the real host routes
 * (registered in-process) and exercises the interactions a user performs.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';

import { PlannerStore } from '../../src/host/store.js';
import { registerRoutes } from '../../src/host/routes.js';

// Freeze the clock so the fixture dates below (2026-12-01/02) keep meaning
// "yesterday/today" no matter when the suite runs.
const FIXED_NOW = new Date('2026-12-02T09:00:00+08:00');
const RealDate = Date;
class FrozenDate extends RealDate {
  constructor(...args) {
    super(...(args.length === 0 ? [FIXED_NOW.getTime()] : args));
  }
  static now() {
    return FIXED_NOW.getTime();
  }
}
globalThis.Date = FrozenDate;

const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});

globalThis.window = dom.window;
globalThis.document = dom.window.document;
// Node 24 ships a read-only `navigator` global, so redefine it instead of assigning.
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Element = dom.window.Element;
globalThis.Node = dom.window.Node;
globalThis.Event = dom.window.Event;
globalThis.MouseEvent = dom.window.MouseEvent;
globalThis.KeyboardEvent = dom.window.KeyboardEvent;
globalThis.getComputedStyle = dom.window.getComputedStyle;
globalThis.requestAnimationFrame = (callback) => dom.window.setTimeout(callback, 0);
globalThis.cancelAnimationFrame = (handle) => dom.window.clearTimeout(handle);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
dom.window.HTMLElement.prototype.scrollTo = () => {};
dom.window.HTMLElement.prototype.scrollIntoView = () => {};

// ---------------------------------------------------------------- host stub

const stateDir = mkdtempSync(join(tmpdir(), 'planner-dom-'));
// Keep the host half's activation log inside this test's sandbox.
process.env.DSH_HOME = stateDir;
const store = new PlannerStore({ stateDir });
const topicFolder = join(stateDir, 'topic-folder');
mkdirSync(topicFolder, { recursive: true });
writeFileSync(join(topicFolder, 'README.md'), '# 多模态检索\n\n研究目标：完成检索实验。\n', 'utf8');
writeFileSync(join(topicFolder, 'progress.md'), '# 当前进度\n\n- [x] 数据预处理\n', 'utf8');
const topic = store.addTopic({
  name: '多模态检索',
  color: '#7C5CFF',
  status: 'active',
  goal: '完成检索实验',
  folder: topicFolder,
});
store.setTopicFocus(topic.id, true);
const routine = store.addRoutine({
  title: '读文献',
  topicId: topic.id,
  recurrence: { kind: 'daily' },
  start: '2026-11-30',
  time: '09:00',
  durationMinutes: 45,
  priority: 2,
});
store.addTask({ title: '整理实验数据', date: '2026-12-02', topicId: topic.id, priority: 3, durationMinutes: 60, description: '补充对照组数据' });
store.setOccurrence({ routineId: routine.id, date: '2026-11-30', status: 'todo' });
store.setOccurrence({ routineId: routine.id, date: '2026-12-01', status: 'doing', note: '读到第三章', description: '第三章的对照实验' });
store.setDaily('2026-12-01', {
  done: '完成检索基线的对照实验，复盘了失败样本。',
  problems: '长尾类目召回偏低。',
  topicIds: [topic.id],
});

const routes = new Map();
const ctx = {
  connection: {
    fetch: {
      register(definition) {
        // The host registry keys by path+method; a plain path map would let the
        // later POST registration shadow the GET registration for the same path.
        // The real registry keys by path alone, so duplicates must throw here too.
        if (routes.has(`${definition.path} GET`) || routes.has(`${definition.path} POST`)) {
          throw new Error(`connection: exact Fetch route ${JSON.stringify(definition.path)} is already registered`);
        }
        for (const method of definition.methods) routes.set(`${definition.path} ${method}`, definition);
        return () => {
          for (const method of definition.methods) routes.delete(`${definition.path} ${method}`);
        };
      },
    },
  },
};
registerRoutes(ctx, { store, writer: { complete: async () => ({ text: '# 模型', model: 'stub' }) } });

/** Serve every client request from a real route-handler map. */
function makeFetch(routeMap) {
  return async (input, init) => {
    const raw = typeof input === 'string' ? input : input.url;
    const url = new URL(raw, 'http://localhost');
    const method = String(init?.method ?? 'GET').toUpperCase();
    const definition = routeMap.get(`${url.pathname} ${method}`);
    if (!definition) throw new Error(`no route for ${method} ${url.pathname}`);
    const RequestCtor = dom.window.Request ?? Request;
    const request = new RequestCtor(url.href, init);
    return definition.fetch(request);
  };
}

globalThis.fetch = makeFetch(routes);

// ------------------------------------------------------------------ harness

const { createElement: h } = await import('react');
const { createRoot } = await import('react-dom/client');
const { act } = await import('react-dom/test-utils');
const { PlanbookPage } = await import('../../src/client/app.jsx');
const { dictionaries, NS } = await import('../../src/client/i18n.js');

const dict = dictionaries.zh;
const t = (key, params) => {
  const template = dict[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
};

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, error });
  }
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const container = document.getElementById('app');
const root = createRoot(container);

await act(async () => {
  root.render(h(PlanbookPage, { t, getLocale: () => 'zh', closePanel: () => {} }));
});
await settle();
await settle();

const text = () => container.textContent.replace(/\s+/g, ' ');
if (process.env.PLANBOOK_DEBUG) {
  console.log('DEBUG text:', text().slice(0, 800));
  console.log('DEBUG tasks:', container.querySelectorAll('.pb-task').length, 'overdue:', container.querySelectorAll('.pb-overdue-row').length);
}
const findNav = (label) =>
  [...container.querySelectorAll('.pb-nav-item')].find((button) => button.textContent.includes(label));
const findButton = (label) => [...container.querySelectorAll('button')].find((button) => button.textContent.trim() === label);
const findInput = (placeholder) => container.querySelector(`input[placeholder="${placeholder}"]`);

check('shell renders navigation and the focus topic rail', () => {
  assert.match(text(), /计划本/);
  for (const label of ['今日工作台', '日历', '任务管理', '研究课题', '日报', '周报月报', '设置']) {
    assert.ok(findNav(label), `nav item ${label}`);
  }
  assert.match(text(), /当前重点课题/);
  assert.ok([...container.querySelectorAll('.pb-focus-item')].some((node) => node.textContent.includes('多模态检索')));
});

check('today page lists the day plan with topics and progress', () => {
  assert.match(text(), /今日任务/);
  assert.match(text(), /读文献/);
  assert.match(text(), /整理实验数据/);
  assert.match(text(), /多模态检索/);
  assert.match(text(), /此前未完成/);
  assert.ok(container.querySelector('.pb-stats'));
  assert.ok(container.querySelectorAll('.pb-task').length >= 2);
});

check('the “still open” list carries earlier unfinished work', () => {
  const overdueRows = [...container.querySelectorAll('.pb-overdue-row')];
  assert.ok(overdueRows.length >= 1, 'at least one open item from earlier days');
  assert.ok(overdueRows[0].textContent.includes('读文献'));
});

check('each day section is ordered P1 → P2 → P3', () => {
  const groups = [...container.querySelectorAll('.pb-tasklist .pb-taskgroup')];
  assert.ok(groups.length >= 1, 'day sections rendered');
  assert.match(text(), /常规计划实例/);
  assert.match(text(), /单日临时任务/);
  for (const group of groups) {
    const rows = [...group.querySelectorAll('.pb-task')];
    const ranks = rows.map((row) => {
      const mark = row.querySelector('.pb-prio');
      return mark ? Number(mark.textContent.replace('P', '')) || 9 : 9;
    });
    for (let index = 1; index < ranks.length; index += 1) {
      assert.ok(ranks[index - 1] <= ranks[index], `P order broken in a section: ${ranks.join(',')}`);
    }
  }
});

check('the daily-log entry point exists and is honest about manual logs', () => {
  assert.match(text(), /今日日报/);
  assert.match(text(), /日报必须由你手动填写/);
  assert.ok(findButton('写今天的日报'));
});

// ------------------------------------- editing keeps the saved note/description

let editKeepError = null;
let editKeepFacts = null;
try {
  const taskRow = [...container.querySelectorAll('.pb-task')].find((node) =>
    node.textContent.includes('整理实验数据'),
  );
  assert.ok(taskRow, 'task row');
  const editButton = [...taskRow.querySelectorAll('button')].find(
    (node) => node.getAttribute('aria-label') === '编辑',
  );
  assert.ok(editButton, 'task edit button');
  await clickNode(editButton);
  const modal = container.querySelector('.pb-modal');
  assert.ok(modal, 'task modal opened');
  const areas = [...modal.querySelectorAll('textarea')];
  assert.equal(areas.length, 2, 'description + note fields');
  const prefilled = { description: areas[0].value, note: areas[1].value };
  await act(async () => setControlValue(areas[1], '已补两组对照'));
  const saveButton = [...modal.querySelectorAll('button')].find((node) => node.textContent.trim() === '保存');
  assert.ok(saveButton, 'modal save button');
  await clickNode(saveButton);
  for (let index = 0; index < 25; index += 1) {
    const current = store.state.tasks.find((entry) => entry.title === '整理实验数据');
    if (current?.note === '已补两组对照') break;
    await settle();
  }
  const saved = store.state.tasks.find((entry) => entry.title === '整理实验数据');
  editKeepFacts = {
    prefilledDescription: prefilled.description,
    prefilledNote: prefilled.note,
    note: saved?.note,
    description: saved?.description,
  };
} catch (error) {
  editKeepError = error;
}

check('the task modal pre-fills the description and saves the note', () => {
  if (editKeepError) throw editKeepError;
  assert.equal(editKeepFacts.prefilledDescription, '补充对照组数据');
  assert.equal(editKeepFacts.prefilledNote, '');
  assert.equal(editKeepFacts.note, '已补两组对照');
  assert.equal(editKeepFacts.description, '补充对照组数据', 'description survives the edit');
});

let occurrenceError = null;
let occurrenceFacts = null;
try {
  // Go to 2026-12-01 through the date field (labels differ per page).
  const dayInput = container.querySelector('.pb-day-nav input[type="date"]');
  assert.ok(dayInput, 'today date field');
  await act(async () => setControlValue(dayInput, '2026-12-01'));
  for (let index = 0; index < 12; index += 1) await settle();
  const routineRow = [...container.querySelectorAll('.pb-task')].find((node) =>
    node.textContent.includes('读文献'),
  );
  assert.ok(routineRow, 'routine occurrence row');
  const editRoutine = [...routineRow.querySelectorAll('button')].find(
    (node) => node.getAttribute('aria-label') === '编辑',
  );
  assert.ok(editRoutine, 'routine edit button');
  await clickNode(editRoutine);
  const modal = container.querySelector('.pb-modal');
  assert.ok(modal, 'routine modal opened');
  const values = [...modal.querySelectorAll('textarea')].map((node) => node.value);
  const before = {
    note: values.includes('读到第三章'),
    description: values.includes('第三章的对照实验'),
    modalText: modal.textContent.replace(/\s+/g, ' '),
  };
  const saveButton = [...modal.querySelectorAll('button')].find((node) => node.textContent.trim() === '保存');
  await clickNode(saveButton);
  for (let index = 0; index < 25; index += 1) {
    const record = store.state.instances[`${routine.id}@2026-12-01`];
    if (record && record.note === '读到第三章' && record.description === '第三章的对照实验') break;
    await settle();
  }
  const record = store.state.instances[`${routine.id}@2026-12-01`];
  occurrenceFacts = { ...before, savedNote: record?.note, savedDescription: record?.description };
  await act(async () => setControlValue(dayInput, '2026-12-02'));
  for (let index = 0; index < 12; index += 1) await settle();
} catch (error) {
  occurrenceError = error;
}

check('editing one occurrence shows and keeps that day’s note and description', () => {
  if (occurrenceError) throw occurrenceError;
  assert.equal(occurrenceFacts.note, true, 'occurrence note is pre-filled');
  assert.equal(occurrenceFacts.description, true, 'occurrence description is pre-filled');
  assert.match(occurrenceFacts.modalText, /本次备注/, 'the instance note is labelled as this occurrence’s');
  assert.equal(occurrenceFacts.savedNote, '读到第三章');
  assert.equal(occurrenceFacts.savedDescription, '第三章的对照实验');
});

// ---------------------------------------------------------- interactions

await (async () => {
  const checkbox = container.querySelector('.pb-task .pb-check');
  await act(async () => {
    checkbox.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  await settle();
})();

check('clicking the check toggles the stored status through the API', () => {
  const day = store.state.instances[`${routine.id}@2026-12-02`];
  const task = store.state.tasks.find((entry) => entry.title === '整理实验数据');
  assert.ok(
    (day && day.status === 'done') || (task && task.status === 'done'),
    'one item was marked done in the store',
  );
  assert.match(text(), /已完成/);
});

await (async () => {
  const input = findInput('快速添加临时任务，回车保存');
  assert.ok(input, 'quick-add input exists');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, '写周报草稿');
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  await act(async () => {
    input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
  await settle();
  await settle();
})();

check('quick add creates a real one-off task for the selected date', () => {
  const created = store.state.tasks.find((entry) => entry.title === '写周报草稿');
  assert.ok(created, 'task stored');
  assert.match(text(), /写周报草稿/);
});

// ---------------------------------------------------------------- rest days

let restError = null;
let restFacts = null;
try {
  const mark = findButton('设为休息日');
  assert.ok(mark, 'mark rest day button');
  await clickNode(mark);
  for (let index = 0; index < 25 && !store.state.restDays?.['2026-12-02']; index += 1) await settle();
  const groupTitles = [...container.querySelectorAll('.pb-tasklist .pb-section-title')].map((node) =>
    node.textContent.replace(/\s+/g, ' '),
  );
  restFacts = {
    stored: Boolean(store.state.restDays?.['2026-12-02']),
    groups: groupTitles,
    banner: /休息日：当天不安排常规计划/.test(text()),
    showsOneoff: /写周报草稿/.test(text()),
    showsOverdue: [...container.querySelectorAll('.pb-overdue-row')].some((row) =>
      row.textContent.includes('读文献'),
    ),
  };
} catch (error) {
  restError = error;
}

check('a rest day hides recurring plans but keeps one-off tasks and earlier work', () => {
  if (restError) throw restError;
  assert.equal(restFacts.stored, true);
  assert.ok(!restFacts.groups.some((title) => title.includes('常规计划实例')), 'routine section hidden');
  assert.equal(restFacts.banner, true, 'rest banner shown');
  assert.equal(restFacts.showsOneoff, true, 'one-off task still listed');
  assert.equal(restFacts.showsOverdue, true, 'earlier unfinished work still listed');
});

let clearRestError = null;
let clearRestFacts = null;
try {
  const unmark = findButton('取消休息日');
  assert.ok(unmark, 'clear rest day button');
  await clickNode(unmark);
  for (let index = 0; index < 25 && store.state.restDays?.['2026-12-02']; index += 1) await settle();
  clearRestFacts = {
    stored: Boolean(store.state.restDays?.['2026-12-02']),
    routineSection: [...container.querySelectorAll('.pb-section-title')].some((node) =>
      node.textContent.includes('常规计划实例'),
    ),
  };
} catch (error) {
  clearRestError = error;
}

check('clearing the rest day brings the recurring plans back', () => {
  if (clearRestError) throw clearRestError;
  assert.equal(clearRestFacts.stored, false);
  assert.equal(clearRestFacts.routineSection, true);
});

await (async () => {
  const button = findButton('添加临时任务');
  if (button) {
    await act(async () => {
      button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    });
    await settle();
  }
})();

check('the task modal opens with real fields', () => {
  const modal = container.querySelector('.pb-modal');
  assert.ok(modal, 'modal rendered');
  assert.match(modal.textContent, /优先级|所属课题|预计用时/);
});

await (async () => {
  const close = container.querySelector('.pb-modal-head .pb-btn.icon');
  if (close) {
    await act(async () => {
      close.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    });
    await settle();
  }
})();

check('the modal closes again', () => {
  assert.equal(container.querySelector('.pb-modal'), null);
});

await (async () => {
  const nav = findNav('日历');
  await act(async () => {
    nav.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  await settle();
})();

check('navigation switches the main panel', () => {
  assert.ok(container.querySelector('.pb-nav-item.active').textContent.includes('日历'));
  assert.match(text(), /日历/);
});

async function navTo(label) {
  const nav = findNav(label);
  assert.ok(nav, `nav item ${label} exists`);
  await act(async () => {
    nav.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  await settle();
  await settle();
  await settle();
}

await navTo('日历');

check('calendar renders a real month grid with the seeded plan', () => {
  const cells = container.querySelectorAll('.pb-cal-day');
  assert.ok(cells.length >= 28, `month cells rendered (${cells.length})`);
  assert.ok(container.querySelector('.pb-side-panel, .pb-cal-daily, .pb-day-panel'), 'day panel present');
  assert.match(text(), /读文献/);
});

await navTo('任务管理');

check('tasks page renders the dense table and the routine list', () => {
  assert.ok(container.querySelector('.pb-table'), 'items table');
  assert.ok(container.querySelectorAll('.pb-table tbody tr').length > 0, 'table rows');
  assert.match(text(), /常规计划/);
  assert.match(text(), /整理实验数据/);
});

await navTo('研究课题');

check('topics page lists topics with their status', () => {
  assert.ok(container.querySelector('.pb-topic-list'), 'topic list');
  assert.match(text(), /多模态检索/);
  assert.match(text(), /进行中/);
});

await (async () => {
  const item =
    container.querySelector('.pb-topic-item') ??
    container.querySelector('.pb-topic-itemmain') ??
    [...container.querySelectorAll('button')].find((node) => node.textContent.includes('多模态检索'));
  assert.ok(item, 'topic row exists');
  await act(async () => {
    item.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  await settle();
  await settle();
})();

check('topic detail loads the Markdown files from the chosen folder', () => {
  assert.match(text(), /README\.md/);
  assert.match(text(), /progress\.md/);
  const editor = container.querySelector('.pb-md-text');
  if (editor) assert.match(editor.value, /多模态检索|当前进度/);
});

await navTo('日报');

check('daily page offers a manual create entry and a month index', () => {
  assert.ok(container.querySelector('.pb-mini-cal'), 'month index');
  assert.ok(
    [...container.querySelectorAll('button')].some((node) => /写日报|创建/.test(node.textContent)),
    'create entry point',
  );
  assert.match(text(), /日报必须手动创建|必须由你手动填写/);
});

await navTo('周报月报');

await (async () => {
  const generate = [...container.querySelectorAll('button')].find((node) => /汇总生成|重新汇总|汇总/.test(node.textContent));
  assert.ok(generate, 'generate button exists');
  await act(async () => {
    generate.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  await settle();
  await settle();
})();

check('reports assemble a draft from the recorded facts only', () => {
  const editor = container.querySelector('.pb-md-text');
  assert.ok(editor, 'report editor');
  assert.match(editor.value, /数据来源与缺失记录/);
  assert.match(editor.value, /读文献|整理实验数据|多模态检索/);
  assert.match(text(), /数据概览|概览/);
});

await navTo('设置');

check('settings exposes storage, display and backup sections', () => {
  assert.ok(container.querySelector('.pb-settings'), 'settings root');
  assert.match(text(), /数据存储/);
  assert.match(text(), /显示与日历|每周起始日/);
  assert.ok(container.querySelectorAll('.pb-select, .pb-input').length >= 3, 'editable settings controls');
});

// ------------------------------------------------- page interaction round trips

const findButtonByText = (pattern) =>
  [...container.querySelectorAll('button')].find((node) => pattern.test(node.textContent.trim()));

const findButtonByLabel = (label) =>
  [...container.querySelectorAll('button')].find(
    (node) => node.getAttribute('aria-label') === label || node.getAttribute('title') === label,
  );

function setControlValue(element, value) {
  const proto =
    element.tagName === 'TEXTAREA'
      ? dom.window.HTMLTextAreaElement.prototype
      : element.tagName === 'SELECT'
        ? dom.window.HTMLSelectElement.prototype
        : dom.window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, value);
  element.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  element.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
}

async function clickNode(node) {
  await act(async () => {
    node.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  await settle();
  await settle();
}

/** Poll for a node the way a user waits for async data to arrive. */
async function waitFor(selector, attempts = 30) {
  for (let index = 0; index < attempts; index += 1) {
    const node = container.querySelector(selector);
    if (node) return node;
    await settle();
  }
  return null;
}

async function waitForMatch(selector, predicate, attempts = 30) {
  for (let index = 0; index < attempts; index += 1) {
    const node = [...container.querySelectorAll(selector)].find(predicate);
    if (node) return node;
    await settle();
  }
  return null;
}

// --- tasks: expand a row, edit its execution note, verify persistence
await navTo('任务管理');
let taskNote = '';
let tasksError = null;
try {
  const row = container.querySelector('.pb-table tbody tr');
  assert.ok(row, 'a task row exists');
  await clickNode(row);
  const textarea = await waitFor('textarea.pb-detail-note');
  assert.ok(textarea, 'detail note editor opened');
  await act(async () => setControlValue(textarea, 'E2E 任务备注'));
  const save = findButtonByText(/^保存备注$/);
  assert.ok(save, 'note save button');
  await clickNode(save);
  const savedTask = store.state.tasks.find((task) => task.note === 'E2E 任务备注');
  const savedInstance = Object.values(store.state.instances).find((item) => item.note === 'E2E 任务备注');
  taskNote = savedTask?.note ?? savedInstance?.note ?? '';
} catch (error) {
  tasksError = error;
}
check('a task note is edited inline and persisted', () => {
  if (tasksError) throw tasksError;
  assert.equal(taskNote, 'E2E 任务备注');
});

// --- topics: open a Markdown file, save it, then hit an external change
await navTo('研究课题');
let markdownWritten = false;
let conflictReported = false;
let externalPreserved = false;
let topicsError = null;
try {
  const item = (await waitFor('.pb-topic-item')) ?? container.querySelector('.pb-topic-itemmain');
  if (item) await clickNode(item);
  const tile = await waitForMatch('button.pb-topic-file', (node) => node.textContent.includes('README.md'));
  assert.ok(tile, 'README.md file tile');
  await clickNode(tile);
  const textarea = await waitFor('.pb-md-text');
  assert.ok(textarea, 'markdown editor opened');
  await act(async () => setControlValue(textarea, '# E2E 标题\n\nE2E 写入内容'));
  const save = findButtonByText(/^保存到文件$/);
  assert.ok(save, 'save-to-file button');
  await clickNode(save);
  markdownWritten = readFileSync(join(topicFolder, 'README.md'), 'utf8').includes('E2E 写入内容');

  // Simulate an editor outside the plugin touching the file, then save again.
  await new Promise((resolve) => setTimeout(resolve, 40));
  writeFileSync(join(topicFolder, 'README.md'), '# 外部修改\n', 'utf8');
  await clickNode(save);
  conflictReported = /外部被修改|重新载入|冲突/.test(text());
  externalPreserved = readFileSync(join(topicFolder, 'README.md'), 'utf8').includes('外部修改');
} catch (error) {
  topicsError = error;
}
check('topic Markdown edits are written to the chosen folder', () => {
  if (topicsError) throw topicsError;
  assert.ok(markdownWritten, 'file on disk contains the edit');
});
check('an external file change is reported instead of silently overwritten', () => {
  if (topicsError) throw topicsError;
  assert.ok(conflictReported, 'conflict is surfaced');
  assert.ok(externalPreserved, 'the external content is kept');
});

// --- topics: append a progress entry, which must land in progress.md
let appendError = null;
let appendFacts = null;
try {
  const head = container.querySelector('.pb-topic-append .pb-disclosure-head');
  assert.ok(head, 'append disclosure');
  await clickNode(head);
  const box = await waitFor('.pb-topic-appendbox textarea');
  assert.ok(box, 'append textarea');
  await act(async () => setControlValue(box, 'E2E 进度：完成重排模块联调。'));
  const submit = [...container.querySelectorAll('.pb-topic-appendbox button')].find((node) =>
    /追加到进度/.test(node.textContent),
  );
  assert.ok(submit, 'append submit button');
  await clickNode(submit);
  appendFacts = { text: readFileSync(join(topicFolder, 'progress.md'), 'utf8') };
} catch (error) {
  appendError = error;
}
check('appending a progress entry writes to progress.md', () => {
  if (appendError) throw appendError;
  assert.match(appendFacts.text, /E2E 进度：完成重排模块联调。/);
});

// --- daily: create a log by hand, save it
await navTo('日报');
let dailySaved = false;
let dailyError = null;
try {
  const create = findButtonByText(/创建这一天的日报/);
  assert.ok(create, 'create CTA');
  await clickNode(create);
  const textarea = await waitFor('.pb-md-text');
  assert.ok(textarea, 'daily editor opened');
  await act(async () => setControlValue(textarea, 'E2E 日报：完成了检索基线。'));
  const save = findButtonByText(/^保存$/);
  assert.ok(save, 'daily save button');
  await clickNode(save);
  for (let index = 0; index < 20 && !dailySaved; index += 1) {
    dailySaved = Object.values(store.state.daily).some((entry) => String(entry.done).includes('E2E 日报'));
    if (!dailySaved) await settle();
  }
} catch (error) {
  dailyError = error;
}
check('a hand-written daily log is created and stored', () => {
  if (dailyError) throw dailyError;
  assert.ok(dailySaved, 'daily saved through the page');
});

// --- reports: assemble and save a review that keeps its snapshot
await navTo('周报月报');
const reportsBefore = store.state.reports.length;
let savedReport = null;
let reportsError = null;
try {
  const generate = findButtonByText(/汇总生成|重新汇总/);
  assert.ok(generate, 'assemble button');
  await clickNode(generate);
  const save = findButtonByText(/^保存报告$/);
  assert.ok(save, 'save review button');
  await clickNode(save);
  for (let index = 0; index < 20 && store.state.reports.length === reportsBefore; index += 1) await settle();
  savedReport = store.state.reports[store.state.reports.length - 1] ?? null;
} catch (error) {
  reportsError = error;
}
check('a review is saved with its evidence snapshot', () => {
  if (reportsError) throw reportsError;
  assert.equal(store.state.reports.length, reportsBefore + 1);
  assert.ok(savedReport?.snapshot, 'snapshot kept');
  assert.match(savedReport.text, /数据来源与缺失记录/);
});

// --- settings: change the week start and verify the host stores it
await navTo('设置');
let weekStart = 0;
let settingsError = null;
try {
  const select = [...container.querySelectorAll('select')].find((node) =>
    [...node.options].some((option) => option.textContent.includes('周一')),
  );
  assert.ok(select, 'week-start select');
  await act(async () => setControlValue(select, '3'));
  for (let index = 0; index < 20 && store.state.settings.weekStartsOn !== 3; index += 1) await settle();
  weekStart = store.state.settings.weekStartsOn;
} catch (error) {
  settingsError = error;
}
check('a settings change round-trips to the host', () => {
  if (settingsError) throw settingsError;
  assert.equal(weekStart, 3);
});

// ------------------------------------------------- calendar views and filters

await navTo('日历');
let viewFacts = null;
let viewError = null;
try {
  const monthCells = container.querySelectorAll('.pb-cal-day').length;
  const weekButton = findButtonByText(/^周$/);
  assert.ok(weekButton, 'week view switch');
  await clickNode(weekButton);
  const weekColumns = container.querySelectorAll('.pb-week-col').length;
  assert.equal(weekColumns, 7, 'week view has seven columns');

  const dayButton = findButtonByText(/^日$/);
  assert.ok(dayButton, 'day view switch');
  await clickNode(dayButton);
  const dayView = container.querySelector('.pb-cal-dayview');
  assert.ok(dayView, 'day view renders');
  assert.match(dayView.textContent, /读文献|整理实验数据|周/);

  await clickNode(findButtonByText(/^月$/));
  const backToMonth = container.querySelectorAll('.pb-cal-day').length;
  viewFacts = { monthCells, weekColumns, backToMonth };
} catch (error) {
  viewError = error;
}
check('month, week and day calendar views all render real data', () => {
  if (viewError) throw viewError;
  assert.ok(viewFacts.monthCells >= 28);
  assert.equal(viewFacts.weekColumns, 7);
  assert.ok(viewFacts.backToMonth >= 28);
});

// ------------------------------------------------------- task filters + search

await navTo('任务管理');
let filterFacts = null;
let filterError = null;
try {
  const allRows = container.querySelectorAll('.pb-table tbody tr').length;
  const openButton = findButtonByText(/^未完成$/);
  assert.ok(openButton, 'open scope filter');
  await clickNode(openButton);
  const openRows = [...container.querySelectorAll('.pb-table tbody tr')];
  const doneVisible = openRows.some((row) => row.textContent.includes('已完成'));

  await clickNode(findButtonByText(/^全部$/));
  const search = container.querySelector('input[placeholder="搜索标题、备注或课题"]');
  assert.ok(search, 'search input');
  await act(async () => setControlValue(search, '读文献'));
  await settle();
  const searchRows = [...container.querySelectorAll('.pb-table tbody tr')];
  const allMatch = searchRows.every((row) => row.textContent.includes('读文献'));
  filterFacts = { allRows, openRows: openRows.length, doneVisible, searchRows: searchRows.length, allMatch };
} catch (error) {
  filterError = error;
}
check('task scope filtering and text search narrow the table', () => {
  if (filterError) throw filterError;
  assert.ok(filterFacts.allRows > 0);
  assert.ok(filterFacts.openRows > 0);
  assert.equal(filterFacts.doneVisible, false, 'no completed rows under the open filter');
  assert.ok(filterFacts.searchRows > 0, 'search found rows');
  assert.ok(filterFacts.allMatch, 'every search result matches the query');
});

// ------------------------------------------------------------- monthly review

await navTo('周报月报');
let monthPlanError = null;
let monthPlanFacts = null;
try {
  const monthButton = findButtonByText(/^月报$/);
  assert.ok(monthButton, 'monthly review switch');
  await clickNode(monthButton);
  const generate = findButtonByText(/汇总生成|重新汇总/);
  assert.ok(generate, 'assemble button');
  await clickNode(generate);
  const editor = await waitFor('.pb-md-text');
  assert.ok(editor, 'monthly editor');
  monthPlanFacts = { text: editor.value };
} catch (error) {
  monthPlanError = error;
}
check('a monthly review assembles with the month period and facts', () => {
  if (monthPlanError) throw monthPlanError;
  assert.match(monthPlanFacts.text, /月报/);
  assert.match(monthPlanFacts.text, /数据来源与缺失记录/);
  assert.match(monthPlanFacts.text, /\d{4} 年 \d{1,2} 月/);
});

// -------------------------------------------------------- daily date navigation

await navTo('日报');
let dailyNavError = null;
let dailyNavFacts = null;
try {
  const prev = findButtonByLabel('前一天');
  assert.ok(prev, 'previous day button');
  await clickNode(prev);
  for (let index = 0; index < 12; index += 1) await settle();
  const textNow = container.textContent.replace(/\s+/g, ' ');
  dailyNavFacts = { showsSeed: /完成检索基线的对照实验/.test(textNow) };
} catch (error) {
  dailyNavError = error;
}
check('navigating to the previous day loads that day’s hand-written log', () => {
  if (dailyNavError) throw dailyNavError;
  assert.equal(dailyNavFacts.showsSeed, true);
});

// --- daily: deleting a hand-written log removes it from the store
let dailyDeleteError = null;
let dailyDeleted = false;
try {
  const remove = findButtonByLabel('删除日报');
  assert.ok(remove, 'delete daily button');
  await clickNode(remove);
  const confirmButton = [...container.querySelectorAll('.pb-modal-foot button')].find(
    (node) => node.textContent.trim() === '删除',
  );
  assert.ok(confirmButton, 'confirm delete button');
  await clickNode(confirmButton);
  for (let index = 0; index < 20 && store.state.daily['2026-12-01']; index += 1) await settle();
  dailyDeleted = !store.state.daily['2026-12-01'];
} catch (error) {
  dailyDeleteError = error;
}
check('deleting a hand-written daily log removes it from the store', () => {
  if (dailyDeleteError) throw dailyDeleteError;
  assert.ok(dailyDeleted, 'the log is gone after confirming');
});

// ------------------------------------------- period plans inside 周报月报 page

await navTo('周报月报');

check('the review page exposes a plan view for the current week', () => {
  assert.ok(container.querySelector('.pb-report-toolbar'), 'review toolbar rendered');
  assert.ok(findButtonByText(/^计划$/), 'plan mode switch');
  assert.ok(findButtonByText(/^复盘$/), 'review mode switch');
});

let planError = null;
let planFacts = null;
try {
  await clickNode(findButtonByText(/^计划$/));
  await settle();
  await settle();
  assert.ok(container.querySelector('.pb-plan-panel'), 'plan panel rendered');
  const goal = container.querySelector('.pb-plan-panel textarea');
  assert.ok(goal, 'goal editor');
  await act(async () => setControlValue(goal, '完成重排模块第一版'));
  const objectiveInput = container.querySelector('input[placeholder="一条可检查的目标，回车添加"]');
  assert.ok(objectiveInput, 'objective input');
  await act(async () => setControlValue(objectiveInput, '跑通离线评测'));
  await act(async () => {
    objectiveInput.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
  await settle();
  const save = findButtonByText(/^保存计划$/);
  assert.ok(save, 'save plan button');
  await clickNode(save);
  for (let index = 0; index < 25 && store.state.plans.length === 0; index += 1) await settle();
  const plan = store.state.plans.find((entry) => entry.kind === 'week');
  planFacts = {
    count: store.state.plans.length,
    goal: plan?.goal ?? '',
    objectives: (plan?.objectives ?? []).map((objective) => objective.text),
  };
} catch (error) {
  planError = error;
}

check('a weekly plan stores its goal and objectives', () => {
  if (planError) throw planError;
  assert.equal(planFacts.count, 1);
  assert.equal(planFacts.goal, '完成重排模块第一版');
  assert.deepEqual(planFacts.objectives, ['跑通离线评测']);
});

// --- the review quotes the plan, and the Today page surfaces it
let planReviewError = null;
let planReviewFacts = null;
try {
  await clickNode(findButtonByText(/^复盘$/));
  await settle();
  const generate = findButtonByText(/汇总生成|重新汇总/);
  await clickNode(generate);
  const editor = await waitFor('.pb-md-text');
  assert.ok(editor, 'review editor');
  planReviewFacts = { draft: editor.value };
} catch (error) {
  planReviewError = error;
}
check('the weekly review quotes the period plan', () => {
  if (planReviewError) throw planReviewError;
  assert.match(planReviewFacts.draft, /本周计划目标：完成重排模块第一版/);
  assert.match(planReviewFacts.draft, /☐ 跑通离线评测/);
});

await navTo('今日工作台');
check('the Today page surfaces this week’s plan', () => {
  assert.match(text(), /本周计划/);
  assert.match(text(), /完成重排模块第一版/);
  assert.ok(findButtonByText(/打开本周计划/), 'link into the plan');
});

await navTo('日报');
check('the daily page shows the weekly plan as a read-only reference', () => {
  assert.match(text(), /本周计划（只读参考，不会写入日报）/);
  assert.match(text(), /完成重排模块第一版/);
});

// --- monthly plans live beside weekly ones, and deletion works
await navTo('周报月报');
let planMonthError = null;
let planMonthFacts = null;
try {
  await clickNode(findButtonByText(/^计划$/));
  await settle();
  await settle();
  const monthSwitch = findButtonByText(/^月计划$/);
  assert.ok(monthSwitch, 'monthly plan switch');
  await clickNode(monthSwitch);
  await settle();
  await settle();
  const goal = container.querySelector('.pb-plan-panel textarea');
  assert.ok(goal, 'monthly goal editor');
  await act(async () => setControlValue(goal, '本月完成投稿初稿'));
  await clickNode(findButtonByText(/^保存计划$/));
  for (let index = 0; index < 25 && store.state.plans.length < 2; index += 1) await settle();
  planMonthFacts = {
    count: store.state.plans.length,
    kinds: store.state.plans.map((plan) => plan.kind).sort(),
    goals: store.state.plans.map((plan) => plan.goal).sort(),
  };
} catch (error) {
  planMonthError = error;
}
check('a monthly plan is stored beside the weekly one', () => {
  if (planMonthError) throw planMonthError;
  assert.equal(planMonthFacts.count, 2);
  assert.deepEqual(planMonthFacts.kinds, ['month', 'week']);
  assert.deepEqual([...planMonthFacts.goals].sort(), [...['本月完成投稿初稿', '完成重排模块第一版']].sort());
});

let planDeleteError = null;
let planDeleteFacts = null;
try {
  await clickNode(findButtonByText(/^删除$/));
  const confirmButton = [...container.querySelectorAll('.pb-modal-foot button')].find(
    (node) => node.textContent.trim() === '删除',
  );
  assert.ok(confirmButton, 'confirm plan delete');
  await clickNode(confirmButton);
  for (let index = 0; index < 25 && store.state.plans.length > 1; index += 1) await settle();
  planDeleteFacts = { count: store.state.plans.length, kinds: store.state.plans.map((plan) => plan.kind) };
} catch (error) {
  planDeleteError = error;
}
check('deleting a period plan removes only that period', () => {
  if (planDeleteError) throw planDeleteError;
  assert.equal(planDeleteFacts.count, 1);
  assert.deepEqual(planDeleteFacts.kinds, ['week']);
});

// ---------------------- reports: a failed model polish keeps the real draft

let polishError = null;
let polishFacts = null;
try {
  const polishDir = mkdtempSync(join(tmpdir(), 'planner-polish-'));
  const polishStore = new PlannerStore({ stateDir: polishDir });
  const polishTopic = polishStore.addTopic({ name: '课题' });
  const polishRoutine = polishStore.addRoutine({
    title: '读文献',
    topicId: polishTopic.id,
    recurrence: { kind: 'daily' },
    start: '2026-11-30',
  });
  polishStore.setOccurrence({ routineId: polishRoutine.id, date: '2026-12-02', status: 'done', note: '完成了一节' });
  const polishRoutes = new Map();
  registerRoutes(
    {
      connection: {
        fetch: {
          register(definition) {
            for (const method of definition.methods) polishRoutes.set(`${definition.path} ${method}`, definition);
            return () => {};
          },
        },
      },
    },
    {
      store: polishStore,
      writer: {
        complete: async () => {
          throw new Error('模型不可用');
        },
      },
    },
  );
  const previousFetch = globalThis.fetch;
  globalThis.fetch = makeFetch(polishRoutes);
  const container5 = document.createElement('div');
  document.body.appendChild(container5);
  const root5 = createRoot(container5);
  const clickIn = async (node) => {
    await act(async () => node.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })));
    await settle();
    await settle();
  };
  await act(async () => {
    root5.render(h(PlanbookPage, { t, getLocale: () => 'zh', closePanel: () => {} }));
  });
  for (let index = 0; index < 20; index += 1) await settle();
  const reportsNav = [...container5.querySelectorAll('.pb-nav-item')].find((node) =>
    node.textContent.includes('周报月报'),
  );
  assert.ok(reportsNav, 'reports nav item');
  await clickIn(reportsNav);
  const polish = [...container5.querySelectorAll('button')].find((node) => /模型润色/.test(node.textContent));
  assert.ok(polish, 'model polish button');
  await clickIn(polish);
  for (let index = 0; index < 20; index += 1) await settle();
  const editor = container5.querySelector('.pb-md-text');
  polishFacts = {
    notice: /已退回确定性汇总/.test(container5.textContent),
    draft: editor?.value ?? '',
    toast: container5.querySelector('.pb-toast')?.textContent ?? '',
  };
  await act(async () => {
    root5.unmount();
  });
  container5.remove();
  globalThis.fetch = previousFetch;
  rmSync(polishDir, { recursive: true, force: true });
} catch (error) {
  polishError = error;
}
check('a failed model polish falls back to the deterministic draft', () => {
  if (polishError) throw polishError;
  assert.ok(polishFacts.notice || /已退回确定性汇总/.test(polishFacts.toast), 'fallback is surfaced');
  assert.match(polishFacts.draft, /数据来源与缺失记录/);
  assert.match(polishFacts.draft, /读文献/);
});

// ------------------------------------------------ built browser-half envelope

// Everything above imported the page directly; this exercises the artifact the
// host actually serves: client.js → module loader → apply() → slot registration.
let envelopeError = null;
let envelopeFacts = null;
try {
  const clientPath = join(process.cwd(), 'client.js');
  assert.ok(existsSync(clientPath), 'client.js is built (run node tools/build.mjs)');
  const code = readFileSync(clientPath, 'utf8');
  let captured = null;
  dom.window.__ModuleLoader__ = {
    load(definition) {
      captured = definition;
    },
  };
  const React = await import('react');
  const requireShim = (name) => {
    if (name === 'react') return React;
    throw new Error(`unexpected module request in client.js: ${name}`);
  };
  // eslint-disable-next-line no-new-func
  new Function('require', code)(requireShim);
  assert.ok(captured, 'the envelope called the module loader');
  assert.equal(captured.id, '@local/dsh-planner');

  const plugin = captured.factory(requireShim);
  assert.ok(plugin.apply, 'the browser half exports apply()');
  assert.deepEqual(plugin.inject, ['slots', 'locale', 'layout']);
  assert.equal(plugin.PANEL_ID, 'planbook');

  const registrations = [];
  const injected = [];
  let localeRegistration = null;
  const effectCleanups = [];
  const fakeCtx = {
    locale: {
      bind: () => t,
      getLocale: () => ({ active: 'zh' }),
      register: (namespace, dictionaries) => {
        localeRegistration = { namespace, dictionaries };
        return () => {};
      },
    },
    slots: {
      inject: (key, callback) => {
        injected.push(key);
        callback();
        return () => {};
      },
      register: (options, component) => {
        registrations.push({ options, component });
        return () => {};
      },
    },
    layout: { selectPanel: () => {} },
    effect: (fn) => {
      const cleanup = fn();
      if (typeof cleanup === 'function') effectCleanups.push(cleanup);
      return () => {};
    },
  };
  plugin.apply(fakeCtx);

  const mainEntry = registrations.find((entry) => entry.options.name === 'main');
  assert.ok(mainEntry, 'main panel registered');
  assert.equal(mainEntry.options.key, 'planbook');
  const sidebarEntry = registrations.find((entry) => entry.options.name === 'sidebar.panellist');
  assert.ok(sidebarEntry, 'sidebar panel icon registered');
  assert.equal(sidebarEntry.options.id, 'planbook');
  assert.equal(localeRegistration?.namespace, 'planbook');
  assert.ok(localeRegistration?.dictionaries?.zh && localeRegistration?.dictionaries?.en, 'both locales registered');
  assert.ok(injected.includes('main') && injected.includes('sidebar.panellist'), 'waited for both slots');

  const styleTag = document.querySelector('style[data-plugin-css="@local/dsh-planner/planbook.css"]');
  assert.ok(styleTag, 'stylesheet injected');
  assert.match(styleTag.textContent, /\.pb-root/);

  // Render the registration exactly as the slot owner would.
  const panelProps = mainEntry.options.inject();
  const container2 = document.createElement('div');
  document.body.appendChild(container2);
  const root2 = createRoot(container2);
  await act(async () => {
    root2.render(h(mainEntry.component, panelProps));
  });
  await settle();
  await settle();
  const panelHtml = container2.innerHTML;
  assert.match(panelHtml, /pb-root/, 'panel markup rendered');
  assert.match(panelHtml, /pb-rail/);
  const sidebarHtml = document.createElement('div');
  const root3 = createRoot(sidebarHtml);
  await act(async () => {
    root3.render(h(sidebarEntry.component, { size: 20, active: false }));
  });
  await settle();
  assert.match(sidebarHtml.innerHTML, /svg/, 'sidebar icon renders an svg');

  await act(async () => {
    root2.unmount();
    root3.unmount();
  });
  container2.remove();
  envelopeFacts = { registrations: registrations.length, injected: injected.length, style: styleTag.textContent.length };
} catch (error) {
  envelopeError = error;
}

check('the built client.js registers locale, styles, slots and renders its panel', () => {
  if (envelopeError) throw envelopeError;
  assert.ok(envelopeFacts.registrations >= 2);
  assert.ok(envelopeFacts.style > 1000, 'stylesheet has real rules');
});

// ------------------------------------------------------- first-run empty state

let emptyError = null;
let emptyFacts = null;
try {
  const emptyDir = mkdtempSync(join(tmpdir(), 'planner-dom-empty-'));
  const emptyStore = new PlannerStore({ stateDir: emptyDir });
  const emptyRoutes = new Map();
  registerRoutes(
    {
      connection: {
        fetch: {
          register(definition) {
            for (const method of definition.methods) emptyRoutes.set(`${definition.path} ${method}`, definition);
            return () => {};
          },
        },
      },
    },
    { store: emptyStore, writer: { complete: async () => ({ text: '# x', model: 'm' }) } },
  );
  globalThis.fetch = makeFetch(emptyRoutes);

  const container3 = document.createElement('div');
  document.body.appendChild(container3);
  const root3 = createRoot(container3);
  await act(async () => {
    root3.render(h(PlanbookPage, { t, getLocale: () => 'zh', closePanel: () => {} }));
  });
  for (let index = 0; index < 20; index += 1) await settle();

  const emptyText = container3.textContent.replace(/\s+/g, ' ');
  const emptyNavItems = [...container3.querySelectorAll('.pb-nav-item')];
  const emptyNav = (label) => emptyNavItems.find((node) => node.textContent.includes(label));

  assert.match(emptyText, /今日工作台/, 'shell renders with no data');
  assert.match(emptyText, /还没有安排|没有遗留任务/, 'empty day is explained, not faked');
  assert.match(emptyText, /在课题页把课题设为「当前重点」/, 'empty focus rail explains how to pin');

  const quickAdd = container3.querySelector('input[placeholder="快速添加临时任务，回车保存"]');
  assert.ok(quickAdd, 'quick add available on a fresh install');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
    setter.call(quickAdd, '第一个任务');
    quickAdd.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  await act(async () => {
    quickAdd.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
  for (let index = 0; index < 20; index += 1) await settle();
  const createdFirst = emptyStore.state.tasks.some((task) => task.title === '第一个任务');

  await act(async () => {
    emptyNav('研究课题').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  for (let index = 0; index < 10; index += 1) await settle();
  const topicsEmptyText = container3.textContent.replace(/\s+/g, ' ');
  assert.match(topicsEmptyText, /还没有课题/, 'topics page empty state');

  await act(async () => {
    emptyNav('日报').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  for (let index = 0; index < 10; index += 1) await settle();
  assert.ok(
    [...container3.querySelectorAll('button')].some((node) => /创建这一天的日报|写日报/.test(node.textContent)),
    'daily page still offers a manual create entry',
  );

  await act(async () => {
    root3.unmount();
  });
  container3.remove();
  rmSync(emptyDir, { recursive: true, force: true });
  emptyFacts = { createdFirst };
} catch (error) {
  emptyError = error;
}

check('a fresh install renders empty states and accepts its first task', () => {
  if (emptyError) throw emptyError;
  assert.ok(emptyFacts.createdFirst, 'the first task was created through the UI');
});

await act(async () => {
  root.unmount();
});
rmSync(stateDir, { recursive: true, force: true });

// ------------------------------------------------------------------ report

let failed = 0;
for (const result of results) {
  if (result.ok) {
    console.log(`✔ ${result.name}`);
  } else {
    failed += 1;
    console.log(`✖ ${result.name}`);
    console.log(`  ${result.error?.message ?? result.error}`);
  }
}
console.log(`\nDOM tests: ${results.length - failed}/${results.length} passed`);
if (failed > 0) process.exitCode = 1;
