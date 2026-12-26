export default async function run(page) {
  const out = {};
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  // Seed IDB data lama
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

  // Inject instrumentation SEBELUM app.js jalan: bungkus IDB methods & console
  await page.addInitScript(() => {
    window.__trace = [];
    const t = (msg) => window.__trace.push(Math.round(performance.now()) + ' ' + msg);
    const origOpen = indexedDB.open.bind(indexedDB);
    indexedDB.open = function (...args) {
      t('idb.open ' + JSON.stringify(args));
      const req = origOpen(...args);
      req.onupgradeneeded = ((orig) => function (e) { t('idb.upgradeneeded'); return orig && orig.call(this, e); })(req.onupgradeneeded);
      req.onsuccess = ((orig) => function (e) { t('idb.open.onsuccess'); return orig && orig.call(this, e); })(req.onsuccess);
      req.onerror = ((orig) => function (e) { t('idb.open.onerror'); return orig && orig.call(this, e); })(req.onerror);
      req.onblocked = ((orig) => function (e) { t('idb.open.onblocked'); return orig && orig.call(this, e); })(req.onblocked);
      return req;
    };
    const wrapProto = (name, label) => {
      const proto = IDBObjectStore.prototype;
      const orig = proto[name];
      proto[name] = function (...a) {
        t('store.' + label);
        const r = orig.apply(this, a);
        if (r && typeof r === 'object' && 'onsuccess' in r) {
          r.addEventListener('success', () => t('store.' + label + ' ok'));
          r.addEventListener('error', () => t('store.' + label + ' err'));
        }
        return r;
      };
    };
    wrapProto('getAll', 'getAll');
    wrapProto('put', 'put');
    wrapProto('clear', 'clear');
    wrapProto('delete', 'delete');
    const origTx = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...a) {
      t('db.transaction ' + JSON.stringify(a[0]));
      const tx = origTx.apply(this, a);
      tx.addEventListener('complete', () => t('tx ' + JSON.stringify(a[0]) + ' complete'));
      tx.addEventListener('error', () => t('tx ' + JSON.stringify(a[0]) + ' error'));
      tx.addEventListener('abort', () => t('tx ' + JSON.stringify(a[0]) + ' abort'));
      return tx;
    };
    const origTimeout = window.setTimeout;
    window.setTimeout = function (fn, ms, ...rest) {
      if (ms === 1500) t('setTimeout 1500 registered');
      return origTimeout.call(window, fn, ms, ...rest);
    };
  });

  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(4000);
  out.trace = await page.evaluate(() => window.__trace);
  out.lsState = await page.evaluate(() => ({
    init: localStorage.getItem('absenlokal_initialized_v1'),
    users: localStorage.getItem('absenlokal_users_v1') ? JSON.parse(localStorage.getItem('absenlokal_users_v1')).length : null,
    emps: localStorage.getItem('absenlokal_employees_v1') ? JSON.parse(localStorage.getItem('absenlokal_employees_v1')).length : null,
    atts: localStorage.getItem('absenlokal_attendance_v1') ? JSON.parse(localStorage.getItem('absenlokal_attendance_v1')).length : null,
  }));
  out.errors = errors;
  return out;
}
