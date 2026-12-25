import fs from 'node:fs';

const dir = 'absenlokal-v1.0.0/';
const idx = fs.readFileSync(dir + 'index.html', 'utf8');
const css = fs.readFileSync(dir + 'style.css', 'utf8');
const js = fs.readFileSync(dir + 'app.js', 'utf8');
let sa = fs.readFileSync(dir + 'absenlokal-standalone.html', 'utf8');
const fail = (m) => { console.error('FAIL:', m); process.exit(1); };

// 1) CSS: ganti blok '/* Unduh Rekap Excel */' .. '/* Filters */'
const c0 = css.indexOf('/* Unduh Rekap Excel */');
const c1 = css.indexOf('/* Filters */');
if (c0 < 0 || c1 < 0) fail('css markers');
const a0 = sa.indexOf('/* Unduh Rekap Excel */');
const a1 = sa.indexOf('/* Filters */', a0);
if (a0 < 0 || a1 < 0) fail('standalone css markers');
sa = sa.slice(0, a0) + css.slice(c0, c1) + sa.slice(a1);
console.log('CSS synced');

// 2) HTML: ganti blok panel Excel di panel-laporan
const h0 = idx.indexOf('        <!-- Unduh Rekap Excel Harian / Mingguan / Bulanan -->');
const h1 = idx.indexOf('        <div class="card card-pad stack-sm">', h0);
if (h0 < 0 || h1 < 0) fail('html block markers');
const htmlBlock = idx.slice(h0, h1);
const s0 = sa.indexOf('        <!-- Unduh Rekap Excel Harian / Mingguan / Bulanan -->');
const s1 = sa.indexOf('        <div class="card card-pad stack-sm">', s0);
if (s0 < 0 || s1 < 0) fail('standalone html block markers');
sa = sa.slice(0, s0) + htmlBlock + sa.slice(s1);
console.log('HTML panel synced');

// 3) JS: ganti dari 'function exportExcel' sampai '  // ---------- Events ----------'
const j0 = js.indexOf('  function exportExcel(kind) {');
const j1 = js.indexOf('  // ---------- Events ----------');
if (j0 < 0 || j1 < 0) fail('js markers');
const t0 = sa.indexOf('  function exportExcel(kind) {');
const t1 = sa.indexOf('  // ---------- Events ----------', t0);
if (t0 < 0 || t1 < 0) fail('standalone js markers');
sa = sa.slice(0, t0) + js.slice(j0, j1) + sa.slice(t1);
console.log('JS synced');

fs.writeFileSync(dir + 'absenlokal-standalone.html', sa, 'utf8');
console.log('OK bytes:', Buffer.byteLength(sa));
