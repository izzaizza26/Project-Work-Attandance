/* ============================================================================
 * AbsenLokal — src/core/utils.js
 * Utilitas murni: tanggal, waktu, durasi kerja, escape HTML, ID.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
  function getTodayISO() {
    const now = new Date();
    return [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
  }

  function getOffsetDateISO(daysAgo) {
    const dt = new Date();
    dt.setDate(dt.getDate() - daysAgo);
    return [
      dt.getFullYear(),
      String(dt.getMonth() + 1).padStart(2, '0'),
      String(dt.getDate()).padStart(2, '0'),
    ].join('-');
  }

  function getCurrentTimeHHMM() {
    const now = new Date();
    return String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  }

  function formatClockNow() {
    const now = new Date();
    return [
      String(now.getHours()).padStart(2, '0'),
      String(now.getMinutes()).padStart(2, '0'),
      String(now.getSeconds()).padStart(2, '0'),
    ].join(':');
  }

  function formatDateID(iso) {
    if (!iso) return '-';
    const parts = iso.split('-').map(Number);
    if (parts.length !== 3) return iso;
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return dt.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  function calcDuration(checkIn, checkOut) {
    if (!checkIn || !checkOut) return '-';
    const [h1, m1] = checkIn.split(':').map(Number);
    const [h2, m2] = checkOut.split(':').map(Number);
    const diff = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (Number.isNaN(diff) || diff <= 0) return '-';
    return Math.floor(diff / 60) + 'j ' + String(diff % 60).padStart(2, '0') + 'm';
  }

  function generateId(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---------- Seed Data ----------
  // Tidak ada data dummy: daftar karyawan, akun, dan absensi dimulai kosong
  // dan bertambah hanya ketika Admin mendaftarkan user atau menginput absensi.
  function pad2(n) { return String(n).padStart(2, '0'); }

  function parseISO(iso) {
    const p = String(iso || '').split('-').map(Number);
    return new Date(p[0], (p[1] || 1) - 1, p[2] || 1);
  }
  function toISO(dt) {
    return [dt.getFullYear(), pad2(dt.getMonth() + 1), pad2(dt.getDate())].join('-');
  }
  function addDaysISO(iso, days) {
    const dt = parseISO(iso);
    dt.setDate(dt.getDate() + days);
    return toISO(dt);
  }
  function dateDiffDays(fromISO, toISOStr) {
    return Math.abs(Math.round((parseISO(toISOStr) - parseISO(fromISO)) / 86400000)) + 1;
  }
  // minggu dimulai Senin
  function startOfWeekISO(iso) {
    const dt = parseISO(iso);
    const day = (dt.getDay() + 6) % 7; // 0=Senin
    dt.setDate(dt.getDate() - day);
    return toISO(dt);
  }
  const DAY_NAMES_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const MONTH_NAMES_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  function durationMinutes(checkIn, checkOut) {
    if (!checkIn || !checkOut) return 0;
    const [h1, m1] = checkIn.split(':').map(Number);
    const [h2, m2] = checkOut.split(':').map(Number);
    const diff = (h2 * 60 + m2) - (h1 * 60 + m1);
    return diff > 0 ? diff : 0;
  }
