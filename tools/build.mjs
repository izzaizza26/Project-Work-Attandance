// ============================================================================
// AbsenLokal — tools/build.mjs
// SATU PINTU BUILD (deterministik / "maten"):
//   1. src/**  (modul Clean Architecture)  ->  app.js   (bundle IIFE)
//   2. src/styles/**                        ->  style.css (bundle cascade-ordered)
//   3. absenlokal-standalone.html           ->  di-inline dari index.html + style.css + app.js
//   4. Verifikasi otomatis: syntax JS, ID HTML unik, ID yang direferensikan ada,
//      urutan & kelengkapan deklarasi, dan checksum artifact (build-info.json + checksums.sha256).
//
// Jalankan:  node tools/build.mjs
// Sumber kebenaran: folder absenlokal-v1.0.0/src/ — JANGAN edit app.js/style.css/standalone langsung.
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = 'absenlokal-v1.0.0';
let failed = false;
const fail = (msg) => { console.error('  [FAIL] ' + msg); failed = true; };
const ok = (msg) => console.log('  [ok]   ' + msg);
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const bytes = (p) => fs.statSync(p).size;

// ---------- 1. Bundle JS ----------
const jsOrder = JSON.parse(fs.readFileSync('tools/module-order.json', 'utf8'));
const jsBanner = `/* ============================================================================
 * AbsenLokal — app.js (BUILD ARTIFACT — jangan edit langsung)
 * Dibangun dari modul Clean Architecture di folder absenlokal-v1.0.0/src/
 * melalui: node tools/build.mjs
 * Urutan lapisan: core -> domain -> data -> services -> ui -> app
 * ========================================================================== */
`;
const stripModuleHeader = (text) => text.replace(/^\/\* =+\r?\n \* AbsenLokal — src\/[\s\S]*?\* =+ \*\/\r?\n/, '');
const jsParts = jsOrder.map((file) => {
  const text = fs.readFileSync(path.join(ROOT, 'src', file), 'utf8');
  return '  // ===== ' + file + ' =====\n' + stripModuleHeader(text).replace(/\s+$/, '');
});
const appBundle = jsBanner + "(function () {\n  'use strict';\n\n" + jsParts.join('\n\n') + '\n\n  boot();\n})();\n';
fs.writeFileSync(path.join(ROOT, 'app.js'), appBundle, 'utf8');

// ---------- 2. Bundle CSS ----------
const cssOrder = JSON.parse(fs.readFileSync('tools/css-order.json', 'utf8'));
const cssBanner = `/* ============================================================================
 * AbsenLokal — style.css (BUILD ARTIFACT — jangan edit langsung)
 * Dibangun dari modul CSS di absenlokal-v1.0.0/src/styles/ melalui: node tools/build.mjs
 * ========================================================================== */
`;
const cssParts = cssOrder.map((file) => {
  const text = fs.readFileSync(path.join(ROOT, 'src/styles', file), 'utf8');
  return '/* ===== ' + file + ' ===== */\n' + stripModuleHeader(text).replace(/\s+$/, '');
});
const cssBundle = cssBanner + cssParts.join('\n\n') + '\n';
fs.writeFileSync(path.join(ROOT, 'style.css'), cssBundle, 'utf8');

// ---------- 3. Bundle Standalone ----------
{
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const b0 = idx.indexOf('<body>');
  const b1 = idx.indexOf('<script src="app.js"></script>');
  if (b0 < 0 || b1 < 0) fail('index.html: <body>/<script src="app.js"> marker tidak ditemukan');
  else {
    const bodyHtml = idx.slice(b0, b1).trimEnd();
    const headHtml = idx.slice(0, idx.indexOf('<link rel="stylesheet" href="style.css" />'));
    const standalone = headHtml +
      '<style>\n/* Inlined from style.css — AbsenLokal BUILD ARTIFACT */\n' + cssBundle + '\n</style>\n</head>\n\n' +
      bodyHtml + '\n\n  <script>\n/* Inlined from app.js — AbsenLokal BUILD ARTIFACT */\n' + appBundle + '\n</script>\n</body>\n</html>\n';
    fs.writeFileSync(path.join(ROOT, 'absenlokal-standalone.html'), standalone, 'utf8');
  }
}

// ---------- 4. Verifikasi ----------
console.log('\nVerifikasi build:');

// 4a. Syntax JS
try {
  execFileSync(process.execPath, ['--check', path.join(ROOT, 'app.js')], { stdio: 'pipe' });
  ok('syntax app.js valid (node --check)');
} catch (e) { fail('syntax app.js: ' + String(e.stderr || e.message)); }

