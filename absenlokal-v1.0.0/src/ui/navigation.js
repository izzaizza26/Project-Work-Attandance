/* ============================================================================
 * AbsenLokal — src/ui/navigation.js
 * Navigasi tab & tampilan ikatan peran (Admin/User).
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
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
