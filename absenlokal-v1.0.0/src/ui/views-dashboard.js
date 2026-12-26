/* ============================================================================
 * AbsenLokal — src/ui/views-dashboard.js
 * Tampilan tab Posisi Attendance: KPI, distribusi, papan posisi, tabel hari terpilih, riwayat user.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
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
