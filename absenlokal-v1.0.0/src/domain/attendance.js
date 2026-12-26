/* ============================================================================
 * AbsenLokal — src/domain/attendance.js
 * Aturan domain absensi: status otomatis, pencarian record, konsistensi akun-karyawan.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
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
