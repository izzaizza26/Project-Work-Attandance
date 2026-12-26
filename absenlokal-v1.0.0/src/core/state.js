/* ============================================================================
 * AbsenLokal — src/core/state.js
 * State aplikasi tunggal (data in-memory) & posisi awal aplikasi.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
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
