export default async function run(page) {
  const out = {};
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  // Seed IndexedDB "data lama" (seperti versi sebelumnya), tanpa localStorage mirror
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    const idb = await new Promise((resolve, reject) => {
      const req = indexedDB.open('AbsenLokalDB', 2);
      req.onupgradeneeded = (evt) => {
        const d = evt.target.result;
        if (!d.objectStoreNames.contains('attendance')) { const s = d.createObjectStore('attendance', { keyPath: 'id' }); s.createIndex('date', 'date', { unique: false }); }
        if (!d.objectStoreNames.contains('employees')) d.createObjectStore('employees', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('users')) d.createObjectStore('users', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve) => {
      const tx = idb.transaction(['employees', 'users', 'attendance'], 'readwrite');
      tx.objectStore('employees').put({ id: 'EMP-001', nik: 'EMP-001', name: 'Nadia Pratama', position: 'Project Manager', department: 'Produk & Desain', birthDate: '1994-05-12' });
      tx.objectStore('users').put({ id: 'ADMIN', username: 'admin', role: 'admin', nik: '', name: 'Administrator', birthDate: '', passwordSalt: 'x', passwordHash: '77cfa2df1ca96218d3b4aae9b80aae55b9b289a91dd04961178620cf518f5a8a', passwordSource: 'default' });
      tx.objectStore('users').put({ id: 'EMP-001', username: 'EMP-001', role: 'user', nik: 'EMP-001', name: 'Nadia Pratama', birthDate: '1994-05-12', passwordSalt: 'x', passwordHash: 'y', passwordSource: 'birthdate' });
      tx.objectStore('attendance').put({ id: 'ATT-101', nik: 'EMP-001', name: 'Nadia Pratama', position: 'Project Manager', department: 'Produk & Desain', date: '2026-12-26', checkIn: '08:02', checkOut: '', status: 'Hadir', workMode: 'WFO - Kantor Pusat', location: 'Kantor', notes: '', updatedAt: new Date().toISOString() });
      tx.oncomplete = () => resolve();
    });
    idb.close();
  });

  await page.reload({ waitUntil: 'load' });
  // tunggu boot selesai (localStorage mirror terisi)
  let booted = false;
  for (let i = 0; i < 24; i++) {
    const v = await page.evaluate(() => Boolean(localStorage.getItem('absenlokal_users_v1')));
    if (v) { booted = true; break; }
    await page.waitForTimeout(250);
  }
  out.booted = booted;
  out.storageAfterBoot = await page.evaluate(() => ({
    users: JSON.parse(localStorage.getItem('absenlokal_users_v1') || '[]').map((u) => u.id + ':' + u.role),
    emps: JSON.parse(localStorage.getItem('absenlokal_employees_v1') || '[]').length,
    atts: JSON.parse(localStorage.getItem('absenlokal_attendance_v1') || '[]').length,
    init: localStorage.getItem('absenlokal_initialized_v1'),
  }));

  await page.fill('#loginUsername', 'admin');
  await page.fill('#loginPassword', 'admin123');
  await page.click('#btnLoginSubmit');
  await page.waitForTimeout(1200);
  out.afterLogin = await page.evaluate(() => ({
    role: document.body.dataset.role || null,
    appHidden: document.getElementById('appShell').classList.contains('hidden'),
    overlayHidden: document.getElementById('loginOverlay').classList.contains('hidden'),
    loginError: document.getElementById('loginError').textContent,
    activeTab: document.querySelector('.tab-btn.active') ? document.querySelector('.tab-btn.active').id : null,
  }));
  out.errors = errors;
  return out;
}
