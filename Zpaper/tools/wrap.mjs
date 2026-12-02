import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const source = readFileSync(new URL('../.build/client.cjs', import.meta.url), 'utf8');
const wrapped = `window.__ModuleLoader__.load({\n  id: ${JSON.stringify(packageJson.name)},\n  factory(require) {\n    var module = { exports: {} };\n    var exports = module.exports;\n${source}\n    return module.exports;\n  },\n});\n`;
mkdirSync(new URL('../', import.meta.url), { recursive: true });
writeFileSync(new URL('../client.js', import.meta.url), wrapped, 'utf8');
console.log(`client.js written (${(Buffer.byteLength(wrapped) / 1024 / 1024).toFixed(2)} MiB)`);
