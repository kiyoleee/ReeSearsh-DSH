/**
 * DSH Zotero Paper Reader — Host half.
 *
 * Reads a running Zotero 7 library through its local read-only API, serves
 * paper metadata/PDF bytes to the browser, persists local highlights and notes,
 * and streams paper analysis through the profile's configured DSH model.
 */
import { PaperAnalyzer } from './src/host/analysis.js';
import { ResearchService } from './src/host/research.js';
import { registerRoutes } from './src/host/routes.js';
import { StateStore } from './src/host/state.js';
import { ZoteroClient } from './src/host/zotero.js';

export const name = 'zotero-reader';
export const inject = ['connection'];

export function apply(ctx, rawConfig = {}) {
  const config = {
    apiBase: 'http://127.0.0.1:23119',
    maxPaperChars: 60_000,
    requestTimeoutMs: 15_000,
    researchTimeoutMs: 12_000,
    maxOutputTokens: 4096,
    ...rawConfig,
  };

  const zotero = new ZoteroClient(config);
  const store = new StateStore(config);
  const research = new ResearchService(config);
  const analyzer = new PaperAnalyzer(ctx, { zotero, store, research, config });

  ctx.effect(
    () => registerRoutes(ctx, { zotero, store, research, analyzer, config }),
    'zotero-reader: /api/zotero routes',
  );

  // A small unauthenticated liveness endpoint is useful when the Web UI itself
  // cannot be inspected; it exposes no library data or credentials.
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: '/zotero-reader/health',
      handler: async (_request, response) => {
        let zoteroStatus;
        try {
          zoteroStatus = await zotero.status();
        } catch (error) {
          zoteroStatus = { ok: false, error: error instanceof Error ? error.message : String(error) };
        }
        response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        response.end(JSON.stringify({
          ok: true,
          plugin: name,
          apiBase: zotero.apiBase,
          stateFile: store.file,
          zotero: zoteroStatus,
        }));
      },
    }), 'zotero-reader: health route');
  });
}
