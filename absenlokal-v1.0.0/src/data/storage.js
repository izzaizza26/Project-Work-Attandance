/* ============================================================================
 * AbsenLokal — src/data/storage.js
 * Adapter penyimpanan browser: localStorage, IndexedDB (dengan timeout).
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
  function lsGet(key) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function lsSet(key, val) {
    try {
      window.localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch {
      return false;
    }
  }

  // Semua operasi IndexedDB diberi batas waktu: transmisi yang tertunda (mis. koneksi
  // lain mengunci database) tidak boleh menggantung boot/login hingga layar berhenti merespons.
  function withIdbTimeout(promise, fallback, ms) {
    return new Promise((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (!done) { done = true; resolve(fallback); }
      }, ms || IDB_TIMEOUT_MS);
      Promise.resolve(promise).then((val) => {
        if (!done) { done = true; clearTimeout(timer); resolve(val); }
      }, () => {
        if (!done) { done = true; clearTimeout(timer); resolve(fallback); }
      });
    });
  }

  function openIndexedDB() {
    const opening = new Promise((resolve) => {
      if (!('indexedDB' in window)) return resolve(null);
      try {
        const req = window.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (evt) => {
          const idb = evt.target.result;
          if (!idb.objectStoreNames.contains(STORE_ATTENDANCE)) {
            const store = idb.createObjectStore(STORE_ATTENDANCE, { keyPath: 'id' });
            store.createIndex('date', 'date', { unique: false });
          }
          if (!idb.objectStoreNames.contains(STORE_EMPLOYEES)) {
            idb.createObjectStore(STORE_EMPLOYEES, { keyPath: 'id' });
          }
          if (!idb.objectStoreNames.contains(STORE_USERS)) {
            idb.createObjectStore(STORE_USERS, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return withIdbTimeout(opening, null);
  }

  function idbReadAll(storeName) {
    const reading = new Promise((resolve) => {
      if (!db) return resolve(null);
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return withIdbTimeout(reading, null);
  }

  function idbReplaceAll(storeName, items) {
    const writing = new Promise((resolve) => {
      if (!db) return resolve(false);
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.clear();
        for (const item of items) store.put(item);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    return withIdbTimeout(writing, false);
  }

  // Upsert satu record tanpa menyentuh record lain di IndexedDB.
  function idbPut(storeName, item) {
    const writing = new Promise((resolve) => {
      if (!db) return resolve(false);
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(item);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    return withIdbTimeout(writing, false);
  }

  // Hapus satu record saja dari IndexedDB (hanya dipanggil setelah admin konfirmasi).
  function idbDelete(storeName, key) {
    const removing = new Promise((resolve) => {
      if (!db) return resolve(false);
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    return withIdbTimeout(removing, false);
  }
