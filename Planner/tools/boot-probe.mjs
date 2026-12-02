#!/usr/bin/env node
/**
 * Boot the composed DSH profile through the *packaged* loader and report whether
 * the Planbook host half activates — without starting the desktop app.
 *
 * This reproduces the application's mount path (bundle layers → plugin rows →
 * real `connection`/`webServer` services) inside a temporary DSH home, so a
 * plugin that fails during `apply()` is reported with its exact error instead of
 * only a missing health route.
 *
 * Run with Electron's Node mode (set DSH_INSTALL_ANCHOR to the packaged dsh):
 *   $env:DSH_INSTALL_ANCHOR="<DSH install dir>\resources\app.asar\dsh\package.json"
 *   $env:ELECTRON_RUN_AS_NODE=1; & "<DSH install dir>\DeepSeek Harness.exe" tools/boot-probe.mjs
 *
 * Options (environment):
 *   DSH_INSTALL_ANCHOR  path to the packaged dsh package.json
 *   DSH_PROBE_PROFILE   profile name to compose (default: the active profile or desktop)
 *   DSH_PROBE_HOME      Harness home holding the profile (default: ~/.dsh)
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ANCHOR = process.env.DSH_INSTALL_ANCHOR ?? '';
const REAL_HOME = process.env.DSH_PROBE_HOME ?? join(homedir(), '.dsh');
const PROFILE = process.env.DSH_PROBE_PROFILE ?? process.env.DSH_PROFILE ?? 'desktop';
const PACKAGE_NAME = '@local/dsh-planner';

if (!ANCHOR || !existsSync(ANCHOR)) {
  console.error(`✖ packaged dsh not found at ${ANCHOR}`);
  console.error('  Set DSH_INSTALL_ANCHOR, or run this once with the Electron binary:');
  console.error('  $env:ELECTRON_RUN_AS_NODE=1; & "D:\\dsh\\DeepSeek Harness.exe" tools/boot-probe.mjs');
  process.exit(1);
}

const home = mkdtempSync(join(tmpdir(), 'dsh-boot-probe-'));
const credentials = join(REAL_HOME, '.credentials.yaml');
if (existsSync(credentials)) copyFileSync(credentials, join(home, '.credentials.yaml'));
mkdirSync(join(home, 'sessions'), { recursive: true });
mkdirSync(join(home, 'storages'), { recursive: true });
process.env.DSH_HOME = home;
process.env.DSH_TELEMETRY_DISABLED = '1';

const req = createRequire(ANCHOR);
const { loadProfile, readProfilePatches, createRuntimeResolution, PluginPackages, boot } = await import(
  pathToFileURL(req.resolve('@deepseek-ai/dsh-app-boot')).href
);

const profile = loadProfile('dsh', PROFILE, ANCHOR, REAL_HOME, { userLayer: true });
console.log(`profile ${PROFILE}: ${profile.layers.length} bundle layers`);
for (const layer of profile.layers) console.log(`  - ${layer.packageName}`);

const profileContext = {
  name: 'boot-probe',
  dir: profile.dir,
  patchPath: profile.patchPath,
  installAnchor: ANCHOR,
  startedBundles: profile.layers.map((layer) => layer.packageName),
  cwd: process.cwd(),
  home,
  overlays: [],
  telemetryDisabledEnv: '1',
};

const patches = readProfilePatches('boot-probe', profileContext, profile);
const resolution = await createRuntimeResolution({ installAnchor: ANCHOR, profile });
const rootConfig = join(profile.dir, 'cordis.yml');

let hostCtx = null;
let failure = '';
try {
  hostCtx = await boot('boot-probe', rootConfig, patches, async (ctx) => {
    await ctx.plugin(PluginPackages, { resolution });
    const cmdline = await import(pathToFileURL(req.resolve('@deepseek-ai/dsh-cmdline')).href);
    cmdline.provideCmdline(ctx, { args: [], exit: () => {}, ready: { onReady: () => () => {} } });
  });
} catch (error) {
  failure = String(error?.message ?? error);
}

await new Promise((resolve) => setTimeout(resolve, 5000));

const activationFile = join(home, 'planner', 'activation.log');
let activation = '';
try {
  activation = readFileSync(activationFile, 'utf8');
} catch {
  activation = '';
}

const activated = /apply-exit/.test(activation) && /webserver-registered/.test(activation);
const plannerFailed = failure.includes(PACKAGE_NAME) || failure.includes('planner');

if (failure && plannerFailed) {
  console.error(`\n✖ ${PACKAGE_NAME} failed to activate:`);
  const line = failure.split('\n').find((entry) => entry.includes('planner'));
  console.error(`  ${line ?? failure.split('\n')[0]}`);
} else if (failure) {
  console.error(`\n! other rows failed while this probe booted (not necessarily the plugin):`);
  console.error(failure.split('\n').slice(0, 6).join('\n'));
}

console.log(`\nactivation log (${activated ? 'complete' : 'incomplete'}):`);
console.log(activation.trim() === '' ? '  (no activation log written)' : activation.trim().split('\n').map((line) => `  ${line}`).join('\n'));

try {
  await hostCtx?.fiber?.dispose?.();
} catch {
  /* best effort */
}
rmSync(home, { recursive: true, force: true });

if (activated) {
  console.log(`\n✔ ${PACKAGE_NAME} activated: API routes and /planner/health registered.`);
  process.exit(0);
}
console.error(`\n✖ ${PACKAGE_NAME} did not finish activation.`);
process.exit(1);
