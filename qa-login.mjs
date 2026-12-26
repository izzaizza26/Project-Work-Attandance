export default async function run(page) {
  const out = {};
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.waitForSelector('#loginUsername', { state: 'visible', timeout: 15000 });
  out.before = await page.evaluate(() => ({ role: document.body.dataset.role || null, overlayHidden: document.getElementById('loginOverlay').classList.contains('hidden'), appHidden: document.getElementById('appShell').classList.contains('hidden') }));

  await page.fill('#loginUsername', 'admin');
  await page.fill('#loginPassword', 'admin123');
  await page.click('#btnLoginSubmit');
  await page.waitForTimeout(1200);

  out.after = await page.evaluate(() => ({
    role: document.body.dataset.role || null,
    overlayHidden: document.getElementById('loginOverlay').classList.contains('hidden'),
    appHidden: document.getElementById('appShell').classList.contains('hidden'),
    loginError: document.getElementById('loginError').textContent,
    loginErrorHidden: document.getElementById('loginError').classList.contains('hidden'),
    todayTable: document.getElementById('todayTableBody') ? document.getElementById('todayTableBody').textContent.trim().slice(0, 120) : null,
    userChip: document.getElementById('currentUserName') ? document.getElementById('currentUserName').textContent : null,
  }));
  out.errors = errors;
  return out;
}
