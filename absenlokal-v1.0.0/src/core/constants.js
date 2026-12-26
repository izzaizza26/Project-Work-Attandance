/* ============================================================================
 * AbsenLokal — src/core/constants.js
 * Konfigurasi & konstanta (kunci penyimpanan, status, mode kerja, batas GPS, variabel runtime).
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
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
