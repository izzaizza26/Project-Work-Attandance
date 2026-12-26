export default async function run(page) {
  const out = {};

  // ---- 1) Login admin pada database bersih ----
  await page.fill('#loginUsername', 'admin');
  await page.fill('#loginPassword', 'admin123');
  await page.click('#btnLoginSubmit');
  await page.waitForTimeout(800);
  out.role = await page.evaluate(() => document.body.dataset.role);

  const counts = async () => page.evaluate(() => ({
    attendance: JSON.parse(localStorage.getItem('absenlokal_attendance_v1') || '[]').length,
    employees: JSON.parse(localStorage.getItem('absenlokal_employees_v1') || '[]').length,
    users: JSON.parse(localStorage.getItem('absenlokal_users_v1') || '[]').map((u) => u.id + ':' + u.role),
  }));
  out.initialCounts = await counts();

  // Peta lokasi awal: kosong, tanpa dummy
  await page.click('#tab-laporan');
  await page.waitForTimeout(500);
  out.mapCountEmpty = await page.evaluate(() => document.getElementById('mapUserCount').textContent);
  out.mapListEmpty = await page.evaluate(() => document.getElementById('mapUserList').textContent.trim());
  out.mapEmptyNote = await page.evaluate(() => document.getElementById('mapEmptyNote').textContent.trim());
  out.mapEmptyNoteVisible = await page.evaluate(() => !document.getElementById('mapEmptyNote').classList.contains('hidden'));

  // Dashboard tabel kosong
  await page.click('#tab-posisi');
  await page.waitForTimeout(400);
  out.todayRowsEmpty = await page.evaluate(() => document.getElementById('todayTableBody').textContent.trim());

  // ---- 2) Tambah user baru (User biasa) via Manajemen User ----
  await page.click('#tab-database');
  await page.waitForTimeout(400);
  await page.fill('#empNik', 'EMP-010');
  await page.fill('#empName', 'Budi Santoso');
  await page.fill('#empPosition', 'Software Engineer');
  await page.fill('#empDepartment', 'Teknologi');
  await page.selectOption('#empPwdMode', 'manual');
  await page.fill('#empPwdManual', 'rahasia10');
  await page.selectOption('#empRole', 'user');
  await page.click('#employeeForm button[type="submit"]');
  await page.waitForTimeout(900);
  out.afterAddUser = await counts();
  const credRole1 = await page.evaluate(() => document.getElementById('credRole') ? document.getElementById('credRole').textContent : null);
  out.credRoleAfterAddUser = credRole1;
  await page.click('#credentialModalOk');
  await page.waitForTimeout(300);

  // ---- 3) Peta lokasi: user baru langsung masuk daftar pengecekan lokasi ----
  await page.click('#tab-laporan');
  await page.waitForTimeout(500);
  out.mapCountAfterAdd = await page.evaluate(() => document.getElementById('mapUserCount').textContent);
  out.mapListAfterAdd = await page.evaluate(() => document.getElementById('mapUserList').textContent.trim());
  out.mapFilterOptions = await page.evaluate(() => [...document.querySelectorAll('#mapPetaFilterNik option')].map((o) => o.textContent));
  out.mapEmptyNoteAfterAdd = await page.evaluate(() => document.getElementById('mapEmptyNote').textContent.trim());
  out.mapHasPendingItem = await page.evaluate(() => Boolean(document.querySelector('#mapUserList .map-user-item.is-pending')));

  // ---- 4) Tambah user Admin lewat modal Tambah User ----
  await page.click('#tab-input');
  await page.waitForTimeout(400);
  await page.click('#btnOpenEmployeeModal');
  await page.waitForTimeout(400);
  await page.fill('#empModalNik', 'EMP-011');
  await page.fill('#empModalName', 'Sari Admin');
  await page.fill('#empModalPosition', 'Supervisor');
  await page.fill('#empModalDepartment', 'Operasional');
  await page.selectOption('#empModalPwdMode', 'manual');
  await page.fill('#empModalPwdManual', 'rahasia11');
  await page.selectOption('#empModalRole', 'admin');
  await page.click('#employeeModalForm button[type="submit"]');
  await page.waitForTimeout(900);
  out.credRoleAfterAddAdmin = await page.evaluate(() => document.getElementById('credRole').textContent);
  await page.click('#credentialModalOk');
  await page.waitForTimeout(300);
  out.afterAddAdmin = await counts();

  // ---- 5) Absensi GPS oleh user -> peta menampilkan pin user tersebut ----
  await page.click('#tab-posisi');
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    window.__mockGeo = { coords: { latitude: -6.2088, longitude: 106.8456, accuracy: 15 }, timestamp: Date.now() };
    navigator.geolocation.getCurrentPosition = (ok) => ok(window.__mockGeo);
  });
  await page.selectOption('#quickEmployee', 'EMP-010');
  await page.click('#btnQuickClockIn');
  await page.waitForTimeout(900);
  out.afterClockIn = await counts();

  await page.click('#tab-laporan');
  await page.waitForTimeout(500);
  out.mapListAfterAbsen = await page.evaluate(() => document.getElementById('mapUserList').textContent.trim());
  out.mapPinCount = await page.evaluate(() => document.querySelectorAll('#attendanceMap .map-pin').length);

  // ---- 6) Tombol Reset Data Terpakai ----
  await page.click('#tab-database');
  await page.waitForTimeout(400);
  out.resetBtnText = await page.evaluate(() => document.getElementById('btnDbSeedDemo').textContent.trim());
  await page.click('#btnDbSeedDemo');
  await page.waitForTimeout(300);
  out.resetConfirmTitle = await page.evaluate(() => document.getElementById('confirmTitle').textContent);
  await page.click('#confirmOkBtn');
  await page.waitForTimeout(800);
  out.afterReset = await counts();

  await page.click('#tab-laporan');
  await page.waitForTimeout(500);
  out.mapCountAfterReset = await page.evaluate(() => document.getElementById('mapUserCount').textContent);
  out.mapEmptyNoteAfterReset = await page.evaluate(() => document.getElementById('mapEmptyNote').textContent.trim());

  await page.screenshot({ path: 'qa-clean-map.png' });
  return out;
}
