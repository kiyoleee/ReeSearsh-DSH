#!/usr/bin/env node
/**
 * Link the Planbook bundle into a DSH profile.
 *
 * This is the same end state `plugin_manager install_bundle` produces: a
 * `link:` dependency plus a bundle entry in `<profile>/package.json`, followed
 * by a pnpm install. It never touches the profile's cordis.patch.yml — the
 * bundle patch inserts the plugin row itself.
 *
 * Usage:
 *   node tools/install-profile.mjs [packageDir] [--dry-run] [--no-install]
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const packageDir = resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : join(here, '..'));
const dryRun = process.argv.includes('--dry-run');
const skipInstall = process.argv.includes('--no-install');

// Everything machine specific comes from the environment; the defaults only
// assume a standard DSH home. Override with DSH_HOME / DSH_PROFILE_DIR / DSH_PNPM.
const dshHome = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh');
const profileDir = process.env.DSH_PROFILE_DIR || join(dshHome, 'profiles', 'desktop');
const pnpm =
  process.env.DSH_PNPM ||
  join(dshHome, 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'pnpm', 'bin', 'pnpm.mjs');
const packageName = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8')).name;

if (!existsSync(join(profileDir, 'package.json'))) {
  console.error(`Profile package.json not found: ${profileDir}`);
  process.exit(1);
}
if (!existsSync(join(packageDir, 'client.js'))) {
  console.error(`Built client.js missing in ${packageDir}. Run "node tools/build.mjs" first.`);
  process.exit(1);
}

const manifestFile = join(profileDir, 'package.json');
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
manifest.dependencies ??= {};
manifest.dsh ??= {};
manifest.dsh.profile ??= {};
const bundles = Array.isArray(manifest.dsh.profile.bundles) ? manifest.dsh.profile.bundles : [];
const linkSpec = `link:${packageDir.replace(/\\/g, '/')}`;
const before = JSON.stringify(manifest, null, 2);

manifest.dependencies[packageName] = linkSpec;
if (!bundles.includes(packageName)) bundles.push(packageName);
manifest.dsh.profile.bundles = bundles;
const after = JSON.stringify(manifest, null, 2);

if (before === after) {
  console.log(`Profile already links ${packageName}.`);
} else if (dryRun) {
  console.log(`[dry-run] would update ${manifestFile}`);
  console.log(after);
} else {
  copyFileSync(manifestFile, `${manifestFile}.bak-planbook`);
  writeFileSync(manifestFile, after, 'utf8');
  console.log(`Updated ${manifestFile} (backup: package.json.bak-planbook)`);
}

if (!existsSync(pnpm)) {
  console.error(`pnpm entry not found: ${pnpm}`);
  console.error('Set DSH_PNPM to your pnpm.mjs path, or pass --no-install and run pnpm yourself.');
  process.exit(1);
}
if (skipInstall) {
  console.log(`Skipped pnpm install. Run it in ${profileDir} yourself.`);
  process.exit(0);
}
if (dryRun) {
  console.log(`[dry-run] would run: node "${pnpm}" install (cwd ${profileDir})`);
  process.exit(0);
}

console.log(`Installing profile dependencies with pnpm…`);
const result = spawnSync(process.execPath, [pnpm, 'install', '--no-frozen-lockfile'], {
  cwd: profileDir,
  stdio: 'inherit',
});
if (result.error) {
  console.error(result.error);
  process.exit(1);
}
if (result.status !== 0) {
  console.error(`pnpm install exited with ${result.status}`);
  process.exit(result.status ?? 1);
}
console.log('\nDone. Restart DSH so the new bundle row is composed, then open the sidebar calendar icon.');
