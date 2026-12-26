export default async function run(page) {
  const out = {};
  // Seed IDB seperti data lama
  await page.evaluate(async () => {
    localStorage.clear(); sessionStorage.clear();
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

  // Instrumentasi: catat waktu open/transaction di halaman SETELAH reload lewat polling
  await page.reload();
  const timeline = [];
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(500);
    const snap = await page.evaluate(() => ({
      t: Math.round(performance.now()),
      lsInit: localStorage.getItem('absenlokal_initialized_v1'),
      lsUsers: localStorage.getItem('absenlokal_users_v1') ? JSON.parse(localStorage.getItem('absenlokal_users_v1')).map((u) => u.id) : null,
      toasts: [...document.querySelectorAll('#toastContainer .toast-item')].map((t) => t.textContent),
    })).catch((e) => ({ err: String(e) }));
    timeline.push(snap);
    if (snap.lsUsers && snap.lsUsers.length) break;
  }
  out.timeline = timeline;

  // Coba login sekarang
  await page.fill('#loginUsername', 'admin');
  await page.fill('#loginPassword', 'admin123');
  await page.click('#btnLoginSubmit');
  await page.waitForTimeout(1000);
  out.loginNow = await page.evaluate(() => ({
    role: document.body.dataset.role,
    appHidden: document.getElementById('appShell').classList.contains('hidden'),
    loginError: document.getElementById('loginError').textContent,
    loginErrorHidden: document.getElementById('loginError').classList.contains('hidden'),
  }));
  return out;
}
