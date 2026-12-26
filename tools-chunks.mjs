import fs from 'node:fs';

const lines = fs.readFileSync('absenlokal-v1.0.0/app.js', 'utf8').split(/\r?\n/);
const decls = JSON.parse(fs.readFileSync('decls.json', 'utf8'));
const lastDeclLine = decls[decls.length - 1].line;

const boundaries = [
  { name: 'header/config', from: 1, to: decls[0].line - 1 },
  ...[...decls].map((d, i) => ({
    name: d.name,
    line: d.line,
    from: d.line,
    to: i + 1 < decls.length ? decls[i + 1].line - 1 : lines.length,
  })),
];

// Kumpulkan baris "// ---------- ... ----------" sebagai catatan
const sections = [];
lines.forEach((l, i) => { if (/^\s*\/\/ ----------/.test(l)) sections.push((i + 1) + ': ' + l.trim()); });

fs.writeFileSync('chunks.txt', boundaries.map((b) => `${b.from}-${b.to} ${b.name}`).join('\n') + '\n\nSECTIONS\n' + sections.join('\n'), 'utf8');
console.log('boundaries:', boundaries.length);
console.log(sections.join('\n'));
