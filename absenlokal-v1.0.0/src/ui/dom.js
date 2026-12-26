/* ============================================================================
 * AbsenLokal — src/ui/dom.js
 * Helper UI dasar: toast, modal konfirmasi, badge status, tema, badge header DB.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
  function updateHeaderDbBadge() {
    const badge = document.getElementById('dbStatusBadge');
    if (!isAdmin()) {
      badge.innerHTML = '';
      return;
    }
    badge.className = 'status-badge ' + (storageEngine === 'Memori Sesi' ? 'badge-terlambat' : 'badge-hadir');
    badge.innerHTML = '<span class="dot"></span>' + escapeHtml(storageEngine) + ' · ' + state.attendance.length + ' data';
  }

  // ---------- Theme ----------
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const sun = document.getElementById('iconSun');
    const moon = document.getElementById('iconMoon');
    const lSun = document.getElementById('loginIconSun');
    const lMoon = document.getElementById('loginIconMoon');
    if (sun) sun.classList.toggle('hidden', theme === 'dark');
    if (moon) moon.classList.toggle('hidden', theme !== 'dark');
    if (lSun) lSun.classList.toggle('hidden', theme === 'dark');
    if (lMoon) lMoon.classList.toggle('hidden', theme !== 'dark');
    lsSet(LS_KEYS.theme, theme);
  }

  // ---------- UI Helpers ----------
  function showToast(message, type) {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast-item' + (type ? ' ' + type : '');
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function openConfirm(title, message, onConfirm) {
    pendingConfirm = onConfirm;
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    document.getElementById('confirmModal').classList.remove('hidden');
  }

  function closeConfirm() {
    pendingConfirm = null;
    document.getElementById('confirmModal').classList.add('hidden');
  }

  function renderStatusBadge(status) {
    const meta = STATUS_META[status] || { badgeClass: 'badge-neutral', label: status || '-' };
    return '<span class="status-badge ' + meta.badgeClass + '"><span class="dot"></span>' + escapeHtml(meta.label) + '</span>';
  }
