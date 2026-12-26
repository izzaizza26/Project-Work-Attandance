export default async function run(page) {
  const out = {};
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  out.url = page.url();
  out.hasLogin = await page.evaluate(() => Boolean(document.getElementById('loginUsername')));
  await page.fill('#loginUsername', 'admin');
  await page.fill('#loginPassword', 'admin123');
  await page.click('#btnLoginSubmit');
  await page.waitForTimeout(1000);
  out.after = await page.evaluate(() => ({
    role: document.body.dataset.role,
    appHidden: document.getElementById('appShell').classList.contains('hidden'),
    overlayHidden: document.getElementById('loginOverlay').classList.contains('hidden'),
  }));
  out.errors = errors;
  return out;
}
