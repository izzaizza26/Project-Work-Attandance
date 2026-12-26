export default async function run(page) {
  const out = {};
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
      tx.objectStore('users').put({ id: 'EMP-001', username: 'EMP-001', role: 'user', nik: 'EMP-001', name: 'Nadia Pratama', birthDate: '1994-05-12', passwordSalt: 'x', passwordHash: 'y', passwordSource: 'birthdate' });
      tx.oncomplete = () => resolve();
    });
    idb.close();
  });
  await page.reload();
  await page.waitForTimeout(4000);
  out.afterBoot = await page.evaluate(() => ({
    bodyRole: document.body.dataset.role || null,
    overlayHidden: document.getElementById('loginOverlay').classList.contains('hidden'),
    appHidden: document.getElementById('appShell').classList.contains('hidden'),
    lsUsers: localStorage.getItem('absenlokal_users_v1') ? JSON.parse(localStorage.getItem('absenlokal_users_v1')).map((u) => u.id + ':' + u.role) : null,
    lsEmps: localStorage.getItem('absenlokal_employees_v1') ? JSON.parse(localStorage.getItem('absenlokal_employees_v1')).length : null,
    lsInit: localStorage.getItem('absenlokal_initialized_v1'),
    dbBadge: document.getElementById('dbStatusBadge') ? document.getElementById('dbStatusBadge').textContent.trim() : null,
  }));
  // cek isi IndexedDB sekarang
  out.idbNow = await page.evaluate(async () => {
    const idb = await new Promise((resolve) => { const r = indexedDB.open('AbsenLokalDB', 2); r.onsuccess = () => resolve(r.result); });
    const read = (store) => new Promise((resolve) => { const req = idb.transaction(store, 'readonly').objectStore(store).getAll(); req.onsuccess = () => resolve(req.result); });
    const res = { users: await read('users'), employees: await read('employees') };
    idb.close();
    return res;
  });
  return out;
}
