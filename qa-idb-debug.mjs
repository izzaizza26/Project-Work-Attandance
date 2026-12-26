export default async function run(page) {
  const out = {};
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push('console ' + m.type() + ': ' + m.text()); });

  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    const idb = await new Promise((resolve) => {
      const req = indexedDB.open('AbsenLokalDB', 2);
      req.onupgradeneeded = (evt) => {
        const d = evt.target.result;
        if (!d.objectStoreNames.contains('attendance')) { const s = d.createObjectStore('attendance', { keyPath: 'id' }); s.createIndex('date', 'date', { unique: false }); }
        if (!d.objectStoreNames.contains('employees')) d.createObjectStore('employees', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('users')) d.createObjectStore('users', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
    });
    const employees = [
      { id: 'EMP-001', nik: 'EMP-001', name: 'Nadia Pratama', position: 'Project Manager', department: 'Produk & Desain', birthDate: '1994-05-12' },
      { id: 'EMP-002', nik: 'EMP-002', name: 'Rizky Hidayat', position: 'Software Engineer', department: 'Teknologi', birthDate: '1993-11-23' },
    ];
    const users = [
      { id: 'ADMIN', username: 'admin', role: 'admin', nik: '', name: 'Administrator', birthDate: '', passwordSalt: 'x', passwordHash: 'y', passwordSource: 'default' },
      { id: 'EMP-001', username: 'EMP-001', role: 'user', nik: 'EMP-001', name: 'Nadia Pratama', birthDate: '1994-05-12', passwordSalt: 'x', passwordHash: 'y', passwordSource: 'birthdate' },
    ];
    await new Promise((resolve, reject) => {
      const tx = idb.transaction(['employees', 'users'], 'readwrite');
      const es = tx.objectStore('employees'); employees.forEach((e) => es.put(e));
      const us = tx.objectStore('users'); users.forEach((u) => us.put(u));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    idb.close();
  });

  // monitor DOM state over 8 seconds after reload
  await page.reload();
  const states = [];
  for (let i = 0; i < 16; i++) {
    await page.waitForTimeout(500);
    states.push(await page.evaluate(() => ({
      t: Math.round(performance.now()),
      bodyRole: document.body.dataset.role || null,
      overlayHidden: document.getElementById('loginOverlay') ? document.getElementById('loginOverlay').classList.contains('hidden') : null,
      appHidden: document.getElementById('appShell') ? document.getElementById('appShell').classList.contains('hidden') : null,
      hasForm: Boolean(document.getElementById('loginForm')),
    })).catch((e) => ({ evalErr: String(e) })));
  }
  out.bootStates = states;
  out.storageAfterBoot = await page.evaluate(() => ({
    lsUsers: localStorage.getItem('absenlokal_users_v1') ? JSON.parse(localStorage.getItem('absenlokal_users_v1')).length : null,
    lsEmps: localStorage.getItem('absenlokal_employees_v1') ? JSON.parse(localStorage.getItem('absenlokal_employees_v1')).length : null,
    init: localStorage.getItem('absenlokal_initialized_v1'),
  }));
  out.errors = errors;
  return out;
}
