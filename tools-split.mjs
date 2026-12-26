// Memecah app.js menjadi modul Clean Architecture yang aman digabung (concatenation-safe):
// potongan sumber asli dipindah utuh per bucket, lalu dibungkus satu IIFE pada build.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'absenlokal-v1.0.0';
const srcText = fs.readFileSync(ROOT + '/app.js', 'utf8');
const allLines = srcText.split(/\r?\n/);
const decls = JSON.parse(fs.readFileSync('decls.json', 'utf8'));

const declRange = new Map();
decls.forEach((d, i) => {
  const to = i + 1 < decls.length ? decls[i + 1].line - 1 : allLines.length;
  declRange.set(d.name, { from: d.line, to });
});

const FILES = {
  'core/constants.js': 'Konfigurasi & konstanta (kunci penyimpanan, status, mode kerja, batas GPS, variabel runtime).',
  'core/sha256.js': 'Hash password SHA-256 murni JavaScript (tanpa dependensi).',
  'core/state.js': 'State aplikasi tunggal (data in-memory) & posisi awal aplikasi.',
  'core/utils.js': 'Utilitas murni: tanggal, waktu, durasi kerja, escape HTML, ID.',
  'domain/geo.js': 'Aturan domain lokasi & Anti Fake GPS: radius kantor, validasi koordinat, analisis posisi.',
  'domain/auth.js': 'Aturan domain akun & peran: pembuatan akun, peran Admin/User, hak akses, sesi login.',
  'domain/attendance.js': 'Aturan domain absensi: status otomatis, pencarian record, konsistensi akun-karyawan.',
  'data/storage.js': 'Adapter penyimpanan browser: localStorage, IndexedDB (dengan timeout).',
  'data/repositories.js': 'Repository data: persistensi absensi/karyawan/akun, draft form, inisialisasi database lokal.',
  'services/geo-service.js': 'Service lokasi: pengambilan GPS Clock In, status posisi, pengaturan anti-fake-GPS.',
  'services/export-service.js': 'Service ekspor: unduh file, CSV/JSON, workbook Excel (.xlsx).',
  'ui/dom.js': 'Helper UI dasar: toast, modal konfirmasi, badge status, tema, badge header DB.',
  'ui/navigation.js': 'Navigasi tab & tampilan ikatan peran (Admin/User).',
  'ui/modals.js': 'Modal & form user: kredensial, reset password, tambah karyawan/user, pratinjau password.',
  'ui/views-dashboard.js': 'Tampilan tab Posisi Attendance: KPI, distribusi, papan posisi, tabel hari terpilih, riwayat user.',
  'ui/views-map.js': 'Tampilan POV peta lokasi absen terakhir per user (Admin).',
  'ui/views-reports.js': 'Tampilan tab Data & Laporan serta Database Local.',
  'app/forms.js': 'Form absensi: isi otomatis, reset, mode edit.',
  'app/events.js': 'Binding event UI: login/logout, Clock In/Out, manajemen user, role, ekspor, impor, pengaturan.',
  'app/main.js': 'Entry point: jam berjalan dan boot aplikasi.',
};

