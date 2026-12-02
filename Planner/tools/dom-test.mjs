/**
 * Bundles and runs the jsdom DOM test.
 *
 * The sandbox forbids the child-process pipes that a plain test runner uses, so
 * this tool bundles `test/dom/entry.jsx` with esbuild and imports the result in
 * this same process (react/react-dom/jsdom stay external and resolve from
 * node_modules).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
  throw new Error('esbuild not found. Run "npm install --ignore-scripts" first.');
}

mkdirSync(join(root, '.build'), { recursive: true });
const outfile = join(root, '.build', 'dom-test.mjs');
const launcher = esbuildCommand();
const result = spawnSync(
  launcher.command,
  [
    'test/dom/entry.jsx',
    '--bundle',
    '--format=esm',
    '--platform=node',
    '--target=node20',
    `--outfile=${outfile}`,
    '--external:react',
    '--external:react-dom',
    '--external:jsdom',
    '--jsx=transform',
    '--jsx-factory=h',
    '--jsx-fragment=Fragment',
    '--log-level=warning',
  ],
  { cwd: root, stdio: 'inherit', shell: launcher.shell },
);
if (result.error) throw result.error;
if (result.status !== 0) throw new Error(`esbuild exited with code ${result.status}`);
if (statSync(outfile).size < 1024) throw new Error('the DOM test bundle looks truncated');

await import(pathToFileURL(outfile).href);