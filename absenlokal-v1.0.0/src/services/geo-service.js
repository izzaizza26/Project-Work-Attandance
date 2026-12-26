/* ============================================================================
 * AbsenLokal — src/services/geo-service.js
 * Service lokasi: pengambilan GPS Clock In, status posisi, pengaturan anti-fake-GPS.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
  function setQuickGeoStatus(stateName, badgeText, detailText, badgeClass) {
    const bar = document.getElementById('quickGeoStatus');
    if (!bar) return;
    bar.className = 'quick-geo-bar' + (stateName ? ' is-' + stateName : '');
    bar.innerHTML = '<span class="status-badge ' + (badgeClass || 'badge-neutral') + '"><span class="dot"></span>' + escapeHtml(badgeText) + '</span>' +
      '<span class="muted text-xs">' + escapeHtml(detailText || '') + '</span>';
  }

  function renderQuickGeoFromRecord(rec) {
    if (!rec || rec.geoLat == null || rec.geoLng == null) {
      setQuickGeoStatus('', 'Posisi belum diambil', 'Klik Clock In — posisi GPS Anda otomatis diambil dan tercatat.', 'badge-neutral');
      return;
    }
    const coords = Number(rec.geoLat).toFixed(5) + ', ' + Number(rec.geoLng).toFixed(5);
    const acc = rec.geoAccuracy != null ? ' · akurasi ' + Math.round(rec.geoAccuracy) + ' m' : '';
    const dist = rec.geoDistanceKm != null ? ' · ' + Number(rec.geoDistanceKm).toFixed(2) + ' km dari kantor' : '';
    if (rec.geoFakeSuspect) {
      setQuickGeoStatus('warn', 'Posisi tercatat (perlu verifikasi)', coords + acc + dist + (Array.isArray(rec.geoFlags) && rec.geoFlags[0] ? ' · ' + rec.geoFlags[0] : ''), 'badge-terlambat');
    } else {
      setQuickGeoStatus('ok', 'Posisi tercatat', coords + acc + dist, 'badge-hadir');
    }
  }

  // Ambil posisi GPS saat Clock In. Mengembalikan { geo, error } — tidak pernah melempar.
  function captureQuickGeo(prevRec) {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ geo: null, error: 'Browser tidak mendukung deteksi GPS.' });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ geo: analyzeGeoPosition(pos, { prevRec: prevRec || null }), error: null }),
        (err) => {
          const msg = err && err.code === 1
            ? 'Izin lokasi ditolak — posisi tidak dapat diambil.'
            : (err && err.code === 3 ? 'Waktu ambil posisi habis — coba lagi.' : 'Posisi tidak tersedia saat ini.');
          resolve({ geo: null, error: msg });
        },
        { timeout: 8000, enableHighAccuracy: true, maximumAge: 0 }
      );
    });
  }

  function renderGeoGuardSettings() {
    normalizeGeoSettings();
    const s = state.settings;
    const enabled = document.getElementById('geoGuardEnabled');
    const lat = document.getElementById('geoOfficeLat');
    const lng = document.getElementById('geoOfficeLng');
    const km = document.getElementById('geoMaxDistanceKm');
    if (enabled) enabled.checked = Boolean(s.geoGuardEnabled);
    if (lat) lat.value = s.geoOfficeLat;
    if (lng) lng.value = s.geoOfficeLng;
    if (km) km.value = s.geoMaxDistanceKm;
  }

  function setGeoCheckNote(analysis) {
    const el = document.getElementById('geoCheckNote');
    if (!el) return;
    if (!analysis) {
      el.textContent = 'Status GPS akan diperiksa saat tombol GPS ditekan (anti fake GPS & batas jarak).';
      el.className = 'muted text-xs helper-note';
      return;
    }
    if (analysis.suspect) {
      el.textContent = 'GPS terindikasi palsu/mencurigakan: ' + analysis.flags.join(' ');
      el.className = 'text-xs helper-note strong';
      el.style.color = 'var(--danger)';
    } else {
      const extra = analysis.distanceKm != null ? ' · Jarak ke kantor: ' + analysis.distanceKm.toFixed(2) + ' km' : '';
      el.textContent = 'GPS valid' + (analysis.accuracy != null ? ' · Akurasi ' + Math.round(analysis.accuracy) + ' m' : '') + extra;
      el.className = 'text-xs helper-note strong';
      el.style.color = 'var(--success)';
    }
  }
