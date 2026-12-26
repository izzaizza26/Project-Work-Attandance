export default async function run(page) {
  const out = {};
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => errors.push('console ' + m.type() + ': ' + m.text()));

  // seed IDB data lama
  await page.evaluate(async () => {
    localStorage.clear(); sessionStorage.clear();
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
      tx.objectStore('users').put({ id: 'ADMIN', username: 'admin', role: 'admin', nik: '', name: 'Administrator', birthDate: '', passwordSalt: 'x', passwordHash: 'y', passwordSource: 'default' });
      tx.objectStore('users').put({ id: 'EMP-001', username: 'EMP-001', role: 'user', nik: 'EMP-001', name: 'Nadia Pratama', birthDate: '1994-05-12', passwordSalt: 'x', passwordHash: 'y', passwordSource: 'birthdate' });
      tx.objectStore('attendance').put({ id: 'ATT-101', nik: 'EMP-001', name: 'Nadia Pratama', position: 'Project Manager', department: 'Produk & Desain', date: '2026-12-26', checkIn: '08:02', checkOut: '', status: 'Hadir', workMode: 'WFO - Kantor Pusat', location: 'Kantor', notes: '', updatedAt: new Date().toISOString() });
      tx.oncomplete = () => resolve();
    });
    idb.close();
  });

  // reload lalu ukur timeline localStorage mirror tiap 300ms
  await page.reload({ waitUntil: 'load' });
  const timeline = [];
  for (let i = 0; i < 24; i++) {
    await page.waitForTimeout(300);
    timeline.push(await page.evaluate(() => ({
      t: Math.round(performance.now()),
      init: localStorage.getItem('absenlokal_initialized_v1'),
      users: localStorage.getItem('absenlokal_users_v1') ? JSON.parse(localStorage.getItem('absenlokal_users_v1')).length : null,
      emps: localStorage.getItem('absenlokal_employees_v1') ? JSON.parse(localStorage.getItem('absenlokal_employees_v1')).length : null,
      atts: localStorage.getItem('absenlokal_attendance_v1') ? JSON.parse(localStorage.getItem('absenlokal_attendance_v1')).length : null,
      toasts: [...document.querySelectorAll('#toastContainer .toast-item')].map((t) => t.textContent),
    })));
    if (timeline[timeline.length - 1].init) break;
  }
  out.timeline = timeline;
  // cek IDB via page (bisa terbaca?)
  out.idbRead = await page.evaluate(async () => {
    const idb = await new Promise((resolve, reject) => {
      const req = indexedDB.open('AbsenLokalDB', 2);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('blocked'));
      setTimeout(() => reject(new Error('timeout')), 2000);
    }).catch((e) => e.message);
    if (typeof idb === 'string') return { err: idb };
    const read = (s) => new Promise((res) => { const req = idb.transaction(s, 'readonly').objectStore(s).getAll(); req.onsuccess = () => res(req.result.length); req.onerror = () => res(-1); });
    const u = await read('users'); const e = await read('employees'); const a = await read('attendance');
    idb.close();
    return { users: u, employees: e, attendance: a };
  });
  out.errors = errors;
  return out;
}
