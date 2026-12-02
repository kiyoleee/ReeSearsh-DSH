const ROOT = '/api/zotero';

function errorFromPayload(payload, status) {
  const message = payload?.error?.message ?? payload?.message ?? `Request failed (HTTP ${status})`;
  const error = new Error(message);
  error.status = status;
  error.code = payload?.error?.code;
  return error;
}

async function request(path, options = {}) {
  const response = await fetch(`${ROOT}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      accept: 'application/json',
      ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...options.headers,
    },
  });
  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : undefined;
  } catch {
    payload = undefined;
  }
  if (!response.ok) throw errorFromPayload(payload, response.status);
  return payload;
}

function jsonPost(path, body, signal) {
  return request(path, { method: 'POST', body: JSON.stringify(body), signal });
}

async function* analyzeStream(body, signal) {
  const response = await fetch(`${ROOT}/analyze`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const text = await response.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      payload = undefined;
    }
    throw errorFromPayload(payload, response.status);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Streaming is not available in this browser.');
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf('\n\n');
      while (boundary >= 0) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const dataLines = frame
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart());
        if (dataLines.length > 0) {
          let payload;
          try {
            payload = JSON.parse(dataLines.join('\n'));
          } catch {
            payload = undefined;
          }
          if (payload) yield payload;
        }
        boundary = buffer.indexOf('\n\n');
      }
    }
    const tail = buffer.trim();
    if (tail.startsWith('data:')) {
      try {
        const payload = JSON.parse(tail.slice(5).trimStart());
        if (payload) yield payload;
      } catch {
        // Ignore a truncated final frame.
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The stream may already be closed.
    }
  }
}

export const api = {
  status: () => request('/status'),
  library: (refresh = false) => request(`/library${refresh ? '?refresh=1' : ''}`),
  item: (key) => request(`/item?key=${encodeURIComponent(key)}`),
  fulltext: (key) => request(`/fulltext?key=${encodeURIComponent(key)}`),
  state: (paperKey) => request(`/state?paperKey=${encodeURIComponent(paperKey)}`),
  saveState: (paperKey, patch) => jsonPost('/state', { paperKey, patch }),
  addAnnotation: (paperKey, annotation) => jsonPost('/annotation', { paperKey, action: 'add', annotation }),
  updateAnnotation: (paperKey, id, annotation) => jsonPost('/annotation', { paperKey, action: 'update', id, annotation }),
  deleteAnnotation: (paperKey, id) => jsonPost('/annotation', { paperKey, action: 'delete', id }),
  addTerm: (paperKey, entry) => jsonPost('/glossary', { paperKey, action: 'add', entry }),
  updateTerm: (paperKey, id, entry) => jsonPost('/glossary', { paperKey, action: 'update', id, entry }),
  deleteTerm: (paperKey, id) => jsonPost('/glossary', { paperKey, action: 'delete', id }),
  listArchive: (paperKey) => jsonPost('/archive', { paperKey, action: 'list' }),
  saveArchive: (paperKey, kind, title) => jsonPost('/archive', { paperKey, action: 'save', kind, title }),
  restoreArchive: (paperKey, id) => jsonPost('/archive', { paperKey, action: 'restore', id }),
  deleteArchive: (paperKey, id) => jsonPost('/archive', { paperKey, action: 'delete', id }),
  clearArchive: (paperKey, automaticOnly = false) => jsonPost('/archive', { paperKey, action: 'clear', automaticOnly }),
  models: () => request('/models'),
  background: (key) => request(`/background?key=${encodeURIComponent(key)}`),
  citations: (key) => request(`/citations?key=${encodeURIComponent(key)}`),
  saveSettings: (settings) => jsonPost('/settings', settings),
  analyzeStream,
  pdfUrl: (key) => `${ROOT}/pdf?key=${encodeURIComponent(key)}`,
  exportUrl: (key) => `${ROOT}/export?key=${encodeURIComponent(key)}`,
  workerUrl: `${ROOT}/pdf.worker.mjs`,
};

export function errorMessage(error) {
  if (!error) return '';
  if (error.name === 'AbortError') return '';
  return error.message ?? String(error);
}
