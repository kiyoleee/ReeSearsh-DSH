#!/usr/bin/env node
/**
 * Post-install liveness check: confirms the host half mounted in the running
 * DSH process by asking its public `/planner/health` route.
 *
 * Usage: node tools/health-check.mjs [port|url]
 */
const explicit = process.argv[2] ?? process.env.DSH_WEB_URL ?? process.env.DSH_WEB_PORT;
if (!explicit) {
  console.error('Usage: node tools/health-check.mjs <url|port>');
  console.error('  Use the URL DSH shows in its window, e.g. http://127.0.0.1:39412');
  process.exit(2);
}
const target = String(explicit);
const url = /^\d+$/.test(target) ? `http://127.0.0.1:${target}/planner/health` : `${target.replace(/\/$/, '')}/planner/health`;

try {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const text = await response.text();
  if (!response.ok) {
    console.error(`✖ ${url} → HTTP ${response.status}`);
    console.error('  The planner bundle is installed but not composed in the running process.');
    console.error('  Restart DSH (fully quit and reopen), then run this check again.');
    process.exitCode = 1;
  } else {
    let payload = null;
    try {
      payload = JSON.parse(text);
    } catch {
      /* keep the raw body */
    }
    console.log(`✔ ${url} → HTTP ${response.status}`);
    if (payload) {
      console.log(`  plugin: ${payload.plugin}`);
      console.log(`  state:  ${payload.stateFile}`);
      console.log(`  counts: ${JSON.stringify(payload.counts)}`);
    } else {
      console.log(text.slice(0, 400));
    }
    if (!payload?.ok) process.exitCode = 1;
  }
} catch (error) {
  console.error(`✖ cannot reach ${url}: ${error instanceof Error ? error.message : String(error)}`);
  console.error('  Is DSH running? Start it (or restart it after installing the bundle) and retry.');
  process.exitCode = 1;
}
