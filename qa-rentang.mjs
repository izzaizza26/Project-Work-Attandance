import fs from 'node:fs';

export default async function run(page) {
  const out = {};
  await page.fill('#loginUsername', 'admin');
  await page.fill('#loginPassword', 'admin123');
  await page.click('#btnLoginSubmit');
  await page.waitForTimeout(700);
  await page.click('#tab-laporan');
  await page.waitForTimeout(400);

  out.initial = await page.evaluate(() => ({
    from: document.getElementById('excelDateFrom').value,
    to: document.getElementById('excelDateTo').value,
    info: document.getElementById('excelPeriodInfo').innerText,
  }));

  // Rentang kustom: 2026-12-20 s.d. 2026-12-22
  await page.fill('#excelDateFrom', '2026-12-20');
  await page.dispatchEvent('#excelDateFrom', 'change');
  await page.fill('#excelDateTo', '2026-12-22');
  await page.dispatchEvent('#excelDateTo', 'change');
  await page.waitForTimeout(250);
  out.custom = await page.evaluate(() => ({
    info: document.getElementById('excelPeriodInfo').innerText,
    toMin: document.getElementById('excelDateTo').min,
  }));
  await page.screenshot({ path: 'qa-rentang-panel.png' });

  // Rentang terbalik: 25 -> 20
  await page.fill('#excelDateFrom', '2026-12-25');
  await page.dispatchEvent('#excelDateFrom', 'change');
  await page.fill('#excelDateTo', '2026-12-20');
  await page.dispatchEvent('#excelDateTo', 'change');
  await page.waitForTimeout(250);
  out.inverted = await page.evaluate(() => document.getElementById('excelPeriodInfo').innerText);

  // Kembali ke rentang valid lalu unduh ketiga jenis
  await page.fill('#excelDateFrom', '2026-12-20');
  await page.dispatchEvent('#excelDateFrom', 'change');
  await page.fill('#excelDateTo', '2026-12-22');
  await page.dispatchEvent('#excelDateTo', 'change');
  await page.waitForTimeout(200);

  out.downloads = {};
  for (const [sel, kind] of [['#btnExcelDaily', 'harian'], ['#btnExcelWeekly', 'mingguan'], ['#btnExcelMonthly', 'bulanan']]) {
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click(sel)]);
    const p = 'qa-' + kind + '.xlsx';
    await d.saveAs(p);
    const buf = fs.readFileSync(p);
    // ekstrak sharedStrings
    let i = 0; let xml = '';
    while (i < buf.length - 4) {
      if (buf.readUInt32LE(i) !== 0x04034b50) break;
      const csize = buf.readUInt32LE(i + 18);
      const nameLen = buf.readUInt16LE(i + 26);
      const extraLen = buf.readUInt16LE(i + 28);
      const name = buf.slice(i + 30, i + 30 + nameLen).toString('utf8');
      const ds = i + 30 + nameLen + extraLen;
      if (name === 'xl/sharedStrings.xml') xml = buf.slice(ds, ds + csize).toString('utf8');
      i = ds + csize;
    }
    const strs = [...xml.matchAll(/<t xml:space="preserve">([\s\S]*?)<\/t>/g)].map(m => m[1]);
    out.downloads[kind] = {
      filename: d.suggestedFilename(),
      valuePassed: strs.filter(s => s.includes('nilai') || s.includes('Nilai')).slice(0, 1),
      period: strs.filter(s => s.includes('2026-12')).slice(0, 3),
    };
  }

  // Tombol Hari Ini
  await page.click('#btnExcelToday');
  await page.waitForTimeout(200);
  out.today = await page.evaluate(() => ({
    from: document.getElementById('excelDateFrom').value,
    to: document.getElementById('excelDateTo').value,
  }));

  return out;
}
