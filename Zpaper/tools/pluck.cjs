const fs = require('node:fs');
const path = process.argv[2];
const names = process.argv.slice(3);
const text = fs.readFileSync(path, 'utf8');
for (const name of names) {
  const needle = `key: "${name}"`;
  const at = text.indexOf(needle);
  if (at < 0) {
    console.log(`=== ${name} === not found`);
    continue;
  }
  console.log(`=== ${name} ===`);
  console.log(text.slice(at, at + 900));
  console.log();
}