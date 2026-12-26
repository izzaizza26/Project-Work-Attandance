/* ============================================================================
 * AbsenLokal — app.js (BUILD ARTIFACT — jangan edit langsung)
 * Dibangun dari modul Clean Architecture di folder absenlokal-v1.0.0/src/
 * melalui: node tools/build.mjs
 * Urutan lapisan: core -> domain -> data -> services -> ui -> app
 * ========================================================================== */
(function () {
  'use strict';

  // ===== core/constants.js =====
  const DB_NAME = 'AbsenLokalDB';
  const DB_VERSION = 2;
  const STORE_ATTENDANCE = 'attendance';
  const STORE_EMPLOYEES = 'employees';
  const STORE_USERS = 'users';
  const SESSION_KEY = 'absenlokal_session_v1';
  const LS_KEYS = {
    attendance: 'absenlokal_attendance_v1',
    employees: 'absenlokal_employees_v1',
    users: 'absenlokal_users_v1',
    settings: 'absenlokal_settings_v1',
    initialized: 'absenlokal_initialized_v1',
    theme: 'absenlokal_theme_v1',
  };

  const STATUS_META = {
    Hadir:     { badgeClass: 'badge-hadir',     label: 'Hadir' },
    Terlambat: { badgeClass: 'badge-terlambat', label: 'Terlambat' },
    Izin:      { badgeClass: 'badge-izin',      label: 'Izin' },
    Sakit:     { badgeClass: 'badge-sakit',     label: 'Sakit' },
    Cuti:      { badgeClass: 'badge-cuti',      label: 'Cuti' },
    Alpha:     { badgeClass: 'badge-alpha',     label: 'Alpha' },
  };

  const WORK_MODES = [
    'WFO - Kantor Pusat',
    'WFO - Cabang',
    'WFH - Remote',
    'Dinas Luar',
  ];

  const MODE_COLORS = {
    'WFO - Kantor Pusat': 'var(--primary)',
    'WFO - Cabang': 'var(--success)',
    'WFH - Remote': 'var(--info)',
    'Dinas Luar': 'var(--warning)',
  };

  let db = null;
  let storageEngine = 'Memori Sesi';
  let pendingConfirm = null;
  let lastCredential = null;
  const MIN_USER_PASSWORD_LENGTH = 6;

  // ---------- Anti Fake GPS & Batas Jarak Absensi ----------
  const GEO_MIN_RADIUS_KM = 1;
  const GEO_MAX_RADIUS_KM = 3;
  const GEO_MAX_ACCURACY_M = 250;
  const GEO_MIN_ACCURACY_M = 1;
  const GEO_MAX_FIX_AGE_MS = 2 * 60 * 1000;

  const IDB_TIMEOUT_MS = 1500;

  const DRAFT_KEY = 'absenlokal_draft_v1';

  // ===== core/sha256.js =====
  function sha256Hex(input) {
    const utf8 = unescape(encodeURIComponent(String(input ?? '')));
    const words = [];
    for (let i = 0; i < utf8.length; i++) {
      words[i >> 2] |= utf8.charCodeAt(i) << (24 - (i % 4) * 8);
    }
    const bitLen = utf8.length * 8;
    words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
    words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;

    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    let H0 = 0x6a09e667, H1 = 0xbb67ae85, H2 = 0x3c6ef372, H3 = 0xa54ff53a;
    let H4 = 0x510e527f, H5 = 0x9b05688c, H6 = 0x1f83d9ab, H7 = 0x5be0cd19;
    const rotr = (n, x) => (x >>> n) | (x << (32 - n));
    const W = new Array(64);

    for (let i = 0; i < words.length; i += 16) {
      let a = H0, b = H1, c = H2, d = H3, e = H4, f = H5, g = H6, h = H7;
      for (let t = 0; t < 64; t++) {
        if (t < 16) {
          W[t] = words[i + t] | 0;
        } else {
          const s0 = rotr(7, W[t - 15]) ^ rotr(18, W[t - 15]) ^ (W[t - 15] >>> 3);
          const s1 = rotr(17, W[t - 2]) ^ rotr(19, W[t - 2]) ^ (W[t - 2] >>> 10);
          W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
        }
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[t] + W[t]) | 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      H0 = (H0 + a) | 0; H1 = (H1 + b) | 0; H2 = (H2 + c) | 0; H3 = (H3 + d) | 0;
      H4 = (H4 + e) | 0; H5 = (H5 + f) | 0; H6 = (H6 + g) | 0; H7 = (H7 + h) | 0;
    }
    return [H0, H1, H2, H3, H4, H5, H6, H7].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }

  // ===== core/state.js =====
  const state = {
    attendance: [],
    employees: [],
    users: [],
    currentUser: null,
    settings: {
      lateThreshold: '08:30',
      geoGuardEnabled: false,
      geoOfficeLat: -6.2088,
      geoOfficeLng: 106.8456,
      geoMaxDistanceKm: 1,
    },
    lastSync: null,
    lastGeoCheck: null,
    selectedDate: getTodayISO(),
    activeTab: 'posisi',
    bootPromise: null,
  };

  // ---------- Pure-JS SHA-256 & Auth Helpers ----------

  // ===== core/utils.js =====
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

  // ===== domain/geo.js =====
  function normalizeGeoSettings() {
    const s = state.settings;
    s.geoGuardEnabled = Boolean(s.geoGuardEnabled);
    const lat = Number(s.geoOfficeLat);
    const lng = Number(s.geoOfficeLng);
    s.geoOfficeLat = Number.isFinite(lat) ? lat : -6.2088;
    s.geoOfficeLng = Number.isFinite(lng) ? lng : 106.8456;
    let km = Number(s.geoMaxDistanceKm);
    if (!Number.isFinite(km)) km = GEO_MIN_RADIUS_KM;
    km = Math.min(GEO_MAX_RADIUS_KM, Math.max(GEO_MIN_RADIUS_KM, km));
    s.geoMaxDistanceKm = Math.round(km * 10) / 10;
    return s;
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function isWithinIndonesia(lat, lng) {
    // Perkiraan batas wilayah Indonesia (termasuk area laut/pulau utama)
    return lat >= -11.5 && lat <= 6.5 && lng >= 94 && lng <= 142;
  }

  function extractCoordFromLocation(text) {
    const m = /(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/.exec(String(text || ''));
    if (!m) return null;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat, lng };
  }

  function analyzeGeoPosition(pos, extra) {
    const opts = extra || {};
    const settings = normalizeGeoSettings();
    const source = opts.source || 'gps';
    const flags = [];
    const c = (pos && pos.coords) || {};
    const lat = Number(c.latitude);
    const lng = Number(c.longitude);
    const accuracy = Number(c.accuracy);
    const fixTime = Number(pos && pos.timestamp);
    const now = Date.now();
    let distanceKm = null;

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      flags.push('Koordinat GPS tidak valid.');
    } else {
      if (Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6) flags.push('Lokasi 0,0 (Null Island) terdeteksi — indikasi GPS palsu.');
      if (!isWithinIndonesia(lat, lng)) flags.push('Koordinat berada di luar wilayah Indonesia.');
      if (source === 'gps') {
        if (Number.isFinite(accuracy)) {
          if (accuracy <= GEO_MIN_ACCURACY_M) flags.push('Akurasi GPS terlalu sempurna (' + accuracy + ' m) — indikasi lokasi palsu.');
          else if (accuracy > GEO_MAX_ACCURACY_M) flags.push('Akurasi GPS terlalu rendah (' + Math.round(accuracy) + ' m).');
        } else {
          flags.push('Akurasi GPS tidak tersedia.');
        }
        if (Number.isFinite(fixTime)) {
          const age = now - fixTime;
          if (age > GEO_MAX_FIX_AGE_MS) flags.push('Data GPS terindikasi lama (' + Math.round(age / 1000) + ' dtk) — kemungkinan lokasi dibekukan.');
        } else {
          flags.push('Waktu perolehan GPS tidak tersedia.');
        }
      }

      if (Number.isFinite(settings.geoOfficeLat) && Number.isFinite(settings.geoOfficeLng)) {
        distanceKm = haversineKm(lat, lng, settings.geoOfficeLat, settings.geoOfficeLng);
        if (settings.geoGuardEnabled && distanceKm > settings.geoMaxDistanceKm) {
          flags.push('Lokasi di luar radius kantor (' + distanceKm.toFixed(2) + ' km, batas ' + settings.geoMaxDistanceKm + ' km).');
        }
      }

      if (source === 'gps' && opts.prevRec && opts.prevRec.geoLat != null && opts.prevRec.geoLng != null && opts.prevRec.updatedAt) {
        const prevTime = Date.parse(opts.prevRec.updatedAt);
        if (Number.isFinite(prevTime) && now > prevTime) {
          const jumpKm = haversineKm(lat, lng, Number(opts.prevRec.geoLat), Number(opts.prevRec.geoLng));
          const minutes = (now - prevTime) / 60000;
          if (minutes < 5 && jumpKm > 30) flags.push('Lompatan lokasi tidak wajar (' + jumpKm.toFixed(1) + ' km dalam ' + Math.max(1, Math.round(minutes)) + ' menit).');
        }
      }
    }

    return {
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      accuracy: Number.isFinite(accuracy) ? accuracy : null,
      timestamp: Number.isFinite(fixTime) ? fixTime : null,
      source,
      distanceKm,
      flags,
      suspect: flags.length > 0,
    };
  }

  function getGeoStatusLabel(rec) {
    if (!rec) return '';
    if (rec.geoFakeSuspect) return 'GPS Terindikasi Fake';
    if (rec.geoLat != null && rec.geoLng != null) return 'GPS Valid';
    return '';
  }

  function getGeoStatusBadgeHtml(rec) {
    if (!rec) return '';
    if (rec.geoFakeSuspect) return '<span class="status-badge badge-alpha"><span class="dot"></span>GPS Mencurigakan</span>';
    if (rec.geoLat != null && rec.geoLng != null) return '<span class="status-badge badge-hadir"><span class="dot"></span>GPS Valid</span>';
    return '';
  }

  // ---------- Posisi GPS untuk Absen Cepat (Clock In) ----------

  // ===== domain/auth.js =====
  function randomHex(len) {
    const arr = new Uint8Array(Math.ceil(len / 2));
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, len);
  }



  function formatBirthDatePassword(isoDate) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
    if (!m) return '';
    return m[3] + m[2] + m[1]; // DDMMYYYY
  }

  function hashPassword(plain, salt) {
    return sha256Hex(String(salt) + ':' + String(plain));
  }

  function verifyPassword(plain, userObj) {
    if (!userObj || !userObj.passwordHash || !userObj.passwordSalt) return false;
    return hashPassword(plain, userObj.passwordSalt) === userObj.passwordHash;
  }

  function getPasswordSourceLabel(source) {
    if (source === 'birthdate') return 'Tanggal Lahir (DDMMYYYY)';
    if (source === 'random') return 'Angka Acak (Lama)';
    if (source === 'manual') return 'Input Manual Admin';
    if (source === 'default') return 'Password Awal Admin';
    return 'Otomatis';
  }

  function resolvePasswordDraft(birthDate, mode, manualPassword) {
    const fromBirth = formatBirthDatePassword(birthDate);
    const manual = String(manualPassword || '').trim();
    if (mode === 'manual') {
      if (!manual) return { plain: '', source: 'manual-missing', label: 'Ketik password manual terlebih dahulu' };
      if (manual.length < MIN_USER_PASSWORD_LENGTH) return { plain: '', source: 'manual-short', label: 'Password minimal ' + MIN_USER_PASSWORD_LENGTH + ' karakter' };
      return { plain: manual, source: 'manual', label: 'Input Manual Admin' };
    }
    if (mode === 'birthdate') {
      if (fromBirth) return { plain: fromBirth, source: 'birthdate', label: 'Tanggal Lahir (DDMMYYYY)' };
      return { plain: '', source: 'birthdate-missing', label: 'Isi tanggal lahir terlebih dahulu' };
    }
    if (fromBirth) {
      return { plain: fromBirth, source: 'birthdate', label: 'Tanggal Lahir (DDMMYYYY)' };
    }
    return { plain: '', source: 'auto-missing', label: 'Isi tanggal lahir atau pilih Input Manual' };
  }

  function buildAdminUser(plainPassword, source) {
    const salt = randomHex(16);
    const pwd = plainPassword || 'admin123';
    return {
      id: 'ADMIN',
      username: 'admin',
      role: 'admin',
      nik: '',
      name: 'Administrator',
      birthDate: '',
      passwordSalt: salt,
      passwordHash: hashPassword(pwd, salt),
      passwordSource: source || 'default',
      updatedAt: new Date().toISOString(),
    };
  }

  function buildEmployeeUser(emp, plainPassword, source) {
    const nik = String(emp.nik || '').trim().toUpperCase();
    const salt = randomHex(16);
    return {
      id: nik,
      username: nik,
      role: 'user',
      nik,
      name: emp.name || nik,
      birthDate: emp.birthDate || '',
      passwordSalt: salt,
      passwordHash: hashPassword(plainPassword, salt),
      passwordSource: source || 'manual',
      updatedAt: new Date().toISOString(),
    };
  }

  // Cari akun login milik karyawan berdasarkan NIK (role User maupun Admin).
  function findUserByNik(nik) {
    const target = String(nik || '').trim().toUpperCase();
    if (!target) return null;
    return state.users.find((u) => u && u.id !== 'ADMIN' && String(u.nik || '').trim().toUpperCase() === target) || null;
  }

  function isBuiltInAdminAccount(userObj) {
    return Boolean(userObj && userObj.id === 'ADMIN');
  }

  function findBuiltInAdminAccount() {
    return state.users.find((u) => u && u.id === 'ADMIN') || null;
  }

  function isAdmin() {
    return Boolean(state.currentUser && state.currentUser.role === 'admin');
  }

  function isUser() {
    return Boolean(state.currentUser && state.currentUser.role === 'user');
  }

  function requireAdmin(actionLabel) {
    if (isAdmin()) return true;
    showToast('Akses ditolak: ' + (actionLabel || 'fitur ini') + ' hanya untuk Admin.', 'error');
    return false;
  }

  function getVisibleAttendance() {
    if (isAdmin()) return state.attendance;
    if (isUser()) {
      const myNik = String(state.currentUser.nik || '').toUpperCase();
      return state.attendance.filter((r) => String(r.nik || '').toUpperCase() === myNik);
    }
    return [];
  }

  function canMutateRecord(rec) {
    if (!rec) return false;
    if (isAdmin()) return true;
    if (isUser()) return String(rec.nik || '').toUpperCase() === String(state.currentUser.nik || '').toUpperCase();
    return false;
  }

  function getCurrentEmployeeProfile() {
    if (!isUser()) return null;
    const myNik = String(state.currentUser.nik || '').toUpperCase();
    return state.employees.find((e) => String(e.nik || '').toUpperCase() === myNik) || {
      id: myNik,
      nik: myNik,
      name: state.currentUser.name || myNik,
      position: '-',
      department: '-',
      birthDate: state.currentUser.birthDate || '',
    };
  }

  function loadSession() {
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.userId) return null;
      const matched = state.users.find((u) => u.id === parsed.userId);
      if (!matched) return null;
      return {
        userId: matched.id,
        username: matched.username,
        role: matched.role,
        nik: matched.nik || '',
        name: matched.name || matched.username,
        birthDate: matched.birthDate || '',
        loginAt: parsed.loginAt || new Date().toISOString(),
      };
    } catch {
      return null;
    }
  }

  function saveSession(sessionObj) {
    try {
      if (!sessionObj) window.sessionStorage.removeItem(SESSION_KEY);
      else window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionObj));
    } catch {
      // ignore storage errors
    }
  }

  // ---------- Date & Time Helpers ----------
  function buildDemoEmployees() {
    return [];
  }

  function buildDemoUsers() {
    return [];
  }

  function buildDemoAttendance() {
    return [];
  }

  // Menjamin konsistensi daftar akun terhadap data karyawan tersimpan:
  // - akun Administrator bawaan selalu ada dan ber-role admin;
  // - setiap karyawan memiliki akun login (dibuat dari tgl lahir/NIK bila belum ada);
  // - nama & tanggal lahir akun mengikuti master karyawan terbaru.
  // Mengembalikan true bila ada perubahan yang perlu disimpan.

  // ===== domain/attendance.js =====
  function ensureUsersConsistency() {
    let changed = false;
    if (!Array.isArray(state.users)) { state.users = []; changed = true; }
    if (!state.users.some((u) => u && u.id === 'ADMIN')) {
      state.users.unshift(buildAdminUser('admin123', 'default'));
      changed = true;
    }
    if (!state.users.some((u) => u && u.role === 'admin')) {
      const builtIn = state.users.find((u) => u && u.id === 'ADMIN');
      if (builtIn) builtIn.role = 'admin';
      changed = true;
    }
    for (const emp of state.employees) {
      const nik = String(emp.nik || '').trim().toUpperCase();
      if (!nik) continue;
      const existing = findUserByNik(nik);
      if (!existing) {
        const fromBirth = formatBirthDatePassword(emp.birthDate);
        const fallbackPwd = fromBirth || nik;
        state.users.push(buildEmployeeUser(emp, fallbackPwd, fromBirth ? 'birthdate' : 'manual'));
        changed = true;
      } else if (existing.name !== emp.name || (emp.birthDate && existing.birthDate !== emp.birthDate)) {
        existing.name = emp.name;
        if (emp.birthDate) existing.birthDate = emp.birthDate;
        changed = true;
      }
    }
    return changed;
  }

  // ---------- Database Layer (IndexedDB + localStorage mirror) ----------
  function findAttendanceIndex(date, nik, fallbackId) {
    let idx = -1;
    if (fallbackId) idx = state.attendance.findIndex((r) => r.id === fallbackId);
    if (idx < 0) {
      const upper = String(nik || '').toUpperCase();
      idx = state.attendance.findIndex((r) => r.date === date && String(r.nik || '').toUpperCase() === upper);
    }
    return idx;
  }

  // Tulis satu record attendance secara atomik: mirror localStorage + upsert IndexedDB.
  // Tidak pernah menghapus record lain yang sudah tersimpan.
  function resolveAutoStatus(hhmm) {
    if (!hhmm) return 'Hadir';
    return hhmm > (state.settings.lateThreshold || '08:30') ? 'Terlambat' : 'Hadir';
  }

  function getLastAttendanceWithGeoPerUser() {
    const byNik = new Map();
    for (const r of state.attendance) {
      if (r.geoLat == null || r.geoLng == null) continue;
      if (!Number.isFinite(Number(r.geoLat)) || !Number.isFinite(Number(r.geoLng))) continue;
      const nik = String(r.nik || '').trim().toUpperCase();
      if (!nik) continue;
      const prev = byNik.get(nik);
      const stamp = String(r.date || '') + ' ' + String(r.checkOut || r.checkIn || '') + ' ' + String(r.updatedAt || '');
      if (!prev || stamp >= prev._stamp) byNik.set(nik, { ...r, _stamp: stamp });
    }
    return [...byNik.values()].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'id'));
  }

  // ===== data/storage.js =====
  function lsGet(key) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function lsSet(key, val) {
    try {
      window.localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch {
      return false;
    }
  }

  // Semua operasi IndexedDB diberi batas waktu: transmisi yang tertunda (mis. koneksi
  // lain mengunci database) tidak boleh menggantung boot/login hingga layar berhenti merespons.
  function withIdbTimeout(promise, fallback, ms) {
    return new Promise((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (!done) { done = true; resolve(fallback); }
      }, ms || IDB_TIMEOUT_MS);
      Promise.resolve(promise).then((val) => {
        if (!done) { done = true; clearTimeout(timer); resolve(val); }
      }, () => {
        if (!done) { done = true; clearTimeout(timer); resolve(fallback); }
      });
    });
  }

  function openIndexedDB() {
    const opening = new Promise((resolve) => {
      if (!('indexedDB' in window)) return resolve(null);
      try {
        const req = window.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (evt) => {
          const idb = evt.target.result;
          if (!idb.objectStoreNames.contains(STORE_ATTENDANCE)) {
            const store = idb.createObjectStore(STORE_ATTENDANCE, { keyPath: 'id' });
            store.createIndex('date', 'date', { unique: false });
          }
          if (!idb.objectStoreNames.contains(STORE_EMPLOYEES)) {
            idb.createObjectStore(STORE_EMPLOYEES, { keyPath: 'id' });
          }
          if (!idb.objectStoreNames.contains(STORE_USERS)) {
            idb.createObjectStore(STORE_USERS, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return withIdbTimeout(opening, null);
  }

  function idbReadAll(storeName) {
    const reading = new Promise((resolve) => {
      if (!db) return resolve(null);
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return withIdbTimeout(reading, null);
  }

  function idbReplaceAll(storeName, items) {
    const writing = new Promise((resolve) => {
      if (!db) return resolve(false);
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.clear();
        for (const item of items) store.put(item);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    return withIdbTimeout(writing, false);
  }

  // Upsert satu record tanpa menyentuh record lain di IndexedDB.
  function idbPut(storeName, item) {
    const writing = new Promise((resolve) => {
      if (!db) return resolve(false);
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(item);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    return withIdbTimeout(writing, false);
  }

  // Hapus satu record saja dari IndexedDB (hanya dipanggil setelah admin konfirmasi).
  function idbDelete(storeName, key) {
    const removing = new Promise((resolve) => {
      if (!db) return resolve(false);
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    return withIdbTimeout(removing, false);
  }

  // ===== data/repositories.js =====
  function hasMeaningfulDraftData(draft) {
    if (!draft || typeof draft !== 'object') return false;
    if (draft.editRecordId) return true;
    if (String(draft.inputNotes || '').trim()) return true;
    if (String(draft.inputLocation || '').trim()) return true;
    if (isAdmin()) {
      if (String(draft.inputNik || '').trim() || String(draft.inputName || '').trim() ||
          String(draft.inputPosition || '').trim() || String(draft.inputDepartment || '').trim()) {
        return true;
      }
    }
    return false;
  }

  function saveFormDraftSilently() {
    try {
      if (!state.currentUser) return;
      const form = document.getElementById('attendanceForm');
      if (!form) return;
      const draft = { owner: String(state.currentUser ? (state.currentUser.userId || state.currentUser.id || '') : '') };
      ['editRecordId', 'inputNik', 'inputName', 'inputPosition', 'inputDepartment', 'inputDate', 'inputStatus',
        'inputCheckIn', 'inputCheckOut', 'inputWorkMode', 'inputLocation', 'inputNotes', 'inputSelectEmployee']
        .forEach((id) => {
          const el = document.getElementById(id);
          if (el) draft[id] = el.value;
        });
      draft.inputSaveEmployee = Boolean(document.getElementById('inputSaveEmployee') && document.getElementById('inputSaveEmployee').checked);
      if (!hasMeaningfulDraftData(draft)) return;
      lsSet(DRAFT_KEY, draft);
    } catch {
      // abaikan: draft hanya pelindung tambahan
    }
  }

  function restoreFormDraftSilently() {
    try {
      const draft = lsGet(DRAFT_KEY);
      if (!draft || typeof draft !== 'object') return false;
      // Draft hanya dipulihkan untuk akun pemilik draft dan jika berisi inputan bermakna.
      const ownerId = state.currentUser ? String(state.currentUser.userId || state.currentUser.id || '') : '';
      if (!ownerId || String(draft.owner || '') !== ownerId) return false;
      if (!hasMeaningfulDraftData(draft)) return false;
      const form = document.getElementById('attendanceForm');
      if (!form) return false;
      const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el && typeof val === 'string') el.value = val;
      };
      setVal('inputNik', draft.inputNik);
      setVal('inputName', draft.inputName);
      setVal('inputPosition', draft.inputPosition);
      setVal('inputDepartment', draft.inputDepartment);
      setVal('inputDate', draft.inputDate);
      setVal('inputStatus', draft.inputStatus);
      setVal('inputCheckIn', draft.inputCheckIn);
      setVal('inputCheckOut', draft.inputCheckOut);
      setVal('inputWorkMode', draft.inputWorkMode);
      setVal('inputLocation', draft.inputLocation);
      setVal('inputNotes', draft.inputNotes);
      const saveEmp = document.getElementById('inputSaveEmployee');
      if (saveEmp) saveEmp.checked = isAdmin() ? draft.inputSaveEmployee !== false : false;
      // Pulihkan mode edit bila record yang diedit masih ada dan boleh diubah.
      if (draft.editRecordId) {
        const rec = state.attendance.find((r) => r.id === draft.editRecordId);
        if (rec && canMutateRecord(rec)) {
          document.getElementById('editRecordId').value = rec.id;
          document.getElementById('formHeading').textContent = 'Edit Data Absensi: ' + rec.name;
          document.getElementById('btnSubmitForm').textContent = 'Perbarui Data';
          const badge = document.getElementById('formModeBadge');
          badge.className = 'status-badge badge-terlambat';
          badge.textContent = 'Mode Edit · Draft';
        } else {
          document.getElementById('editRecordId').value = '';
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  function clearFormDraftSilently() {
    try {
      window.localStorage.removeItem(DRAFT_KEY);
      if (window.sessionStorage) window.sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      // abaikan
    }
  }

  async function persistAttendanceRecord(rec) {
    state.lastSync = new Date();
    const lsOk = lsSet(LS_KEYS.attendance, state.attendance);
    lsSet(LS_KEYS.settings, state.settings);
    lsSet(LS_KEYS.initialized, true);
    const idbOk = await idbPut(STORE_ATTENDANCE, rec);
    setStorageEngineStatus(idbOk, lsOk);
  }

  async function deleteAttendanceRecord(id) {
    state.lastSync = new Date();
    const lsOk = lsSet(LS_KEYS.attendance, state.attendance);
    lsSet(LS_KEYS.initialized, true);
    const idbOk = await idbDelete(STORE_ATTENDANCE, id);
    setStorageEngineStatus(idbOk, lsOk);
  }

  function setStorageEngineStatus(idbOk, lsOk) {
    if (idbOk && lsOk) storageEngine = 'IndexedDB + localStorage';
    else if (idbOk) storageEngine = 'IndexedDB';
    else if (lsOk) storageEngine = 'localStorage';
    else storageEngine = 'Memori Sesi';
    updateHeaderDbBadge();
  }

  async function persistAll() {
    state.lastSync = new Date();
    const lsOk = lsSet(LS_KEYS.attendance, state.attendance) &&
      lsSet(LS_KEYS.employees, state.employees) &&
      lsSet(LS_KEYS.users, state.users);
    lsSet(LS_KEYS.settings, state.settings);
    lsSet(LS_KEYS.initialized, true);
    const idbOk = (await idbReplaceAll(STORE_ATTENDANCE, state.attendance)) &&
      (await idbReplaceAll(STORE_EMPLOYEES, state.employees)) &&
      (await idbReplaceAll(STORE_USERS, state.users));
    setStorageEngineStatus(idbOk, lsOk);
  }

  async function initDatabase() {
    try {
      db = await openIndexedDB();
    } catch {
      db = null;
    }
    const savedSettings = lsGet(LS_KEYS.settings);
    if (savedSettings && savedSettings.lateThreshold) {
      state.settings = { ...state.settings, ...savedSettings };
    }
    normalizeGeoSettings();
    const wasInit = Boolean(lsGet(LS_KEYS.initialized));

    let att = db ? await idbReadAll(STORE_ATTENDANCE) : null;
    let emp = db ? await idbReadAll(STORE_EMPLOYEES) : null;
    let usr = db ? await idbReadAll(STORE_USERS) : null;

    if (!att || att.length === 0) {
      const lsAtt = lsGet(LS_KEYS.attendance);
      if (Array.isArray(lsAtt) && (lsAtt.length > 0 || wasInit)) att = lsAtt;
    }
    if (!emp || emp.length === 0) {
      const lsEmp = lsGet(LS_KEYS.employees);
      if (Array.isArray(lsEmp) && (lsEmp.length > 0 || wasInit)) emp = lsEmp;
    }
    if (!usr || usr.length === 0) {
      const lsUsr = lsGet(LS_KEYS.users);
      if (Array.isArray(lsUsr) && lsUsr.length > 0) usr = lsUsr;
    }

    // Tidak ada data dummy: mulai dari database bersih (hanya akun Admin bawaan).
    const noStoredData = (!att || att.length === 0) && (!emp || emp.length === 0) && (!usr || usr.length === 0);
    if (!wasInit && noStoredData) {
      state.employees = [];
      state.attendance = [];
      state.users = [buildAdminUser('admin123', 'default')];
      await persistAll();
    } else {
      state.employees = Array.isArray(emp) ? emp : [];
      state.attendance = Array.isArray(att) ? att : [];
      state.users = Array.isArray(usr) ? usr : [];
      const migrated = ensureUsersConsistency();
      if (migrated) {
        await persistAll();
      } else {
        // Selaraskan mirror localStorage dengan data yang berhasil dibaca dari IndexedDB.
        lsSet(LS_KEYS.attendance, state.attendance);
        lsSet(LS_KEYS.employees, state.employees);
        lsSet(LS_KEYS.users, state.users);
        lsSet(LS_KEYS.settings, state.settings);
        lsSet(LS_KEYS.initialized, true);
        storageEngine = db ? 'IndexedDB + localStorage' : 'localStorage';
        state.lastSync = new Date();
        updateHeaderDbBadge();
      }
    }
  }

  // ===== services/geo-service.js =====
  function setQuickGeoStatus(stateName, badgeText, detailText, badgeClass) {
    const bar = document.getElementById('quickGeoStatus');
    if (!bar) return;
    bar.className = 'quick-geo-bar' + (stateName ? ' is-' + stateName : '');
    bar.innerHTML = '<span class="status-badge ' + (badgeClass || 'badge-neutral') + '"><span class="dot"></span>' + escapeHtml(badgeText) + '</span>' +
      '<span class="muted text-xs">' + escapeHtml(detailText || '') + '</span>';
  }

  function renderQuickGeoFromRecord(rec) {
    if (!rec || rec.geoLat == null || rec.geoLng == null) {
      setQuickGeoStatus('', 'Posisi belum diambil', 'Klik Clock In — posisi GPS Anda otomatis diambil dan tercatat.', 'badge-neutral');
      return;
    }
    const coords = Number(rec.geoLat).toFixed(5) + ', ' + Number(rec.geoLng).toFixed(5);
    const acc = rec.geoAccuracy != null ? ' · akurasi ' + Math.round(rec.geoAccuracy) + ' m' : '';
    const dist = rec.geoDistanceKm != null ? ' · ' + Number(rec.geoDistanceKm).toFixed(2) + ' km dari kantor' : '';
    if (rec.geoFakeSuspect) {
      setQuickGeoStatus('warn', 'Posisi tercatat (perlu verifikasi)', coords + acc + dist + (Array.isArray(rec.geoFlags) && rec.geoFlags[0] ? ' · ' + rec.geoFlags[0] : ''), 'badge-terlambat');
    } else {
      setQuickGeoStatus('ok', 'Posisi tercatat', coords + acc + dist, 'badge-hadir');
    }
  }

  // Ambil posisi GPS saat Clock In. Mengembalikan { geo, error } — tidak pernah melempar.
  function captureQuickGeo(prevRec) {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ geo: null, error: 'Browser tidak mendukung deteksi GPS.' });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ geo: analyzeGeoPosition(pos, { prevRec: prevRec || null }), error: null }),
        (err) => {
          const msg = err && err.code === 1
            ? 'Izin lokasi ditolak — posisi tidak dapat diambil.'
            : (err && err.code === 3 ? 'Waktu ambil posisi habis — coba lagi.' : 'Posisi tidak tersedia saat ini.');
          resolve({ geo: null, error: msg });
        },
        { timeout: 8000, enableHighAccuracy: true, maximumAge: 0 }
      );
    });
  }

  function renderGeoGuardSettings() {
    normalizeGeoSettings();
    const s = state.settings;
    const enabled = document.getElementById('geoGuardEnabled');
    const lat = document.getElementById('geoOfficeLat');
    const lng = document.getElementById('geoOfficeLng');
    const km = document.getElementById('geoMaxDistanceKm');
    if (enabled) enabled.checked = Boolean(s.geoGuardEnabled);
    if (lat) lat.value = s.geoOfficeLat;
    if (lng) lng.value = s.geoOfficeLng;
    if (km) km.value = s.geoMaxDistanceKm;
  }

  function setGeoCheckNote(analysis) {
    const el = document.getElementById('geoCheckNote');
    if (!el) return;
    if (!analysis) {
      el.textContent = 'Status GPS akan diperiksa saat tombol GPS ditekan (anti fake GPS & batas jarak).';
      el.className = 'muted text-xs helper-note';
      return;
    }
    if (analysis.suspect) {
      el.textContent = 'GPS terindikasi palsu/mencurigakan: ' + analysis.flags.join(' ');
      el.className = 'text-xs helper-note strong';
      el.style.color = 'var(--danger)';
    } else {
      const extra = analysis.distanceKm != null ? ' · Jarak ke kantor: ' + analysis.distanceKm.toFixed(2) + ' km' : '';
      el.textContent = 'GPS valid' + (analysis.accuracy != null ? ' · Akurasi ' + Math.round(analysis.accuracy) + ' m' : '') + extra;
      el.className = 'text-xs helper-note strong';
      el.style.color = 'var(--success)';
    }
  }

  // ===== services/export-service.js =====
  function downloadFile(content, filename, mimeType) {
    if (!requireAdmin('unduh file')) return;
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJSON() {
    if (!requireAdmin('ekspor JSON')) return;
    const payload = { database: DB_NAME, exportedAt: new Date().toISOString(), settings: state.settings, employees: state.employees, users: state.users, attendance: state.attendance };
    downloadFile(JSON.stringify(payload, null, 2), 'absenlokal-backup-' + getTodayISO() + '.json', 'application/json');
    showToast('Backup JSON berhasil diunduh.');
  }

  function exportCSV() {
    if (!requireAdmin('ekspor CSV')) return;
    const rows = getFilteredReportRows();
    const headers = ['ID', 'Tanggal', 'NIK', 'Nama', 'Posisi / Jabatan', 'Divisi', 'Jam Masuk', 'Jam Pulang', 'Durasi', 'Posisi Attendance', 'Lokasi', 'Status GPS', 'Status', 'Catatan'];
    const cell = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lines = [headers.map(cell).join(',')];
    for (const r of rows) {
      lines.push([r.id, r.date, r.nik, r.name, r.position, r.department, r.checkIn, r.checkOut, calcDuration(r.checkIn, r.checkOut), r.workMode, r.location, getGeoStatusLabel(r) || '-', r.status, r.notes].map(cell).join(','));
    }
    downloadFile('\uFEFF' + lines.join('\r\n'), 'laporan-absensi-' + getTodayISO() + '.csv', 'text/csv;charset=utf-8;');
    showToast('Laporan CSV (' + rows.length + ' baris) berhasil diunduh.');
  }

  // ---------- Excel (.xlsx) Writer — tanpa library eksternal ----------
  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8Bytes(str) {
    return new TextEncoder().encode(str);
  }

  // Membuat arsip ZIP standar (store, tanpa kompresi) — valid untuk dibaca Excel/WPS/Google Sheets.
  function buildZip(files) {
    const chunks = [];
    const central = [];
    let offset = 0;
    const dosTime = 0;
    const dosDate = ((2024 - 1980) << 9) | (1 << 5) | 1;
    for (const f of files) {
      const nameBytes = utf8Bytes(f.name);
      const data = f.data;
      const crc = crc32(data);
      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      chunks.push(local, data);

      const cd = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);
      central.push(cd);
      offset += local.length + data.length;
    }
    let centralSize = 0;
    for (const cd of central) centralSize += cd.length;
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, central.length, true);
    ev.setUint16(10, central.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    return new Blob([...chunks, ...central, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  function xmlEsc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  }

  function colName(n) {
    let s = '';
    while (n > 0) {
      const m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  // Builder workbook sederhana: arguments = sheet { name, cols:[{width}], rows:[[{v, s, t}]], merges, freezeRow, autoFilter, printTitleRows }
  // cell: v=value, s=styleIndex, t='s' (shared string) | 'n' (number) | 'f' (formula string)
  function buildWorkbook(sheets, stylesXml, sharedStrings) {
    const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const NS_PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
    const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
      '<Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' +
      sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') +
      '</Types>';
    const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="' + NS_PKG_REL + '">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';
    const nowIso = new Date().toISOString();
    const coreProps = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + xmlEsc('AbsenLokal — ' + (sheets[0] ? sheets[0].name : 'Laporan')) + '</dc:title>' +
      '<dc:creator>AbsenLokal</dc:creator>' +
      '<cp:lastModifiedBy>AbsenLokal</cp:lastModifiedBy>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + nowIso + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + nowIso + '</dcterms:modified>' +
      '</cp:coreProperties>';
    const appProps = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
      '<Application>AbsenLokal</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop>' +
      '<TitlesOfParts><vt:vector size="' + sheets.length + '" baseType="lpstr">' + sheets.map((sh) => '<vt:lpstr>' + xmlEsc(sh.name) + '</vt:lpstr>').join('') + '</vt:vector></TitlesOfParts>' +
      '<HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Worksheets</vt:lpstr></vt:variant><vt:variant><vt:i4>' + sheets.length + '</vt:i4></vt:variant></vt:vector></HeadingPairs>' +
      '<Company></Company><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc><HyperlinksChanged>false</HyperlinksChanged>' +
      '</Properties>';
    const wbSheets = sheets.map((sh, i) => '<sheet name="' + xmlEsc(sh.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('');
    const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="' + NS_MAIN + '" xmlns:r="' + NS_REL + '">' +
      '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="16384" windowHeight="9000"/></bookViews>' +
      '<sheets>' + wbSheets + '</sheets>' +
      '<definedNames>' + sheets.map((sh, i) => sh.printTitleRows ? '<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">' + xmlEsc("'" + sh.name.replace(/'/g, "''") + "'!" + sh.printTitleRows) + '</definedName>' : '').join('') + '</definedNames>' +
      '</workbook>';
    const wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="' + NS_PKG_REL + '">' +
      sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
      '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId' + (sheets.length + 2) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>' +
      '<Relationship Id="rId' + (sheets.length + 3) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>' +
      '</Relationships>';
    const themeXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="AbsenLokal">' +
      '<a:themeElements><a:clrScheme name="AbsenLokal">' +
      '<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>' +
      '<a:dk2><a:srgbClr val="1F2937"/></a:dk2><a:lt2><a:srgbClr val="F1F5F9"/></a:lt2>' +
      '<a:accent1><a:srgbClr val="0F766E"/></a:accent1><a:accent2><a:srgbClr val="15803D"/></a:accent2>' +
      '<a:accent3><a:srgbClr val="1D4ED8"/></a:accent3><a:accent4><a:srgbClr val="B45309"/></a:accent4>' +
      '<a:accent5><a:srgbClr val="C2410C"/></a:accent5><a:accent6><a:srgbClr val="B91C1C"/></a:accent6>' +
      '<a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink>' +
      '</a:clrScheme>' +
      '<a:fontScheme name="AbsenLokal"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
      '<a:fmtScheme name="AbsenLokal"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>' +
      '<a:lnStyleLst><a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln><a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln><a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln></a:lnStyleLst>' +
      '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
      '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>' +
      '</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
    const files = [
      { name: '[Content_Types].xml', data: utf8Bytes(contentTypes) },
      { name: '_rels/.rels', data: utf8Bytes(rels) },
      { name: 'docProps/core.xml', data: utf8Bytes(coreProps) },
      { name: 'docProps/app.xml', data: utf8Bytes(appProps) },
      { name: 'xl/workbook.xml', data: utf8Bytes(workbook) },
      { name: 'xl/_rels/workbook.xml.rels', data: utf8Bytes(wbRels) },
      { name: 'xl/styles.xml', data: utf8Bytes(stylesXml) },
      { name: 'xl/sharedStrings.xml', data: utf8Bytes(sharedStrings) },
      { name: 'xl/theme/theme1.xml', data: utf8Bytes(themeXml) },
    ];
    sheets.forEach((sh, i) => {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: utf8Bytes(sheetToXml(sh)) });
    });
    return buildZip(files);
  }

  function sheetToXml(sh) {
    const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const colsXml = (sh.cols && sh.cols.length)
      ? '<cols>' + sh.cols.map((c, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.width || 12) + '" customWidth="1"' + (c.hidden ? ' hidden="1"' : '') + '/>').join('') + '</cols>'
      : '';
    const rowsXml = (sh.rows || []).map((row, ri) => {
      const rIdx = ri + 1;
      const cells = row.map((cell, ci) => {
        if (cell == null || cell.v === undefined || cell.v === null) return '';
        const ref = colName(ci + 1) + rIdx;
        const sAttr = cell.s !== undefined ? ' s="' + cell.s + '"' : '';
        if (cell.t === 'n') return '<c r="' + ref + '"' + sAttr + '><v>' + cell.v + '</v></c>';
        if (cell.t === 'f') return '<c r="' + ref + '"' + sAttr + '><f>' + xmlEsc(String(cell.v).replace(/^=/, '')) + '</f></c>';
        return '<c r="' + ref + '"' + sAttr + ' t="s"><v>' + cell.v + '</v></c>';
      }).join('');
      const ht = row.__h !== undefined ? ' ht="' + row.__h + '" customHeight="1"' : '';
      return '<row r="' + rIdx + '"' + ht + '>' + cells + '</row>';
    }).join('');
    const mergesXml = (sh.merges && sh.merges.length)
      ? '<mergeCells count="' + sh.merges.length + '">' + sh.merges.map((m) => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>'
      : '';
    const freeze = sh.freezeRow
      ? '<sheetViews><sheetView workbookViewId="0"' + (sh.tabSelected ? ' tabSelected="1"' : '') + '><pane ySplit="' + sh.freezeRow + '" topLeftCell="A' + (sh.freezeRow + 1) + '" activePane="bottomLeft" state="frozen"/>' +
        '<selection pane="topLeft" activeCell="A1" sqref="A1"/>' +
        '<selection pane="bottomLeft" activeCell="A' + (sh.freezeRow + 1) + '" sqref="A' + (sh.freezeRow + 1) + '"/></sheetView></sheetViews>'
      : '<sheetViews><sheetView workbookViewId="0"' + (sh.tabSelected ? ' tabSelected="1"' : '') + '><selection activeCell="A1" sqref="A1"/></sheetView></sheetViews>';
    const AF = sh.autoFilter ? '<autoFilter ref="' + sh.autoFilter + '"/>' : '';
    const pageSetup = '<pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>';
    const sheetPr = '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="' + NS_MAIN + '" xmlns:r="' + NS_REL + '">' + sheetPr + freeze + colsXml +
      '<sheetData>' + rowsXml + '</sheetData>' + AF + mergesXml +
      '<printOptions horizontalCentered="0"/>' + pageSetup +
      '</worksheet>';
  }

  // ---------- Shared Strings & Styles untuk laporan Excel ----------
  function createExcelContext() {
    const strings = [];
    const index = new Map();
    const ctx = {
      si(val) {
        const s = String(val ?? '');
        if (index.has(s)) return index.get(s);
        const i = strings.length;
        strings.push(s);
        index.set(s, i);
        return i;
      },
      sharedStringsXml() {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="' + strings.length + '" uniqueCount="' + strings.length + '">' +
          strings.map((s) => '<si><t xml:space="preserve">' + xmlEsc(s) + '</t></si>').join('') +
          '</sst>';
      },
    };
    return ctx;
  }

  // Indeks style (cellXfs) — harus konsisten dengan excelStylesXml():
  // 0 default | 1 title | 2 subtitle | 3 header | 4 text | 5 bold | 6 muted | 7 center | 8 center bold
  // 9 int | 10 int bold | 11 bordered | 12 total bg | 13 total bold | 14 section | 15 section bold
  // 16..27 warna status (2 per status: kiri/tengah) | 28..39 angka status (bold, 2 per status)
  const STYLE = {
    title: 1, subtitle: 2, header: 3, text: 4, bold: 5, muted: 6, center: 7, centerBold: 8,
    int: 9, intBold: 10, bordered: 11, totalBg: 12, totalBold: 13, section: 14, sectionBold: 15,
  };

  // Warna badge per status (fill solid agar kontras di Excel)
  const STATUS_FILL = {
    Hadir: { argb: 'FFD9F2E6', font: 'FF0E7A5F' },
    Terlambat: { argb: 'FFFDEBC8', font: 'FF9A5B00' },
    Izin: { argb: 'FFD8ECFA', font: 'FF0F5E9C' },
    Sakit: { argb: 'FFFADCCB', font: 'FFB8450F' },
    Cuti: { argb: 'FFDDEFEA', font: 'FF0E6B5A' },
    Alpha: { argb: 'FFF7D6D6', font: 'FFB41616' },
  };
  function statusFillHex(status) {
    return (STATUS_FILL[status] || { argb: 'FFEFF2F5' }).argb;
  }
  // Dua style per status: xfs 16..27 (text left, center) dan 28..39 (bold, center) untuk rekap
  function statusStyleLeft(status) {
    return 16 + (Object.keys(STATUS_FILL).indexOf(status) * 2);
  }
  function statusCountStyle(status) {
    return 28 + (Object.keys(STATUS_FILL).indexOf(status) * 2);
  }

  function excelStylesXml() {
    const THIN = 'FFD5DCE3';
    const border = (color) => '<border><left style="thin"><color rgb="' + color + '"/></left><right style="thin"><color rgb="' + color + '"/></right><top style="thin"><color rgb="' + color + '"/></top><bottom style="thin"><color rgb="' + color + '"/></bottom><diagonal/></border>';
    const noBorder = '<border><left/><right/><top/><bottom/><diagonal/></border>';
    const font = (opts) => '<font>' +
      (opts.b ? '<b/>' : '') + (opts.i ? '<i/>' : '') + (opts.sz ? '<sz val="' + opts.sz + '"/>' : '<sz val="10"/>') +
      '<color rgb="' + (opts.color || 'FF1F2937') + '"/><name val="Calibri"/>' +
      '</font>';
    const fill = (rgb) => '<fill><patternFill patternType="solid"><fgColor rgb="' + rgb + '"/><bgColor indexed="64"/></patternFill></fill>';
    const statusKeys = Object.keys(STATUS_FILL);
    const fonts = [
      font({}),                                      // 0 default
      font({ b: true, sz: 16, color: 'FF0E6B5A' }),  // 1 title
      font({ sz: 10, color: 'FF64748B' }),           // 2 subtitle
      font({ b: true, sz: 10, color: 'FFFFFFFF' }),  // 3 header
      font({ b: true, sz: 10 }),                     // 4 bold total
      font({ i: true, sz: 10, color: 'FF64748B' }),  // 5 italic muted
      font({ b: true, sz: 11, color: 'FF0E6B5A' }),  // 6 section
      font({ sz: 9, color: 'FF64748B' }),            // 7 small muted
      ...statusKeys.map((k) => font({ b: true, sz: 10, color: STATUS_FILL[k].font })), // 8..13 status 10
      ...statusKeys.map((k) => font({ b: true, sz: 11, color: STATUS_FILL[k].font })), // 14..19 status 11
    ];
    const fills = [
      '<fill><patternFill patternType="none"/></fill>',          // 0
      '<fill><patternFill patternType="gray125"/></fill>',       // 1
      fill('FF0F766E'),                                          // 2 header teal
      fill('FFE6F4F1'),                                          // 3 soft teal (section)
      fill('FFF1F5F9'),                                          // 4 total row
      fill('FFDCEFE9'),                                          // 5 summary bg
      ...statusKeys.map((k) => fill(STATUS_FILL[k].argb)),       // 6..11
    ];
    const xfs = [];
    const addXf = (o) => {
      const hasAl = !!o.al;
      const bd = o.bd !== undefined ? o.bd : 1;
      xfs.push('<xf numFmtId="0" fontId="' + (o.f || 0) + '" fillId="' + (o.fl || 0) + '" borderId="' + bd + '" xfId="0" applyFont="1" applyFill="1" applyBorder="' + (bd ? '1' : '0') + '"' +
        (hasAl ? ' applyAlignment="1"><alignment ' + o.al + '/></xf>' : '/>'));
    };
    addXf({ f: 0, fl: 0, bd: 0 });                                                                       // 0 default
    addXf({ f: 1, fl: 0, bd: 0, al: 'vertical="center"' });                                            // 1 title
    addXf({ f: 2, fl: 0, bd: 0, al: 'vertical="center"' });                                            // 2 subtitle
    addXf({ f: 3, fl: 2, bd: 1, al: 'horizontal="center" vertical="center" wrapText="1"' });           // 3 header
    addXf({ f: 0, fl: 0, bd: 1, al: 'vertical="center" wrapText="1"' });                              // 4 text
    addXf({ f: 4, fl: 0, bd: 1, al: 'vertical="center"' });                                            // 5 bold
    addXf({ f: 5, fl: 0, bd: 1, al: 'vertical="center"' });                                            // 6 muted
    addXf({ f: 0, fl: 0, bd: 1, al: 'horizontal="center" vertical="center"' });                       // 7 center
    addXf({ f: 4, fl: 0, bd: 1, al: 'horizontal="center" vertical="center"' });                        // 8 center bold
    addXf({ f: 0, fl: 0, bd: 1, al: 'horizontal="right" vertical="center"' });                         // 9 int
    addXf({ f: 4, fl: 0, bd: 1, al: 'horizontal="right" vertical="center"' });                         // 10 int bold
    addXf({ f: 0, fl: 0, bd: 1, al: 'vertical="center" wrapText="1"' });                               // 11 bordered
    addXf({ f: 0, fl: 4, bd: 1, al: 'horizontal="center" vertical="center"' });                       // 12 total bg center
    addXf({ f: 4, fl: 4, bd: 1, al: 'horizontal="center" vertical="center"' });                       // 13 total bold center
    addXf({ f: 6, fl: 3, bd: 0, al: 'vertical="center"' });                                            // 14 section soft
    addXf({ f: 6, fl: 3, bd: 0, al: 'vertical="center"' });                                            // 15 section bold
    // 16..27: status cells (left / center), 2 style per status
    statusKeys.forEach((k, i) => {
      addXf({ f: 8 + i, fl: 6 + i, bd: 1, al: 'horizontal="left" vertical="center"' });
      addXf({ f: 8 + i, fl: 6 + i, bd: 1, al: 'horizontal="center" vertical="center"' });
    });
    // 28..39: status count cells (bold), 2 style per status
    statusKeys.forEach((k, i) => {
      addXf({ f: 14 + i, fl: 6 + i, bd: 1, al: 'horizontal="center" vertical="center"' });
      addXf({ f: 14 + i, fl: 6 + i, bd: 1, al: 'horizontal="center" vertical="center"' });
    });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="' + fonts.length + '">' + fonts.join('') + '</fonts>' +
      '<fills count="' + fills.length + '">' + fills.join('') + '</fills>' +
      '<borders count="2">' + noBorder + border(THIN) + '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' + xfs.length + '">' + xfs.join('') + '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>';
  }

  // ---------- Laporan Excel Harian / Mingguan / Bulanan ----------
  function buildDetailSheet(ctx, opts) {
    // opts: title, periodLabel, records (sorted asc by date/checkin), styles, withDayCol
    const S = STYLE;
    const records = opts.records;
    const cellS = (v, s) => ({ v: ctx.si(v), s, t: 's' });
    const cellN = (v, s) => ({ v: Number(v) || 0, s, t: 'n' });
    const headerLabels = opts.withDayCol
      ? ['No', 'Tanggal', 'Hari', 'NIK', 'Nama Karyawan', 'Posisi / Jabatan', 'Divisi', 'Jam Masuk', 'Jam Pulang', 'Durasi Kerja', 'Posisi Attendance', 'Lokasi', 'Status', 'Catatan']
      : ['No', 'Tanggal', 'NIK', 'Nama Karyawan', 'Posisi / Jabatan', 'Divisi', 'Jam Masuk', 'Jam Pulang', 'Durasi Kerja', 'Posisi Attendance', 'Lokasi', 'Status', 'Catatan'];
    const nCols = headerLabels.length;
    const rows = [];
    const title = [{ v: ctx.si(opts.title), s: S.title, t: 's' }];
    rows.push(title);
    rows.push([{ v: ctx.si(opts.subtitle), s: S.subtitle, t: 's' }]);
    rows.push([]); // spacer
    rows.push(headerLabels.map((h) => ({ v: ctx.si(h), s: S.header, t: 's' })));
    // heights: 3 title rows
    rows[0].__h = 26; rows[1].__h = 18;
    rows[3].__h = 24;
    const merges = [
      'A1:' + colName(nCols) + '1',
      'A2:' + colName(nCols) + '2',
    ];
    let totalMinutes = 0;
    records.forEach((r, idx) => {
      totalMinutes += durationMinutes(r.checkIn, r.checkOut);
      const dt = parseISO(r.date);
      const dayName = dt.getDay();
      const row = [
        cellN(idx + 1, S.center),
        cellS(r.date, S.center),
      ];
      if (opts.withDayCol) row.push(cellS(DAY_NAMES_SHORT[dayName], S.center));
      row.push(
        cellS(r.nik, S.center),
        cellS(r.name, S.text),
        cellS(r.position, S.text),
        cellS(r.department, S.text),
        cellS(r.checkIn || '-', S.center),
        cellS(r.checkOut || '-', S.center),
        cellS(calcDuration(r.checkIn, r.checkOut), S.center),
        cellS(r.workMode || '-', S.text),
        cellS(r.location && r.location !== '-' ? r.location : '-', S.text),
        { v: ctx.si(r.status || '-'), s: statusStyleLeft(r.status), t: 's' },
        cellS(r.notes || '-', S.text),
      );
      rows.push(row);
    });
    // Baris TOTAL di bawah data
    const lastDataRow = 4 + records.length;
    const totalRow = [];
    for (let i = 0; i < nCols; i++) totalRow.push({ v: '', s: S.totalBg, t: 's' });
    totalRow[0] = { v: ctx.si('TOTAL'), s: S.totalBold, t: 's' };
    const durColIdx = opts.withDayCol ? 9 : 8; // 0-based kolom Durasi Kerja
    const nameColIdx = opts.withDayCol ? 4 : 3;
    totalRow[nameColIdx] = { v: ctx.si(records.length + ' data absensi'), s: S.totalBold, t: 's' };
    totalRow[durColIdx] = { v: ctx.si(nameMinutes(totalMinutes)), s: S.totalBold, t: 's' };
    rows.push(totalRow);
    // Freeze header (baris 1-4) & filter hanya pada area data
    const lastColLetter = colName(nCols);
    const filterRef = 'A4:' + lastColLetter + lastDataRow;
    return {
      name: opts.sheetName,
      cols: opts.cols,
      rows,
      merges,
      freezeRow: 4,
      autoFilter: filterRef,
      printTitleRows: '1:4',
      tabSelected: !!opts.tabSelected,
    };
  }



  function buildSummarySheet(ctx, opts) {
    const S = STYLE;
    const records = opts.records;
    const statusOrder = Object.keys(STATUS_FILL);
    const sumStatus = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Cuti: 0, Alpha: 0 };

    // Rekap per karyawan
    const empMap = new Map();
    for (const r of records) {
      const key = r.nik + '|' + r.name;
      if (!empMap.has(key)) empMap.set(key, { nik: r.nik, name: r.name, position: r.position, department: r.department, counts: { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Cuti: 0, Alpha: 0 }, total: 0, minutes: 0 });
      const e = empMap.get(key);
      if (e.counts[r.status] !== undefined) e.counts[r.status]++;
      e.total++;
      e.minutes += durationMinutes(r.checkIn, r.checkOut);
    }
    const empList = [...empMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    let grandMinutes = 0;
    for (const e of empList) {
      for (const st of statusOrder) sumStatus[st] += e.counts[st];
      grandMinutes += e.minutes;
    }

    // Baris 5: header kolom status (warna); Baris 6: angka jumlah per status
    const stHead = [{ v: ctx.si('Status Attendance'), s: S.header, t: 's' }]
      .concat(statusOrder.map((st) => ({ v: ctx.si(st), s: statusCountStyle(st), t: 's' })))
      .concat([{ v: ctx.si('Total Data'), s: S.header, t: 's' }]);
    stHead.__h = 22;
    const stCount = [{ v: ctx.si('Jumlah Data per Status'), s: S.header, t: 's' }]
      .concat(statusOrder.map((st) => ({ v: sumStatus[st], s: statusCountStyle(st), t: 'n' })))
      .concat([{ v: records.length, s: S.header, t: 'n' }]);
    stCount.__h = 22;

    const rows = [];
    rows.push([{ v: ctx.si(opts.title), s: S.title, t: 's' }]); rows[0].__h = 26;
    rows.push([{ v: ctx.si(opts.subtitle), s: S.subtitle, t: 's' }]); rows[1].__h = 18;
    rows.push([]);
    rows.push([{ v: ctx.si('Ringkasan Status Attendance'), s: S.sectionBold, t: 's' }]); rows[3].__h = 22;
    rows.push(stHead);
    rows.push(stCount);
    rows.push([]);
    rows.push([{ v: ctx.si('Rekap per Karyawan'), s: S.sectionBold, t: 's' }]); rows[7].__h = 22;
    const empHeader = ['NIK', 'Nama Karyawan', 'Posisi / Jabatan', 'Divisi', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Cuti', 'Alpha', 'Total Hari Hadir', 'Total Data', 'Total Jam Kerja'];
    const hRow = empHeader.map((h, i) => ({ v: ctx.si(h), s: (i >= 4 && i <= 9) ? statusCountStyle(statusOrder[i - 4]) : S.header, t: 's' }));
    hRow.__h = 26;
    rows.push(hRow);
    for (const e of empList) {
      rows.push([
        { v: ctx.si(e.nik), s: S.center, t: 's' },
        { v: ctx.si(e.name), s: S.text, t: 's' },
        { v: ctx.si(e.position), s: S.text, t: 's' },
        { v: ctx.si(e.department), s: S.text, t: 's' },
        { v: e.counts.Hadir, s: statusCountStyle('Hadir'), t: 'n' },
        { v: e.counts.Terlambat, s: statusCountStyle('Terlambat'), t: 'n' },
        { v: e.counts.Izin, s: statusCountStyle('Izin'), t: 'n' },
        { v: e.counts.Sakit, s: statusCountStyle('Sakit'), t: 'n' },
        { v: e.counts.Cuti, s: statusCountStyle('Cuti'), t: 'n' },
        { v: e.counts.Alpha, s: statusCountStyle('Alpha'), t: 'n' },
        { v: e.counts.Hadir + e.counts.Terlambat, s: S.intBold, t: 'n' },
        { v: e.total, s: S.int, t: 'n' },
        { v: ctx.si(nameMinutes(e.minutes)), s: S.center, t: 's' },
      ]);
    }
    rows.push([
      { v: ctx.si('TOTAL'), s: S.totalBold, t: 's' },
      { v: '', s: S.totalBg, t: 's' },
      { v: '', s: S.totalBg, t: 's' },
      { v: '', s: S.totalBg, t: 's' },
      ...statusOrder.map((st) => ({ v: sumStatus[st], s: statusCountStyle(st), t: 'n' })),
      { v: sumStatus.Hadir + sumStatus.Terlambat, s: S.totalBold, t: 'n' },
      { v: records.length, s: S.totalBold, t: 'n' },
      { v: ctx.si(nameMinutes(grandMinutes)), s: S.totalBold, t: 's' },
    ]);
    const merges = ['A1:M1', 'A2:M2', 'A4:M4', 'A8:M8'];
    return {
      name: opts.sheetName,
      cols: opts.cols,
      rows,
      merges,
      freezeRow: 8,
      tabSelected: !!opts.tabSelected,
    };
  }

  function nameMinutes(min) {
    if (!min) return '0j 00m';
    return Math.floor(min / 60) + 'j ' + pad2(min % 60) + 'm';
  }

  function sortRecordsForReport(records) {
    return [...records].sort((a, b) =>
      (a.date || '').localeCompare(b.date || '') ||
      (a.checkIn || '').localeCompare(b.checkIn || '') ||
      (a.name || '').localeCompare(b.name || '', 'id'));
  }

  function exportExcel(kind) {
    if (!requireAdmin('unduh laporan Excel')) return;
    const all = state.attendance;
    if (!all.length) { showToast('Belum ada data absensi untuk diunduh.', 'warning'); return; }
    const anchor = getTodayISO();
    let records = [];
    let title = ''; let periodLabel = ''; let filename = ''; let sheetName = '';
    const detailBaseCols = [
      { width: 5 },  { width: 11 }, { width: 9 }, { width: 11 }, { width: 24 }, { width: 22 }, { width: 16 },
      { width: 10 }, { width: 10 }, { width: 11 }, { width: 20 }, { width: 22 }, { width: 12 }, { width: 28 },
    ];
    const detailColsWithDay = [
      { width: 5 }, { width: 11 }, { width: 7 }, { width: 11 }, { width: 24 }, { width: 22 }, { width: 16 },
      { width: 10 }, { width: 10 }, { width: 11 }, { width: 20 }, { width: 22 }, { width: 12 }, { width: 28 },
    ];
    const summaryCols = [
      { width: 12 }, { width: 24 }, { width: 22 }, { width: 16 }, { width: 9 }, { width: 10 }, { width: 8 }, { width: 8 }, { width: 8 }, { width: 8 }, { width: 12 }, { width: 10 }, { width: 14 },
    ];
    const periodOpts = getExcelPeriodOptions();
    const ranges = computeExcelRanges(periodOpts.from || anchor, periodOpts.to || periodOpts.from || anchor);
    const rangeText = formatDateID(ranges.daily.start) + ' s.d. ' + formatDateID(ranges.daily.end) + ' (' + ranges.daily.start + ' s.d. ' + ranges.daily.end + ')';
    if (kind === 'harian') {
      const rStart = ranges.daily.start;
      const rEnd = ranges.daily.end;
      records = sortRecordsForReport(all.filter((r) => r.date >= rStart && r.date <= rEnd));
      title = 'Laporan Absensi Harian';
      periodLabel = rangeText;
      filename = 'absen-harian-' + rStart + '_' + rEnd + '.xlsx';
      sheetName = 'Absensi Harian';
    } else if (kind === 'mingguan') {
      const weekStart = ranges.weekly.start;
      const weekEnd = ranges.weekly.end;
      records = sortRecordsForReport(all.filter((r) => r.date >= weekStart && r.date <= weekEnd));
      title = 'Laporan Absensi Mingguan';
      periodLabel = formatDateID(weekStart) + ' s.d. ' + formatDateID(weekEnd) + ' (' + weekStart + ' s.d. ' + weekEnd + ')';
      filename = 'absen-mingguan-' + weekStart + '_' + weekEnd + '.xlsx';
      sheetName = 'Absensi Mingguan';
    } else {
      const monthStart = ranges.monthly.start;
      const monthEnd = ranges.monthly.end;
      const firstMonth = monthStart.slice(0, 7);
      const lastMonth = monthEnd.slice(0, 7);
      const [y1, m1] = firstMonth.split('-').map(Number);
      const [y2, m2] = lastMonth.split('-').map(Number);
      records = sortRecordsForReport(all.filter((r) => r.date >= monthStart && r.date <= monthEnd));
      title = 'Laporan Absensi Bulanan';
      const monthText = firstMonth === lastMonth
        ? (MONTH_NAMES_ID[m1 - 1] + ' ' + y1)
        : (MONTH_NAMES_ID[m1 - 1] + ' ' + y1 + ' s.d. ' + MONTH_NAMES_ID[m2 - 1] + ' ' + y2);
      periodLabel = monthText + ' (' + monthStart + ' s.d. ' + monthEnd + ')';
      filename = firstMonth === lastMonth
        ? ('absen-bulanan-' + firstMonth + '.xlsx')
        : ('absen-bulanan-' + firstMonth + '_' + lastMonth + '.xlsx');
      sheetName = 'Absensi Bulanan';
    }

    if (!records.length) {
      showToast('Tidak ada data absensi pada periode ' + periodLabel + '.', 'warning');
      return;
    }
    const ctx = createExcelContext();
    const withDayCol = kind !== 'harian';
    const summary = buildSummarySheet(ctx, {
      title, subtitle: 'Periode: ' + periodLabel,
      sheetName: 'Rekap', records, cols: summaryCols, tabSelected: true,
    });
    const detail = buildDetailSheet(ctx, {
      title, subtitle: 'Periode: ' + periodLabel + '  ·  Total ' + records.length + ' data',
      sheetName, records, cols: withDayCol ? detailColsWithDay : detailBaseCols, withDayCol,
    });
    const blob = buildWorkbook([summary, detail], excelStylesXml(), ctx.sharedStringsXml());
    triggerDownloadBlob(blob, filename);
    showToast('Laporan Excel ' + kind + ' berhasil diunduh (' + records.length + ' data).');
  }

  function triggerDownloadBlob(blob, filename) {
    if (!requireAdmin('unduh file')) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function getExcelPeriodOptions() {
    const fromEl = document.getElementById('excelDateFrom');
    const toEl = document.getElementById('excelDateTo');
    const fallback = state.selectedDate || getTodayISO();
    let from = (fromEl && fromEl.value) ? fromEl.value : fallback;
    let to = (toEl && toEl.value) ? toEl.value : from;
    if (to < from) { const t = from; from = to; to = t; }
    return { from, to };
  }

  // Rentang efektif per jenis laporan (Harian/Mingguan/Bulanan) berdasarkan pilihan Dari–Sampai
  function computeExcelRanges(from, to) {
    const start = from;
    const end = to;
    // Harian: gunakan rentang persis yang dipilih pengguna
    const daily = { start, end };
    // Mingguan: rentang mencakup minggu-minggu yang bersinggungan dengan pilihan
    const weekly = { start: startOfWeekISO(start), end: addDaysISO(startOfWeekISO(end), 6) };
    // Bulanan: bulan pertama s.d. bulan terakhir yang dicakup rentang
    const firstMonth = start.slice(0, 7);
    const lastMonth = end.slice(0, 7);
    const [y, m] = lastMonth.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const monthly = { start: firstMonth + '-01', end: lastMonth + '-' + pad2(lastDay) };
    return { daily, weekly, monthly };
  }

  function renderExcelPeriodInfo() {
    const opts = getExcelPeriodOptions();
    const infoEl = document.getElementById('excelPeriodInfo');
    if (!infoEl) return;
    const fromEl = document.getElementById('excelDateFrom');
    const toEl = document.getElementById('excelDateTo');
    const r = computeExcelRanges(opts.from, opts.to);
    const days = dateDiffDays(opts.from, opts.to);

    // Validasi inline jika rentang terbalik (sebelum normalisasi)
    const rawFrom = fromEl ? fromEl.value : '';
    const rawTo = toEl ? toEl.value : '';
    const inverted = rawFrom && rawTo && rawTo < rawFrom;
    // Jangan mengunci atribut min/max agar pengguna bebas menggeser rentang kapan saja
    if (fromEl) fromEl.removeAttribute('max');
    if (toEl) toEl.removeAttribute('min');

    if (fromEl) fromEl.title = 'Mulai tanggal ' + formatDateID(opts.from);
    if (toEl) toEl.title = 'Sampai tanggal ' + formatDateID(opts.to);

    const inRange = state.attendance.filter((rec) => rec.date >= opts.from && rec.date <= opts.to).length;
    infoEl.innerHTML =
      (inverted ? '<div class="excel-range-warn">Tanggal selesai lebih awal dari tanggal mulai — urutan otomatis dibalik menjadi ' + escapeHtml(opts.from) + ' s.d. ' + escapeHtml(opts.to) + '.</div>' : '') +
      '<div class="excel-range-row"><span class="excel-range-label">Rentang dipilih:</span> <span class="mono strong">' + escapeHtml(opts.from) + '</span> s.d. <span class="mono strong">' + escapeHtml(opts.to) + '</span> · <span class="strong">' + days + ' hari</span> · <span class="strong">' + inRange + ' data absensi</span></div>' +
      '<div class="excel-range-row"><span class="excel-range-label">Harian:</span> <span class="mono strong">' + escapeHtml(r.daily.start) + '</span> s.d. <span class="mono strong">' + escapeHtml(r.daily.end) + '</span></div>' +
      '<div class="excel-range-row"><span class="excel-range-label">Mingguan:</span> <span class="mono strong">' + escapeHtml(r.weekly.start) + '</span> s.d. <span class="mono strong">' + escapeHtml(r.weekly.end) + '</span></div>' +
      '<div class="excel-range-row"><span class="excel-range-label">Bulanan:</span> <span class="mono strong">' + escapeHtml(r.monthly.start) + '</span> s.d. <span class="mono strong">' + escapeHtml(r.monthly.end) + '</span></div>';
  }

  function bindExcelExportControls() {
    const fromEl = document.getElementById('excelDateFrom');
    const toEl = document.getElementById('excelDateTo');
    if (!fromEl || !toEl) return;
    const initDate = state.selectedDate || getTodayISO();
    fromEl.value = initDate;
    toEl.value = initDate;
    const onChange = () => {
      if (fromEl.value && toEl.value && toEl.value < fromEl.value) {
        // Biarkan pengguna melihat peringatan, nilai dinormalisasi saat dipakai
      }
      renderExcelPeriodInfo();
    };
    fromEl.addEventListener('change', onChange);
    toEl.addEventListener('change', onChange);
    document.getElementById('btnExcelToday').addEventListener('click', () => {
      const today = getTodayISO();
      fromEl.value = today;
      toEl.value = today;
      renderExcelPeriodInfo();
    });
    document.getElementById('btnExcelDaily').addEventListener('click', () => exportExcel('harian'));
    document.getElementById('btnExcelWeekly').addEventListener('click', () => exportExcel('mingguan'));
    document.getElementById('btnExcelMonthly').addEventListener('click', () => exportExcel('bulanan'));
    renderExcelPeriodInfo();
  }

  // ---------- Events ----------

  // ===== ui/dom.js =====
  function updateHeaderDbBadge() {
    const badge = document.getElementById('dbStatusBadge');
    if (!isAdmin()) {
      badge.innerHTML = '';
      return;
    }
    badge.className = 'status-badge ' + (storageEngine === 'Memori Sesi' ? 'badge-terlambat' : 'badge-hadir');
    badge.innerHTML = '<span class="dot"></span>' + escapeHtml(storageEngine) + ' · ' + state.attendance.length + ' data';
  }

  // ---------- Theme ----------
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const sun = document.getElementById('iconSun');
    const moon = document.getElementById('iconMoon');
    const lSun = document.getElementById('loginIconSun');
    const lMoon = document.getElementById('loginIconMoon');
    if (sun) sun.classList.toggle('hidden', theme === 'dark');
    if (moon) moon.classList.toggle('hidden', theme !== 'dark');
    if (lSun) lSun.classList.toggle('hidden', theme === 'dark');
    if (lMoon) lMoon.classList.toggle('hidden', theme !== 'dark');
    lsSet(LS_KEYS.theme, theme);
  }

  // ---------- UI Helpers ----------
  function showToast(message, type) {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast-item' + (type ? ' ' + type : '');
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function openConfirm(title, message, onConfirm) {
    pendingConfirm = onConfirm;
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    document.getElementById('confirmModal').classList.remove('hidden');
  }

  function closeConfirm() {
    pendingConfirm = null;
    document.getElementById('confirmModal').classList.add('hidden');
  }

  function renderStatusBadge(status) {
    const meta = STATUS_META[status] || { badgeClass: 'badge-neutral', label: status || '-' };
    return '<span class="status-badge ' + meta.badgeClass + '"><span class="dot"></span>' + escapeHtml(meta.label) + '</span>';
  }

  // ===== ui/navigation.js =====
  function switchTab(tabName) {
    if (!state.currentUser) return;
    if ((tabName === 'laporan' || tabName === 'database') && !isAdmin()) {
      showToast('Akses ditolak: tab Laporan & Database Local hanya untuk Admin.', 'error');
      return;
    }
    state.activeTab = tabName;
    ['posisi', 'input', 'laporan', 'database'].forEach((t) => {
      document.getElementById('tab-' + t).classList.toggle('active', t === tabName);
      document.getElementById('panel-' + t).classList.toggle('hidden', t !== tabName);
    });
    renderAll();
  }

  function applyRoleUI() {
    const loginOverlay = document.getElementById('loginOverlay');
    const appShell = document.getElementById('appShell');
    if (!state.currentUser) {
      document.body.dataset.role = 'guest';
      loginOverlay.classList.remove('hidden');
      appShell.classList.add('hidden');
      return;
    }
    const role = state.currentUser.role;
    document.body.dataset.role = role;
    loginOverlay.classList.add('hidden');
    appShell.classList.remove('hidden');

    const roleBadge = document.getElementById('currentUserRoleBadge');
    roleBadge.className = 'status-badge ' + (role === 'admin' ? 'badge-cuti' : 'badge-izin');
    roleBadge.textContent = role === 'admin' ? 'Admin' : 'User';
    document.getElementById('currentUserName').textContent = state.currentUser.name || state.currentUser.username;
    document.getElementById('currentUserSub').textContent = role === 'admin' ? state.currentUser.username : state.currentUser.nik;

    document.getElementById('headerSubtitle').textContent = role === 'admin'
      ? 'Sistem Absensi, Posisi Attendance & Database Local (Mode Admin)'
      : 'Aktivitas Kehadiran Pribadi — Anda hanya dapat melihat data Anda sendiri';
    document.getElementById('posisiHeading').textContent = role === 'admin'
      ? 'Ringkasan Posisi Attendance'
      : 'Aktivitas Attendance Saya';
    document.getElementById('posisiSubtitle').textContent = role === 'admin'
      ? 'Pantau status kehadiran, mode kerja (WFO/WFH/Dinas), serta posisi/jabatan langsung dari Database Local.'
      : 'Pantau status kehadiran pribadi Anda. Aktivitas karyawan lain dan fitur laporan Admin disembunyikan.';
    document.getElementById('todayTableHeading').textContent = role === 'admin'
      ? 'Daftar Attendance Tanggal Terpilih'
      : 'Aktivitas Saya pada Tanggal Terpilih';
    document.getElementById('recentFiveHeading').textContent = role === 'admin'
      ? '5 Input Terakhir di DB Lokal'
      : '5 Input Terakhir Saya';

    const lockFields = role === 'user';
    ['inputNik', 'inputName', 'inputPosition', 'inputDepartment'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.readOnly = lockFields;
    });
    const quickEmp = document.getElementById('quickEmployee');
    if (quickEmp) quickEmp.disabled = lockFields;

    if (role === 'user' && (state.activeTab === 'laporan' || state.activeTab === 'database')) {
      state.activeTab = 'posisi';
    }
    ['posisi', 'input', 'laporan', 'database'].forEach((t) => {
      document.getElementById('tab-' + t).classList.toggle('active', t === state.activeTab);
      document.getElementById('panel-' + t).classList.toggle('hidden', t !== state.activeTab);
    });
  }

  // ---------- Render Functions ----------

  // ===== ui/modals.js =====
  function sanitizeUserForDisplay(u) {
    return {
      ...u,
      passwordHash: u.passwordHash ? '***disamarkan***' : '',
      passwordSalt: u.passwordSalt ? '***disamarkan***' : '',
    };
  }

  function suggestNextNik() {
    const nikSet = new Set([
      ...state.employees.map((e) => String(e.nik || '').toUpperCase()),
      ...state.attendance.map((r) => String(r.nik || '').toUpperCase()),
    ]);
    let maxNum = 0;
    for (const nik of nikSet) {
      const m = /^([A-Z]+)-?(\d+)$/.exec(nik);
      if (m) maxNum = Math.max(maxNum, Number(m[2]));
    }
    let n = maxNum + 1;
    let candidate = 'EMP-' + String(n).padStart(3, '0');
    while (nikSet.has(candidate)) {
      n++;
      candidate = 'EMP-' + String(n).padStart(3, '0');
    }
    return candidate;
  }

  // ---------- Form Helpers & Password Modals ----------
  function toggleManualPwdField(wrapId, inputId, mode) {
    const wrap = document.getElementById(wrapId);
    const input = document.getElementById(inputId);
    if (!wrap || !input) return;
    const isManual = mode === 'manual';
    wrap.classList.toggle('hidden', !isManual);
    input.disabled = !isManual;
    if (!isManual) input.value = '';
  }

  function refreshModalPasswordPreview() {
    const birthDate = document.getElementById('empModalBirthDate').value;
    const mode = document.getElementById('empModalPwdMode').value || 'auto';
    toggleManualPwdField('empModalPwdManualWrap', 'empModalPwdManual', mode);
    const manualPwd = document.getElementById('empModalPwdManual').value;
    const resolved = resolvePasswordDraft(birthDate, mode, manualPwd);
    document.getElementById('empModalPwdPreview').textContent = resolved.plain || '------';
    document.getElementById('empModalPwdSource').textContent = resolved.label;
    return resolved;
  }

  function refreshEmpFormPasswordPreview() {
    const birthDate = document.getElementById('empBirthDate').value;
    const mode = document.getElementById('empPwdMode').value || 'auto';
    toggleManualPwdField('empPwdManualWrap', 'empPwdManual', mode);
    const manualPwd = document.getElementById('empPwdManual').value;
    const resolved = resolvePasswordDraft(birthDate, mode, manualPwd);
    document.getElementById('empPwdPreview').textContent = resolved.plain || '------';
    document.getElementById('empPwdSourceLabel').textContent = resolved.label;
    return resolved;
  }

  function refreshResetPasswordPreview() {
    const birthDate = document.getElementById('resetPwdBirthDate').value;
    const mode = document.getElementById('resetPwdMode').value || 'auto';
    toggleManualPwdField('resetPwdManualWrap', 'resetPwdManual', mode);
    const manualPwd = document.getElementById('resetPwdManual').value;
    const resolved = resolvePasswordDraft(birthDate, mode, manualPwd);
    document.getElementById('resetPwdPreview').textContent = resolved.plain || '------';
    document.getElementById('resetPwdSourceLabel').textContent = resolved.label;
    return resolved;
  }

  function openCredentialModal(info) {
    lastCredential = info;
    const isAdminRole = info.role === 'admin';
    document.getElementById('credName').textContent = info.name + (info.position ? ' (' + info.position + ')' : '');
    document.getElementById('credUsername').textContent = info.username;
    document.getElementById('credPassword').textContent = info.password;
    const roleEl = document.getElementById('credRole');
    if (roleEl) {
      roleEl.className = 'status-badge ' + (isAdminRole ? 'badge-cuti' : 'badge-izin');
      roleEl.textContent = isAdminRole ? 'Admin' : 'User';
    }
    document.getElementById('credSource').textContent = getPasswordSourceLabel(info.source);
    document.getElementById('credentialModal').classList.remove('hidden');
  }

  function closeCredentialModal() {
    document.getElementById('credentialModal').classList.add('hidden');
  }

  function openResetPwdModal(nik) {
    if (!requireAdmin('reset password user')) return;
    const emp = state.employees.find((x) => String(x.nik || '').toUpperCase() === String(nik || '').toUpperCase());
    if (!emp) return;
    document.getElementById('resetPwdNik').value = emp.nik;
    document.getElementById('resetPwdBirthDate').value = emp.birthDate || '';
    document.getElementById('resetPwdMode').value = emp.birthDate ? 'birthdate' : 'manual';
    document.getElementById('resetPwdManual').value = '';
    const acc = findUserByNik(emp.nik);
    const roleLabel = acc && acc.role === 'admin' ? 'Admin' : 'User';
    document.getElementById('resetPwdTargetText').textContent = 'Buat password baru untuk ' + emp.name + ' (' + emp.nik + ', role ' + roleLabel + '). Password lama langsung tidak berlaku.';
    refreshResetPasswordPreview();
    document.getElementById('resetPwdModal').classList.remove('hidden');
  }

  function closeResetPwdModal() {
    document.getElementById('resetPwdModal').classList.add('hidden');
  }

  function openEmployeeModal() {
    if (!requireAdmin('tambah user')) return;
    document.getElementById('employeeModalForm').reset();
    document.getElementById('empModalNik').value = suggestNextNik();
    document.getElementById('empModalPwdMode').value = 'auto';
    document.getElementById('empModalPwdManual').value = '';
    const modalRoleSel = document.getElementById('empModalRole');
    if (modalRoleSel) modalRoleSel.value = 'user';
    refreshModalPasswordPreview();
    document.getElementById('employeeModal').classList.remove('hidden');
    document.getElementById('empModalName').focus();
  }

  function closeEmployeeModal() {
    document.getElementById('employeeModal').classList.add('hidden');
  }

  // ===== ui/views-dashboard.js =====
  function populateEmployeeSelects() {
    const quickSel = document.getElementById('quickEmployee');
    const inputSel = document.getElementById('inputSelectEmployee');
    if (isUser()) {
      const me = getCurrentEmployeeProfile();
      quickSel.innerHTML = '<option value="' + escapeHtml(me.nik) + '">' + escapeHtml(me.name) + ' — ' + escapeHtml(me.position) + '</option>';
      quickSel.value = me.nik;
      inputSel.innerHTML = '';
      return;
    }
    const sorted = [...state.employees].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    const prevQuick = quickSel.value;
    quickSel.innerHTML = sorted.length === 0
      ? '<option value="">Belum ada karyawan</option>'
      : sorted.map((e) => '<option value="' + escapeHtml(e.nik) + '">' + escapeHtml(e.name) + ' — ' + escapeHtml(e.position) + '</option>').join('');
    if (prevQuick && sorted.some((e) => e.nik === prevQuick)) quickSel.value = prevQuick;

    const prevInput = inputSel.value;
    inputSel.innerHTML = '<option value="">-- Ketik manual atau pilih karyawan --</option>' +
      sorted.map((e) => '<option value="' + escapeHtml(e.nik) + '">' + escapeHtml(e.nik) + ' · ' + escapeHtml(e.name) + ' (' + escapeHtml(e.position) + ')</option>').join('');
    if (prevInput && sorted.some((e) => e.nik === prevInput)) inputSel.value = prevInput;
  }

  function renderPosisiTab() {
    const date = state.selectedDate;
    document.getElementById('dashboardDate').value = date;
    document.getElementById('quickThresholdLabel').textContent = 'Batas tepat waktu: ' + (state.settings.lateThreshold || '08:30');
    renderQuickGeoForCurrentSelection();

    const visibleAll = getVisibleAttendance();
    const dayRecords = visibleAll.filter((r) => r.date === date);
    const counts = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Cuti: 0, Alpha: 0 };
    for (const r of dayRecords) if (counts[r.status] !== undefined) counts[r.status]++;

    const kpis = [
      { label: isUser() ? 'Aktivitas Hari Ini' : 'Total Absen', val: dayRecords.length, sub: isUser() ? 'Catatan pribadi' : 'Karyawan tercatat', color: 'var(--text)' },
      { label: 'Hadir', val: counts.Hadir, sub: 'Tepat waktu', color: 'var(--success)' },
      { label: 'Terlambat', val: counts.Terlambat, sub: '> ' + state.settings.lateThreshold, color: 'var(--warning)' },
      { label: 'Izin', val: counts.Izin, sub: 'Konfirmasi izin', color: 'var(--info)' },
      { label: 'Sakit', val: counts.Sakit, sub: 'Keterangan sakit', color: 'var(--orange)' },
      { label: 'Cuti / Alpha', val: counts.Cuti + counts.Alpha, sub: counts.Cuti + ' cuti · ' + counts.Alpha + ' alpha', color: 'var(--danger)' },
    ];
    document.getElementById('kpiGrid').innerHTML = kpis.map((k) =>
      '<div class="kpi-card">' +
        '<div class="muted text-xs">' + escapeHtml(k.label) + '</div>' +
        '<div class="kpi-val" style="color:' + k.color + ';">' + k.val + '</div>' +
        '<div class="muted text-xs truncate">' + escapeHtml(k.sub) + '</div>' +
      '</div>'
    ).join('');

    document.getElementById('totalOnDateBadge').textContent = dayRecords.length + ' data';
    const modeCounts = {};
    WORK_MODES.forEach((m) => (modeCounts[m] = 0));
    for (const r of dayRecords) modeCounts[r.workMode || 'WFO - Kantor Pusat'] = (modeCounts[r.workMode || 'WFO - Kantor Pusat'] || 0) + 1;
    const total = dayRecords.length || 1;
    document.getElementById('workModeBreakdown').innerHTML = Object.entries(modeCounts).map(([mode, cnt]) => {
      const pct = dayRecords.length ? Math.round((cnt / total) * 100) : 0;
      return '<div class="progress-row">' +
        '<div class="progress-top"><span>' + escapeHtml(mode) + '</span><span class="mono muted">' + cnt + ' (' + pct + '%)</span></div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%; background:' + (MODE_COLORS[mode] || 'var(--primary)') + ';"></div></div>' +
      '</div>';
    }).join('');

    const deptMap = {};
    for (const r of dayRecords) {
      const d = r.department || 'Lainnya';
      if (!deptMap[d]) deptMap[d] = { total: 0, present: 0 };
      deptMap[d].total++;
      if (r.status === 'Hadir' || r.status === 'Terlambat') deptMap[d].present++;
    }
    const depts = Object.entries(deptMap).sort((a, b) => b[1].total - a[1].total);
    document.getElementById('departmentBreakdown').innerHTML = depts.length === 0
      ? '<p class="muted text-xs">Belum ada data pada tanggal ini.</p>'
      : depts.map(([dept, info]) =>
          '<div class="dept-row"><span class="truncate">' + escapeHtml(dept) + '</span><span class="mono muted">' + info.present + '/' + info.total + ' hadir</span></div>'
        ).join('');

    // Board
    const groupBy = document.getElementById('boardGroupBy').value || 'status';
    const groups = {};
    if (groupBy === 'status') Object.keys(STATUS_META).forEach((s) => (groups[s] = []));
    else if (groupBy === 'workMode') WORK_MODES.forEach((m) => (groups[m] = []));
    for (const r of dayRecords) {
      const key = groupBy === 'status' ? r.status : (groupBy === 'workMode' ? (r.workMode || 'Lainnya') : (r.position || 'Tanpa Posisi'));
      if (!groups[key]) groups[key] = [];
      groups[key].push(r);
    }
    const nonEmpty = Object.entries(groups).filter(([, list]) => list.length > 0);
    const boardEl = document.getElementById('attendancePositionBoard');
    if (nonEmpty.length === 0) {
      boardEl.innerHTML = '<div class="empty-board"><div class="strong">Belum ada Posisi Attendance pada ' + escapeHtml(formatDateID(date)) + '</div><p class="muted" style="margin-top:4px;">Gunakan Absen Cepat atau tab Input Absensi untuk menambahkan data.</p></div>';
    } else {
      const cols = groupBy === 'status' ? nonEmpty : nonEmpty.sort((a, b) => b[1].length - a[1].length);
      boardEl.innerHTML = cols.map(([groupName, list]) =>
        '<div class="board-col">' +
          '<div class="board-col-head">' +
            (groupBy === 'status' ? renderStatusBadge(groupName) : '<span class="strong text-xs truncate">' + escapeHtml(groupName) + '</span>') +
            '<span class="mono muted text-xs">' + list.length + ' orang</span>' +
          '</div>' +
          list.map((r) =>
            '<div class="pos-card">' +
              '<div class="min-w-0">' +
                '<div class="strong text-xs truncate">' + escapeHtml(r.name) + '</div>' +
                '<div class="muted text-xs truncate">' + escapeHtml(r.position) + ' · ' + escapeHtml(r.department) + '</div>' +
                '<div class="muted text-xs mono" style="margin-top:4px;">' + (r.checkIn ? 'Masuk ' + escapeHtml(r.checkIn) : 'Tidak Clock In') + (r.checkOut ? ' · Pulang ' + escapeHtml(r.checkOut) : '') + '</div>' +
              '</div>' +
              '<div class="text-right" style="flex-shrink:0;">' +
                (groupBy === 'status'
                  ? '<div class="muted text-xs" style="margin-bottom:4px;">' + escapeHtml(r.workMode.replace(' - Kantor Pusat', ' Pusat').replace(' - Remote', '')) + '</div>'
                  : '<div style="margin-bottom:4px;">' + renderStatusBadge(r.status) + '</div>') +
                '<button type="button" class="link-btn no-print" data-action="edit" data-id="' + escapeHtml(r.id) + '">Edit</button>' +
              '</div>' +
            '</div>'
          ).join('') +
        '</div>'
      ).join('');
    }

    // Today Table
    const tbody = document.getElementById('todayTableBody');
    const sortedDay = [...dayRecords].sort((a, b) => (b.checkIn || '00:00').localeCompare(a.checkIn || '00:00'));
    tbody.innerHTML = sortedDay.length === 0
      ? '<tr><td colspan="6" class="text-center muted" style="padding:28px;">Belum ada data absensi pada tanggal ini.</td></tr>'
      : sortedDay.map((r) =>
          '<tr>' +
            '<td><div class="strong">' + escapeHtml(r.name) + '</div><div class="mono muted text-xs">' + escapeHtml(r.nik) + '</div></td>' +
            '<td><div>' + escapeHtml(r.position) + '</div><div class="muted text-xs">' + escapeHtml(r.department) + '</div></td>' +
            '<td class="mono text-xs">' + escapeHtml(r.checkIn || '--:--') + ' → ' + escapeHtml(r.checkOut || '--:--') +
              (r.checkIn && r.checkOut ? '<div class="muted">' + escapeHtml(calcDuration(r.checkIn, r.checkOut)) + '</div>' : '') + '</td>' +
            '<td><div>' + escapeHtml(r.workMode) + '</div>' + (r.location && r.location !== '-' ? '<div class="muted text-xs truncate" style="max-width:190px;">' + escapeHtml(r.location) + '</div>' : '') + getGeoStatusBadgeHtml(r) + '</td>' +
            '<td>' + renderStatusBadge(r.status) + '</td>' +
            '<td class="text-right no-print" style="white-space:nowrap;">' +
              (!r.checkOut && (r.status === 'Hadir' || r.status === 'Terlambat')
                ? '<button type="button" class="btn btn-secondary btn-xs" data-action="checkout" data-id="' + escapeHtml(r.id) + '" style="margin-right:4px;">Pulang</button>' : '') +
              '<button type="button" class="btn btn-secondary btn-xs" data-action="edit" data-id="' + escapeHtml(r.id) + '" style="margin-right:4px;">Edit</button>' +
              '<button type="button" class="btn btn-danger btn-xs" data-action="delete" data-id="' + escapeHtml(r.id) + '">Hapus</button>' +
            '</td>' +
          '</tr>'
        ).join('');

    if (isUser()) renderUserHistory();
    renderQuickGeoForCurrentSelection();
  }

  // ---------- Render Functions ----------

  // Tampilkan posisi GPS terakhir karyawan terpilih (atau milik User yang login) di kartu Absen Cepat.
  function renderQuickGeoForCurrentSelection() {
    const bar = document.getElementById('quickGeoStatus');
    if (!bar) return;
    let nik = '';
    if (isUser()) {
      nik = String((state.currentUser && state.currentUser.nik) || '').toUpperCase();
    } else {
      const sel = document.getElementById('quickEmployee');
      nik = sel ? String(sel.value || '').toUpperCase() : '';
    }
    if (!nik) {
      renderQuickGeoFromRecord(null);
      return;
    }
    const records = state.attendance
      .filter((r) => String(r.nik || '').toUpperCase() === nik && r.date === state.selectedDate && r.geoLat != null && r.geoLng != null)
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    const todayRec = records[0] || null;
    if (todayRec) { renderQuickGeoFromRecord(todayRec); return; }
    const lastAny = [...state.attendance]
      .filter((r) => String(r.nik || '').toUpperCase() === nik && r.geoLat != null && r.geoLng != null)
      .sort((a, b) => (String(b.date || '') + String(b.updatedAt || '')).localeCompare(String(a.date || '') + String(a.updatedAt || '')))[0] || null;
    if (lastAny) {
      const coords = Number(lastAny.geoLat).toFixed(5) + ', ' + Number(lastAny.geoLng).toFixed(5);
      setQuickGeoStatus('', 'Posisi terakhir (' + (lastAny.date || '-') + ')', coords, 'badge-neutral');
    } else {
      renderQuickGeoFromRecord(null);
    }
  }

  function renderUserHistory() {
    const body = document.getElementById('userHistoryBody');
    const countEl = document.getElementById('userHistoryCount');
    const statusFilter = document.getElementById('userHistoryStatus').value || '';
    if (!body) return;
    const rows = getVisibleAttendance()
      .filter((r) => !statusFilter || r.status === statusFilter)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.checkIn || '').localeCompare(a.checkIn || ''));
    if (countEl) countEl.textContent = rows.length + ' aktivitas';
    body.innerHTML = rows.length === 0
      ? '<tr><td colspan="7" class="text-center muted" style="padding:24px;">Belum ada riwayat aktivitas untuk akun Anda.</td></tr>'
      : rows.map((r) =>
          '<tr>' +
            '<td class="mono text-xs" style="white-space:nowrap;">' + escapeHtml(r.date) + '</td>' +
            '<td class="mono text-xs" style="white-space:nowrap;">' + escapeHtml(r.checkIn || '--:--') + ' → ' + escapeHtml(r.checkOut || '--:--') + '</td>' +
            '<td class="mono text-xs muted">' + escapeHtml(calcDuration(r.checkIn, r.checkOut)) + '</td>' +
            '<td><div>' + escapeHtml(r.workMode) + '</div>' + (r.location && r.location !== '-' ? '<div class="muted text-xs truncate" style="max-width:160px;">' + escapeHtml(r.location) + '</div>' : '') + getGeoStatusBadgeHtml(r) + '</td>' +
            '<td>' + renderStatusBadge(r.status) + '</td>' +
            '<td class="muted text-xs" style="max-width:200px;">' + escapeHtml(r.notes || '-') + '</td>' +
            '<td class="text-right no-print" style="white-space:nowrap;">' +
              '<button type="button" class="btn btn-secondary btn-xs" data-action="edit" data-id="' + escapeHtml(r.id) + '" style="margin-right:4px;">Edit</button>' +
              '<button type="button" class="btn btn-danger btn-xs" data-action="delete" data-id="' + escapeHtml(r.id) + '">Hapus</button>' +
            '</td>' +
          '</tr>'
        ).join('');
  }

  function renderInputPreviewAndRecent() {
    document.getElementById('prevName').textContent = document.getElementById('inputName').value.trim() || 'Nama Karyawan';
    const pos = document.getElementById('inputPosition').value.trim() || 'Posisi / Jabatan';
    const dept = document.getElementById('inputDepartment').value.trim() || 'Divisi';
    document.getElementById('prevPos').textContent = pos + ' • ' + dept;
    document.getElementById('prevDate').textContent = formatDateID(document.getElementById('inputDate').value || getTodayISO());
    document.getElementById('prevTime').textContent = (document.getElementById('inputCheckIn').value || '--:--') + ' - ' + (document.getElementById('inputCheckOut').value || '--:--');
    const loc = document.getElementById('inputLocation').value.trim();
    const mode = document.getElementById('inputWorkMode').value || 'WFO - Kantor Pusat';
    document.getElementById('prevWorkMode').textContent = loc ? mode + ' · ' + loc : mode;

    const status = document.getElementById('inputStatus').value || 'Hadir';
    const meta = STATUS_META[status] || { badgeClass: 'badge-neutral', label: status };
    const badge = document.getElementById('prevStatus');
    badge.className = 'status-badge ' + meta.badgeClass;
    badge.innerHTML = '<span class="dot"></span>' + escapeHtml(meta.label);

    const recent = [...getVisibleAttendance()].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 5);
    document.getElementById('recentFiveInputs').innerHTML = recent.length === 0
      ? '<p class="muted text-xs">Belum ada data tersimpan.</p>'
      : recent.map((r) =>
          '<div class="recent-item"><div class="min-w-0"><div class="strong truncate">' + escapeHtml(r.name) + '</div><div class="muted text-xs truncate">' + escapeHtml(r.date) + ' · ' + escapeHtml(r.position) + '</div></div>' + renderStatusBadge(r.status) + '</div>'
        ).join('');
  }

  // ===== ui/views-map.js =====
  function projectGeoPoints(items) {
    const settings = normalizeGeoSettings();
    const pts = items.map((r) => ({ lat: Number(r.geoLat), lng: Number(r.geoLng) }));
    const hasOffice = Number.isFinite(settings.geoOfficeLat) && Number.isFinite(settings.geoOfficeLng);
    if (settings.geoGuardEnabled && hasOffice) pts.push({ lat: settings.geoOfficeLat, lng: settings.geoOfficeLng });
    if (pts.length === 0) return null;
    let minLat = Math.min(...pts.map((p) => p.lat));
    let maxLat = Math.max(...pts.map((p) => p.lat));
    let minLng = Math.min(...pts.map((p) => p.lng));
    let maxLng = Math.max(...pts.map((p) => p.lng));
    // Tambahkan padding agar titik tidak menempel tepi
    const padLat = Math.max((maxLat - minLat) * 0.18, 0.004);
    const padLng = Math.max((maxLng - minLng) * 0.18, 0.004);
    minLat -= padLat; maxLat += padLat; minLng -= padLng; maxLng += padLng;
    return { minLat, maxLat, minLng, maxLng, hasOffice, office: hasOffice ? { lat: settings.geoOfficeLat, lng: settings.geoOfficeLng } : null };
  }

  function renderAttendanceMap() {
    const mapEl = document.getElementById('attendanceMap');
    if (!mapEl) return;
    const geoAll = getLastAttendanceWithGeoPerUser();
    // Setiap user yang ditambahkan (belum ada GPS) tetap tampil di daftar pengecekan lokasi.
    const geoByNik = new Map(geoAll.map((r) => [String(r.nik || '').toUpperCase(), r]));
    const registered = [];
    const registeredNik = new Set();
    for (const e of state.employees) {
      const nik = String(e.nik || '').trim().toUpperCase();
      if (!nik || registeredNik.has(nik)) continue;
      registeredNik.add(nik);
      registered.push({ nik, name: e.name || nik, position: e.position || '', department: e.department || '' });
    }
    for (const u of state.users) {
      if (!u || u.id === 'ADMIN') continue;
      const nik = String(u.nik || u.username || '').trim().toUpperCase();
      if (!nik || nik === 'ADMIN' || registeredNik.has(nik)) continue;
      registeredNik.add(nik);
      registered.push({ nik, name: u.name || nik, position: '', department: '' });
    }
    const all = registered.map((p) => geoByNik.get(p.nik) || { nik: p.nik, name: p.name, position: p.position, department: p.department, geoPending: true })
      .concat(geoAll.filter((r) => !registeredNik.has(String(r.nik || '').toUpperCase())));
    const sel = document.getElementById('mapPetaFilterNik');
    const past = sel ? sel.value : '';
    if (sel) {
      const opts = ['<option value="">Semua User</option>'].concat(all.map((r) => '<option value="' + escapeHtml(r.nik) + '">' + escapeHtml(r.nik + ' · ' + r.name) + (r.geoPending ? ' (menunggu GPS)' : '') + '</option>'));
      const html = opts.join('');
      if (sel.innerHTML !== html) sel.innerHTML = html;
      sel.value = all.some((r) => r.nik === past) ? past : '';
    }
    const filterNik = sel ? sel.value : '';
    const items = filterNik ? all.filter((r) => r.nik === filterNik) : all;

    const listEl = document.getElementById('mapUserList');
    const countEl = document.getElementById('mapUserCount');
    if (countEl) countEl.textContent = items.length + ' user';
    if (listEl) {
      listEl.innerHTML = items.length === 0
        ? '<div class="map-empty-list">Belum ada user terdaftar. Tambahkan user dari menu Database Local untuk memulai pengecekan lokasi.</div>'
        : items.map((r) => {
            const isPending = Boolean(r.geoPending);
            const dist = r.geoDistanceKm != null ? ' · ' + Number(r.geoDistanceKm).toFixed(2) + ' km' : '';
            const sub = isPending
              ? 'Menunggu data GPS pertama'
              : escapeHtml(r.date || '-') + ' ' + escapeHtml(r.checkIn || '--:--') + dist + (r.geoFakeSuspect ? ' · GPS Mencurigakan' : '');
            return '<button type="button" class="map-user-item' + (r.geoFakeSuspect ? ' is-suspect' : '') + (isPending ? ' is-pending' : '') + '" data-map-nik="' + escapeHtml(r.nik) + '">' +
              '<span class="map-user-avatar">' + escapeHtml(String(r.name || r.nik).trim().slice(0, 2).toUpperCase()) + '</span>' +
              '<span class="map-user-meta">' +
                '<span class="nm">' + escapeHtml(r.name || r.nik) + '</span>' +
                '<span class="sub">' + sub + '</span>' +
              '</span>' +
            '</button>';
          }).join('');
    }

    const emptyNote = document.getElementById('mapEmptyNote');
    const geoItems = items.filter((r) => !r.geoPending);
    const proj = projectGeoPoints(geoItems);
    if (!proj || geoItems.length === 0) {
      if (emptyNote) {
        emptyNote.textContent = items.length > 0
          ? 'User terdaftar tetapi belum ada data koordinat GPS. Titik lokasi muncul setelah absensi dengan tombol GPS.'
          : 'Belum ada user terdaftar. Tambahkan user untuk memulai pengecekan lokasi.';
        emptyNote.classList.remove('hidden');
      }
      mapEl.querySelectorAll('svg.map-svg, .map-tooltip, .map-legend').forEach((n) => n.remove());
      return;
    }
    if (emptyNote) emptyNote.classList.add('hidden');

    const W = 640; const H = 380;
    const xOf = (lng) => ((lng - proj.minLng) / (proj.maxLng - proj.minLng)) * W;
    const yOf = (lat) => ((proj.maxLat - lat) / (proj.maxLat - proj.minLat)) * H;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    let svg = '<svg class="map-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Peta sebaran lokasi absen">';
    // Garis grid koordinat sederhana
    for (let i = 1; i < 5; i++) {
      const gx = (W / 5) * i; const gy = (H / 5) * i;
      svg += '<line x1="' + gx + '" y1="0" x2="' + gx + '" y2="' + H + '" stroke="currentColor" stroke-opacity="0.08" />';
      svg += '<line x1="0" y1="' + gy + '" x2="' + W + '" y2="' + gy + '" stroke="currentColor" stroke-opacity="0.08" />';
    }
    // Radius kantor (jika aktif)
    const placed = [];
    if (proj.hasOffice) {
      const ox = xOf(proj.office.lng); const oy = yOf(proj.office.lat);
      svg += '<circle cx="' + ox.toFixed(1) + '" cy="' + oy.toFixed(1) + '" r="5" fill="none" stroke="var(--info)" stroke-width="1.5" stroke-dasharray="3 3" />';
      svg += '<text x="' + (ox + 8).toFixed(1) + '" y="' + (oy - 8).toFixed(1) + '" font-size="9" fill="var(--info)" font-weight="700">Kantor</text>';
      placed.push({ x: ox, y: oy });
    }
    // Pin user (sebar pin yang bertumpuk agar tetap terbaca)
    for (const r of geoItems) {
      let x = clamp(xOf(Number(r.geoLng)), 16, W - 16);
      let y = clamp(yOf(Number(r.geoLat)), 28, H - 14);
      let guard = 0;
      while (placed.some((p) => Math.hypot(p.x - x, p.y - y) < 24) && guard < 12) {
        const ang = guard * 2.2;
        x = clamp(x + Math.cos(ang) * 14, 16, W - 16);
        y = clamp(y + Math.sin(ang) * 10, 28, H - 14);
        guard++;
      }
      placed.push({ x, y });
      const color = r.geoFakeSuspect ? 'var(--danger)' : 'var(--primary)';
      svg += '<g class="map-pin" data-map-nik="' + escapeHtml(r.nik) + '" data-x="' + x.toFixed(1) + '" data-y="' + y.toFixed(1) + '">' +
        '<path class="pin-body" d="M' + x.toFixed(1) + ' ' + y.toFixed(1) + ' l-7 -12 a12 12 0 1 1 14 0 z" fill="' + color + '" stroke="#fff" stroke-width="1.5"/>' +
        '<circle cx="' + x.toFixed(1) + '" cy="' + (y - 19).toFixed(1) + '" r="3.2" fill="#fff"/>' +
        '<text class="pin-label" x="' + x.toFixed(1) + '" y="' + (y + 12).toFixed(1) + '" text-anchor="middle" fill="var(--text)">' + escapeHtml(String(r.name || r.nik).split(' ')[0].slice(0, 10)) + '</text>' +
      '</g>';
    }
    svg += '</svg>';

    const legend = '<div class="map-legend"><span><span class="dot-lg" style="background: var(--primary);"></span> User (GPS valid)</span><span><span class="dot-lg" style="background: var(--danger);"></span> GPS mencurigakan</span>' + (proj.hasOffice ? '<span><span class="dot-lg" style="border:1.5px dashed var(--info); background:transparent;"></span> Kantor</span>' : '') + '</div>';

    mapEl.querySelectorAll('svg.map-svg, .map-tooltip, .map-legend').forEach((n) => n.remove());
    mapEl.insertAdjacentHTML('beforeend', svg + legend);

    // Klik pin/daftar → tampilkan tooltip
    const showTipFor = (nik) => {
      const r = items.find((it) => it.nik === nik);
      const pin = mapEl.querySelector('.map-pin[data-map-nik="' + CSS.escape(nik) + '"]');
      mapEl.querySelectorAll('.map-tooltip').forEach((n) => n.remove());
      mapEl.querySelectorAll('.map-pin.active').forEach((n) => n.classList.remove('active'));
      if (!r || r.geoPending) {
        if (r && listEl) {
          listEl.querySelectorAll('.active').forEach((n) => n.classList.remove('active'));
          const btn = listEl.querySelector('[data-map-nik="' + CSS.escape(nik) + '"]');
          if (btn) btn.classList.add('active');
        }
        return;
      }
      if (!pin) return;
      pin.classList.add('active');
      const tip = document.createElement('div');
      tip.className = 'map-tooltip';
      const flags = Array.isArray(r.geoFlags) && r.geoFlags.length ? r.geoFlags[0] : '';
      tip.innerHTML = '<div class="tt-name">' + escapeHtml(r.name || r.nik) + ' <span class="mono">(' + escapeHtml(r.nik) + ')</span></div>' +
        '<div class="tt-row">' + escapeHtml(r.position || '-') + ' · ' + escapeHtml(r.department || '-') + '</div>' +
        '<div class="tt-row">' + escapeHtml(r.date || '-') + ' ' + escapeHtml(r.checkIn || '--:--') + ' · ' + escapeHtml(r.workMode || '-') + '</div>' +
        '<div class="tt-row">' + escapeHtml(r.location || (Number(r.geoLat).toFixed(5) + ', ' + Number(r.geoLng).toFixed(5))) + '</div>' +
        '<div class="tt-row">' + (r.geoAccuracy != null ? 'Akurasi ' + Math.round(r.geoAccuracy) + ' m' : 'Akurasi -') + (r.geoDistanceKm != null ? ' · ' + Number(r.geoDistanceKm).toFixed(2) + ' km dari kantor' : '') + '</div>' +
        (r.geoFakeSuspect ? '<div class="tt-row" style="color: var(--danger); font-weight:600;">' + escapeHtml(flags || 'GPS mencurigakan') + '</div>' : '');
      mapEl.appendChild(tip);
      const mapRect = mapEl.getBoundingClientRect();
      const pinRect = pin.getBoundingClientRect();
      if (mapRect.width > 0 && mapRect.height > 0 && pinRect.width > 0) {
        const px = pinRect.left - mapRect.left + pinRect.width / 2;
        const py = pinRect.top - mapRect.top;
        const maxLeft = Math.max(120, mapRect.width - 120);
        tip.style.left = Math.min(maxLeft, Math.max(120, px)) + 'px';
        tip.style.top = Math.max(92, py) + 'px';
      } else {
        tip.style.left = Math.min(80, Math.max(20, (Number(pin.dataset.x) / W) * 100)) + '%';
        tip.style.top = Math.max(24, (Number(pin.dataset.y) / H) * 100) + '%';
      }
    };

    mapEl.querySelectorAll('.map-pin').forEach((pin) => {
      pin.addEventListener('click', () => showTipFor(pin.dataset.mapNik));
    });
    if (listEl) {
      listEl.querySelectorAll('[data-map-nik]').forEach((btn) => {
        btn.addEventListener('click', () => {
          listEl.querySelectorAll('.active').forEach((n) => n.classList.remove('active'));
          btn.classList.add('active');
          showTipFor(btn.dataset.mapNik);
        });
      });
    }
    mapEl.onclick = (e) => {
      if (!e.target.closest('.map-pin')) {
        mapEl.querySelectorAll('.map-tooltip').forEach((n) => n.remove());
        mapEl.querySelectorAll('.map-pin.active').forEach((n) => n.classList.remove('active'));
        if (listEl) listEl.querySelectorAll('.active').forEach((n) => n.classList.remove('active'));
      }
    };
  }

  // ===== ui/views-reports.js =====
  function getFilteredReportRows() {
    const q = document.getElementById('filterSearch').value.trim().toLowerCase();
    const fDate = document.getElementById('filterDate').value;
    const fStatus = document.getElementById('filterStatus').value;
    const fMode = document.getElementById('filterWorkMode').value;
    const fDept = document.getElementById('filterDepartment').value;
    const sortBy = document.getElementById('sortReport').value;

    const rows = state.attendance.filter((r) => {
      if (fDate && r.date !== fDate) return false;
      if (fStatus && r.status !== fStatus) return false;
      if (fMode && r.workMode !== fMode) return false;
      if (fDept && r.department !== fDept) return false;
      if (q) {
        const hay = [r.nik, r.name, r.position, r.department, r.workMode, r.location, r.notes, r.status].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    rows.sort((a, b) => {
      if (sortBy === 'date_asc') return a.date.localeCompare(b.date) || (a.checkIn || '').localeCompare(b.checkIn || '');
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name, 'id');
      if (sortBy === 'position_asc') return (a.position || '').localeCompare(b.position || '', 'id');
      return b.date.localeCompare(a.date) || (b.checkIn || '').localeCompare(a.checkIn || '');
    });
    return rows;
  }

  // ---------- POV Peta Lokasi Absen Terakhir User (Admin) ----------
  function renderReportTab() {
    if (!isAdmin()) return;
    const deptSel = document.getElementById('filterDepartment');
    const prevDept = deptSel.value;
    const depts = [...new Set(state.attendance.map((r) => r.department).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
    deptSel.innerHTML = '<option value="">Semua Divisi</option>' + depts.map((d) => '<option value="' + escapeHtml(d) + '">' + escapeHtml(d) + '</option>').join('');
    if (prevDept && depts.includes(prevDept)) deptSel.value = prevDept;

    const rows = getFilteredReportRows();
    document.getElementById('reportCountText').textContent = 'Menampilkan ' + rows.length + ' dari ' + state.attendance.length + ' rekaman Database Local';

    document.getElementById('reportTableBody').innerHTML = rows.length === 0
      ? '<tr><td colspan="10" class="text-center muted" style="padding:32px;">Tidak ada data absensi yang cocok dengan filter.</td></tr>'
      : rows.map((r) =>
          '<tr>' +
            '<td class="mono text-xs" style="white-space:nowrap;">' + escapeHtml(r.date) + '</td>' +
            '<td><div class="strong">' + escapeHtml(r.name) + '</div><div class="mono muted text-xs">' + escapeHtml(r.nik) + '</div></td>' +
            '<td>' + escapeHtml(r.position) + '</td>' +
            '<td class="muted">' + escapeHtml(r.department) + '</td>' +
            '<td class="mono text-xs">' + escapeHtml(r.checkIn || '--:--') + '</td>' +
            '<td class="mono text-xs">' + escapeHtml(r.checkOut || '--:--') + '</td>' +
            '<td class="mono text-xs muted">' + escapeHtml(calcDuration(r.checkIn, r.checkOut)) + '</td>' +
            '<td><div>' + escapeHtml(r.workMode) + '</div>' + (r.location && r.location !== '-' ? '<div class="muted text-xs truncate" style="max-width:190px;">' + escapeHtml(r.location) + '</div>' : '') + getGeoStatusBadgeHtml(r) + '</td>' +
            '<td>' + renderStatusBadge(r.status) + '</td>' +
            '<td class="text-right no-print" style="white-space:nowrap;">' +
              '<button type="button" class="btn btn-secondary btn-xs" data-action="edit" data-id="' + escapeHtml(r.id) + '" style="margin-right:4px;">Edit</button>' +
              '<button type="button" class="btn btn-danger btn-xs" data-action="delete" data-id="' + escapeHtml(r.id) + '">Hapus</button>' +
            '</td>' +
          '</tr>'
        ).join('');

    renderAttendanceMap();
  }

  function renderDatabaseTab() {
    if (!isAdmin()) return;
    document.getElementById('dbEngineName').textContent = storageEngine;
    document.getElementById('dbAttendanceCount').textContent = String(state.attendance.length);
    document.getElementById('dbEmployeeCount').textContent = String(state.employees.length);
    const payload = { database: DB_NAME, engine: storageEngine, settings: state.settings, employees: state.employees, users: state.users, attendance: state.attendance };
    const bytes = new Blob([JSON.stringify(payload, null, 2)]).size;
    document.getElementById('dbSizeText').textContent = (bytes / 1024).toFixed(2) + ' KB';
    document.getElementById('dbLastSyncText').textContent = 'Sinkron: ' + (state.lastSync ? state.lastSync.toLocaleTimeString('id-ID') : '-');
    document.getElementById('lateThresholdInput').value = state.settings.lateThreshold || '08:30';
    renderGeoGuardSettings();

    const sortedEmp = [...state.employees].sort((a, b) => a.nik.localeCompare(b.nik, 'id'));
    document.getElementById('employeeTableBody').innerHTML = sortedEmp.length === 0
      ? '<tr><td colspan="5" class="text-center muted" style="padding:18px;">Belum ada data karyawan lokal.</td></tr>'
      : sortedEmp.map((e) => {
          const usr = findUserByNik(e.nik);
          const isAccAdmin = Boolean(usr && usr.role === 'admin');
          const isSelf = Boolean(usr && state.currentUser && usr.id === state.currentUser.userId);
          const srcLabel = usr ? getPasswordSourceLabel(usr.passwordSource) : 'Belum ada akun';
          const roleBadge = '<span class="status-badge ' + (isAccAdmin ? 'badge-cuti' : 'badge-izin') + ' text-xs">' + (isAccAdmin ? 'Admin' : 'User') + '</span>';
          const roleBtn = !usr
            ? ''
            : (isAccAdmin
              ? '<button type="button" class="btn btn-secondary btn-xs" data-action="set-role" data-role="user" data-id="' + escapeHtml(e.nik) + '"' + (isSelf ? ' disabled title="Anda sedang login dengan akun ini"' : '') + '>Jadikan User</button>'
              : '<button type="button" class="btn btn-primary btn-xs" data-action="set-role" data-role="admin" data-id="' + escapeHtml(e.nik) + '">Jadikan Admin</button>');
          const dobText = e.birthDate ? 'Lahir: ' + escapeHtml(e.birthDate) : 'Tanpa tgl lahir';
          return '<tr>' +
            '<td class="mono">' + escapeHtml(e.nik) + '</td>' +
            '<td><div class="strong">' + escapeHtml(e.name) + '</div><div class="muted">' + escapeHtml(e.position) + ' · ' + escapeHtml(e.department) + '</div></td>' +
            '<td><div class="text-xs">' + dobText + '</div><div class="muted text-xs">' + srcLabel + '</div></td>' +
            '<td>' + roleBadge + '</td>' +
            '<td class="text-right"><div class="table-action-group">' +
              roleBtn +
              '<button type="button" class="btn btn-secondary btn-xs" data-action="reset-pwd" data-id="' + escapeHtml(e.nik) + '">Reset Pwd</button>' +
              '<button type="button" class="btn btn-danger btn-xs" data-action="delete-emp" data-id="' + escapeHtml(e.id) + '">Hapus</button>' +
            '</div></td>' +
          '</tr>';
        }).join('');

    const mode = document.getElementById('jsonViewMode').value || 'all';
    const maskedPayload = {
      database: DB_NAME,
      engine: storageEngine,
      settings: state.settings,
      employees: state.employees,
      users: state.users.map(sanitizeUserForDisplay),
      attendance: state.attendance,
    };
    const dataToShow = mode === 'attendance'
      ? state.attendance
      : (mode === 'employees' ? state.employees : (mode === 'users' ? state.users.map(sanitizeUserForDisplay) : maskedPayload));
    document.getElementById('rawJsonViewer').textContent = JSON.stringify(dataToShow, null, 2);
  }

  function renderAll() {
    if (!state.currentUser) return;
    populateEmployeeSelects();
    renderPosisiTab();
    renderInputPreviewAndRecent();
    if (isAdmin()) {
      renderReportTab();
      renderDatabaseTab();
      updateHeaderDbBadge();
      if (typeof renderExcelPeriodInfo === 'function') renderExcelPeriodInfo();
    }
  }

  // ---------- Form Helpers ----------

  // ===== app/forms.js =====
  function applyEmployeeToInputForm(nik) {
    const emp = state.employees.find((x) => x.nik === nik);
    if (!emp) return;
    if (document.getElementById('inputSelectEmployee').value !== emp.nik) {
      document.getElementById('inputSelectEmployee').value = emp.nik;
    }
    document.getElementById('inputNik').value = emp.nik;
    document.getElementById('inputName').value = emp.name;
    document.getElementById('inputPosition').value = emp.position;
    document.getElementById('inputDepartment').value = emp.department;
    renderInputPreviewAndRecent();
  }

  function resetAttendanceForm(options) {
    const hardReset = Boolean(options && options.hard);
    if (hardReset) clearFormDraftSilently();
    document.getElementById('attendanceForm').reset();
    state.lastGeoCheck = null;
    setGeoCheckNote(null);
    // Pulihkan draft inputan yang belum terkirim agar tidak hilang (kecuali reset eksplisit).
    if (!hardReset && restoreFormDraftSilently()) {
      if (document.getElementById('editRecordId').value) {
        const editRec = state.attendance.find((r) => r.id === document.getElementById('editRecordId').value);
        document.getElementById('formHeading').textContent = 'Edit Data Absensi: ' + (editRec ? editRec.name : '');
        document.getElementById('btnSubmitForm').textContent = 'Perbarui Data';
      } else {
        document.getElementById('formHeading').textContent = isUser() ? 'Input Absensi Saya' : 'Formulir Input Data Absensi';
        document.getElementById('btnSubmitForm').textContent = 'Simpan ke Database Local';
      }
      if (isUser()) {
        const me = getCurrentEmployeeProfile();
        document.getElementById('inputNik').value = me.nik;
        document.getElementById('inputName').value = me.name;
        document.getElementById('inputPosition').value = me.position;
        document.getElementById('inputDepartment').value = me.department;
      }
      const restoredBadge = document.getElementById('formModeBadge');
      restoredBadge.className = 'status-badge badge-terlambat';
      restoredBadge.textContent = 'Draft Dipulihkan';
      renderInputPreviewAndRecent();
      return;
    }
    document.getElementById('editRecordId').value = '';
    document.getElementById('inputDate').value = state.selectedDate || getTodayISO();
    document.getElementById('inputCheckIn').value = getCurrentTimeHHMM();
    document.getElementById('inputSaveEmployee').checked = isAdmin();
    if (isUser()) {
      const me = getCurrentEmployeeProfile();
      document.getElementById('inputNik').value = me.nik;
      document.getElementById('inputName').value = me.name;
      document.getElementById('inputPosition').value = me.position;
      document.getElementById('inputDepartment').value = me.department;
    }
    document.getElementById('formHeading').textContent = isUser() ? 'Input Absensi Saya' : 'Formulir Input Data Absensi';
    document.getElementById('btnSubmitForm').textContent = 'Simpan ke Database Local';
    const badge = document.getElementById('formModeBadge');
    badge.className = 'status-badge badge-neutral';
    badge.textContent = 'Mode Baru';
    renderInputPreviewAndRecent();
  }

  function startEditRecord(id) {
    const rec = state.attendance.find((r) => r.id === id);
    if (!rec) return;
    if (!canMutateRecord(rec)) {
      showToast('Akses ditolak: Anda hanya dapat mengedit aktivitas milik sendiri.', 'error');
      return;
    }
    document.getElementById('editRecordId').value = rec.id;
    if (isAdmin()) {
      document.getElementById('inputSelectEmployee').value = state.employees.some((e) => e.nik === rec.nik) ? rec.nik : '';
    }
    document.getElementById('inputNik').value = rec.nik || '';
    document.getElementById('inputName').value = rec.name || '';
    document.getElementById('inputPosition').value = rec.position || '';
    document.getElementById('inputDepartment').value = rec.department || '';
    document.getElementById('inputDate').value = rec.date || getTodayISO();
    document.getElementById('inputStatus').value = rec.status || 'Hadir';
    document.getElementById('inputCheckIn').value = rec.checkIn || '';
    document.getElementById('inputCheckOut').value = rec.checkOut || '';
    document.getElementById('inputWorkMode').value = rec.workMode || 'WFO - Kantor Pusat';
    document.getElementById('inputLocation').value = rec.location || '';
    document.getElementById('inputNotes').value = rec.notes || '';
    document.getElementById('inputSaveEmployee').checked = isAdmin();
    if (rec.geoLat != null && rec.geoLng != null && Number.isFinite(Number(rec.geoLat)) && Number.isFinite(Number(rec.geoLng))) {
      state.lastGeoCheck = {
        lat: Number(rec.geoLat),
        lng: Number(rec.geoLng),
        accuracy: rec.geoAccuracy != null ? Number(rec.geoAccuracy) : null,
        timestamp: Date.parse(rec.updatedAt || '') || Date.now(),
        source: 'saved',
        distanceKm: rec.geoDistanceKm != null ? Number(rec.geoDistanceKm) : null,
        flags: Array.isArray(rec.geoFlags) ? rec.geoFlags : [],
        suspect: Boolean(rec.geoFakeSuspect),
        preservedLocation: rec.location || '-',
      };
      setGeoCheckNote(state.lastGeoCheck);
    } else {
      state.lastGeoCheck = null;
      setGeoCheckNote(null);
    }
    document.getElementById('formHeading').textContent = 'Edit Data Absensi: ' + rec.name;
    document.getElementById('btnSubmitForm').textContent = 'Perbarui Data';
    const badge = document.getElementById('formModeBadge');
    badge.className = 'status-badge badge-terlambat';
    badge.textContent = 'Mode Edit';
    saveFormDraftSilently();
    switchTab('input');
  }

  // ---------- Exports (Admin Only) ----------

  // ===== app/events.js =====
  function bindEvents() {
    // Login & Logout
    document.getElementById('btnLoginTheme').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    });
    document.getElementById('btnToggleLoginPwd').addEventListener('click', () => {
      const input = document.getElementById('loginPassword');
      input.type = input.type === 'password' ? 'text' : 'password';
    });
    document.getElementById('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawUser = document.getElementById('loginUsername').value.trim();
      const rawPass = document.getElementById('loginPassword').value;
      const errEl = document.getElementById('loginError');
      // Pastikan proses boot/initDatabase sudah selesai agar daftar akun sudah termuat.
      try { await state.bootPromise; } catch {}
      const needle = rawUser.toLowerCase();
      const matched = state.users.find((u) =>
        u && (String(u.username || '').toLowerCase() === needle || (u.nik && String(u.nik).toLowerCase() === needle))
      );
      if (!matched || !verifyPassword(rawPass, matched)) {
        errEl.textContent = 'Username/NIK atau password tidak cocok. Silakan coba lagi.';
        errEl.classList.remove('hidden');
        return;
      }
      errEl.classList.add('hidden');
      const sessionObj = {
        userId: matched.id,
        username: matched.username,
        role: matched.role,
        nik: matched.nik || '',
        name: matched.name || matched.username,
        birthDate: matched.birthDate || '',
        loginAt: new Date().toISOString(),
      };
      state.currentUser = sessionObj;
      state.activeTab = 'posisi';
      state.selectedDate = getTodayISO();
      saveSession(sessionObj);
      document.getElementById('loginPassword').value = '';
      applyRoleUI();
      resetAttendanceForm();
      renderAll();
      if (document.getElementById('formModeBadge') && document.getElementById('formModeBadge').textContent === 'Draft Dipulihkan') {
        showToast('Draft inputan sebelumnya dipulihkan otomatis.', 'warning');
      }
      showToast('Selamat datang, ' + sessionObj.name + ' (' + (sessionObj.role === 'admin' ? 'Admin' : 'User') + ').');
    });

    document.getElementById('btnLogout').addEventListener('click', () => {
      saveFormDraftSilently();
      saveSession(null);
      state.currentUser = null;
      state.activeTab = 'posisi';
      document.getElementById('loginError').classList.add('hidden');
      document.getElementById('loginPassword').value = '';
      applyRoleUI();
      showToast('Anda telah keluar dari akun.');
    });

    // Simpan draft inputan secara otomatis agar tidak hilang saat refresh, pindah tab, atau logout.
    const formDraftFields = ['inputNik', 'inputName', 'inputPosition', 'inputDepartment', 'inputDate', 'inputStatus',
      'inputCheckIn', 'inputCheckOut', 'inputWorkMode', 'inputLocation', 'inputNotes'];
    formDraftFields.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', saveFormDraftSilently);
      el.addEventListener('change', saveFormDraftSilently);
    });
    const draftSaveEl = document.getElementById('inputSaveEmployee');
    if (draftSaveEl) draftSaveEl.addEventListener('change', saveFormDraftSilently);
    window.addEventListener('beforeunload', saveFormDraftSilently);

    // Blokir shortcut Ctrl+P / Cmd+P untuk role User
    window.addEventListener('keydown', (e) => {
      if (isUser() && (e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'p') {
        e.preventDefault();
        showToast('Akses ditolak: fitur cetak laporan hanya untuk Admin.', 'error');
      }
    });

    document.querySelectorAll('[data-tab]').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
    document.getElementById('headerQuickInputBtn').addEventListener('click', () => { resetAttendanceForm(); switchTab('input'); });
    document.getElementById('btnGoLaporan').addEventListener('click', () => {
      if (!requireAdmin('Data & Laporan')) return;
      switchTab('laporan');
    });
    document.getElementById('btnToggleTheme').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    });

    document.getElementById('dashboardDate').addEventListener('change', (e) => {
      if (e.target.value) { state.selectedDate = e.target.value; renderPosisiTab(); }
    });
    document.getElementById('btnTodayDate').addEventListener('click', () => { state.selectedDate = getTodayISO(); renderPosisiTab(); });
    document.getElementById('boardGroupBy').addEventListener('change', renderPosisiTab);
    document.getElementById('userHistoryStatus').addEventListener('change', renderUserHistory);
    const mapFilter = document.getElementById('mapPetaFilterNik');
    if (mapFilter) mapFilter.addEventListener('change', renderAttendanceMap);
    const btnMapFitAll = document.getElementById('btnMapFitAll');
    if (btnMapFitAll) btnMapFitAll.addEventListener('click', () => {
      if (mapFilter) mapFilter.value = '';
      renderAttendanceMap();
    });

    document.getElementById('btnQuickClockIn').addEventListener('click', async () => {
      const targetNik = isUser() ? state.currentUser.nik : document.getElementById('quickEmployee').value;
      const emp = isUser() ? getCurrentEmployeeProfile() : state.employees.find((x) => x.nik === targetNik);
      if (!emp) return showToast('Pilih atau tambahkan karyawan terlebih dahulu.', 'warning');
      // Gunakan state.selectedDate saat ini; pastikan record lama untuk NIK+tanggal yang sama tidak tertimpa ganda.
      const workMode = document.getElementById('quickWorkMode').value;
      const statusChoice = document.getElementById('quickStatus').value;
      const nowTime = getCurrentTimeHHMM();
      const finalStatus = statusChoice === 'auto' ? resolveAutoStatus(nowTime) : statusChoice;
      const isAbsent = ['Izin', 'Sakit', 'Cuti', 'Alpha'].includes(finalStatus);
      const date = state.selectedDate || getTodayISO();
      const idx = findAttendanceIndex(date, emp.nik);
      const geoGuard = normalizeGeoSettings();
      let quickGeo = null;

      if (geoGuard.geoGuardEnabled && !isAbsent) {
        if (!navigator.geolocation) {
          setQuickGeoStatus('error', 'Clock In ditolak', 'Browser tidak mendukung GPS.', 'badge-alpha');
          return showToast('Anti Fake GPS aktif: browser tidak mendukung GPS.', 'error');
        }
        try {
          quickGeo = await new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(
              (pos) => resolve(analyzeGeoPosition(pos, { prevRec: idx >= 0 ? state.attendance[idx] : null })),
              (err) => reject(err),
              { timeout: 6000, enableHighAccuracy: true, maximumAge: 0 }
            );
          });
        } catch {
          setQuickGeoStatus('error', 'Clock In ditolak', 'Akses lokasi ditolak. Aktifkan GPS untuk Clock In.', 'badge-alpha');
          return showToast('Anti Fake GPS aktif: akses lokasi ditolak. Aktifkan GPS untuk Clock In.', 'error');
        }
        if (quickGeo && quickGeo.suspect) {
          setQuickGeoStatus('error', 'Clock In ditolak', quickGeo.flags[0] || 'Lokasi dianggap tidak valid.', 'badge-alpha');
          return showToast('Clock In ditolak — ' + quickGeo.flags[0], 'error');
        }
      }

      // Posisi GPS selalu diambil saat Clock In (tidak hanya saat Anti Fake GPS aktif),
      // agar koordinat posisi karyawan tercatat otomatis.
      if (!isAbsent && !quickGeo) {
        setQuickGeoStatus('loading', 'Mengambil posisi GPS...', 'Izinkan akses lokasi bila browser meminta.', 'badge-izin');
        const captured = await captureQuickGeo(idx >= 0 ? state.attendance[idx] : null);
        if (captured.geo) {
          quickGeo = captured.geo;
        } else if (geoGuard.geoGuardEnabled) {
          setQuickGeoStatus('error', 'Clock In ditolak', captured.error || 'Lokasi wajib aktif.', 'badge-alpha');
          return showToast('Anti Fake GPS aktif: ' + (captured.error || 'akses lokasi ditolak.'), 'error');
        } else {
          const reason = captured.error || 'Posisi tidak tersedia.';
          setQuickGeoStatus('warn', 'Posisi tidak tersedia', reason + ' Absensi tetap dicatat tanpa koordinat.', 'badge-terlambat');
          showToast(reason + ' Clock In dicatat tanpa posisi GPS.', 'warning');
        }
      }

      let savedQuick = null;
      let quickClockInMsg = '';
      if (idx >= 0) {
        state.attendance[idx] = {
          ...state.attendance[idx],
          checkIn: isAbsent ? '' : (state.attendance[idx].checkIn || nowTime),
          status: finalStatus,
          workMode,
          ...(quickGeo ? {
            location: Number(quickGeo.lat).toFixed(5) + ', ' + Number(quickGeo.lng).toFixed(5),
            geoLat: quickGeo.lat, geoLng: quickGeo.lng, geoAccuracy: quickGeo.accuracy,
            geoDistanceKm: quickGeo.distanceKm != null ? Math.round(quickGeo.distanceKm * 100) / 100 : null,
            geoFlags: quickGeo.flags, geoFakeSuspect: quickGeo.suspect,
          } : {}),
          updatedAt: new Date().toISOString(),
        };
        savedQuick = state.attendance[idx];
        quickClockInMsg = 'Data kehadiran ' + emp.name + ' diperbarui (' + finalStatus + ').' + (quickGeo ? ' Posisi: ' + Number(quickGeo.lat).toFixed(5) + ', ' + Number(quickGeo.lng).toFixed(5) + '.' : '');
      } else {
        savedQuick = {
          id: generateId('ATT'), nik: emp.nik, name: emp.name, position: emp.position, department: emp.department, date,
          checkIn: isAbsent ? '' : nowTime, checkOut: '', status: finalStatus, workMode,
          location: quickGeo ? (Number(quickGeo.lat).toFixed(5) + ', ' + Number(quickGeo.lng).toFixed(5)) : workMode,
          notes: 'Dicatat via Absen Cepat',
          ...(quickGeo ? {
            geoLat: quickGeo.lat, geoLng: quickGeo.lng, geoAccuracy: quickGeo.accuracy,
            geoDistanceKm: quickGeo.distanceKm != null ? Math.round(quickGeo.distanceKm * 100) / 100 : null,
            geoFlags: quickGeo.flags, geoFakeSuspect: quickGeo.suspect,
          } : {}),
          updatedAt: new Date().toISOString(),
        };
        state.attendance.unshift(savedQuick);
        quickClockInMsg = 'Clock In berhasil: ' + emp.name + ' (' + finalStatus + ').' + (quickGeo ? ' Posisi: ' + Number(quickGeo.lat).toFixed(5) + ', ' + Number(quickGeo.lng).toFixed(5) + '.' : '');
      }
      await persistAttendanceRecord(savedQuick);
      renderQuickGeoFromRecord(savedQuick);
      renderAll();
      showToast(quickClockInMsg);
    });

    document.getElementById('btnQuickClockOut').addEventListener('click', async () => {
      const targetNik = isUser() ? state.currentUser.nik : document.getElementById('quickEmployee').value;
      const emp = isUser() ? getCurrentEmployeeProfile() : state.employees.find((x) => x.nik === targetNik);
      if (!emp) return showToast('Pilih karyawan terlebih dahulu.', 'warning');
      const date = state.selectedDate || getTodayISO();
      const idx = findAttendanceIndex(date, emp.nik);
      if (idx < 0) return showToast(emp.name + ' belum melakukan Clock In pada ' + formatDateID(date) + '.', 'warning');
      if (!state.attendance[idx].checkIn && ['Izin', 'Sakit', 'Cuti', 'Alpha'].includes(state.attendance[idx].status)) {
        return showToast(emp.name + ' berstatus ' + state.attendance[idx].status + ' (tidak Clock In) pada ' + formatDateID(date) + '.', 'warning');
      }
      const doQuickClockOut = async () => {
        state.attendance[idx].checkOut = getCurrentTimeHHMM();
        state.attendance[idx].updatedAt = new Date().toISOString();
        await persistAttendanceRecord(state.attendance[idx]);
        renderAll();
        showToast('Clock Out berhasil: ' + emp.name + ' pukul ' + state.attendance[idx].checkOut + '.');
      };
      // Jika draft inputan sedang terisi, tanyakan dulu agar tidak ada data yang hilang.
      const draftNotes = document.getElementById('inputNotes') ? document.getElementById('inputNotes').value.trim() : '';
      const editIdNow = document.getElementById('editRecordId') ? document.getElementById('editRecordId').value : '';
      if (draftNotes || editIdNow) {
        openConfirm('Clock Out', 'Form input absensi masih berisi data yang belum disimpan. Lanjutkan Clock Out?', doQuickClockOut);
        return;
      }
      await doQuickClockOut();
    });

    document.getElementById('inputSelectEmployee').addEventListener('change', (e) => {
      if (!isAdmin() || !e.target.value) return;
      const target = e.target.value;
      // Jika form masih berisi inputan manual, tanyakan dulu agar tidak tertimpa.
      const curNik = document.getElementById('inputNik').value.trim();
      const curName = document.getElementById('inputName').value.trim();
      if (curNik && curNik !== target && curName) {
        openConfirm('Ganti Karyawan', 'Form masih berisi inputan manual. Ganti dengan data karyawan terpilih?', () => {
          applyEmployeeToInputForm(target);
          saveFormDraftSilently();
        });
      } else {
        applyEmployeeToInputForm(target);
        saveFormDraftSilently();
      }
    });

    document.getElementById('btnOpenEmployeeModal').addEventListener('click', openEmployeeModal);
    document.getElementById('employeeModalClose').addEventListener('click', closeEmployeeModal);
    document.getElementById('employeeModalCancel').addEventListener('click', closeEmployeeModal);
    document.getElementById('employeeModal').addEventListener('click', (e) => {
      if (e.target.id === 'employeeModal') closeEmployeeModal();
    });
    document.getElementById('empModalBirthDate').addEventListener('change', refreshModalPasswordPreview);
    document.getElementById('empModalPwdMode').addEventListener('change', refreshModalPasswordPreview);
    document.getElementById('empModalPwdManual').addEventListener('input', refreshModalPasswordPreview);

    document.getElementById('employeeModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!requireAdmin('tambah user')) return;
      const nik = document.getElementById('empModalNik').value.trim().toUpperCase();
      const name = document.getElementById('empModalName').value.trim();
      const position = document.getElementById('empModalPosition').value.trim();
      const department = document.getElementById('empModalDepartment').value.trim();
      const birthDate = document.getElementById('empModalBirthDate').value || '';
      const mode = document.getElementById('empModalPwdMode').value || 'auto';
      const manualPwd = document.getElementById('empModalPwdManual').value;
      const chosenRole = document.getElementById('empModalRole') && document.getElementById('empModalRole').value === 'admin' ? 'admin' : 'user';
      if (!nik || !name || !position || !department) {
        showToast('Lengkapi NIK, nama, posisi, dan divisi terlebih dahulu.', 'warning');
        return;
      }
      const pwdInfo = resolvePasswordDraft(birthDate, mode, manualPwd);
      if (!pwdInfo.plain) {
        showToast(mode === 'manual' ? 'Ketik password manual minimal ' + MIN_USER_PASSWORD_LENGTH + ' karakter.' : 'Isi Tanggal Lahir atau pilih mode Input Manual.', 'warning');
        return;
      }
      const existing = state.employees.find((x) => x.nik === nik);
      if (existing) {
        showToast('NIK ' + nik + ' sudah terdaftar atas nama ' + existing.name + '. Gunakan NIK lain atau tombol Reset Pwd.', 'warning');
        return;
      }
      const item = { id: nik, nik, name, position, department, birthDate };
      state.employees.push(item);
      const existingAcc = findUserByNik(nik);
      const userAcc = buildEmployeeUser(item, pwdInfo.plain, pwdInfo.source);
      // Role yang dipilih Admin di modal langsung diterapkan pada akun baru.
      userAcc.role = chosenRole;
      if (existingAcc) state.users[state.users.indexOf(existingAcc)] = userAcc;
      else state.users.push(userAcc);

      await persistAll();
      closeEmployeeModal();
      populateEmployeeSelects();
      applyEmployeeToInputForm(nik);
      saveFormDraftSilently();
      renderAll();
      showToast('User ' + name + ' (' + nik + ') berhasil dibuat beserta akun login (' + (userAcc.role === 'admin' ? 'Admin' : 'User') + ').');
      openCredentialModal({ name, position, username: nik, password: pwdInfo.plain, source: pwdInfo.source, role: userAcc.role });
    });

    // Credential Modal Events
    document.getElementById('credentialModalClose').addEventListener('click', closeCredentialModal);
    document.getElementById('credentialModalOk').addEventListener('click', closeCredentialModal);
    document.getElementById('credentialModal').addEventListener('click', (e) => {
      if (e.target.id === 'credentialModal') closeCredentialModal();
    });
    document.getElementById('btnCopyCredential').addEventListener('click', async () => {
      if (!lastCredential) return;
      const text = [
        'Akun AbsenLokal (' + (lastCredential.role === 'admin' ? 'Admin' : 'User') + ')',
        'Nama: ' + lastCredential.name,
        'Username / NIK: ' + lastCredential.username,
        'Password: ' + lastCredential.password,
        'Role: ' + (lastCredential.role === 'admin' ? 'Admin' : 'User'),
        'Sumber: ' + getPasswordSourceLabel(lastCredential.source),
      ].join('\n');
      try {
        await navigator.clipboard.writeText(text);
        showToast('Kredensial user berhasil disalin.');
      } catch {
        showToast('Gagal menyalin otomatis. Catat manual dari jendela ini.', 'warning');
      }
    });

    // Reset Password Modal Events
    document.getElementById('resetPwdModalClose').addEventListener('click', closeResetPwdModal);
    document.getElementById('resetPwdModalCancel').addEventListener('click', closeResetPwdModal);
    document.getElementById('resetPwdModal').addEventListener('click', (e) => {
      if (e.target.id === 'resetPwdModal') closeResetPwdModal();
    });
    document.getElementById('resetPwdBirthDate').addEventListener('change', refreshResetPasswordPreview);
    document.getElementById('resetPwdMode').addEventListener('change', refreshResetPasswordPreview);
    document.getElementById('resetPwdManual').addEventListener('input', refreshResetPasswordPreview);
    document.getElementById('resetPwdForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!requireAdmin('reset password user')) return;
      const nik = document.getElementById('resetPwdNik').value.trim().toUpperCase();
      const emp = state.employees.find((x) => String(x.nik || '').toUpperCase() === nik);
      if (!emp) return;
      const birthDate = document.getElementById('resetPwdBirthDate').value || '';
      const mode = document.getElementById('resetPwdMode').value || 'auto';
      const manualPwd = document.getElementById('resetPwdManual').value;
      const pwdInfo = resolvePasswordDraft(birthDate, mode, manualPwd);
      if (!pwdInfo.plain) {
        showToast(mode === 'manual' ? 'Ketik password manual minimal ' + MIN_USER_PASSWORD_LENGTH + ' karakter.' : 'Isi Tanggal Lahir atau pilih mode Input Manual.', 'warning');
        return;
      }
      emp.birthDate = birthDate;
      const existingAcc = findUserByNik(nik);
      const userAcc = buildEmployeeUser(emp, pwdInfo.plain, pwdInfo.source);
      if (existingAcc) {
        userAcc.role = existingAcc.role === 'admin' ? 'admin' : 'user';
        state.users[state.users.indexOf(existingAcc)] = userAcc;
      } else {
        state.users.push(userAcc);
      }
      await persistAll();
      closeResetPwdModal();
      renderAll();
      showToast('Password untuk ' + emp.name + ' (' + nik + ') berhasil diperbarui.');
      openCredentialModal({ name: emp.name, position: emp.position, username: nik, password: pwdInfo.plain, source: pwdInfo.source, role: userAcc.role });
    });

    ['inputName', 'inputPosition', 'inputDepartment', 'inputDate', 'inputStatus', 'inputCheckIn', 'inputCheckOut', 'inputWorkMode', 'inputLocation'].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener('input', renderInputPreviewAndRecent);
      el.addEventListener('change', renderInputPreviewAndRecent);
    });
    document.getElementById('inputLocation').addEventListener('input', () => {
      if (state.geoNoteLocked) return;
      const parsed = extractCoordFromLocation(document.getElementById('inputLocation').value);
      if (!parsed || !state.lastGeoCheck || Math.abs(state.lastGeoCheck.lat - parsed.lat) >= 1e-4 || Math.abs(state.lastGeoCheck.lng - parsed.lng) >= 1e-4) {
        state.lastGeoCheck = null;
        setGeoCheckNote(null);
      }
    });

    document.getElementById('btnDetectGeo').addEventListener('click', () => {
      if (!navigator.geolocation) return showToast('Browser tidak mendukung deteksi GPS.', 'warning');
      const btn = document.getElementById('btnDetectGeo');
      btn.textContent = '...';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const analysis = analyzeGeoPosition(pos);
          state.lastGeoCheck = analysis;
          state.geoNoteLocked = true;
          document.getElementById('inputLocation').value = pos.coords.latitude.toFixed(5) + ', ' + pos.coords.longitude.toFixed(5);
          btn.textContent = 'GPS';
          state.geoNoteLocked = false;
          setGeoCheckNote(analysis);
          renderInputPreviewAndRecent();
          if (analysis.suspect) {
            showToast('GPS terindikasi mencurigakan: ' + analysis.flags[0], 'error');
          } else {
            showToast('Koordinat GPS valid dan berhasil diambil.');
          }
        },
        () => {
          btn.textContent = 'GPS';
          setGeoCheckNote(null);
          showToast('Akses lokasi ditolak. Isi lokasi secara manual.', 'warning');
        },
        { timeout: 6000, enableHighAccuracy: true, maximumAge: 0 }
      );
    });

    document.getElementById('attendanceForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('editRecordId').value;
      if (editId) {
        const oldRec = state.attendance.find((r) => r.id === editId);
        if (!canMutateRecord(oldRec)) {
          showToast('Akses ditolak: Anda hanya dapat mengubah aktivitas milik sendiri.', 'error');
          return;
        }
      }
      const me = isUser() ? getCurrentEmployeeProfile() : null;
      const statusVal = document.getElementById('inputStatus').value;
      const isAbsentSubmit = ['Izin', 'Sakit', 'Cuti', 'Alpha'].includes(statusVal);
      const locationText = document.getElementById('inputLocation').value.trim() || '-';
      const parsedCoord = extractCoordFromLocation(locationText);
      const geoGuard = normalizeGeoSettings();
      const targetNikForGeo = isUser() ? me.nik : document.getElementById('inputNik').value.trim().toUpperCase();
      const prevRec = state.attendance.find((r) => r.nik === targetNikForGeo && r.id !== editId);
      const savedGeoMatches = Boolean(editId && state.lastGeoCheck && state.lastGeoCheck.source === 'saved' && locationText === state.lastGeoCheck.preservedLocation);
      // Gunakan hasil pemeriksaan GPS asli (tombol GPS) hanya bila koordinat tidak berubah.
      const gpsCheckMatches = Boolean(state.lastGeoCheck && state.lastGeoCheck.source !== 'saved' && parsedCoord &&
        Math.abs(state.lastGeoCheck.lat - parsedCoord.lat) < 1e-4 && Math.abs(state.lastGeoCheck.lng - parsedCoord.lng) < 1e-4);
      let geoAnalysis = null;
      if (savedGeoMatches) {
        geoAnalysis = state.lastGeoCheck;
      } else if (parsedCoord) {
        if (gpsCheckMatches) {
          geoAnalysis = analyzeGeoPosition({ coords: { latitude: state.lastGeoCheck.lat, longitude: state.lastGeoCheck.lng, accuracy: state.lastGeoCheck.accuracy == null ? NaN : state.lastGeoCheck.accuracy }, timestamp: state.lastGeoCheck.timestamp || Date.now() }, { prevRec, source: 'gps' });
        } else {
          geoAnalysis = analyzeGeoPosition({ coords: { latitude: parsedCoord.lat, longitude: parsedCoord.lng, accuracy: NaN }, timestamp: Date.now() }, { prevRec, source: 'manual' });
        }
      }
      if (geoGuard.geoGuardEnabled && !editId && !isAbsentSubmit) {
        if (!parsedCoord) {
          showToast('Anti Fake GPS aktif: ambil lokasi dengan tombol GPS sebelum menyimpan absensi.', 'error');
          return;
        }
        if (!gpsCheckMatches) {
          showToast('Anti Fake GPS aktif: koordinat harus diambil langsung lewat tombol GPS.', 'error');
          return;
        }
        if (geoAnalysis && geoAnalysis.suspect) {
          showToast('Absensi ditolak: ' + geoAnalysis.flags[0], 'error');
          return;
        }
      }
      const rec = {
        id: editId || generateId('ATT'),
        nik: isUser() ? me.nik : document.getElementById('inputNik').value.trim().toUpperCase(),
        name: isUser() ? me.name : document.getElementById('inputName').value.trim(),
        position: isUser() ? me.position : document.getElementById('inputPosition').value.trim(),
        department: isUser() ? me.department : document.getElementById('inputDepartment').value.trim(),
        date: document.getElementById('inputDate').value,
        status: statusVal,
        checkIn: document.getElementById('inputCheckIn').value,
        checkOut: document.getElementById('inputCheckOut').value,
        workMode: document.getElementById('inputWorkMode').value,
        location: locationText,
        notes: document.getElementById('inputNotes').value.trim(),
        geoLat: geoAnalysis && geoAnalysis.lat != null ? geoAnalysis.lat : null,
        geoLng: geoAnalysis && geoAnalysis.lng != null ? geoAnalysis.lng : null,
        geoAccuracy: geoAnalysis && geoAnalysis.accuracy != null ? geoAnalysis.accuracy : null,
        geoDistanceKm: geoAnalysis && geoAnalysis.distanceKm != null ? Math.round(geoAnalysis.distanceKm * 100) / 100 : null,
        geoFlags: geoAnalysis && geoAnalysis.flags ? geoAnalysis.flags : [],
        geoFakeSuspect: Boolean(geoAnalysis && geoAnalysis.suspect),
        updatedAt: new Date().toISOString(),
      };
      // Validasi wajib-isi sebelum menyentuh data tersimpan (data lama tidak berubah bila gagal).
      if (!rec.nik || !rec.name || !rec.position || !rec.department) {
        showToast('Lengkapi NIK, nama, posisi, dan divisi sebelum menyimpan.', 'warning');
        return;
      }
      if (!rec.date) {
        showToast('Tanggal absensi wajib diisi.', 'warning');
        return;
      }
      if (editId) {
        // Edit hanya mengubah data yang sudah ada; jangan pernah membuat record yatim baru.
        const idx = state.attendance.findIndex((r) => r.id === editId);
        if (idx < 0) {
          showToast('Data yang akan diedit tidak ditemukan. Muat ulang halaman lalu coba lagi.', 'error');
          return;
        }
        rec.id = editId;
        state.attendance[idx] = rec;
      } else {
        state.attendance.unshift(rec);
      }
      let newCred = null;
      let empChanged = false;
      if (isAdmin() && document.getElementById('inputSaveEmployee').checked) {
        const existingEmp = state.employees.find((x) => String(x.nik || '').toUpperCase() === rec.nik);
        if (!existingEmp) {
          const newEmp = { id: rec.nik, nik: rec.nik, name: rec.name, position: rec.position, department: rec.department, birthDate: '' };
          state.employees.push(newEmp);
          const pwd = newEmp.nik;
          if (!findUserByNik(newEmp.nik)) state.users.push(buildEmployeeUser(newEmp, pwd, 'manual'));
          newCred = { name: newEmp.name, position: newEmp.position, username: newEmp.nik, password: pwd, source: 'manual' };
          empChanged = true;
        } else if (existingEmp.id === rec.nik &&
                   (existingEmp.name !== rec.name || existingEmp.position !== rec.position || existingEmp.department !== rec.department)) {
          existingEmp.name = rec.name;
          existingEmp.position = rec.position;
          existingEmp.department = rec.department;
          empChanged = true;
        }
      }
      state.selectedDate = rec.date;
      if (empChanged) {
        await persistAll();
      } else {
        await persistAttendanceRecord(rec);
      }
      clearFormDraftSilently();
      showToast(editId ? ('Data absensi ' + rec.name + ' berhasil diperbarui.') : ('Data absensi ' + rec.name + ' tersimpan ke Database Local.'));
      resetAttendanceForm();
      switchTab('posisi');
      if (newCred) openCredentialModal(newCred);
    });

    document.getElementById('btnResetForm').addEventListener('click', () => resetAttendanceForm({ hard: true }));

    document.body.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const { action, id } = btn.dataset;
      if (action === 'edit') return startEditRecord(id);
      if (action === 'checkout') {
        const idx = state.attendance.findIndex((r) => r.id === id);
        if (idx >= 0) {
          if (!canMutateRecord(state.attendance[idx])) {
            showToast('Akses ditolak: Anda hanya dapat mengubah aktivitas milik sendiri.', 'error');
            return;
          }
          state.attendance[idx].checkOut = getCurrentTimeHHMM();
          state.attendance[idx].updatedAt = new Date().toISOString();
          await persistAttendanceRecord(state.attendance[idx]);
          renderAll();
          showToast('Clock Out tercatat: ' + state.attendance[idx].name + ' (' + state.attendance[idx].checkOut + ').');
        }
      } else if (action === 'delete') {
        const rec = state.attendance.find((r) => r.id === id);
        if (!rec) return;
        if (!canMutateRecord(rec)) {
          showToast('Akses ditolak: Anda hanya dapat menghapus aktivitas milik sendiri.', 'error');
          return;
        }
        openConfirm('Hapus Data Absensi', 'Hapus data absensi ' + rec.name + ' tanggal ' + formatDateID(rec.date) + ' dari Database Local?', async () => {
          try {
            state.attendance = state.attendance.filter((r) => r.id !== id);
            await deleteAttendanceRecord(id);
            renderAll();
            showToast('Data absensi berhasil dihapus.');
          } catch {
            showToast('Gagal menghapus data. Coba lagi.', 'error');
          }
        });
      } else if (action === 'reset-pwd') {
        openResetPwdModal(id);
      } else if (action === 'set-role') {
        if (!requireAdmin('assign role Admin/User')) return;
        const targetNik = String(id || '').trim().toUpperCase();
        const targetRole = btn.dataset.role === 'admin' ? 'admin' : 'user';
        const acc = findUserByNik(targetNik);
        const emp = state.employees.find((x) => String(x.nik || '').toUpperCase() === targetNik);
        if (!acc) {
          showToast('Akun login untuk NIK ' + targetNik + ' tidak ditemukan.', 'warning');
          return;
        }
        if (isBuiltInAdminAccount(acc)) {
          showToast('Akun Administrator bawaan tidak dapat diubah rolenya.', 'warning');
          return;
        }
        const selfNow = Boolean(state.currentUser && state.currentUser.userId === acc.id);
        if (targetRole === 'user' && selfNow) {
          showToast('Anda tidak dapat menurunkan akun yang sedang login menjadi User.', 'warning');
          return;
        }
        if (acc.role === targetRole) {
          showToast(acc.name + ' (' + targetNik + ') sudah ber-role ' + (targetRole === 'admin' ? 'Admin' : 'User') + '.');
          return;
        }
        const labelName = acc.name || (emp && emp.name) || targetNik;
        const confirmMsg = targetRole === 'admin'
          ? 'Jadikan ' + labelName + ' (' + targetNik + ') sebagai Admin? Akun ini akan mendapat akses penuh (semua tab, laporan, Database Local, dan dapat assign role akun lain).'
          : 'Kembalikan ' + labelName + ' (' + targetNik + ') menjadi User Attendance? Akses penuh Admin akan dicabut dan ia hanya melihat data absensi miliknya sendiri.';
        const confirmTitle = targetRole === 'admin' ? 'Assign Role Admin' : 'Cabut Role Admin';
        openConfirm(confirmTitle, confirmMsg, async () => {
          acc.role = targetRole;
          acc.updatedAt = new Date().toISOString();
          // Samakan sesi tersimpan agar akun target langsung memakai role baru saat aktif kembali.
          const savedSess = loadSession();
          if (savedSess && savedSess.userId === acc.id) saveSession({ ...savedSess, role: targetRole });
          await persistAll();
          renderAll();
          showToast(labelName + ' (' + targetNik + ') sekarang ber-role ' + (targetRole === 'admin' ? 'Admin' : 'User') + '.');
        });
      } else if (action === 'delete-emp') {
        if (!requireAdmin('hapus karyawan/user')) return;
        const emp = state.employees.find((x) => x.id === id);
        if (!emp) return;
        const empAcc = findUserByNik(emp.nik);
        if (empAcc && state.currentUser && empAcc.id === state.currentUser.userId) {
          showToast('Anda tidak dapat menghapus akun yang sedang login.', 'warning');
          return;
        }
        const empAccAdmin = Boolean(empAcc && empAcc.role === 'admin');
        const delTitle = empAccAdmin ? 'Hapus Admin & Karyawan' : 'Hapus User & Karyawan';
        const delMsg = (empAccAdmin ? 'Hapus karyawan & akun ADMIN ' : 'Hapus ') + emp.name + ' (' + emp.nik + ') beserta akun login-nya dari lokal? Riwayat absensi lama tetap tersimpan.' + (empAccAdmin ? ' Akun Administrator bawaan (admin) tetap tersedia.' : '');
        openConfirm(delTitle, delMsg, async () => {
          state.employees = state.employees.filter((x) => x.id !== id);
          state.users = state.users.filter((u) => !(u && !isBuiltInAdminAccount(u) && String(u.nik || '').toUpperCase() === String(emp.nik || '').toUpperCase()));
          await persistAll();
          renderAll();
          showToast('User/karyawan berhasil dihapus.');
        });
      }
    });

    ['filterSearch', 'filterDate', 'filterStatus', 'filterWorkMode', 'filterDepartment', 'sortReport'].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener('input', renderReportTab);
      el.addEventListener('change', renderReportTab);
    });
    document.getElementById('btnClearFilters').addEventListener('click', () => {
      ['filterSearch', 'filterDate', 'filterStatus', 'filterWorkMode', 'filterDepartment'].forEach((id) => (document.getElementById(id).value = ''));
      document.getElementById('sortReport').value = 'date_desc';
      renderReportTab();
    });

    document.getElementById('btnExportCsv').addEventListener('click', exportCSV);
    document.getElementById('btnDbExportCsv').addEventListener('click', exportCSV);
    document.getElementById('btnExportJsonTop').addEventListener('click', exportJSON);
    document.getElementById('btnDbExportJson').addEventListener('click', exportJSON);
    document.getElementById('btnPrintReport').addEventListener('click', () => {
      if (!requireAdmin('cetak laporan')) return;
      window.print();
    });
    bindExcelExportControls();

    // Admin master employee & user creation form
    refreshEmpFormPasswordPreview();
    document.getElementById('empBirthDate').addEventListener('change', refreshEmpFormPasswordPreview);
    document.getElementById('empPwdMode').addEventListener('change', refreshEmpFormPasswordPreview);
    document.getElementById('empPwdManual').addEventListener('input', refreshEmpFormPasswordPreview);

    document.getElementById('employeeForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!requireAdmin('kelola karyawan/user')) return;
      const nik = document.getElementById('empNik').value.trim().toUpperCase();
      const birthDate = document.getElementById('empBirthDate').value || '';
      const mode = document.getElementById('empPwdMode').value || 'auto';
      const manualPwd = document.getElementById('empPwdManual').value;
      const chosenRole = document.getElementById('empRole') && document.getElementById('empRole').value === 'admin' ? 'admin' : 'user';
      const pwdInfo = resolvePasswordDraft(birthDate, mode, manualPwd);
      if (!pwdInfo.plain) {
        showToast(mode === 'manual' ? 'Ketik password manual minimal ' + MIN_USER_PASSWORD_LENGTH + ' karakter.' : 'Isi Tanggal Lahir atau pilih mode Input Manual.', 'warning');
        return;
      }
      const item = {
        id: nik,
        nik,
        name: document.getElementById('empName').value.trim(),
        position: document.getElementById('empPosition').value.trim(),
        department: document.getElementById('empDepartment').value.trim(),
        birthDate,
      };
      const idx = state.employees.findIndex((x) => x.nik === nik);
      if (idx >= 0) { state.employees[idx] = item; showToast('Data karyawan ' + nik + ' & password diperbarui.'); }
      else { state.employees.push(item); showToast((chosenRole === 'admin' ? 'Admin ' : 'User ') + item.name + ' (' + nik + ') ditambahkan.'); }
      const existingAcc = findUserByNik(nik);
      const userAcc = buildEmployeeUser(item, pwdInfo.plain, pwdInfo.source);
      userAcc.role = chosenRole;
      if (existingAcc) state.users[state.users.indexOf(existingAcc)] = userAcc;
      else state.users.push(userAcc);
      e.target.reset();
      const roleSel = document.getElementById('empRole');
      if (roleSel) roleSel.value = 'user';
      refreshEmpFormPasswordPreview();
      await persistAll();
      renderAll();
      openCredentialModal({ name: item.name, position: item.position, username: nik, password: pwdInfo.plain, source: pwdInfo.source, role: userAcc.role });
    });

    document.getElementById('adminPasswordForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!requireAdmin('ubah password Admin')) return;
      const curPwd = document.getElementById('adminCurrentPwd').value;
      const newPwd = document.getElementById('adminNewPwd').value;
      const adminAcc = findBuiltInAdminAccount() || state.users.find((u) => u.role === 'admin');
      if (!adminAcc || !verifyPassword(curPwd, adminAcc)) {
        showToast('Password Admin saat ini tidak cocok.', 'error');
        return;
      }
      if (String(newPwd).length < 6) {
        showToast('Password baru minimal 6 karakter.', 'warning');
        return;
      }
      const newSalt = randomHex(16);
      adminAcc.passwordSalt = newSalt;
      adminAcc.passwordHash = hashPassword(newPwd, newSalt);
      adminAcc.passwordSource = 'manual';
      adminAcc.updatedAt = new Date().toISOString();
      e.target.reset();
      await persistAll();
      renderDatabaseTab();
      showToast('Password akun Admin berhasil diperbarui.');
    });

    document.getElementById('lateThresholdInput').addEventListener('change', async (e) => {
      if (!requireAdmin('ubah pengaturan')) return;
      if (!e.target.value) return;
      state.settings.lateThreshold = e.target.value;
      await persistAll();
      renderPosisiTab();
      showToast('Batas tepat waktu diubah ke ' + e.target.value + '.');
    });

    document.getElementById('geoGuardEnabled').addEventListener('change', async (e) => {
      if (!requireAdmin('ubah pengaturan anti fake GPS')) return;
      state.settings.geoGuardEnabled = e.target.checked;
      normalizeGeoSettings();
      await persistAll();
      renderGeoGuardSettings();
      showToast(e.target.checked ? 'Batas jarak GPS (Anti Fake GPS) diaktifkan.' : 'Batas jarak GPS dinonaktifkan.');
    });
    ['geoOfficeLat', 'geoOfficeLng', 'geoMaxDistanceKm'].forEach((id) => {
      document.getElementById(id).addEventListener('change', async (e) => {
        if (!requireAdmin('ubah pengaturan anti fake GPS')) return;
        normalizeGeoSettings();
        const lat = Number(document.getElementById('geoOfficeLat').value);
        const lng = Number(document.getElementById('geoOfficeLng').value);
        let km = Number(document.getElementById('geoMaxDistanceKm').value);
        if (Number.isFinite(lat) && lat >= -90 && lat <= 90) state.settings.geoOfficeLat = lat;
        if (Number.isFinite(lng) && lng >= -180 && lng <= 180) state.settings.geoOfficeLng = lng;
        if (!Number.isFinite(km)) km = GEO_MIN_RADIUS_KM;
        km = Math.min(GEO_MAX_RADIUS_KM, Math.max(GEO_MIN_RADIUS_KM, km));
        state.settings.geoMaxDistanceKm = Math.round(km * 10) / 10;
        await persistAll();
        renderGeoGuardSettings();
        showToast('Pengaturan anti fake GPS diperbarui (radius ' + state.settings.geoMaxDistanceKm + ' km).');
      });
    });
    document.getElementById('btnGeoUseMyLocation').addEventListener('click', () => {
      if (!requireAdmin('ubah pengaturan anti fake GPS')) return;
      if (!navigator.geolocation) return showToast('Browser tidak mendukung deteksi GPS.', 'warning');
      showToast('Mengambil lokasi saat ini...');
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const analysis = analyzeGeoPosition(pos);
          if (analysis.suspect) { showToast('Lokasi saat ini terindikasi tidak valid: ' + analysis.flags[0], 'error'); return; }
          state.settings.geoOfficeLat = Number(pos.coords.latitude.toFixed(6));
          state.settings.geoOfficeLng = Number(pos.coords.longitude.toFixed(6));
          normalizeGeoSettings();
          await persistAll();
          renderGeoGuardSettings();
          showToast('Koordinat kantor diisi dari lokasi saat ini.');
        },
        () => showToast('Gagal mengambil lokasi. Isi koordinat kantor secara manual.', 'warning'),
        { timeout: 6000, enableHighAccuracy: true, maximumAge: 0 }
      );
    });
    document.getElementById('btnGeoReset').addEventListener('click', async () => {
      if (!requireAdmin('ubah pengaturan anti fake GPS')) return;
      state.settings.geoOfficeLat = -6.2088;
      state.settings.geoOfficeLng = 106.8456;
      state.settings.geoMaxDistanceKm = GEO_MIN_RADIUS_KM;
      normalizeGeoSettings();
      await persistAll();
      renderGeoGuardSettings();
      showToast('Koordinat & radius kantor direset ke default.');
    });

    document.getElementById('importJsonInput').addEventListener('change', (e) => {
      if (!requireAdmin('impor backup JSON')) { e.target.value = ''; return; }
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const parsed = JSON.parse(String(evt.target.result));
          // Gabungkan (bukan menimpa) agar data tersimpan yang tidak ada di file backup tetap aman.
          let incomingAtt = null;
          if (Array.isArray(parsed)) incomingAtt = parsed;
          else if (Array.isArray(parsed.attendance)) incomingAtt = parsed.attendance;
          else throw new Error('Invalid format');
          const merged = state.attendance.slice();
          const seen = new Set(merged.map((r) => r.id));
          incomingAtt.forEach((r) => {
            if (!r || typeof r !== 'object') return;
            if (!r.id) r.id = generateId('ATT');
            if (!seen.has(r.id)) {
              merged.push(r);
              seen.add(r.id);
            }
          });
          state.attendance = merged;
          if (parsed && Array.isArray(parsed.employees)) {
            parsed.employees.forEach((e) => {
              if (e && e.id != null && !state.employees.some((x) => x.id === e.id)) state.employees.push(e);
            });
          }
          if (parsed && Array.isArray(parsed.users)) {
            parsed.users.forEach((u) => {
              if (!u || !u.id || u.role === 'admin') return;
              if (!state.users.some((x) => x.id === u.id)) state.users.push(u);
            });
          }
          // Jangan biarkan seluruh akun berkemampuan assign role hilang — akun Administrator bawaan selalu tersedia.
          if (!state.users.some((x) => x && x.role === 'admin')) {
            state.users.unshift(buildAdminUser('admin123', 'default'));
          }
          if (parsed && parsed.settings && parsed.settings.lateThreshold) {
            state.settings = { ...state.settings, ...parsed.settings };
            normalizeGeoSettings();
          }
          ensureUsersConsistency();
          await persistAll();
          renderAll();
          showToast('Backup JSON berhasil diimpor. Total ' + state.attendance.length + ' data tersimpan (data lama digabung, tidak ditimpa).');
        } catch {
          showToast('Format file JSON tidak valid.', 'error');
        } finally {
          e.target.value = '';
        }
      };
      reader.readAsText(file);
    });

    const seedBtn = document.getElementById('btnDbSeedDemo');
    if (seedBtn) {
      // Tidak ada data dummy: tombol ini menjadi reset data terpakai (kembali ke database bersih).
      seedBtn.addEventListener('click', () => {
        if (!requireAdmin('reset data terpakai')) return;
        openConfirm('Reset Data Terpakai', 'Kosongkan seluruh data absensi, daftar karyawan & akun user lokal (kembali ke database bersih tanpa dummy)? Akun Admin tetap aman.', async () => {
          const existingAdmin = findBuiltInAdminAccount();
          clearFormDraftSilently();
          state.attendance = [];
          state.employees = [];
          state.users = [existingAdmin || buildAdminUser('admin123', 'default')];
          state.selectedDate = getTodayISO();
          await persistAll();
          renderAll();
          showToast('Data terpakai berhasil direset. Database kembali bersih.', 'warning');
        });
      });
    }

    document.getElementById('btnDbClearAll').addEventListener('click', () => {
      if (!requireAdmin('kosongkan database')) return;
      openConfirm('Kosongkan Database Local', 'Hapus seluruh data absensi, karyawan & akun User lokal di browser ini? Akun Admin tetap aman.', async () => {
        const existingAdmin = findBuiltInAdminAccount();
        clearFormDraftSilently();
        state.attendance = [];
        state.employees = [];
        state.users = [existingAdmin || buildAdminUser('admin123', 'default')];
        await persistAll();
        renderAll();
        showToast('Database Local dikosongkan. Akun Admin tetap aktif.', 'warning');
      });
    });

    document.getElementById('jsonViewMode').addEventListener('change', renderDatabaseTab);
    document.getElementById('btnCopyJson').addEventListener('click', async () => {
      if (!requireAdmin('salin JSON')) return;
      try {
        await navigator.clipboard.writeText(document.getElementById('rawJsonViewer').textContent);
        showToast('JSON berhasil disalin.');
      } catch {
        showToast('Gagal menyalin otomatis. Salin manual dengan Ctrl+C.', 'warning');
      }
    });

    document.getElementById('confirmCancelBtn').addEventListener('click', closeConfirm);
    document.getElementById('confirmOkBtn').addEventListener('click', async () => {
      const fn = pendingConfirm;
      closeConfirm();
      if (typeof fn === 'function') await fn();
    });
    document.getElementById('confirmModal').addEventListener('click', (e) => {
      if (e.target.id === 'confirmModal') closeConfirm();
    });
  }

  // ===== app/main.js =====
  function startClock() {
    const tick = () => {
      document.getElementById('liveClock').textContent = formatClockNow();
      document.getElementById('liveDate').textContent = new Date().toLocaleDateString('id-ID', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      });
    };
    tick();
    setInterval(tick, 1000);
  }

  function boot() {
    state.bootPromise = bootAsync();
    return state.bootPromise;
  }

  async function bootAsync() {
    const savedTheme = lsGet(LS_KEYS.theme);
    if (savedTheme === 'dark' || savedTheme === 'light') applyTheme(savedTheme);
    startClock();
    // Pasang event (termasuk form login) lebih dulu agar tombol Masuk selalu bekerja,
    // walaupun inisialisasi database lambat/gagal.
    try {
      bindEvents();
    } catch (err) {
      console.error('Gagal memasang event UI:', err);
    }
    try {
      await initDatabase();
    } catch (err) {
      console.error('Inisialisasi Database Local gagal, lanjut dengan penyimpanan tersedia:', err);
    }
    state.bootReady = true;
    try {
      state.currentUser = loadSession();
      document.getElementById('inputDate').value = getTodayISO();
      document.getElementById('inputCheckIn').value = getCurrentTimeHHMM();
      applyRoleUI();
      if (state.currentUser) {
        resetAttendanceForm();
        renderAll();
      }
    } catch (err) {
      console.error('Gagal memulihkan sesi:', err);
      state.currentUser = null;
      applyRoleUI();
    }
  }

  boot();
})();
