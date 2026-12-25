export default async function run(page) {
  const out = {};
  await page.fill('#loginUsername', 'admin');
  await page.fill('#loginPassword', 'admin123');
  await page.click('#btnLoginSubmit');
  await page.waitForTimeout(700);

  // Pasang mock geolocation (dipanggil dinamis saat tombol GPS diklik)
  await page.evaluate(() => {
    window.__mockGeo = null;
    window.__mockGeoErr = null;
    navigator.geolocation.getCurrentPosition = (ok, err) => {
      if (window.__mockGeoErr) return err({ code: 1 });
      if (window.__mockGeo) ok(window.__mockGeo);
    };
  });

  // 1) Pengaturan anti fake GPS di Database Local
  await page.click('#tab-database');
  await page.waitForTimeout(400);
  out.settingsVisible = await page.$eval('#geoGuardEnabled', (el) => Boolean(el));
  await page.check('#geoGuardEnabled');
  await page.fill('#geoOfficeLat', '-6.2088');
  await page.dispatchEvent('#geoOfficeLat', 'change');
  await page.fill('#geoOfficeLng', '106.8456');
  await page.dispatchEvent('#geoOfficeLng', 'change');
  await page.fill('#geoMaxDistanceKm', '5');
  await page.dispatchEvent('#geoMaxDistanceKm', 'change');
  await page.waitForTimeout(300);
  out.radiusClamped = await page.$eval('#geoMaxDistanceKm', (el) => el.value); // harus 3

  // 2) Input tab
  await page.click('#tab-input');
  await page.waitForTimeout(400);

  // 2a) GPS palsu: akurasi 0, di luar Indonesia
  await page.evaluate(() => {
    window.__mockGeo = { coords: { latitude: 1.3521, longitude: 103.8198, accuracy: 0 }, timestamp: Date.now() };
  });
  await page.click('#btnDetectGeo');
  await page.waitForTimeout(400);
  out.fakeLocationValue = await page.$eval('#inputLocation', (el) => el.value);
  out.fakeNote = await page.$eval('#geoCheckNote', (el) => el.textContent);

  // Isi data karyawan lalu submit — harus ditolak
  await page.fill('#inputNik', 'EMP-001');
  await page.fill('#inputName', 'Nadia Pratama');
  await page.fill('#inputPosition', 'Project Manager');
  await page.fill('#inputDepartment', 'Produk & Desain');
  await page.click('#btnSubmitForm');
  await page.waitForTimeout(500);
  out.rejectedToast = await page.evaluate(() => {
    const t = document.querySelectorAll('#toastContainer .toast-item');
    return t.length ? t[t.length - 1].textContent : '';
  });
  out.stillOnInputTab = await page.$eval('#panel-input', (el) => !el.classList.contains('hidden'));

  // 2b) GPS valid di dalam radius (dekat kantor)
  await page.evaluate(() => {
    window.__mockGeo = { coords: { latitude: -6.2100, longitude: 106.8470, accuracy: 25 }, timestamp: Date.now() };
  });
  await page.click('#btnDetectGeo');
  await page.waitForTimeout(400);
  out.validNote = await page.$eval('#geoCheckNote', (el) => el.textContent);

  // 2c) Ketik koordinat manual (ubah lokasi) → harus ditolak karena bukan tombol GPS
  await page.fill('#inputLocation', '-6.2088, 106.8456');
  await page.waitForTimeout(200);
  await page.click('#btnSubmitForm');
  await page.waitForTimeout(500);
  out.manualRejectedToast = await page.evaluate(() => {
    const t = document.querySelectorAll('#toastContainer .toast-item');
    return t.length ? t[t.length - 1].textContent : '';
  });

  // 2d) Ambil GPS lagi lalu submit → harus tersimpan
  await page.evaluate(() => {
    window.__mockGeo = { coords: { latitude: -6.2100, longitude: 106.8470, accuracy: 25 }, timestamp: Date.now() };
  });
  await page.click('#btnDetectGeo');
  await page.waitForTimeout(400);
  await page.click('#btnSubmitForm');
  await page.waitForTimeout(1200);
  out.savedToast = await page.evaluate(() => {
    const t = document.querySelectorAll('#toastContainer .toast-item');
    return t.length ? t[t.length - 1].textContent : '';
  });

  // 3) Cek badge GPS Valid di laporan
  await page.click('#tab-laporan');
  await page.waitForTimeout(500);
  out.reportHasValidBadge = await page.evaluate(() => document.getElementById('reportTableBody').textContent.includes('GPS Valid'));
  await page.screenshot({ path: 'qa-geo-report.png' });

  // 4) GPS di luar radius (3 km) → harus ditolak
  await page.click('#tab-input');
  await page.waitForTimeout(300);
  await page.fill('#inputNik', 'EMP-002');
  await page.fill('#inputName', 'Rizky Hidayat');
  await page.fill('#inputPosition', 'Software Engineer');
  await page.fill('#inputDepartment', 'Teknologi');
  await page.evaluate(() => {
    window.__mockGeo = { coords: { latitude: -6.3000, longitude: 106.8456, accuracy: 20 }, timestamp: Date.now() };
  });
  await page.click('#btnDetectGeo');
  await page.waitForTimeout(400);
  out.outsideRadiusNote = await page.$eval('#geoCheckNote', (el) => el.textContent);
  await page.click('#btnSubmitForm');
  await page.waitForTimeout(500);
  out.outsideRadiusToast = await page.evaluate(() => {
    const t = document.querySelectorAll('#toastContainer .toast-item');
    return t.length ? t[t.length - 1].textContent : '';
  });

  return out;
}
