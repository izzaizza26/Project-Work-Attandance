/* ============================================================================
 * AbsenLokal — src/domain/auth.js
 * Aturan domain akun & peran: pembuatan akun, peran Admin/User, hak akses, sesi login.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
  function randomHex(len) {
    const arr = new Uint8Array(Math.ceil(len / 2));
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, len);
  }



  function formatBirthDatePassword(isoDate) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
    if (!m) return '';
    return m[3] + m[2] + m[1]; // DDMMYYYY
  }

  function hashPassword(plain, salt) {
    return sha256Hex(String(salt) + ':' + String(plain));
  }

  function verifyPassword(plain, userObj) {
    if (!userObj || !userObj.passwordHash || !userObj.passwordSalt) return false;
    return hashPassword(plain, userObj.passwordSalt) === userObj.passwordHash;
  }

  function getPasswordSourceLabel(source) {
    if (source === 'birthdate') return 'Tanggal Lahir (DDMMYYYY)';
    if (source === 'random') return 'Angka Acak (Lama)';
    if (source === 'manual') return 'Input Manual Admin';
    if (source === 'default') return 'Password Awal Admin';
    return 'Otomatis';
  }

  function resolvePasswordDraft(birthDate, mode, manualPassword) {
    const fromBirth = formatBirthDatePassword(birthDate);
    const manual = String(manualPassword || '').trim();
    if (mode === 'manual') {
      if (!manual) return { plain: '', source: 'manual-missing', label: 'Ketik password manual terlebih dahulu' };
      if (manual.length < MIN_USER_PASSWORD_LENGTH) return { plain: '', source: 'manual-short', label: 'Password minimal ' + MIN_USER_PASSWORD_LENGTH + ' karakter' };
      return { plain: manual, source: 'manual', label: 'Input Manual Admin' };
    }
    if (mode === 'birthdate') {
      if (fromBirth) return { plain: fromBirth, source: 'birthdate', label: 'Tanggal Lahir (DDMMYYYY)' };
      return { plain: '', source: 'birthdate-missing', label: 'Isi tanggal lahir terlebih dahulu' };
    }
    if (fromBirth) {
      return { plain: fromBirth, source: 'birthdate', label: 'Tanggal Lahir (DDMMYYYY)' };
    }
    return { plain: '', source: 'auto-missing', label: 'Isi tanggal lahir atau pilih Input Manual' };
  }

  function buildAdminUser(plainPassword, source) {
    const salt = randomHex(16);
    const pwd = plainPassword || 'admin123';
    return {
      id: 'ADMIN',
      username: 'admin',
      role: 'admin',
      nik: '',
      name: 'Administrator',
      birthDate: '',
      passwordSalt: salt,
      passwordHash: hashPassword(pwd, salt),
      passwordSource: source || 'default',
      updatedAt: new Date().toISOString(),
    };
  }

  function buildEmployeeUser(emp, plainPassword, source) {
    const nik = String(emp.nik || '').trim().toUpperCase();
    const salt = randomHex(16);
    return {
      id: nik,
      username: nik,
      role: 'user',
      nik,
      name: emp.name || nik,
      birthDate: emp.birthDate || '',
      passwordSalt: salt,
      passwordHash: hashPassword(plainPassword, salt),
      passwordSource: source || 'manual',
      updatedAt: new Date().toISOString(),
    };
  }

  // Cari akun login milik karyawan berdasarkan NIK (role User maupun Admin).
  function findUserByNik(nik) {
    const target = String(nik || '').trim().toUpperCase();
    if (!target) return null;
    return state.users.find((u) => u && u.id !== 'ADMIN' && String(u.nik || '').trim().toUpperCase() === target) || null;
  }

  function isBuiltInAdminAccount(userObj) {
    return Boolean(userObj && userObj.id === 'ADMIN');
  }

  function findBuiltInAdminAccount() {
    return state.users.find((u) => u && u.id === 'ADMIN') || null;
  }

  function isAdmin() {
    return Boolean(state.currentUser && state.currentUser.role === 'admin');
  }

  function isUser() {
    return Boolean(state.currentUser && state.currentUser.role === 'user');
  }

  function requireAdmin(actionLabel) {
    if (isAdmin()) return true;
    showToast('Akses ditolak: ' + (actionLabel || 'fitur ini') + ' hanya untuk Admin.', 'error');
    return false;
  }

  function getVisibleAttendance() {
    if (isAdmin()) return state.attendance;
    if (isUser()) {
      const myNik = String(state.currentUser.nik || '').toUpperCase();
      return state.attendance.filter((r) => String(r.nik || '').toUpperCase() === myNik);
    }
    return [];
  }

  function canMutateRecord(rec) {
    if (!rec) return false;
    if (isAdmin()) return true;
    if (isUser()) return String(rec.nik || '').toUpperCase() === String(state.currentUser.nik || '').toUpperCase();
    return false;
  }

  function getCurrentEmployeeProfile() {
    if (!isUser()) return null;
    const myNik = String(state.currentUser.nik || '').toUpperCase();
    return state.employees.find((e) => String(e.nik || '').toUpperCase() === myNik) || {
      id: myNik,
      nik: myNik,
      name: state.currentUser.name || myNik,
      position: '-',
      department: '-',
      birthDate: state.currentUser.birthDate || '',
    };
  }

  function loadSession() {
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.userId) return null;
      const matched = state.users.find((u) => u.id === parsed.userId);
      if (!matched) return null;
      return {
        userId: matched.id,
        username: matched.username,
        role: matched.role,
        nik: matched.nik || '',
        name: matched.name || matched.username,
        birthDate: matched.birthDate || '',
        loginAt: parsed.loginAt || new Date().toISOString(),
      };
    } catch {
      return null;
    }
  }

  function saveSession(sessionObj) {
    try {
      if (!sessionObj) window.sessionStorage.removeItem(SESSION_KEY);
      else window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionObj));
    } catch {
      // ignore storage errors
    }
  }

  // ---------- Date & Time Helpers ----------
  function buildDemoEmployees() {
    return [];
  }

  function buildDemoUsers() {
    return [];
  }

  function buildDemoAttendance() {
    return [];
  }

  // Menjamin konsistensi daftar akun terhadap data karyawan tersimpan:
  // - akun Administrator bawaan selalu ada dan ber-role admin;
  // - setiap karyawan memiliki akun login (dibuat dari tgl lahir/NIK bila belum ada);
  // - nama & tanggal lahir akun mengikuti master karyawan terbaru.
  // Mengembalikan true bila ada perubahan yang perlu disimpan.
