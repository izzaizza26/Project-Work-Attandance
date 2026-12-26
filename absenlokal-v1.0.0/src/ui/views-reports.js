/* ============================================================================
 * AbsenLokal — src/ui/views-reports.js
 * Tampilan tab Data & Laporan serta Database Local.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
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
