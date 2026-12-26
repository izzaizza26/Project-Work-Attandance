/* ============================================================================
 * AbsenLokal — src/domain/geo.js
 * Aturan domain lokasi & Anti Fake GPS: radius kantor, validasi koordinat, analisis posisi.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
  function normalizeGeoSettings() {
    const s = state.settings;
    s.geoGuardEnabled = Boolean(s.geoGuardEnabled);
    const lat = Number(s.geoOfficeLat);
    const lng = Number(s.geoOfficeLng);
    s.geoOfficeLat = Number.isFinite(lat) ? lat : -6.2088;
    s.geoOfficeLng = Number.isFinite(lng) ? lng : 106.8456;
    let km = Number(s.geoMaxDistanceKm);
    if (!Number.isFinite(km)) km = GEO_MIN_RADIUS_KM;
    km = Math.min(GEO_MAX_RADIUS_KM, Math.max(GEO_MIN_RADIUS_KM, km));
    s.geoMaxDistanceKm = Math.round(km * 10) / 10;
    return s;
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function isWithinIndonesia(lat, lng) {
    // Perkiraan batas wilayah Indonesia (termasuk area laut/pulau utama)
    return lat >= -11.5 && lat <= 6.5 && lng >= 94 && lng <= 142;
  }

  function extractCoordFromLocation(text) {
    const m = /(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/.exec(String(text || ''));
    if (!m) return null;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat, lng };
  }

  function analyzeGeoPosition(pos, extra) {
    const opts = extra || {};
    const settings = normalizeGeoSettings();
    const source = opts.source || 'gps';
    const flags = [];
    const c = (pos && pos.coords) || {};
    const lat = Number(c.latitude);
    const lng = Number(c.longitude);
    const accuracy = Number(c.accuracy);
    const fixTime = Number(pos && pos.timestamp);
    const now = Date.now();
    let distanceKm = null;

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      flags.push('Koordinat GPS tidak valid.');
    } else {
      if (Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6) flags.push('Lokasi 0,0 (Null Island) terdeteksi — indikasi GPS palsu.');
      if (!isWithinIndonesia(lat, lng)) flags.push('Koordinat berada di luar wilayah Indonesia.');
      if (source === 'gps') {
        if (Number.isFinite(accuracy)) {
          if (accuracy <= GEO_MIN_ACCURACY_M) flags.push('Akurasi GPS terlalu sempurna (' + accuracy + ' m) — indikasi lokasi palsu.');
          else if (accuracy > GEO_MAX_ACCURACY_M) flags.push('Akurasi GPS terlalu rendah (' + Math.round(accuracy) + ' m).');
        } else {
          flags.push('Akurasi GPS tidak tersedia.');
        }
        if (Number.isFinite(fixTime)) {
          const age = now - fixTime;
          if (age > GEO_MAX_FIX_AGE_MS) flags.push('Data GPS terindikasi lama (' + Math.round(age / 1000) + ' dtk) — kemungkinan lokasi dibekukan.');
        } else {
          flags.push('Waktu perolehan GPS tidak tersedia.');
        }
      }

      if (Number.isFinite(settings.geoOfficeLat) && Number.isFinite(settings.geoOfficeLng)) {
        distanceKm = haversineKm(lat, lng, settings.geoOfficeLat, settings.geoOfficeLng);
        if (settings.geoGuardEnabled && distanceKm > settings.geoMaxDistanceKm) {
          flags.push('Lokasi di luar radius kantor (' + distanceKm.toFixed(2) + ' km, batas ' + settings.geoMaxDistanceKm + ' km).');
        }
      }

      if (source === 'gps' && opts.prevRec && opts.prevRec.geoLat != null && opts.prevRec.geoLng != null && opts.prevRec.updatedAt) {
        const prevTime = Date.parse(opts.prevRec.updatedAt);
        if (Number.isFinite(prevTime) && now > prevTime) {
          const jumpKm = haversineKm(lat, lng, Number(opts.prevRec.geoLat), Number(opts.prevRec.geoLng));
          const minutes = (now - prevTime) / 60000;
          if (minutes < 5 && jumpKm > 30) flags.push('Lompatan lokasi tidak wajar (' + jumpKm.toFixed(1) + ' km dalam ' + Math.max(1, Math.round(minutes)) + ' menit).');
        }
      }
    }

    return {
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      accuracy: Number.isFinite(accuracy) ? accuracy : null,
      timestamp: Number.isFinite(fixTime) ? fixTime : null,
      source,
      distanceKm,
      flags,
      suspect: flags.length > 0,
    };
  }

  function getGeoStatusLabel(rec) {
    if (!rec) return '';
    if (rec.geoFakeSuspect) return 'GPS Terindikasi Fake';
    if (rec.geoLat != null && rec.geoLng != null) return 'GPS Valid';
    return '';
  }

  function getGeoStatusBadgeHtml(rec) {
    if (!rec) return '';
    if (rec.geoFakeSuspect) return '<span class="status-badge badge-alpha"><span class="dot"></span>GPS Mencurigakan</span>';
    if (rec.geoLat != null && rec.geoLng != null) return '<span class="status-badge badge-hadir"><span class="dot"></span>GPS Valid</span>';
    return '';
  }

  // ---------- Posisi GPS untuk Absen Cepat (Clock In) ----------
