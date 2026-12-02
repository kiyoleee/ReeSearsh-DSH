#!/usr/bin/env node
/**
 * Bundle the Planbook browser half into the DSH client module envelope.
 *
 * The esbuild binary is invoked directly (not through esbuild's JS API): the
 * API talks to its binary over a pipe, which some sandboxes forbid, while
 * inherited stdio always works.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';

function esbuildCommand() {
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
  throw new Error(`esbuild not found. Run "npm install --ignore-scripts" in ${root} first.`);
}

const args = [
  'src/client/entry.jsx',
  '--bundle',
  '--format=cjs',
  '--platform=browser',
  '--target=chrome110',
  '--outfile=.build/client.cjs',
  '--external:react',
  '--jsx=transform',
  '--jsx-factory=h',
  '--jsx-fragment=Fragment',
  '--minify',
  '--log-level=warning',
];

mkdirSync(join(root, '.build'), { recursive: true });

console.log('bundling client...');
const launcher = esbuildCommand();
const result = spawnSync(launcher.command, args, { cwd: root, stdio: 'inherit', shell: launcher.shell });
if (result.error) throw result.error;
if (result.status !== 0) throw new Error(`esbuild exited with code ${result.status}`);

const wrapped = spawnSync(process.execPath, [join(root, 'tools', 'wrap.mjs')], { cwd: root, stdio: 'inherit' });
if (wrapped.status !== 0) throw new Error(`client wrapper exited with code ${wrapped.status}`);

const size = statSync(join(root, 'client.js')).size;
if (size < 4096) throw new Error(`client.js looks truncated (${size} bytes)`);
console.log(`  client.js  ${(size / 1024).toFixed(0)} KiB`);
console.log('build complete');