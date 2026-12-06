/** Browser-side client for the Planbook host routes. */

const ROOT = '/api/planner';

function errorFromPayload(payload, status) {
  const message = payload?.error ?? payload?.message ?? `Request failed (HTTP ${status})`;
  const error = new Error(message);
  error.status = status;
  error.code = payload?.code;
  return error;
}

async function request(path, { method = 'GET', body } = {}) {
  const response = await fetch(`${ROOT}${path}`, {
    method,
    credentials: 'include',
    headers: {
      accept: 'application/json',
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await response.text();
  let payload;
  try {
    payload = raw ? JSON.parse(raw) : undefined;
  } catch {
    payload = undefined;
  }
  if (!response.ok) throw errorFromPayload(payload, response.status);
  return payload;
}

const post = (path, body) => request(path, { method: 'POST', body: body ?? {} });
const q = (params) =>
  Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');

export const api = {
  bootstrap: () => request('/bootstrap'),
  period: (from, to) => request(`/period?${q({ from, to })}`),
  stats: (from, to) => request(`/stats?${q({ from, to })}`),
  day: (date) => request(`/day?${q({ date })}`),

  addTask: (body) => post('/task', body),
  updateTask: (body) => post('/task/update', body),
  setTaskStatus: (id, status, note) => post('/task/status', { id, status, note }),
  setTaskNote: (id, note) => post('/task/note', { id, note }),
  deferTask: (id, date) => post('/task/defer', { id, date }),
  deleteTask: (id) => post('/task/delete', { id }),

  addRoutine: (body) => post('/routine', body),
  updateRoutine: (body) => post('/routine/update', body),
  toggleRoutine: (id, active) => post('/routine/toggle', { id, active }),
  deleteRoutine: (id, purge) => post('/routine/delete', { id, purge }),

  instance: (body) => post('/instance', body),

  saveDaily: (body) => post('/daily', body),
  setRestDay: (body) => post('/day/rest', body),
  deleteDaily: (date) => post('/daily/delete', { date }),

  addTopic: (body) => post('/topic', body),
  updateTopic: (body) => post('/topic/update', body),
  deleteTopic: (id) => post('/topic/delete', { id }),
  focusTopic: (id, focus) => post('/topic/focus', { id, focus }),
  suggestFolder: (name) => post('/topic/suggest-folder', { name }),
  initTopic: (topic) => post('/topic/init', { topic }),
  revealTopic: (topic) => post('/topic/reveal', { topic }),

  topicFiles: (topic) => request(`/topic/files?${q({ topic })}`),
  topicFile: (topic, path) => request(`/topic/file?${q({ topic, path })}`),
  saveTopicFile: (body) => post('/topic/file', body),
  createTopicFile: (body) => post('/topic/file/create', body),
  appendTopic: (body) => post('/topic/append', body),
  dirs: (path) => request(`/dirs?${q({ path })}`),

  preview: (kind, anchor) => request(`/report/preview?${q({ kind, anchor })}`),
  generate: (body) => post('/report/generate', body),
  saveReport: (body) => post('/report/save', body),
  deleteReport: (id) => post('/report/delete', { id }),
  listReports: (kind) => request(`/report/list?${q({ kind })}`),

  plan: (kind, anchor) => request(`/plan?${q({ kind, anchor })}`),
  savePlan: (body) => post('/plan/save', body),
  deletePlan: (id) => post('/plan/delete', { id }),
  listPlans: (kind) => request(`/plan/list?${q({ kind })}`),

  settings: (body) => post('/settings', body),
  backup: () => request('/backup'),
  restore: (state) => post('/restore', state),
};