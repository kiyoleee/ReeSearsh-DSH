#!/usr/bin/env node
/* Minimal read-only ASAR inspector/extractor (no dependencies). */
const fs = require('node:fs');
const path = require('node:path');

function readArchive(archive) {
  const fd = fs.openSync(archive, 'r');
  const prefix = Buffer.alloc(16);
  fs.readSync(fd, prefix, 0, 16, null);
  const headerSize = prefix.readUInt32LE(4);
  const headerBuf = Buffer.alloc(headerSize);
  fs.readSync(fd, headerBuf, 0, headerSize, 8);
  // The pickle payload begins with its own 32-bit length, then the JSON.
  const json = headerBuf.subarray(8).toString('utf8').replace(/\0+$/, '');
  const header = JSON.parse(json);
  const contentBase = 8 + headerSize;
  fs.closeSync(fd);
  return { header, contentBase };
}

function walk(node, prefix = '', out = []) {
  for (const [name, value] of Object.entries(node.files || {})) {
    const p = prefix ? `${prefix}/${name}` : name;
    if (value.files) walk(value, p, out);
    else out.push({ path: p, entry: value });
  }
  return out;
}

function list(archive, filter = '') {
  const { header } = readArchive(archive);
  return walk(header).filter((x) => x.path.includes(filter));
}

function extract(archive, target, destination) {
  const { header, contentBase } = readArchive(archive);
  const all = walk(header);
  const wanted = target === '/'
    ? all
    : all.filter((x) => x.path === target.replace(/^\//, '') || x.path.startsWith(target.replace(/^\//, '') + '/'));
  if (!wanted.length) throw new Error(`not found: ${target}`);
  const fd = fs.openSync(archive, 'r');
  for (const { path: p, entry } of wanted) {
    const outPath = path.join(destination, p);
    if (entry.unpacked) continue;
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const buf = Buffer.alloc(entry.size);
    fs.readSync(fd, buf, 0, entry.size, contentBase + Number(entry.offset));
    fs.writeFileSync(outPath, buf);
  }
  fs.closeSync(fd);
  return wanted.length;
}

if (require.main === module) {
  const [cmd, archive, arg, dest] = process.argv.slice(2);
  if (cmd === 'list') {
    for (const x of list(archive, arg || '')) console.log(`${x.entry.size}\t${x.path}`);
  } else if (cmd === 'extract') {
    console.log(`extracted ${extract(archive, arg, dest)} files`);
  } else {
    console.error('usage: asar.js list <archive> [substring] | extract <archive> <path> <dest>');
    process.exit(2);
  }
}
