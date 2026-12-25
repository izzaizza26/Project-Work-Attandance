// Debug singkat: apakah draft tersimpan & dipulihkan setelah reload?
export default async function run(page) {
  const out = {};
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await new Promise((res) => {
      const r = indexedDB.deleteDatabase('AbsenLokalDB');
      r.onsuccess = r.onerror = r.onblocked = () => res();
    });
  });
  await page.reload();
  await page.waitForSelector('#loginUsername', { state: 'attached' });
  await page.waitForTimeout(800);

  await page.evaluate(() => { document.getElementById('loginUsername').value = 'admin'; document.getElementById('loginPassword').value = 'admin123'; document.getElementById('loginForm').requestSubmit(); });
  await page.waitForTimeout(600);
  out.loginCheck = await page.evaluate(() => ({ role: document.body.dataset.role, user: document.getElementById('currentUserName').textContent }));

  await page.evaluate(() => document.getElementById('tab-input').click());
  await page.waitForTimeout(301);
  await page.evaluate(() => {
    const el = document.getElementById('inputNotes');
    el.value = 'draft-notes-xyz';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(200);
  out.draftStored = await page.evaluate(() => localStorage.getItem('absenlokal_draft_v1'));
  out.session = await page.evaluate(() => sessionStorage.getItem('absenlokal_session_v1'));

  await page.reload();
  await page.waitForSelector('#loginUsername', { state: 'attached' });
  await page.waitForTimeout(800);
  out.afterReloadBeforeLogin = await page.evaluate(() => ({
    draft: localStorage.getItem('absenlokal_draft_v1'),
    session: sessionStorage.getItem('absenlokal_session_v1'),
    role: document.body.dataset.role,
    notes: document.getElementById('inputNotes').value,
  }));
  await page.evaluate(() => { document.getElementById('loginUsername').value = 'admin'; document.getElementById('loginPassword').value = 'admin123'; document.getElementById('loginForm').requestSubmit(); });
  await page.waitForTimeout(600);
  await page.evaluate(() => document.getElementById('tab-input').click());
  await page.waitForTimeout(300);
  out.afterRelogin = await page.evaluate(() => ({
    role: document.body.dataset.role,
    notes: document.getElementById('inputNotes').value,
    badge: document.getElementById('formModeBadge').textContent,
    draft: localStorage.getItem('absenlokal_draft_v1'),
  }));
  return out;
}
