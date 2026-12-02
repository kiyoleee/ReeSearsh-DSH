/** Exact `/api/zotero/*` Fetch routes used by the browser half. */
import { readFile } from 'node:fs/promises';
import { errorResponse, HttpError, jsonResponse, readJson } from './util.js';

const ROUTE_PREFIX = '/api/zotero';

function queryOf(request) {
  return new URL(request.url).searchParams;
}

function requireString(params, name) {
  const value = params.get(name);
  if (typeof value !== 'string' || value.length === 0) throw new HttpError(`${name} is required`, 400);
  return value;
}

function sseResponse(run) {
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({
    async start(controller) {
      const send = (event) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          // The client disconnected; the generation loop observes its abort signal.
        }
      };
      try {
        await run(send);
      } catch (error) {
        send({
          type: 'error',
          message: error instanceof Error ? error.message : String(error),
          code: error?.code,
        });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed by the client.
        }
      }
    },
  }), {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    },
  });
}

function registerJson(ctx, path, methods, handler) {
  return ctx.connection.fetch.register({
    path,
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

export function registerRoutes(ctx, services) {
  const { zotero, store, research, analyzer, config } = services;
  const disposers = [];

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/status`, ['GET'], async (request) => {
    return jsonResponse(await zotero.status(request.signal));
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/library`, ['GET'], async (request) => {
    const params = queryOf(request);
    return jsonResponse(await zotero.library({
      force: params.get('refresh') === '1',
      signal: request.signal,
    }));
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/item`, ['GET'], async (request) => {
    const params = queryOf(request);
    const key = requireString(params, 'key');
    const detail = await zotero.item(key, { signal: request.signal });
    return jsonResponse(detail);
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/fulltext`, ['GET'], async (request) => {
    const params = queryOf(request);
    const key = requireString(params, 'key');
    const result = await zotero.fulltext(key, { signal: request.signal });
    return jsonResponse({ key, ...result, content: result.content.slice(0, 260_000) });
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/state`, ['GET', 'POST'], async (request) => {
    if (request.method === 'GET') {
      const key = requireString(queryOf(request), 'paperKey');
      return jsonResponse(store.snapshot(key));
    }
    const body = await readJson(request);
    const key = String(body.paperKey ?? '');
    if (!key) throw new HttpError('paperKey is required', 400);
    return jsonResponse(await store.patch(key, body.patch ?? body));
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/annotation`, ['POST'], async (request) => {
    const body = await readJson(request);
    const key = String(body.paperKey ?? '');
    if (!key) throw new HttpError('paperKey is required', 400);
    const action = body.action ?? 'add';
    if (action === 'add') {
      return jsonResponse(await store.addAnnotation(key, body.annotation ?? {}));
    }
    if (action === 'update') {
      return jsonResponse(await store.updateAnnotation(key, String(body.id ?? ''), body.annotation ?? {}));
    }
    if (action === 'delete') {
      return jsonResponse({ state: await store.deleteAnnotation(key, String(body.id ?? '')) });
    }
    throw new HttpError(`Unknown annotation action: ${action}`, 400);
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/glossary`, ['POST'], async (request) => {
    const body = await readJson(request);
    const key = String(body.paperKey ?? '');
    if (!key) throw new HttpError('paperKey is required', 400);
    const action = body.action ?? 'add';
    if (action === 'add') return jsonResponse(await store.addGlossaryEntry(key, body.entry ?? {}));
    if (action === 'update') {
      return jsonResponse(await store.updateGlossaryEntry(key, String(body.id ?? ''), body.entry ?? {}));
    }
    if (action === 'delete') {
      return jsonResponse({ state: await store.deleteGlossaryEntry(key, String(body.id ?? '')) });
    }
    throw new HttpError(`Unknown glossary action: ${action}`, 400);
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/archive`, ['POST'], async (request) => {
    const body = await readJson(request);
    const key = String(body.paperKey ?? '');
    if (!key) throw new HttpError('paperKey is required', 400);
    const action = body.action ?? 'list';
    if (action === 'list') return jsonResponse({ archive: store.snapshot(key).archive });
    if (action === 'save') {
      return jsonResponse(await store.archiveNow(key, { kind: body.kind, title: body.title, note: body.note }));
    }
    if (action === 'restore') {
      return jsonResponse(await store.restoreArchive(key, String(body.id ?? '')));
    }
    if (action === 'delete') {
      return jsonResponse({ state: await store.deleteArchive(key, String(body.id ?? '')) });
    }
    if (action === 'clear') {
      return jsonResponse({ state: await store.clearArchive(key, { automaticOnly: body.automaticOnly === true }) });
    }
    throw new HttpError(`Unknown archive action: ${action}`, 400);
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/analysis`, ['GET'], async (request) => {
    const key = requireString(queryOf(request), 'paperKey');
    return jsonResponse(store.snapshot(key));
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/settings`, ['POST'], async (request) => {
    const body = await readJson(request);
    const settings = await store.setSettings(body);
    analyzer.modelCache = undefined;
    return jsonResponse({ settings });
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/models`, ['GET'], async () => {
    const catalog = await analyzer.providersAndModels();
    let current;
    try {
      current = analyzer.ctx.get('agentDefaultModel')?.currentSelection?.();
    } catch {
      current = undefined;
    }
    return jsonResponse({ ...catalog, current, stored: store.state.settings ?? {} });
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/background`, ['GET'], async (request) => {
    const key = requireString(queryOf(request), 'key');
    const detail = await zotero.item(key, { signal: request.signal });
    const attachment = detail.attachments?.find((entry) => entry.available) ?? detail.attachments?.[0];
    let fulltext = '';
    if (attachment) {
      try {
        fulltext = (await zotero.fulltext(attachment.key, { signal: request.signal })).content;
      } catch {
        fulltext = '';
      }
    }
    if (!fulltext) fulltext = detail.item?.abstractNote ?? '';
    const background = await research.background(detail, { fulltext, signal: request.signal });
    return jsonResponse(background);
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/citations`, ['GET'], async (request) => {
    const key = requireString(queryOf(request), 'key');
    const detail = await zotero.item(key, { signal: request.signal });
    const attachment = detail.attachments?.find((entry) => entry.available) ?? detail.attachments?.[0];
    let fulltext = '';
    if (attachment) {
      try {
        fulltext = (await zotero.fulltext(attachment.key, { signal: request.signal })).content;
      } catch {
        fulltext = '';
      }
    }
    if (!fulltext) fulltext = detail.item?.abstractNote ?? '';
    const citations = await research.citations(detail, { fulltext, signal: request.signal });
    return jsonResponse(citations);
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/analyze`, ['POST'], async (request) => {
    const body = await readJson(request);
    const key = String(body.paperKey ?? '');
    if (!key) throw new HttpError('paperKey is required', 400);
    const signal = request.signal;
    return sseResponse(async (send) => {
      for await (const event of analyzer.analyze({ ...body, paperKey: key }, signal)) {
        if (signal.aborted) break;
        send(event);
      }
    });
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/export`, ['GET'], async (request) => {
    const key = requireString(queryOf(request), 'key');
    const detail = await zotero.item(key, { signal: request.signal });
    const markdown = store.exportMarkdown(detail, detail.annotations ?? []);
    return new Response(markdown, {
      headers: {
        'content-type': 'text/markdown; charset=utf-8',
        'content-disposition': `attachment; filename="${encodeURIComponent(detail.item.title.slice(0, 80))}.md"`,
        'cache-control': 'no-store',
      },
    });
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/pdf`, ['GET'], async (request) => {
    const key = requireString(queryOf(request), 'key');
    const pdf = await zotero.pdf(key, { signal: request.signal });
    const range = request.headers.get('range');
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/u.exec(range.trim());
      if (match) {
        const size = pdf.buffer.length;
        const start = match[1] === '' ? Math.max(0, size - Number(match[2] || 0)) : Number(match[1]);
        const end = match[1] === '' || match[2] === '' ? size - 1 : Math.min(size - 1, Number(match[2]));
        if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < size) {
          const chunk = pdf.buffer.subarray(start, end + 1);
          return new Response(chunk, {
            status: 206,
            headers: {
              'content-type': 'application/pdf',
              'content-length': String(chunk.length),
              'content-range': `bytes ${start}-${end}/${size}`,
              'accept-ranges': 'bytes',
              'cache-control': 'private, max-age=300',
            },
          });
        }
      }
    }
    return new Response(pdf.buffer, {
      headers: {
        'content-type': 'application/pdf',
        'content-length': String(pdf.buffer.length),
        'accept-ranges': 'bytes',
        'cache-control': 'private, max-age=300',
        'content-disposition': `inline; filename="${encodeURIComponent(pdf.filename)}"`,
      },
    });
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/pdf.worker.mjs`, ['GET'], async () => {
    const workerUrl = new URL('../../assets/pdf.worker.min.mjs', import.meta.url);
    const bytes = await readFile(workerUrl);
    return new Response(bytes, {
      headers: {
        'content-type': 'text/javascript; charset=utf-8',
        'content-length': String(bytes.length),
        'cache-control': 'public, max-age=86400',
      },
    });
  }));

  disposers.push(registerJson(ctx, `${ROUTE_PREFIX}/health`, ['GET'], async () => {
    return jsonResponse({
      ok: true,
      routePrefix: ROUTE_PREFIX,
      stateFile: store.file,
      apiBase: zotero.apiBase,
      dataDir: zotero.dataDir,
      maxPaperChars: config.maxPaperChars ?? 60000,
    });
  }));

  return () => {
    for (const dispose of disposers) {
      try {
        dispose();
      } catch {
        // Disposal is best-effort during profile unload.
      }
    }
  };
}

export { ROUTE_PREFIX };
