export default async function run(page) {
  const out = {};
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  const freshLogin = async (u, p) => {
    await page.fill('#loginUsername', u);
    await page.fill('#loginPassword', p);
    await page.click('#btnLoginSubmit');
    await page.waitForTimeout(700);
  };

  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(800);
  await freshLogin('admin', 'admin123');
  out.loginRole = await page.evaluate(() => document.body.dataset.role);
  out.quickBarInitial = await page.evaluate(() => document.getElementById('quickGeoStatus').textContent.trim());

  // 1) Tambah user
  await page.click('#tab-database');
  await page.waitForTimeout(400);
  await page.fill('#empNik', 'EMP-010');
  await page.fill('#empName', 'Budi Santoso');
  await page.fill('#empPosition', 'Software Engineer');
  await page.fill('#empDepartment', 'Teknologi');
  await page.selectOption('#empPwdMode', 'manual');
  await page.fill('#empPwdManual', 'rahasia10');
  await page.click('#employeeForm button[type="submit"]');
  await page.waitForTimeout(700);
  await page.click('#credentialModalOk');
  await page.waitForTimeout(300);
  await page.click('#btnLogout');
  await page.waitForTimeout(400);

  // 2) Login sebagai user EMP-010, Anti Fake GPS NONAKTIF, GPS valid
  await freshLogin('EMP-010', 'rahasia10');
  out.userRole = await page.evaluate(() => document.body.dataset.role);
  await page.evaluate(() => {
    window.__geoMode = 'ok';
    navigator.geolocation.getCurrentPosition = (ok, err) => {
      if (window.__geoMode === 'ok') return ok({ coords: { latitude: -6.2088, longitude: 106.8456, accuracy: 15 }, timestamp: Date.now() });
      return err({ code: 1 });
    };
  });
  await page.click('#btnQuickClockIn');
  await page.waitForTimeout(900);
  out.afterClockInBar = await page.evaluate(() => document.getElementById('quickGeoStatus').textContent.trim());
  out.afterClockInToast = await page.evaluate(() => [...document.querySelectorAll('#toastContainer .toast-item')].map((t) => t.textContent).join(' | '));
  out.storedRec = await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem('absenlokal_attendance_v1') || '[]');
    const r = list[0] || null;
    return r ? { nik: r.nik, checkIn: r.checkIn, geoLat: r.geoLat, geoLng: r.geoLng, location: r.location, geoAccuracy: r.geoAccuracy, geoFakeSuspect: r.geoFakeSuspect, geoFlags: r.geoFlags } : null;
  });
  out.todayRowHasCoords = await page.evaluate(() => {
    const row = document.querySelector('#todayTableBody tr');
    return row ? row.textContent.includes('-6.20880') || row.textContent.includes('GPS Valid') : false;
  });

  // 3) Refresh halaman (masih login) -> bar harus menampilkan posisi terakhir
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(1500);
  out.afterReloadBar = await page.evaluate(() => document.getElementById('quickGeoStatus') ? document.getElementById('quickGeoStatus').textContent.trim() : null);

  // 4) User lain + izin lokasi ditolak (Clock Out dulu lalu Clock In dengan geolocation error)
  const setGeo = async (mode) => page.evaluate((m) => { window.__geoMode = m; }, mode);
  await page.click('#btnQuickClockOut');
  await page.waitForTimeout(600);
  out.afterClockOut = await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('absenlokal_attendance_v1') || '[]')[0]; return r ? r.checkOut : null; });

  // 5) Mode anti fake GPS aktif + GPS palsu -> Clock In ditolak (regresi)
  await page.click('#btnLogout');
  await page.waitForTimeout(400);
  await freshLogin('admin', 'admin123');
  await page.click('#tab-database');
  await page.waitForTimeout(400);
  await page.check('#geoGuardEnabled');
  await page.waitForTimeout(300);
  await page.click('#btnLogout');
  await page.waitForTimeout(400);
  await freshLogin('EMP-010', 'rahasia10');
  // hapus record hari ini dulu? tidak perlu: pakai user baru EMP-011
  await page.click('#btnLogout');
  await page.waitForTimeout(400);
  await freshLogin('admin', 'admin123');
  await page.click('#tab-database');
  await page.waitForTimeout(400);
  await page.fill('#empNik', 'EMP-011');
  await page.fill('#empName', 'Sari Dewi');
  await page.fill('#empPosition', 'QA');
  await page.fill('#empDepartment', 'Teknologi');
  await page.selectOption('#empPwdMode', 'manual');
  await page.fill('#empPwdManual', 'rahasia11');
  await page.click('#employeeForm button[type="submit"]');
  await page.waitForTimeout(700);
  await page.click('#credentialModalOk');
  await page.waitForTimeout(300);
  await page.click('#btnLogout');
  await page.waitForTimeout(400);
  await freshLogin('EMP-011', 'rahasia11');
  await setGeo('fake');
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { latitude: -7.2575, longitude: 112.7521, accuracy: 12 }, timestamp: Date.now() - 10_000_000 });
  });
  await page.click('#btnQuickClockIn');
  await page.waitForTimeout(800);
  out.geoGuardRejectBar = await page.evaluate(() => document.getElementById('quickGeoStatus').textContent.trim());
  out.geoGuardRejectToast = await page.evaluate(() => [...document.querySelectorAll('#toastContainer .toast-item')].map((t) => t.textContent).join(' | '));
  out.recordsCountAfterReject = await page.evaluate(() => JSON.parse(localStorage.getItem('absenlokal_attendance_v1') || '[]').filter((r) => r.nik === 'EMP-011').length);

  out.errors = errors;
  return out;
}
