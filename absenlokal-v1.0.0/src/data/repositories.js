/* ============================================================================
 * AbsenLokal — src/data/repositories.js
 * Repository data: persistensi absensi/karyawan/akun, draft form, inisialisasi database lokal.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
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