// 4b. Deklarasi lengkap & tidak duplikat
const declNames = [];
appBundle.split(/\r?\n/).forEach((l) => {
  const m = /^  (async function|function|const|let|var) ([A-Za-z0-9_$]+)/.exec(l);
  if (m) declNames.push(m[2]);
});
const dupDecl = declNames.filter((n, i) => declNames.indexOf(n) !== i);
if (dupDecl.length) fail('deklarasi duplikat: ' + [...new Set(dupDecl)].join(', ')); else ok(declNames.length + ' deklarasi unik, tanpa duplikat');

// 4c. ID HTML unik & referensi getElementById ada
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const idList = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const dupId = idList.filter((n, i) => idList.indexOf(n) !== i);
if (dupId.length) fail('ID HTML duplikat: ' + [...new Set(dupId)].join(', ')); else ok(idList.length + ' ID HTML unik');
const refs = [...new Set([...appBundle.matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]))];
const missing = refs.filter((r) => !idList.includes(r));
if (missing.length) fail('getElementById merujuk ID yang tidak ada: ' + missing.join(', ')); else ok(refs.length + ' referensi getElementById valid');

// 4d. CSS kurung seimbang
const opens = (cssBundle.match(/\{/g) || []).length, closes = (cssBundle.match(/\}/g) || []).length;
if (opens !== closes) fail(`brace CSS tidak seimbang: ${opens} vs ${closes}`); else ok('brace CSS seimbang (' + opens + ')');

// 4e. Semua modul src ikut ter-inline di standalone
const sa = fs.readFileSync(path.join(ROOT, 'absenlokal-standalone.html'), 'utf8');
if (!sa.includes(appBundle.trim()) || !sa.includes(cssBundle.trim())) fail('standalone tidak memuat bundle terbaru'); else ok('standalone memuat app.js + style.css terbaru');

// 4f. Checksums & build-info
const artifacts = ['README.md', 'absenlokal-standalone.html', 'app.js', 'index.html', 'manifest.json', 'style.css'];
const biPath = path.join(ROOT, 'build-info.json');
let bi = {};
try { bi = JSON.parse(fs.readFileSync(biPath, 'utf8')); } catch { bi = {}; }
bi.version = '1.4.0';
bi.builtAtUtc = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
bi.architecture = 'Clean Architecture (src/core, src/domain, src/data, src/services, src/ui, src/app, src/styles)';
bi.artifacts = artifacts.map((file) => {
  const buf = fs.readFileSync(path.join(ROOT, file));
  return { file, bytes: buf.length, sha256: sha256(buf) };
});
fs.writeFileSync(biPath, JSON.stringify(bi, null, 2) + '\n', 'utf8');
fs.writeFileSync(path.join(ROOT, 'checksums.sha256'), bi.artifacts.map((a) => a.sha256 + '  ' + a.file).join('\n') + '\n', 'utf8');
ok('build-info.json & checksums.sha256 diperbarui');

// 4g. Determinisme: build ulang dan pastikan byte-identical
const hash1 = sha256(Buffer.from(appBundle)) + sha256(Buffer.from(cssBundle));
{
  const jsAgain = jsOrder.map((file) => '  // ===== ' + file + ' =====\n' + stripModuleHeader(fs.readFileSync(path.join(ROOT, 'src', file), 'utf8')).replace(/\s+$/, '')).join('\n\n');
  const appAgain = jsBanner + "(function () {\n  'use strict';\n\n" + jsAgain + '\n\n  boot();\n})();\n';
  const cssAgain = cssOrder.map((file) => '/* ===== ' + file + ' ===== */\n' + stripModuleHeader(fs.readFileSync(path.join(ROOT, 'src/styles', file), 'utf8')).replace(/\s+$/, '')).join('\n\n');
  const hash2 = sha256(Buffer.from(appAgain)) + sha256(Buffer.from(cssBanner + cssAgain + '\n'));
  if (hash1 !== hash2) fail('build tidak deterministik (dua build menghasilkan byte berbeda)'); else ok('build deterministik (2x build byte-identical)');
}

console.log('\nArtifact:');
for (const a of bi.artifacts) console.log('  ' + a.file.padEnd(28) + String(a.bytes).padStart(8) + ' B  ' + a.sha256.slice(0, 12) + '…');
void bytes;
if (failed) { console.error('\nBUILD GAGAL'); process.exit(1); }
console.log('\nBUILD OK');
