import fs from 'node:fs';

const js = fs.readFileSync('absenlokal-v1.0.0/app.js', 'utf8').split(/\r?\n/);
const css = fs.readFileSync('absenlokal-v1.0.0/style.css', 'utf8').split(/\r?\n/);

const jsMarks = [];
js.forEach((l, i) => {
  if (/^\s*\/\/ ----------/.test(l)) jsMarks.push(`${i + 1}: ${l.trim()}`);
  else if (/^\s*function [A-Za-z0-9_]+\(/.test(l) || /^\s*async function [A-Za-z0-9_]+\(/.test(l)) jsMarks.push(`${i + 1}:   ${l.trim()}`);
});
const cssMarks = [];
css.forEach((l, i) => { if (/^\/\* /.test(l)) cssMarks.push(`${i + 1}: ${l.trim()}`); });

fs.writeFileSync('markers.txt', 'JS total lines: ' + js.length + '\n' + jsMarks.join('\n') + '\n\nCSS total lines: ' + css.length + '\n' + cssMarks.join('\n'), 'utf8');
console.log('written', jsMarks.length, cssMarks.length);
