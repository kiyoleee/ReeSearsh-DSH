#!/usr/bin/env node
/**
 * Static checks for the browser half: translation coverage, dictionary parity,
 * theme-token usage and stray hardcoded text.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const clientDir = join(root, 'src/client');

const { dictionaries } = await import(new URL('../src/client/i18n.js', import.meta.url).href);

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = walk(clientDir);
const used = new Map();
for (const file of files) {
  if (file.endsWith('.dict.js')) continue;
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) {
    if (!used.has(match[1])) used.set(match[1], new Set());
    used.get(match[1]).add(relative(root, file));
  }
}

const zh = dictionaries.zh;
const en = dictionaries.en;
const problems = [];
const warnings = [];

for (const [key, where] of [...used.entries()].sort()) {
  if (!(key in zh) && !(key in en)) {
    problems.push(`missing translation "${key}" (used in ${[...where].join(', ')})`);
  } else if (!(key in zh)) {
    problems.push(`"${key}" has no Chinese text`);
  } else if (!(key in en)) {
    problems.push(`"${key}" has no English text`);
  }
}

for (const key of Object.keys(en)) {
  if (!(key in zh)) problems.push(`"${key}" exists in en but not zh`);
}
for (const key of Object.keys(zh)) {
  if (!(key in en)) problems.push(`"${key}" exists in zh but not en`);
}

// Page dictionaries must export both locales with the same keys.
for (const file of files.filter((name) => name.endsWith('.dict.js'))) {
  const module = await import(new URL(`file://${file.replace(/\\/g, '/')}`).href);
  if (!module.zh || !module.en) {
    problems.push(`${relative(root, file)} must export zh and en`);
    continue;
  }
  for (const key of Object.keys(module.zh)) if (!(key in module.en)) problems.push(`${relative(root, file)}: "${key}" missing in en`);
  for (const key of Object.keys(module.en)) if (!(key in module.zh)) problems.push(`${relative(root, file)}: "${key}" missing in zh`);
}

// Theme tokens: the confirmed set plus an explicit fallback requirement.
const CONFIRMED = new Set(
  `--dsw-alias-bg-base --dsw-alias-bg-layer-1 --dsw-alias-bg-layer-2 --dsw-alias-bg-layer-3
   --dsw-alias-border-l1 --dsw-alias-border-l2 --dsw-alias-border-l3 --dsw-alias-border-l4
   --dsw-alias-label-primary --dsw-alias-label-secondary --dsw-alias-label-tertiary
   --dsw-alias-interactive-bg-hover --dsw-alias-interactive-bg-hover-solid
   --dsw-alias-state-error-primary --dsw-alias-state-warn-label --dsw-alias-state-business-primary`
    .split(/\s+/)
    .filter(Boolean),
);
const cssFiles = files.filter((name) => name.endsWith('.css.js') || name.endsWith('styles.js'));
for (const file of cssFiles) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(/var\((--dsw-alias-[a-z0-9-]+)([^)]*)\)/g)) {
    const token = match[1];
    const hasFallback = match[2].includes(',');
    if (!CONFIRMED.has(token) && !hasFallback) {
      warnings.push(`${relative(root, file)}: unconfirmed token ${token} without fallback`);
    }
  }
}

// Hardcoded CJK outside dictionaries is likely untranslated copy. The base
// dictionary and the locale-aware date helper legitimately hold Chinese data.
const CJK_EXEMPT = new Set(['i18n.js', 'dates.js']);
for (const file of files) {
  const name = file.split(/[\\/]/).pop();
  if (file.endsWith('.dict.js') || file.endsWith('.css.js') || CJK_EXEMPT.has(name)) continue;
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, index) => {
    if (/[\u4e00-\u9fff]/.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line)) {
      warnings.push(`${relative(root, file)}:${index + 1} contains CJK text outside a comment or dictionary`);
    }
  });
}

console.log(`client files: ${files.length}, translation keys used: ${used.size}`);
for (const warning of warnings) console.log(`  warn ${warning}`);
if (problems.length > 0) {
  console.log('');
  for (const problem of problems) console.log(`  FAIL ${problem}`);
  console.log(`\n${problems.length} problem(s) found.`);
  process.exitCode = 1;
} else {
  console.log('client checks passed');
}