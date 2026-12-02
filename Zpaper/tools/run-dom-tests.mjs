#!/usr/bin/env node
/**
 * Run the two DOM tests, which import .jsx and therefore need bundling first.
 *
 * esbuild is invoked with inherited stdio (see tools/build.mjs for why), then
 * each bundled test runs as a normal node process.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';

function esbuildBinary() {
  const scoped = join(root, 'node_modules', '@esbuild');
  if (existsSync(scoped)) {
    for (const entry of readdirSync(scoped)) {
      for (const name of isWindows ? ['esbuild.exe'] : ['esbuild']) {
        const candidate = join(scoped, entry, name);
        if (existsSync(candidate)) return { command: candidate, shell: false };
      }
      const binCandidate = join(scoped, entry, 'bin', 'esbuild');
      if (existsSync(binCandidate)) return { command: binCandidate, shell: false };
    }
  }
  const shim = join(root, 'node_modules', '.bin', isWindows ? 'esbuild.cmd' : 'esbuild');
  if (existsSync(shim)) return { command: shim, shell: isWindows };
  throw new Error('esbuild not found. Run "npm install" first.');
}

const bundled = [
  ['tools/test-reader-chrome.mjs', '.build/test-reader-chrome.mjs'],
  ['tools/test-dismiss-dom.mjs', '.build/test-dismiss-dom.mjs'],
];

mkdirSync(join(root, '.build'), { recursive: true });
const launcher = esbuildBinary();

let failed = 0;
for (const [source, output] of bundled) {
  if (!existsSync(join(root, source))) continue;
  const build = spawnSync(launcher.command, [
    source,
    '--bundle',
    '--format=esm',
    '--platform=node',
    `--outfile=${output}`,
    '--external:jsdom',
    '--external:react',
    '--external:react-dom',
    '--external:react-dom/server',
    '--external:react-dom/client',
    '--external:react-dom/test-utils',
    '--loader:.jsx=jsx',
    '--jsx=transform',
    '--jsx-factory=h',
    '--jsx-fragment=Fragment',
    '--log-level=warning',
  ], { cwd: root, stdio: 'inherit', shell: launcher.shell });
  if (build.status !== 0) {
    console.error(`bundle failed: ${source}`);
    failed += 1;
    continue;
  }
  const run = spawnSync(process.execPath, [join(root, output)], { cwd: root, stdio: 'inherit' });
  if (run.status !== 0) {
    console.error(`test failed: ${source}`);
    failed += 1;
  }
}

if (failed > 0) {
  console.error(`\n${failed} DOM test(s) failed`);
  process.exit(1);
}
if (statSync(join(root, '.build')).isDirectory()) console.log('\nDOM tests passed');
