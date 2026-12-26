export default async function run(page) {
  const out = {};
  // Login admin
  await page.fill('#loginUsername', 'admin');
  await page.fill('#loginPassword', 'admin123');
  await page.click('#btnLoginSubmit');
  await page.waitForTimeout(800);

  // Tambah user EMP-010
  await page.click('#tab-database');
  await page.waitForTimeout(400);
  await page.fill('#empNik', 'EMP-010');
  await page.fill('#empName', 'Budi Santoso');
  await page.fill('#empPosition', 'Software Engineer');
  await page.fill('#empDepartment', 'Teknologi');
  await page.selectOption('#empPwdMode', 'manual');
  await page.fill('#empPwdManual', 'rahasia10');
  await page.click('#employeeForm button[type="submit"]');
  await page.waitForTimeout(800);
  await page.click('#credentialModalOk');
  await page.waitForTimeout(300);

  // Login sebagai EMP-010 lalu lakukan absensi dengan GPS (button GPS di form input)
  await page.click('#btnLogout');
  await page.waitForTimeout(500);
  await page.fill('#loginUsername', 'EMP-010');
  await page.fill('#loginPassword', 'rahasia10');
  await page.click('#btnLoginSubmit');
  await page.waitForTimeout(800);
  out.userRole = await page.evaluate(() => document.body.dataset.role);

  await page.click('#tab-input');
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { latitude: -6.2088, longitude: 106.8456, accuracy: 15 }, timestamp: Date.now() });
  });
  await page.click('#btnDetectGeo');
  await page.waitForTimeout(600);
  out.geoNote = await page.evaluate(() => document.getElementById('inputLocation').value);
  await page.click('#btnSubmitForm');
  await page.waitForTimeout(900);

  // Login kembali sebagai admin dan buka peta
  await page.click('#btnLogout');
  await page.waitForTimeout(500);
  await page.fill('#loginUsername', 'admin');
  await page.fill('#loginPassword', 'admin123');
  await page.click('#btnLoginSubmit');
  await page.waitForTimeout(800);
  await page.click('#tab-laporan');
  await page.waitForTimeout(600);

  out.mapList = await page.evaluate(() => document.getElementById('mapUserList').textContent.trim());
  out.mapPinCount = await page.evaluate(() => document.querySelectorAll('#attendanceMap .map-pin').length);
  out.mapEmptyNoteHidden = await page.evaluate(() => document.getElementById('mapEmptyNote').classList.contains('hidden'));
  out.mapEmptyNoteText = await page.evaluate(() => document.getElementById('mapEmptyNote').textContent.trim());

  // klik pin -> tooltip
  if (out.mapPinCount > 0) {
    await page.click('#attendanceMap .map-pin');
    await page.waitForTimeout(300);
    out.tooltip = await page.evaluate(() => {
      const t = document.querySelector('#attendanceMap .map-tooltip');
      return t ? t.textContent.trim().slice(0, 160) : null;
    });
  }
  await page.screenshot({ path: 'qa-map.png' });
  return out;
}
