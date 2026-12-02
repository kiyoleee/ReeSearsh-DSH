#!/usr/bin/env node
/**
 * Package verification for the Planbook bundle.
 *
 * Checks the manifest, the shipped runtime files, the built browser half and the
 * display resources (locale meta + icon) without touching the profile.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];
const notes = [];

function check(condition, message) {
  if (condition) notes.push(`  ok   ${message}`);
  else problems.push(`  FAIL ${message}`);
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
check(pkg.type === 'module', 'package.json declares "type": "module"');
check(Boolean(pkg.dsh?.bundle?.patch), 'package.json declares dsh.bundle.patch');
check(pkg.dsh?.client?.platform === 'web', 'package.json declares a web client half');
check(Array.isArray(pkg.dsh?.client?.inject) && pkg.dsh.client.inject.length > 0, 'client half declares inject list');
check(pkg.exports?.['.'] === './index.js', 'exports "." → ./index.js');
check(pkg.exports?.['./client'] === './client.js', 'exports "./client" → ./client.js');
check(Boolean(pkg.exports?.['./locale/*.json']), 'exports locale dictionaries');
check(Boolean(pkg.exports?.['./icon']), 'exports the icon');

const patchFile = join(root, String(pkg.dsh?.bundle?.patch ?? ''));
check(existsSync(patchFile), `bundle patch exists (${pkg.dsh?.bundle?.patch})`);
if (existsSync(patchFile)) {
  const patch = readFileSync(patchFile, 'utf8');
  check(patch.includes(`@local/dsh-planner`), 'patch inserts the @local/dsh-planner row');
  check(/id:\s*planner/.test(patch), 'patch row id is "planner"');
}

const indexFile = join(root, 'index.js');
check(existsSync(indexFile), 'host half index.js exists');
if (existsSync(indexFile)) {
  const index = readFileSync(indexFile, 'utf8');
  check(/export const name = 'planner'/.test(index), 'host exports name "planner"');
  check(/export const inject = \['connection'\]/.test(index), 'host injects the connection service');
  check(/export function apply/.test(index), 'host exports apply(ctx, config)');
}

const clientFile = join(root, 'client.js');
check(existsSync(clientFile), 'built browser half client.js exists');
if (existsSync(clientFile)) {
  const client = readFileSync(clientFile, 'utf8');
  const size = statSync(clientFile).size;
  check(size > 40 * 1024, `client.js is a real bundle (${(size / 1024).toFixed(0)} KiB)`);
  check(client.includes('__ModuleLoader__.load'), 'client.js uses the module-loader envelope');
  check(client.includes(JSON.stringify(pkg.name)), 'client.js registers under the package id');
  check(client.includes('sidebar.panellist'), 'client.js registers the sidebar panel icon');
  check(client.includes("inject('main'") || client.includes('"main"'), 'client.js registers the main panel');
}

for (const locale of ['zh', 'en']) {
  const file = join(root, 'locale', `${locale}.json`);
  check(existsSync(file), `locale/${locale}.json exists`);
  if (!existsSync(file)) continue;
  try {
    const dict = JSON.parse(readFileSync(file, 'utf8'));
    check(Boolean(dict.meta?.title), `locale/${locale}.json has meta.title`);
    check(Boolean(dict.meta?.description), `locale/${locale}.json has meta.description`);
  } catch (error) {
    problems.push(`  FAIL locale/${locale}.json is not valid JSON: ${error.message}`);
  }
}

const iconFile = join(root, pkg.exports?.['./icon'] ?? './icon.svg');
check(existsSync(iconFile), 'icon file exists');
if (existsSync(iconFile)) {
  const size = statSync(iconFile).size;
  check(size <= 256 * 1024, `icon is within the 256 KiB limit (${(size / 1024).toFixed(1)} KiB)`);
  const head = readFileSync(iconFile, 'utf8');
  check(head.slice(0, 200).toLowerCase().includes('<svg'), 'icon looks like an SVG document');
  // The XML namespace is not a fetched resource; reject actual references.
  check(!/\b(href|src|xlink:href)\s*=|url\(\s*["']?https?:/i.test(head), 'icon references no external resource');
}

for (const hostModule of [
  'src/host/util.js',
  'src/host/recurrence.js',
  'src/host/store.js',
  'src/host/agenda.js',
  'src/host/reports.js',
  'src/host/topics.js',
  'src/host/routes.js',
  'src/host/writer.js',
]) {
  check(existsSync(join(root, hostModule)), `${hostModule} is present`);
}

for (const entry of pkg.files ?? []) {
  if (entry.includes('*')) continue;
  check(existsSync(join(root, entry)), `files[] entry exists: ${entry}`);
}

const readme = join(root, 'README.md');
check(existsSync(readme), 'README.md exists');
if (existsSync(readme)) {
  const body = readFileSync(readme, 'utf8');
  check(body.length > 1200, 'README documents the plugin');
}

console.log(`Planbook package check — ${resolve(root)}`);
for (const note of notes) console.log(note);
if (problems.length > 0) {
  console.log('');
  for (const problem of problems) console.log(problem);
  console.log(`\n${problems.length} problem(s) found.`);
  process.exitCode = 1;
} else {
  console.log(`\nAll ${notes.length} checks passed.`);
}