const NAMES = {
  'core/constants.js': ['DB_NAME', 'DB_VERSION', 'STORE_ATTENDANCE', 'STORE_EMPLOYEES', 'STORE_USERS', 'SESSION_KEY', 'LS_KEYS', 'STATUS_META', 'WORK_MODES', 'MODE_COLORS', 'MIN_USER_PASSWORD_LENGTH', 'GEO_MIN_RADIUS_KM', 'GEO_MAX_RADIUS_KM', 'GEO_MAX_ACCURACY_M', 'GEO_MIN_ACCURACY_M', 'GEO_MAX_FIX_AGE_MS', 'IDB_TIMEOUT_MS', 'DRAFT_KEY', 'db', 'storageEngine', 'pendingConfirm', 'lastCredential'],
  'core/sha256.js': ['sha256Hex'],
  'core/state.js': ['state'],
  'core/utils.js': ['getTodayISO', 'getOffsetDateISO', 'getCurrentTimeHHMM', 'formatClockNow', 'formatDateID', 'calcDuration', 'generateId', 'escapeHtml', 'pad2', 'parseISO', 'toISO', 'addDaysISO', 'dateDiffDays', 'startOfWeekISO', 'DAY_NAMES_SHORT', 'MONTH_NAMES_ID', 'durationMinutes'],
  'domain/geo.js': ['normalizeGeoSettings', 'haversineKm', 'isWithinIndonesia', 'extractCoordFromLocation', 'analyzeGeoPosition', 'getGeoStatusLabel', 'getGeoStatusBadgeHtml'],
  'domain/auth.js': ['randomHex', 'formatBirthDatePassword', 'hashPassword', 'verifyPassword', 'getPasswordSourceLabel', 'resolvePasswordDraft', 'buildAdminUser', 'buildEmployeeUser', 'findUserByNik', 'isBuiltInAdminAccount', 'findBuiltInAdminAccount', 'isAdmin', 'isUser', 'requireAdmin', 'getVisibleAttendance', 'canMutateRecord', 'getCurrentEmployeeProfile', 'loadSession', 'saveSession', 'buildDemoEmployees', 'buildDemoUsers', 'buildDemoAttendance'],
  'domain/attendance.js': ['resolveAutoStatus', 'findAttendanceIndex', 'getLastAttendanceWithGeoPerUser', 'ensureUsersConsistency'],
  'data/storage.js': ['lsGet', 'lsSet', 'withIdbTimeout', 'openIndexedDB', 'idbReadAll', 'idbReplaceAll', 'idbPut', 'idbDelete'],
  'data/repositories.js': ['hasMeaningfulDraftData', 'saveFormDraftSilently', 'restoreFormDraftSilently', 'clearFormDraftSilently', 'persistAttendanceRecord', 'deleteAttendanceRecord', 'setStorageEngineStatus', 'persistAll', 'initDatabase'],
  'services/geo-service.js': ['setQuickGeoStatus', 'renderQuickGeoFromRecord', 'captureQuickGeo', 'renderGeoGuardSettings', 'setGeoCheckNote'],
  'services/export-service.js': ['downloadFile', 'exportJSON', 'exportCSV', 'CRC_TABLE', 'crc32', 'utf8Bytes', 'buildZip', 'xmlEsc', 'colName', 'buildWorkbook', 'sheetToXml', 'createExcelContext', 'STYLE', 'STATUS_FILL', 'statusFillHex', 'statusStyleLeft', 'statusCountStyle', 'excelStylesXml', 'exportExcel', 'triggerDownloadBlob', 'getExcelPeriodOptions', 'computeExcelRanges', 'renderExcelPeriodInfo', 'bindExcelExportControls', 'buildDetailSheet', 'buildSummarySheet', 'nameMinutes', 'sortRecordsForReport'],
  'ui/dom.js': ['updateHeaderDbBadge', 'applyTheme', 'showToast', 'openConfirm', 'closeConfirm', 'renderStatusBadge'],
  'ui/navigation.js': ['switchTab', 'applyRoleUI'],
  'ui/modals.js': ['toggleManualPwdField', 'refreshModalPasswordPreview', 'refreshEmpFormPasswordPreview', 'refreshResetPasswordPreview', 'openCredentialModal', 'closeCredentialModal', 'openResetPwdModal', 'closeResetPwdModal', 'openEmployeeModal', 'closeEmployeeModal', 'suggestNextNik', 'sanitizeUserForDisplay'],
  'ui/views-dashboard.js': ['populateEmployeeSelects', 'renderPosisiTab', 'renderQuickGeoForCurrentSelection', 'renderUserHistory', 'renderInputPreviewAndRecent'],
  'ui/views-map.js': ['projectGeoPoints', 'renderAttendanceMap'],
  'ui/views-reports.js': ['getFilteredReportRows', 'renderReportTab', 'renderDatabaseTab', 'renderAll'],
  'app/forms.js': ['applyEmployeeToInputForm', 'resetAttendanceForm', 'startEditRecord'],
  'app/events.js': ['bindEvents'],
  'app/main.js': ['startClock', 'boot', 'bootAsync'],
};

const mapped = new Map();
Object.entries(NAMES).forEach(([file, names]) => names.forEach((n) => mapped.set(n, file)));
const unmapped = decls.map((d) => d.name).filter((n) => !mapped.has(n));
const unknown = [...mapped.keys()].filter((n) => !declRange.has(n));
if (unmapped.length) { console.error('UNMAPPED:', unmapped.join(', ')); process.exit(1); }
if (unknown.length) { console.error('UNKNOWN:', unknown.join(', ')); process.exit(1); }

