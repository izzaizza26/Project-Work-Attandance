export default async function run(page) {
  const out = {};
  // 1) Fresh page: measure step-by-step IDB operations in the page itself
  out.fresh = await page.evaluate(async () => {
    const R = {};
    let t = performance.now();
    const lap = (k) => { const n = performance.now(); R[k] = Math.round((n - t) * 10) / 10; t = n; };
    sessionStorage.clear(); localStorage.clear();
    // delete db first
    await new Promise((res) => { const r = indexedDB.deleteDatabase('AbsenLokalDB'); r.onsuccess = r.onerror = r.onblocked = () => res(); });
    lap('delete');
    const idb = await new Promise((res, rej) => { const r = indexedDB.open('AbsenLokalDB', 2); r.onupgradeneeded = (e) => { const d = e.target.result; const s = d.createObjectStore('attendance', { keyPath: 'id' }); s.createIndex('date', 'date', { unique: false }); d.createObjectStore('employees', { keyPath: 'id' }); d.createObjectStore('users', { keyPath: 'id' }); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    lap('open+upgrade');
    await new Promise((res) => { const tx = idb.transaction(['employees', 'users'], 'readwrite'); tx.objectStore('employees').put({ id: 'EMP-001' }); tx.objectStore('users').put({ id: 'ADMIN' }); tx.oncomplete = res; });
    lap('write seed');
    idb.close();
    lap('close');
    // reopen as the app would
    const idb2 = await new Promise((res, rej) => { const r = indexedDB.open('AbsenLokalDB', 2); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked')); });
    lap('reopen');
    const read = await new Promise((res) => { const req = idb2.transaction('users', 'readonly').objectStore('users').getAll(); req.onsuccess = () => res(req.result); req.onerror = () => res(null); });
    lap('read users n=' + (read ? read.length : 'err'));
    const tr = await new Promise((res) => { const tx = idb2.transaction('attendance', 'readwrite'); tx.objectStore('attendance').clear(); tx.objectStore('attendance').put({ id: 'A', date: '2026-01-01' }); tx.oncomplete = () => res('ok'); tx.onerror = () => res('err ' + (tx.error && tx.error.message)); tx.onabort = () => res('abort ' + (tx.error && tx.error.message)); });
    lap('write attendance:' + tr);
    idb2.close();
    return R;
  });

  // 2) Reload and time how long until boot finishes / localStorage gets initialized flag
  const t0 = Date.now();
  await page.reload({ waitUntil: 'load' });
  out.loadMs = Date.now() - t0;
  let bootMs = null;
  for (let i = 0; i < 40; i++) {
    const v = await page.evaluate(() => localStorage.getItem('absenlokal_initialized_v1'));
    if (v) { bootMs = Date.now() - t0; break; }
    await page.waitForTimeout(250);
  }
  out.bootMsAfterLoad = bootMs;
  return out;
}
