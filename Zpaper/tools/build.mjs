#!/usr/bin/env node
/**
 * Build the client bundle, cross-platform.
 *
 * The esbuild binary is invoked with `stdio: 'inherit'` rather than through
 * esbuild's JavaScript API: that API talks to its binary over a pipe, which
 * some sandboxes forbid, while inherited stdio always works. Everything after
 * bundling is plain Node.
 *
 * Steps: bundle src/client/entry.jsx as CommonJS -> wrap it in the DSH module
 * loader envelope -> copy the PDF.js worker the viewer fetches at runtime.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';

/**
 * Locate the real esbuild binary for this platform.
 *
 * npm installs it inside `node_modules/@esbuild/<platform>-<arch>/`, which can
 * be executed directly. Preferring it over the `.bin` shim avoids both a shell
 * and a deprecation warning on Windows.
 */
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
  throw new Error(`esbuild not found. Run "npm install" in ${root} first.`);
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
mkdirSync(join(root, 'assets'), { recursive: true });

console.log('bundling client...');
const launcher = esbuildCommand();
const result = spawnSync(launcher.command, args, {
  cwd: root,
  stdio: 'inherit',
  shell: launcher.shell,
});
if (result.error) throw result.error;
if (result.status !== 0) throw new Error(`esbuild exited with code ${result.status}`);

// Wrap the CommonJS bundle in the loader envelope DSH expects.
const wrapped = spawnSync(process.execPath, [join(root, 'tools', 'wrap.mjs')], {
  cwd: root,
  stdio: 'inherit',
});
if (wrapped.status !== 0) throw new Error(`client wrapper exited with code ${wrapped.status}`);

const workerSource = join(root, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.mjs');
if (!existsSync(workerSource)) {
  throw new Error(`pdfjs worker missing at ${workerSource}. Run "npm install" first.`);
}
copyFileSync(workerSource, join(root, 'assets', 'pdf.worker.min.mjs'));

for (const output of ['client.js', join('assets', 'pdf.worker.min.mjs')]) {
  const full = join(root, output);
  const size = statSync(full).size;
  if (size < 1024) throw new Error(`${output} looks truncated (${size} bytes)`);
  console.log(`  ${output}  ${(size / 1024).toFixed(0)} KiB`);
}
console.log('build complete');
