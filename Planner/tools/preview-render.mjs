#!/usr/bin/env node
/**
 * Headless visual check: builds one self-contained HTML per page (inline bundle
 * + in-page API shim over the real host modules and demo data) and screenshots
 * it with headless Chrome via file://, which needs no server.
 *
 * Usage: node tools/preview-render.mjs [page ...] [--dark] [--width=1440] [--height=960]
 * Output: .build/shots/<page>.png
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { createPreviewData } from '../test/preview/seed.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const pages = args.filter((value) => !value.startsWith('--'));
const dark = args.includes('--dark');
const width = Number((args.find((value) => value.startsWith('--width=')) ?? '--width=1440').split('=')[1]);
const height = Number((args.find((value) => value.startsWith('--height=')) ?? '--height=960').split('=')[1]);
const shotPages = pages.length > 0 ? pages : ['today', 'calendar', 'tasks', 'topics', 'daily', 'reports', 'settings'];
const buildDir = join(root, '.build');

// --------------------------------------------------------------- demo state

mkdirSync(buildDir, { recursive: true });
const preview = createPreviewData();
writeFileSync(join(buildDir, 'preview-state.json'), JSON.stringify(preview), 'utf8');

function esbuildCommand() {
  const scoped = join(root, 'node_modules', '@esbuild');
  if (existsSync(scoped)) {
    for (const entry of readdirSync(scoped)) {
      const candidate = join(scoped, entry, process.platform === 'win32' ? 'esbuild.exe' : 'esbuild');
      if (existsSync(candidate)) return { command: candidate, shell: false };
    }
  }
  const shim = join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'esbuild.cmd' : 'esbuild');
  if (existsSync(shim)) return { command: shim, shell: process.platform === 'win32' };
  throw new Error('esbuild not found');
}

const launcher = esbuildCommand();
const bundleFile = join(buildDir, 'preview-static.js');
const build = spawnSync(
  launcher.command,
  [
    'test/preview/static-entry.jsx',
    '--bundle',
    '--format=iife',
    '--platform=browser',
    '--target=chrome110',
    '--jsx=transform',
    '--jsx-factory=h',
    '--jsx-fragment=Fragment',
    '--define:process.env.NODE_ENV="production"',
    `--outfile=${bundleFile}`,
    '--log-level=warning',
  ],
  { cwd: root, stdio: 'inherit', shell: launcher.shell },
);
if (build.status !== 0) throw new Error(`esbuild exited with ${build.status}`);

const themeCss = readFileSync(join(root, 'test/preview/theme.css'), 'utf8');
const bundle = readFileSync(bundleFile, 'utf8');
const shotsDir = join(buildDir, 'shots');
mkdirSync(shotsDir, { recursive: true });

const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);
const chrome = chromeCandidates.find((candidate) => existsSync(candidate));
if (!chrome) throw new Error('Chrome/Edge not found; set CHROME_PATH');

const dshHome = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh');
const pythonCandidates = [
  process.env.PYTHON,
  join(dshHome, 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'python', 'python.exe'),
].filter(Boolean);
const python = pythonCandidates.find((candidate) => existsSync(candidate));

const written = [];
for (const page of shotPages) {
  const html = `<!doctype html>
<html lang="${dark ? 'zh' : 'zh'}">
<head>
<meta charset="utf-8">
<title>Planbook preview — ${page}</title>
<style>${themeCss}</style>
</head>
<body>
<div id="app"></div>
<script>window.__PREVIEW_PAGE__=${JSON.stringify(page)};window.__PREVIEW_THEME__=${JSON.stringify(dark ? 'dark' : 'light')};</script>
<script>${bundle}</script>
</body>
</html>`;
  const htmlFile = join(buildDir, `preview-${page}${dark ? '-dark' : ''}.html`);
  writeFileSync(htmlFile, html, 'utf8');

  const out = join(shotsDir, `${page}${dark ? '-dark' : ''}.png`);
  rmSync(out, { force: true });
  const profileDir = join(buildDir, 'chrome-profiles', `${page}${dark ? '-dark' : ''}`);
  rmSync(profileDir, { recursive: true, force: true });
  mkdirSync(profileDir, { recursive: true });
  console.log(`capturing ${page}…`);
  const result = spawnSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--allow-file-access-from-files',
      '--force-device-scale-factor=1',
      `--window-size=${width},${height}`,
      `--user-data-dir=${profileDir}`,
      '--virtual-time-budget=6000',
      '--timeout=15000',
      `--screenshot=${out}`,
      pathToFileURL(htmlFile).href,
    ],
    { stdio: 'ignore', timeout: 45_000 },
  );
  if (result.status !== 0 || !existsSync(out)) {
    console.error(`failed to capture ${page} (chrome exit ${result.status}, signal ${result.signal})`);
    continue;
  }
  written.push({ page, out, size: statSync(out).size });
}

console.log(`\n${written.length}/${shotPages.length} screenshots in ${shotsDir}`);
for (const entry of written) console.log(`  ${entry.page.padEnd(9)} ${(entry.size / 1024).toFixed(0)} KiB  ${entry.out}`);

if (python && written.length > 0) {
  const script = `from PIL import Image
import sys, json
for path in sys.argv[1:]:
    im = Image.open(path).convert('RGB')
    colors = sorted(im.getcolors(1000000), reverse=True)
    print(f"  {path.split(chr(92))[-1]}: {im.size[0]}x{im.size[1]}, {len(colors)} colors, bg={colors[0][1]}, coverage={100-round(colors[0][0]*100/(im.size[0]*im.size[1]))}%")
`;
  console.log('pixel stats:');
  spawnSync(python, ['-c', script, ...written.map((entry) => entry.out)], { stdio: 'inherit' });
}
process.exit(written.length === shotPages.length ? 0 : 1);