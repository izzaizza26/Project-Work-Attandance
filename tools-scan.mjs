import fs from 'node:fs';

const lines = fs.readFileSync('absenlokal-v1.0.0/app.js', 'utf8').split(/\r?\n/);
const decls = [];
lines.forEach((l, i) => {
  const m = /^  (async function|function|const|let|var) ([A-Za-z0-9_$]+)/.exec(l);
  if (m) decls.push({ line: i + 1, kind: m[1], name: m[2] });
});
console.log('total lines', lines.length, 'decls', decls.length);
fs.writeFileSync('decls.json', JSON.stringify(decls, null, 1));
console.log(decls.map((d) => d.line + ' ' + d.kind + ' ' + d.name).join('\n'));
