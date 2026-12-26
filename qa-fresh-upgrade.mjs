export default async function run(page) {
  const out = {};
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  out.url = page.url();
  const hasLogin = await page.evaluate(() => Boolean(document.getElementById('loginUsername')));
  out.hasLogin = hasLogin;
  if (!hasLogin) return { out, errors };

  await page.waitForTimeout(500);
  await page.fill('#loginUsername', 'admin');
  await page.fill('#loginPassword', 'admin123');
  await page.click('#btnLoginSubmit');
  await page.waitForTimeout(1200);
  out.after = await page.evaluate(() => ({
    role: document.body.dataset.role || null,
    appHidden: document.getElementById('appShell').classList.contains('hidden'),
    overlayHidden: document.getElementById('loginOverlay').classList.contains('hidden'),
    loginError: document.getElementById('loginError').textContent,
    loginErrorHidden: document.getElementById('loginError').classList.contains('hidden'),
    tab: document.querySelector('.tab-btn.active') ? document.querySelector('.tab-btn.active').id : null,
    panelHidden: ['posisi', 'input', 'laporan', 'database'].map((t) => t + ':' + document.getElementById('panel-' + t).classList.contains('hidden')),
    counts: {
      att: JSON.parse(localStorage.getItem('absenlokal_attendance_v1') || '[]').length,
      emp: JSON.parse(localStorage.getItem('absenlokal_employees_v1') || '[]').length,
      usr: JSON.parse(localStorage.getItem('absenlokal_users_v1') || '[]').length,
    },
  }));
  out.errors = errors;
  return out;
}
