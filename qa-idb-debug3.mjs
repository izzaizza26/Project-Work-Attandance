export default async function run(page) {
  const out = {};
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => errors.push('console ' + m.type() + ': ' + m.text()));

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
    await new Promise((resolve) => {
      const tx = idb.transaction(['employees', 'users'], 'readwrite');
      tx.objectStore('employees').put({ id: 'EMP-001', nik: 'EMP-001', name: 'Nadia Pratama', position: 'Project Manager', department: 'Produk & Desain', birthDate: '1994-05-12' });
      tx.objectStore('users').put({ id: 'ADMIN', username: 'admin', role: 'admin', nik: '', name: 'Administrator', birthDate: '', passwordSalt: 'x', passwordHash: 'y', passwordSource: 'default' });
      tx.oncomplete = () => resolve();
    });
    idb.close();
  });

  // Sebelum reload: cek apakah IDB open di halaman ini bekerja cepat
  out.idbOpenTiming = await page.evaluate(async () => {
    const t0 = performance.now();
    const idb = await new Promise((resolve, reject) => {
      const req = indexedDB.open('AbsenLokalDB', 2);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('blocked'));
      setTimeout(() => reject(new Error('timeout')), 2000);
    }).catch((e) => e.message);
    const t1 = performance.now();
    if (typeof idb === 'string') return { err: idb, ms: t1 - t0 };
    const users = await new Promise((resolve) => {
      const req = idb.transaction('users', 'readonly').objectStore('users').getAll();
      req.onsuccess = () => resolve(req.result);
    });
    idb.close();
    return { ms: t1 - t0, users: users.length };
  });

  await page.reload();
  await page.waitForTimeout(5000);
  out.afterBoot = await page.evaluate(() => ({
    toasts: [...document.querySelectorAll('#toastContainer .toast-item')].map((t) => t.textContent),
    bodyRole: document.body.dataset.role || null,
    lsInit: localStorage.getItem('absenlokal_initialized_v1'),
    lsUsers: localStorage.getItem('absenlokal_users_v1'),
  }));
  out.errors = errors;
  return out;
}
