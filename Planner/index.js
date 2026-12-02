/**
 * Planbook — host half.
 *
 * Owns the durable plan (research topics, recurring plan rules, one-off tasks,
 * per-date occurrence records, hand-written daily logs, saved reviews), exposes
 * it through `/api/planner/*`, reads and writes the Markdown progress files in
 * the topic folders the user chose, and optionally asks the profile's model for
 * a review pass over already-recorded facts.
 */
// First import on purpose: it starts the activation log before the rest of the
// module graph is evaluated, so an import failure is distinguishable from a row
// that never mounted.
import { activation } from './src/host/activation.js';
import { registerRoutes } from './src/host/routes.js';
import { PlannerStore } from './src/host/store.js';
import { ReportWriter } from './src/host/writer.js';

export const name = 'planner';
export const inject = ['connection'];

activation('module-imported', `pid=${process.pid}`);

export function apply(ctx, rawConfig = {}) {
  activation('apply-enter', `keys=${Object.keys(rawConfig ?? {}).join(',')}`);
  try {
    const config = {
      stateDir: '',
      stateFile: '',
      topicsRoot: '',
      provider: '',
      model: '',
      maxOutputTokens: 3200,
      weekStartsOn: 1,
      ...rawConfig,
    };

    const store = new PlannerStore(config);
    const writer = new ReportWriter(ctx, config);
    activation('store-ready', `file=${store.file}`);

    if (config.topicsRoot && !store.state.settings.topicsRoot) {
      try {
        store.setSettings({ topicsRoot: String(config.topicsRoot) });
      } catch {
        /* an invalid suggestion must not stop the plugin from mounting */
      }
    }

    ctx.effect(() => registerRoutes(ctx, { store, writer }), 'planner: /api/planner routes');
    activation('api-routes-registered');

    // Liveness for diagnostics; exposes counts but no plan content.
    ctx.inject(['webServer'], (webCtx) => {
      activation('webserver-available');
      webCtx.effect(
        () =>
          webCtx.webServer.register({
            kind: 'exact',
            path: '/planner/health',
            handler: async (_request, response) => {
              response.writeHead(200, {
                'content-type': 'application/json; charset=utf-8',
                'cache-control': 'no-store',
              });
              response.end(JSON.stringify({ ok: true, plugin: name, stateFile: store.file, counts: store.counts() }));
            },
          }),
        'planner: health route',
      );
      activation('webserver-registered');
    });

    activation('apply-exit');
  } catch (error) {
    activation('apply-error', String(error?.stack ?? error).replace(/\s+/g, ' ').slice(0, 4000));
    throw error;
  }
}