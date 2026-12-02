#!/usr/bin/env node
/*
 * Search text files inside an asar without extracting the whole archive.
 *
 * usage: node asar-grep.cjs <archive> <needle> [pathFilter]
 */
const fs = require('node:fs');
const path = require('node:path');

function readArchive(archive) {
  const fd = fs.openSync(archive, 'r');
  const prefix = Buffer.alloc(16);
  fs.readSync(fd, prefix, 0, 16, null);
  const headerSize = prefix.readUInt32LE(4);
  const headerBuf = Buffer.alloc(headerSize);
  fs.readSync(fd, headerBuf, 0, headerSize, 8);
  const json = headerBuf.subarray(8).toString('utf8').replace(/\0+$/, '');
  fs.closeSync(fd);
  return { header: JSON.parse(json), contentBase: 8 + headerSize };
}

function walk(node, prefix = '', out = []) {
  for (const [name, value] of Object.entries(node.files || {})) {
    const p = prefix ? `${prefix}/${name}` : name;
    if (value.files) walk(value, p, out);
    else out.push({ path: p, entry: value });
  }
  return out;
}

const [archive, needle, filter = ''] = process.argv.slice(2);
if (!archive || !needle) {
  console.error('usage: node asar-grep.cjs <archive> <needle> [pathFilter]');
  process.exit(2);
}

const { header, contentBase } = readArchive(archive);
const wanted = walk(header).filter(
  (x) => x.path.includes(filter) && !x.entry.unpacked && /\.(js|mjs|cjs|json|ya?ml|md|css)$/iu.test(x.path),
);

const fd = fs.openSync(archive, 'r');
const target = Buffer.from(needle, 'utf8');
let hits = 0;
for (const { path: p, entry } of wanted) {
  const buf = Buffer.alloc(entry.size);
  fs.readSync(fd, buf, 0, entry.size, contentBase + Number(entry.offset));
  const at = buf.indexOf(target);
  if (at === -1) continue;
  hits += 1;
  // Print the surrounding context, decoded, with the line number if findable.
  const from = Math.max(0, at - 300);
  const to = Math.min(buf.length, at + 300);
  const context = buf.subarray(from, to).toString('utf8').replace(/\s+/gu, ' ');
  console.log(`\n=== ${p} (offset ${at}) ===`);
  console.log(context);
  if (hits >= 40) break;
}
fs.closeSync(fd);
console.log(`\n${hits} file(s) matched`);
