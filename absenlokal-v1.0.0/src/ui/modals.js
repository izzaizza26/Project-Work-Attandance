/* ============================================================================
 * AbsenLokal — src/ui/modals.js
 * Modal & form user: kredensial, reset password, tambah karyawan/user, pratinjau password.
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
  function sanitizeUserForDisplay(u) {
    return {
      ...u,
      passwordHash: u.passwordHash ? '***disamarkan***' : '',
      passwordSalt: u.passwordSalt ? '***disamarkan***' : '',
    };
  }

  function suggestNextNik() {
    const nikSet = new Set([
      ...state.employees.map((e) => String(e.nik || '').toUpperCase()),
      ...state.attendance.map((r) => String(r.nik || '').toUpperCase()),
    ]);
    let maxNum = 0;
    for (const nik of nikSet) {
      const m = /^([A-Z]+)-?(\d+)$/.exec(nik);
      if (m) maxNum = Math.max(maxNum, Number(m[2]));
    }
    let n = maxNum + 1;
    let candidate = 'EMP-' + String(n).padStart(3, '0');
    while (nikSet.has(candidate)) {
      n++;
      candidate = 'EMP-' + String(n).padStart(3, '0');
    }
    return candidate;
  }

  // ---------- Form Helpers & Password Modals ----------
  function toggleManualPwdField(wrapId, inputId, mode) {
    const wrap = document.getElementById(wrapId);
    const input = document.getElementById(inputId);
    if (!wrap || !input) return;
    const isManual = mode === 'manual';
    wrap.classList.toggle('hidden', !isManual);
    input.disabled = !isManual;
    if (!isManual) input.value = '';
  }

  function refreshModalPasswordPreview() {
    const birthDate = document.getElementById('empModalBirthDate').value;
    const mode = document.getElementById('empModalPwdMode').value || 'auto';
    toggleManualPwdField('empModalPwdManualWrap', 'empModalPwdManual', mode);
    const manualPwd = document.getElementById('empModalPwdManual').value;
    const resolved = resolvePasswordDraft(birthDate, mode, manualPwd);
    document.getElementById('empModalPwdPreview').textContent = resolved.plain || '------';
    document.getElementById('empModalPwdSource').textContent = resolved.label;
    return resolved;
  }

  function refreshEmpFormPasswordPreview() {
    const birthDate = document.getElementById('empBirthDate').value;
    const mode = document.getElementById('empPwdMode').value || 'auto';
    toggleManualPwdField('empPwdManualWrap', 'empPwdManual', mode);
    const manualPwd = document.getElementById('empPwdManual').value;
    const resolved = resolvePasswordDraft(birthDate, mode, manualPwd);
    document.getElementById('empPwdPreview').textContent = resolved.plain || '------';
    document.getElementById('empPwdSourceLabel').textContent = resolved.label;
    return resolved;
  }

  function refreshResetPasswordPreview() {
    const birthDate = document.getElementById('resetPwdBirthDate').value;
    const mode = document.getElementById('resetPwdMode').value || 'auto';
    toggleManualPwdField('resetPwdManualWrap', 'resetPwdManual', mode);
    const manualPwd = document.getElementById('resetPwdManual').value;
    const resolved = resolvePasswordDraft(birthDate, mode, manualPwd);
    document.getElementById('resetPwdPreview').textContent = resolved.plain || '------';
    document.getElementById('resetPwdSourceLabel').textContent = resolved.label;
    return resolved;
  }

  function openCredentialModal(info) {
    lastCredential = info;
    const isAdminRole = info.role === 'admin';
    document.getElementById('credName').textContent = info.name + (info.position ? ' (' + info.position + ')' : '');
    document.getElementById('credUsername').textContent = info.username;
    document.getElementById('credPassword').textContent = info.password;
    const roleEl = document.getElementById('credRole');
    if (roleEl) {
      roleEl.className = 'status-badge ' + (isAdminRole ? 'badge-cuti' : 'badge-izin');
      roleEl.textContent = isAdminRole ? 'Admin' : 'User';
    }
    document.getElementById('credSource').textContent = getPasswordSourceLabel(info.source);
    document.getElementById('credentialModal').classList.remove('hidden');
  }

  function closeCredentialModal() {
    document.getElementById('credentialModal').classList.add('hidden');
  }

  function openResetPwdModal(nik) {
    if (!requireAdmin('reset password user')) return;
    const emp = state.employees.find((x) => String(x.nik || '').toUpperCase() === String(nik || '').toUpperCase());
    if (!emp) return;
    document.getElementById('resetPwdNik').value = emp.nik;
    document.getElementById('resetPwdBirthDate').value = emp.birthDate || '';
    document.getElementById('resetPwdMode').value = emp.birthDate ? 'birthdate' : 'manual';
    document.getElementById('resetPwdManual').value = '';
    const acc = findUserByNik(emp.nik);
    const roleLabel = acc && acc.role === 'admin' ? 'Admin' : 'User';
    document.getElementById('resetPwdTargetText').textContent = 'Buat password baru untuk ' + emp.name + ' (' + emp.nik + ', role ' + roleLabel + '). Password lama langsung tidak berlaku.';
    refreshResetPasswordPreview();
    document.getElementById('resetPwdModal').classList.remove('hidden');
  }

  function closeResetPwdModal() {
    document.getElementById('resetPwdModal').classList.add('hidden');
  }

  function openEmployeeModal() {
    if (!requireAdmin('tambah user')) return;
    document.getElementById('employeeModalForm').reset();
    document.getElementById('empModalNik').value = suggestNextNik();
    document.getElementById('empModalPwdMode').value = 'auto';
    document.getElementById('empModalPwdManual').value = '';
    const modalRoleSel = document.getElementById('empModalRole');
    if (modalRoleSel) modalRoleSel.value = 'user';
    refreshModalPasswordPreview();
    document.getElementById('employeeModal').classList.remove('hidden');
    document.getElementById('empModalName').focus();
  }

  function closeEmployeeModal() {
    document.getElementById('employeeModal').classList.add('hidden');
  }
