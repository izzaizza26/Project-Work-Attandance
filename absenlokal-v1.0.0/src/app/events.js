/* ============================================================================
 * AbsenLokal — src/app/events.js
 * Binding event UI: login/logout, Clock In/Out, manajemen user, role, ekspor, impor, pengaturan.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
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
