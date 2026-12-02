#!/usr/bin/env node
/**
 * Verify the packaged bundle is self-consistent before it is shared.
 *
 * Checks that every declared export resolves, the Host half loads and registers
 * its routes against a mock context, the prebuilt client bundle carries the
 * expected module id, locale metadata exists, and the PDF.js worker shipped.
 *
 * Run from anywhere: node tools/verify-package.mjs
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8');
const size = (relative) => statSync(join(root, relative)).size;

let passed = 0;
function ok(name) {
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

// --- manifest ---
const pkg = JSON.parse(read('package.json'));
assert.match(pkg.name, /^@local\/dsh-zotero-reader$/u);
assert.ok(pkg.dsh?.bundle?.patch, 'must declare a bundle patch');
assert.ok(pkg.dsh?.client?.platform === 'web', 'must declare a web client');
assert.ok(Array.isArray(pkg.dsh.client.inject) && pkg.dsh.client.inject.length > 0, 'client must declare its injections');
ok('manifest declares bundle + web client');

// --- every export points at a real file ---
for (const [subpath, target] of Object.entries(pkg.exports)) {
  if (target.includes('*')) {
    // A wildcard export is valid when at least one file matches it.
    const directory = join(root, dirname(target));
    const suffix = target.slice(target.indexOf('*') + 1);
    assert.ok(existsSync(directory), `export "${subpath}" points at missing directory ${directory}`);
    const matches = readdirSync(directory).filter((name) => name.endsWith(suffix));
    assert.ok(matches.length > 0, `export "${subpath}" matches no file in ${directory}`);
    continue;
  }
  assert.ok(existsSync(join(root, target)), `export "${subpath}" points at missing ${target}`);
}
assert.ok(existsSync(join(root, pkg.dsh.bundle.patch)), 'bundle patch must exist');
ok('all declared exports resolve');

// --- host half loads and registers routes ---
const routes = [];
const ctx = {
  effect(fn) {
    const dispose = fn();
    return dispose;
  },
  inject(_deps, callback) {
    return callback(ctx);
  },
  connection: {
    fetch: {
      register(route) {
        routes.push(route);
        return () => {};
      },
    },
  },
  webServer: {
    register(route) {
      routes.push({ ...route, web: true });
      return () => {};
    },
  },
  get() {
    return undefined;
  },
};

const host = await import(pathToFileURL(join(root, 'index.js')).href);
assert.equal(typeof host.apply, 'function', 'host must export apply()');
assert.deepEqual(host.inject, ['connection'], 'host must inject the connection service');
host.apply(ctx, { stateDir: join(root, '.tmp-verify-state') });

const jsonRoutes = routes.filter((route) => !route.web);
assert.ok(jsonRoutes.length >= 15, `expected >=15 API routes, got ${jsonRoutes.length}`);
for (const required of ['/api/zotero/status', '/api/zotero/library', '/api/zotero/analyze', '/api/zotero/archive']) {
  assert.ok(jsonRoutes.some((route) => route.path === required), `missing route ${required}`);
}
assert.ok(routes.some((route) => route.path === '/zotero-reader/health'), 'missing health route');
for (const route of jsonRoutes) {
  assert.equal(typeof route.fetch, 'function', `${route.path} has no handler`);
  assert.ok(Array.isArray(route.methods) && route.methods.length > 0, `${route.path} declares no methods`);
}
ok(`host registers ${jsonRoutes.length} API routes + health`);

// --- prebuilt client bundle ---
const client = read('client.js');
assert.ok(client.startsWith('window.__ModuleLoader__.load({'), 'client bundle must use the DSH loader envelope');
assert.ok(client.includes(`id: "@local/dsh-zotero-reader"`), 'client bundle id must equal the package name');
assert.ok(client.includes('factory(require)'), 'client bundle must expose a factory');
assert.ok(client.includes('require("react")'), 'React must stay external');
assert.ok(!/require\("(node:|fs|path)/u.test(client), 'client bundle must not pull Node built-ins');
assert.ok(size('client.js') > 100_000, 'client bundle looks truncated');
ok('prebuilt client bundle is valid');

// --- worker + locales ---
assert.ok(existsSync(join(root, 'assets/pdf.worker.min.mjs')), 'PDF.js worker must ship');
assert.ok(size('assets/pdf.worker.min.mjs') > 500_000, 'PDF.js worker looks truncated');
for (const locale of ['zh', 'en']) {
  const dict = JSON.parse(read(`locale/${locale}.json`));
  assert.ok(dict.meta?.title, `locale/${locale}.json needs meta.title`);
  assert.ok(dict.meta?.description, `locale/${locale}.json needs meta.description`);
  assert.ok(dict['tab.title'], `locale/${locale}.json needs tab.title`);
}
ok('worker and locale resources are present');

// --- no absolute personal paths in shipped text ---
const textFiles = [
  'index.js', 'client.js', 'package.json', 'cordis.patch.yml', 'README.md', 'LICENSE',
  ...['zh', 'en'].map((locale) => `locale/${locale}.json`),
];
for (const file of textFiles) {
  const body = read(file);
  assert.ok(!/F:[\\/]code/iu.test(body), `${file} leaks an absolute author path`);
  assert.ok(!/C:[\\/]Users[\\/][^<\s]/u.test(body), `${file} leaks an absolute user path`);
}
ok('no absolute personal paths in shipped files');

console.log(`\n${passed} checks passed — package is self-consistent`);