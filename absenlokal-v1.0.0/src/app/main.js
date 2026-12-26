/* ============================================================================
 * AbsenLokal — src/app/main.js
 * Entry point: jam berjalan dan boot aplikasi.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
  function startClock() {
    const tick = () => {
      document.getElementById('liveClock').textContent = formatClockNow();
      document.getElementById('liveDate').textContent = new Date().toLocaleDateString('id-ID', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      });
    };
    tick();
    setInterval(tick, 1000);
  }

  function boot() {
    state.bootPromise = bootAsync();
    return state.bootPromise;
  }

  async function bootAsync() {
    const savedTheme = lsGet(LS_KEYS.theme);
    if (savedTheme === 'dark' || savedTheme === 'light') applyTheme(savedTheme);
    startClock();
    // Pasang event (termasuk form login) lebih dulu agar tombol Masuk selalu bekerja,
    // walaupun inisialisasi database lambat/gagal.
    try {
      bindEvents();
    } catch (err) {
      console.error('Gagal memasang event UI:', err);
    }
    try {
      await initDatabase();
    } catch (err) {
      console.error('Inisialisasi Database Local gagal, lanjut dengan penyimpanan tersedia:', err);
    }
    state.bootReady = true;
    try {
      state.currentUser = loadSession();
      document.getElementById('inputDate').value = getTodayISO();
      document.getElementById('inputCheckIn').value = getCurrentTimeHHMM();
      applyRoleUI();
      if (state.currentUser) {
        resetAttendanceForm();
        renderAll();
      }
    } catch (err) {
      console.error('Gagal memulihkan sesi:', err);
      state.currentUser = null;
      applyRoleUI();
    }
  }