// pembagian baris: header config = baris 1..(decls[0].line-1) tidak termasuk—kita masukkan ke constants
const chunks = []; // {file, from, to}
const headerEnd = decls[0].line - 1;
chunks.push({ file: 'core/constants.js', from: 1, to: headerEnd });
decls.forEach((d) => { chunks.push({ file: mapped.get(d.name), from: d.line, to: declRange.get(d.name).to }); });

// urutkan per file berdasarkan from
const byFile = {};
for (const c of chunks) (byFile[c.file] = byFile[c.file] || []).push(c);

// pruning baris config: buang blok 'const state = {...}' dan 'let db/storageEngine/pendingConfirm/lastCredential' dari constants
// (tetap dipindah ke state.js & constants runtime block).
function splitConfigBlock() {
  const lines = allLines.slice(0, headerEnd);
  // cari blok state (const state = { ... };)
  const text = lines.join('\n');
  const stateStart = text.indexOf('  const state = {');
  if (stateStart < 0) throw new Error('state block not found');
  // cari penutup '  };' setelah stateStart
  const stateEndRel = text.indexOf('\n  };', stateStart);
  if (stateEndRel < 0) throw new Error('state block end not found');
  const stateBlock = text.slice(stateStart, stateEndRel + 6); // include '\n  };'
  let rest = text.slice(0, stateStart) + text.slice(stateEndRel + 6);
  // hapus runtime lets dari rest
  const runtimeNames = ['db', 'storageEngine', 'pendingConfirm', 'lastCredential'];
  const runtimeBlocks = [];
  for (const n of runtimeNames) {
    const re = new RegExp('^\\s*let ' + n + ' = [^\\n]*;?\\n?', 'm');
    const m = re.exec(rest);
    if (!m) throw new Error('runtime block not found: ' + n);
    runtimeBlocks.push(m[0].trim());
    rest = rest.replace(re, '');
  }
  return { rest, stateBlock, runtimeBlocks };
}
const cfg = splitConfigBlock();
// header IIFE ada di awal rest; kita buang: '(function () {' + use strict dari file modul (dibungkus saat build)
const headerPrefix = "(function () {\n  'use strict';\n";
if (!cfg.rest.startsWith(headerPrefix)) { console.error('header prefix unexpected:', JSON.stringify(cfg.rest.slice(0, 60))); process.exit(1); }
const constantsText = cfg.rest.slice(headerPrefix.length).replace(/^\n+/, '').trimEnd();

const stateText = cfg.stateBlock.replace(/^\s*const state = \{/, '  const state = {').trimEnd();
const runtimeText = cfg.runtimeBlocks.join('\n');

function writeModule(file, pieces, extraComment) {
  const full = path.join(ROOT, 'src', file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const head = '/* ============================================================================\n' +
    ' * AbsenLokal — src/' + file + '\n' +
    ' * ' + FILES[file] + '\n' +
    ' * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE aplikasi (lihat src/app.js).\n' +
    ' * ========================================================================== */\n';
  let body = pieces.join('\n\n');
  fs.writeFileSync(full, head + body.trimEnd() + '\n', 'utf8');
}

for (const file of Object.keys(FILES)) {
  if (file === 'core/constants.js') {
    writeModule(file, [constantsText + '\n\n  // Variabel runtime (state modul)\n' + runtimeText], '');
    continue;
  }
  if (file === 'core/state.js') {
    writeModule(file, [stateText], '');
    continue;
  }
  const items = (byFile[file] || []).sort((a, b) => a.from - b.from).map((c) => allLines.slice(c.from - 1, c.to).join('\n'));
  writeModule(file, items, '');
}

// Build order file (mengikuti ketergantungan konseptual)
const order = Object.keys(FILES);
fs.writeFileSync('module-order.json', JSON.stringify(order, null, 1));
console.log('modules written:', order.length);
for (const f of order) {
  const full = path.join(ROOT, 'src', f);
  const n = fs.readFileSync(full, 'utf8').split('\n').length;
  console.log(' ', f.padEnd(32), n + ' lines');
}
// baris total modul
const totalLines = order.reduce((s, f) => s + fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').split('\n').length, 0);
console.log('total module lines:', totalLines, ' (original', allLines.length + ')');
