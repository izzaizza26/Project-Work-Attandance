/* ============================================================================
 * AbsenLokal — src/app/forms.js
 * Form absensi: isi otomatis, reset, mode edit.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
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
