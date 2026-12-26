export default async function run(page) {
  const out = {};
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  // Simulasikan data lama dari versi sebelumnya (ada dummy EMP-001..EMP-008 + absensi)
  await page.evaluate(() => {
    const employees = [
      { id: 'EMP-001', nik: 'EMP-001', name: 'Nadia Pratama', position: 'Project Manager', department: 'Produk & Desain', birthDate: '1994-05-12' },
      { id: 'EMP-002', nik: 'EMP-002', name: 'Rizky Hidayat', position: 'Software Engineer', department: 'Teknologi', birthDate: '1993-11-23' },
    ];
    const users = [
      { id: 'ADMIN', username: 'admin', role: 'admin', nik: '', name: 'Administrator', birthDate: '', passwordSalt: 'x', passwordHash: 'y', passwordSource: 'default' },
      { id: 'EMP-001', username: 'EMP-001', role: 'admin', nik: 'EMP-001', name: 'Nadia Pratama', birthDate: '1994-05-12', passwordSalt: 'x', passwordHash: 'y', passwordSource: 'birthdate' },
    ];
    const attendance = [
      { id: 'ATT-101', nik: 'EMP-001', name: 'Nadia Pratama', position: 'Project Manager', department: 'Produk & Desain', date: '2026-12-26', checkIn: '08:02', checkOut: '', status: 'Hadir', workMode: 'WFO - Kantor Pusat', location: 'Kantor', notes: '', geoLat: -6.2088, geoLng: 106.8456, geoAccuracy: 18, geoDistanceKm: 0, geoFlags: [], geoFakeSuspect: false, updatedAt: new Date().toISOString() },
    ];
    localStorage.setItem('absenlokal_initialized_v1', 'true');
    localStorage.setItem('absenlokal_employees_v1', JSON.stringify(employees));
    localStorage.setItem('absenlokal_users_v1', JSON.stringify(users));
    localStorage.setItem('absenlokal_attendance_v1', JSON.stringify(attendance));
    localStorage.setItem('absenlokal_settings_v1', JSON.stringify({ lateThreshold: '08:30', geoGuardEnabled: false, geoOfficeLat: -6.2088, geoOfficeLng: 106.8456, geoMaxDistanceKm: 1 }));
  });
  await page.reload();
  await page.waitForSelector('#loginUsername', { state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);

  out.afterReloadRole = await page.evaluate(() => document.body.dataset.role || null);
  // Login admin
  await page.fill('#loginUsername', 'admin');
  await page.fill('#loginPassword', 'admin123');
  await page.click('#btnLoginSubmit');
  await page.waitForTimeout(1000);
  out.afterLogin = await page.evaluate(() => ({
    role: document.body.dataset.role,
    appHidden: document.getElementById('appShell').classList.contains('hidden'),
    loginErr: document.getElementById('loginError').textContent,
    loginErrHidden: document.getElementById('loginError').classList.contains('hidden'),
  }));
  out.errors = errors;
  return out;
}
