/* ============================================================================
 * AbsenLokal — src/ui/views-map.js
 * Tampilan POV peta lokasi absen terakhir per user (Admin).
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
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
