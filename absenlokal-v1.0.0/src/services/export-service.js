/* ============================================================================
 * AbsenLokal — src/services/export-service.js
 * Service ekspor: unduh file, CSV/JSON, workbook Excel (.xlsx).
 * Bagian dari Clean Architecture. Dieksekusi dalam satu IIFE pada build (lihat tools/build.mjs).
 * ========================================================================== */
  function downloadFile(content, filename, mimeType) {
    if (!requireAdmin('unduh file')) return;
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJSON() {
    if (!requireAdmin('ekspor JSON')) return;
    const payload = { database: DB_NAME, exportedAt: new Date().toISOString(), settings: state.settings, employees: state.employees, users: state.users, attendance: state.attendance };
    downloadFile(JSON.stringify(payload, null, 2), 'absenlokal-backup-' + getTodayISO() + '.json', 'application/json');
    showToast('Backup JSON berhasil diunduh.');
  }

  function exportCSV() {
    if (!requireAdmin('ekspor CSV')) return;
    const rows = getFilteredReportRows();
    const headers = ['ID', 'Tanggal', 'NIK', 'Nama', 'Posisi / Jabatan', 'Divisi', 'Jam Masuk', 'Jam Pulang', 'Durasi', 'Posisi Attendance', 'Lokasi', 'Status GPS', 'Status', 'Catatan'];
    const cell = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lines = [headers.map(cell).join(',')];
    for (const r of rows) {
      lines.push([r.id, r.date, r.nik, r.name, r.position, r.department, r.checkIn, r.checkOut, calcDuration(r.checkIn, r.checkOut), r.workMode, r.location, getGeoStatusLabel(r) || '-', r.status, r.notes].map(cell).join(','));
    }
    downloadFile('\uFEFF' + lines.join('\r\n'), 'laporan-absensi-' + getTodayISO() + '.csv', 'text/csv;charset=utf-8;');
    showToast('Laporan CSV (' + rows.length + ' baris) berhasil diunduh.');
  }

  // ---------- Excel (.xlsx) Writer — tanpa library eksternal ----------
  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8Bytes(str) {
    return new TextEncoder().encode(str);
  }

  // Membuat arsip ZIP standar (store, tanpa kompresi) — valid untuk dibaca Excel/WPS/Google Sheets.
  function buildZip(files) {
    const chunks = [];
    const central = [];
    let offset = 0;
    const dosTime = 0;
    const dosDate = ((2024 - 1980) << 9) | (1 << 5) | 1;
    for (const f of files) {
      const nameBytes = utf8Bytes(f.name);
      const data = f.data;
      const crc = crc32(data);
      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      chunks.push(local, data);

      const cd = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);
      central.push(cd);
      offset += local.length + data.length;
    }
    let centralSize = 0;
    for (const cd of central) centralSize += cd.length;
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, central.length, true);
    ev.setUint16(10, central.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    return new Blob([...chunks, ...central, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  function xmlEsc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  }

  function colName(n) {
    let s = '';
    while (n > 0) {
      const m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  // Builder workbook sederhana: arguments = sheet { name, cols:[{width}], rows:[[{v, s, t}]], merges, freezeRow, autoFilter, printTitleRows }
  // cell: v=value, s=styleIndex, t='s' (shared string) | 'n' (number) | 'f' (formula string)
  function buildWorkbook(sheets, stylesXml, sharedStrings) {
    const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const NS_PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
    const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
      '<Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' +
      sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') +
      '</Types>';
    const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="' + NS_PKG_REL + '">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';
    const nowIso = new Date().toISOString();
    const coreProps = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + xmlEsc('AbsenLokal — ' + (sheets[0] ? sheets[0].name : 'Laporan')) + '</dc:title>' +
      '<dc:creator>AbsenLokal</dc:creator>' +
      '<cp:lastModifiedBy>AbsenLokal</cp:lastModifiedBy>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + nowIso + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + nowIso + '</dcterms:modified>' +
      '</cp:coreProperties>';
    const appProps = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
      '<Application>AbsenLokal</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop>' +
      '<TitlesOfParts><vt:vector size="' + sheets.length + '" baseType="lpstr">' + sheets.map((sh) => '<vt:lpstr>' + xmlEsc(sh.name) + '</vt:lpstr>').join('') + '</vt:vector></TitlesOfParts>' +
      '<HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Worksheets</vt:lpstr></vt:variant><vt:variant><vt:i4>' + sheets.length + '</vt:i4></vt:variant></vt:vector></HeadingPairs>' +
      '<Company></Company><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc><HyperlinksChanged>false</HyperlinksChanged>' +
      '</Properties>';
    const wbSheets = sheets.map((sh, i) => '<sheet name="' + xmlEsc(sh.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('');
    const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="' + NS_MAIN + '" xmlns:r="' + NS_REL + '">' +
      '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="16384" windowHeight="9000"/></bookViews>' +
      '<sheets>' + wbSheets + '</sheets>' +
      '<definedNames>' + sheets.map((sh, i) => sh.printTitleRows ? '<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">' + xmlEsc("'" + sh.name.replace(/'/g, "''") + "'!" + sh.printTitleRows) + '</definedName>' : '').join('') + '</definedNames>' +
      '</workbook>';
    const wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="' + NS_PKG_REL + '">' +
      sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
      '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId' + (sheets.length + 2) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>' +
      '<Relationship Id="rId' + (sheets.length + 3) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>' +
      '</Relationships>';
    const themeXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="AbsenLokal">' +
      '<a:themeElements><a:clrScheme name="AbsenLokal">' +
      '<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>' +
      '<a:dk2><a:srgbClr val="1F2937"/></a:dk2><a:lt2><a:srgbClr val="F1F5F9"/></a:lt2>' +
      '<a:accent1><a:srgbClr val="0F766E"/></a:accent1><a:accent2><a:srgbClr val="15803D"/></a:accent2>' +
      '<a:accent3><a:srgbClr val="1D4ED8"/></a:accent3><a:accent4><a:srgbClr val="B45309"/></a:accent4>' +
      '<a:accent5><a:srgbClr val="C2410C"/></a:accent5><a:accent6><a:srgbClr val="B91C1C"/></a:accent6>' +
      '<a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink>' +
      '</a:clrScheme>' +
      '<a:fontScheme name="AbsenLokal"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
      '<a:fmtScheme name="AbsenLokal"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>' +
      '<a:lnStyleLst><a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln><a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln><a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln></a:lnStyleLst>' +
      '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
      '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>' +
      '</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
    const files = [
      { name: '[Content_Types].xml', data: utf8Bytes(contentTypes) },
      { name: '_rels/.rels', data: utf8Bytes(rels) },
      { name: 'docProps/core.xml', data: utf8Bytes(coreProps) },
      { name: 'docProps/app.xml', data: utf8Bytes(appProps) },
      { name: 'xl/workbook.xml', data: utf8Bytes(workbook) },
      { name: 'xl/_rels/workbook.xml.rels', data: utf8Bytes(wbRels) },
      { name: 'xl/styles.xml', data: utf8Bytes(stylesXml) },
      { name: 'xl/sharedStrings.xml', data: utf8Bytes(sharedStrings) },
      { name: 'xl/theme/theme1.xml', data: utf8Bytes(themeXml) },
    ];
    sheets.forEach((sh, i) => {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: utf8Bytes(sheetToXml(sh)) });
    });
    return buildZip(files);
  }

  function sheetToXml(sh) {
    const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const colsXml = (sh.cols && sh.cols.length)
      ? '<cols>' + sh.cols.map((c, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.width || 12) + '" customWidth="1"' + (c.hidden ? ' hidden="1"' : '') + '/>').join('') + '</cols>'
      : '';
    const rowsXml = (sh.rows || []).map((row, ri) => {
      const rIdx = ri + 1;
      const cells = row.map((cell, ci) => {
        if (cell == null || cell.v === undefined || cell.v === null) return '';
        const ref = colName(ci + 1) + rIdx;
        const sAttr = cell.s !== undefined ? ' s="' + cell.s + '"' : '';
        if (cell.t === 'n') return '<c r="' + ref + '"' + sAttr + '><v>' + cell.v + '</v></c>';
        if (cell.t === 'f') return '<c r="' + ref + '"' + sAttr + '><f>' + xmlEsc(String(cell.v).replace(/^=/, '')) + '</f></c>';
        return '<c r="' + ref + '"' + sAttr + ' t="s"><v>' + cell.v + '</v></c>';
      }).join('');
      const ht = row.__h !== undefined ? ' ht="' + row.__h + '" customHeight="1"' : '';
      return '<row r="' + rIdx + '"' + ht + '>' + cells + '</row>';
    }).join('');
    const mergesXml = (sh.merges && sh.merges.length)
      ? '<mergeCells count="' + sh.merges.length + '">' + sh.merges.map((m) => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>'
      : '';
    const freeze = sh.freezeRow
      ? '<sheetViews><sheetView workbookViewId="0"' + (sh.tabSelected ? ' tabSelected="1"' : '') + '><pane ySplit="' + sh.freezeRow + '" topLeftCell="A' + (sh.freezeRow + 1) + '" activePane="bottomLeft" state="frozen"/>' +
        '<selection pane="topLeft" activeCell="A1" sqref="A1"/>' +
        '<selection pane="bottomLeft" activeCell="A' + (sh.freezeRow + 1) + '" sqref="A' + (sh.freezeRow + 1) + '"/></sheetView></sheetViews>'
      : '<sheetViews><sheetView workbookViewId="0"' + (sh.tabSelected ? ' tabSelected="1"' : '') + '><selection activeCell="A1" sqref="A1"/></sheetView></sheetViews>';
    const AF = sh.autoFilter ? '<autoFilter ref="' + sh.autoFilter + '"/>' : '';
    const pageSetup = '<pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>';
    const sheetPr = '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="' + NS_MAIN + '" xmlns:r="' + NS_REL + '">' + sheetPr + freeze + colsXml +
      '<sheetData>' + rowsXml + '</sheetData>' + AF + mergesXml +
      '<printOptions horizontalCentered="0"/>' + pageSetup +
      '</worksheet>';
  }

  // ---------- Shared Strings & Styles untuk laporan Excel ----------
  function createExcelContext() {
    const strings = [];
    const index = new Map();
    const ctx = {
      si(val) {
        const s = String(val ?? '');
        if (index.has(s)) return index.get(s);
        const i = strings.length;
        strings.push(s);
        index.set(s, i);
        return i;
      },
      sharedStringsXml() {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="' + strings.length + '" uniqueCount="' + strings.length + '">' +
          strings.map((s) => '<si><t xml:space="preserve">' + xmlEsc(s) + '</t></si>').join('') +
          '</sst>';
      },
    };
    return ctx;
  }

  // Indeks style (cellXfs) — harus konsisten dengan excelStylesXml():
  // 0 default | 1 title | 2 subtitle | 3 header | 4 text | 5 bold | 6 muted | 7 center | 8 center bold
  // 9 int | 10 int bold | 11 bordered | 12 total bg | 13 total bold | 14 section | 15 section bold
  // 16..27 warna status (2 per status: kiri/tengah) | 28..39 angka status (bold, 2 per status)
  const STYLE = {
    title: 1, subtitle: 2, header: 3, text: 4, bold: 5, muted: 6, center: 7, centerBold: 8,
    int: 9, intBold: 10, bordered: 11, totalBg: 12, totalBold: 13, section: 14, sectionBold: 15,
  };

  // Warna badge per status (fill solid agar kontras di Excel)
  const STATUS_FILL = {
    Hadir: { argb: 'FFD9F2E6', font: 'FF0E7A5F' },
    Terlambat: { argb: 'FFFDEBC8', font: 'FF9A5B00' },
    Izin: { argb: 'FFD8ECFA', font: 'FF0F5E9C' },
    Sakit: { argb: 'FFFADCCB', font: 'FFB8450F' },
    Cuti: { argb: 'FFDDEFEA', font: 'FF0E6B5A' },
    Alpha: { argb: 'FFF7D6D6', font: 'FFB41616' },
  };
  function statusFillHex(status) {
    return (STATUS_FILL[status] || { argb: 'FFEFF2F5' }).argb;
  }
  // Dua style per status: xfs 16..27 (text left, center) dan 28..39 (bold, center) untuk rekap
  function statusStyleLeft(status) {
    return 16 + (Object.keys(STATUS_FILL).indexOf(status) * 2);
  }
  function statusCountStyle(status) {
    return 28 + (Object.keys(STATUS_FILL).indexOf(status) * 2);
  }

  function excelStylesXml() {
    const THIN = 'FFD5DCE3';
    const border = (color) => '<border><left style="thin"><color rgb="' + color + '"/></left><right style="thin"><color rgb="' + color + '"/></right><top style="thin"><color rgb="' + color + '"/></top><bottom style="thin"><color rgb="' + color + '"/></bottom><diagonal/></border>';
    const noBorder = '<border><left/><right/><top/><bottom/><diagonal/></border>';
    const font = (opts) => '<font>' +
      (opts.b ? '<b/>' : '') + (opts.i ? '<i/>' : '') + (opts.sz ? '<sz val="' + opts.sz + '"/>' : '<sz val="10"/>') +
      '<color rgb="' + (opts.color || 'FF1F2937') + '"/><name val="Calibri"/>' +
      '</font>';
    const fill = (rgb) => '<fill><patternFill patternType="solid"><fgColor rgb="' + rgb + '"/><bgColor indexed="64"/></patternFill></fill>';
    const statusKeys = Object.keys(STATUS_FILL);
    const fonts = [
      font({}),                                      // 0 default
      font({ b: true, sz: 16, color: 'FF0E6B5A' }),  // 1 title
      font({ sz: 10, color: 'FF64748B' }),           // 2 subtitle
      font({ b: true, sz: 10, color: 'FFFFFFFF' }),  // 3 header
      font({ b: true, sz: 10 }),                     // 4 bold total
      font({ i: true, sz: 10, color: 'FF64748B' }),  // 5 italic muted
      font({ b: true, sz: 11, color: 'FF0E6B5A' }),  // 6 section
      font({ sz: 9, color: 'FF64748B' }),            // 7 small muted
      ...statusKeys.map((k) => font({ b: true, sz: 10, color: STATUS_FILL[k].font })), // 8..13 status 10
      ...statusKeys.map((k) => font({ b: true, sz: 11, color: STATUS_FILL[k].font })), // 14..19 status 11
    ];
    const fills = [
      '<fill><patternFill patternType="none"/></fill>',          // 0
      '<fill><patternFill patternType="gray125"/></fill>',       // 1
      fill('FF0F766E'),                                          // 2 header teal
      fill('FFE6F4F1'),                                          // 3 soft teal (section)
      fill('FFF1F5F9'),                                          // 4 total row
      fill('FFDCEFE9'),                                          // 5 summary bg
      ...statusKeys.map((k) => fill(STATUS_FILL[k].argb)),       // 6..11
    ];
    const xfs = [];
    const addXf = (o) => {
      const hasAl = !!o.al;
      const bd = o.bd !== undefined ? o.bd : 1;
      xfs.push('<xf numFmtId="0" fontId="' + (o.f || 0) + '" fillId="' + (o.fl || 0) + '" borderId="' + bd + '" xfId="0" applyFont="1" applyFill="1" applyBorder="' + (bd ? '1' : '0') + '"' +
        (hasAl ? ' applyAlignment="1"><alignment ' + o.al + '/></xf>' : '/>'));
    };
    addXf({ f: 0, fl: 0, bd: 0 });                                                                       // 0 default
    addXf({ f: 1, fl: 0, bd: 0, al: 'vertical="center"' });                                            // 1 title
    addXf({ f: 2, fl: 0, bd: 0, al: 'vertical="center"' });                                            // 2 subtitle
    addXf({ f: 3, fl: 2, bd: 1, al: 'horizontal="center" vertical="center" wrapText="1"' });           // 3 header
    addXf({ f: 0, fl: 0, bd: 1, al: 'vertical="center" wrapText="1"' });                              // 4 text
    addXf({ f: 4, fl: 0, bd: 1, al: 'vertical="center"' });                                            // 5 bold
    addXf({ f: 5, fl: 0, bd: 1, al: 'vertical="center"' });                                            // 6 muted
    addXf({ f: 0, fl: 0, bd: 1, al: 'horizontal="center" vertical="center"' });                       // 7 center
    addXf({ f: 4, fl: 0, bd: 1, al: 'horizontal="center" vertical="center"' });                        // 8 center bold
    addXf({ f: 0, fl: 0, bd: 1, al: 'horizontal="right" vertical="center"' });                         // 9 int
    addXf({ f: 4, fl: 0, bd: 1, al: 'horizontal="right" vertical="center"' });                         // 10 int bold
    addXf({ f: 0, fl: 0, bd: 1, al: 'vertical="center" wrapText="1"' });                               // 11 bordered
    addXf({ f: 0, fl: 4, bd: 1, al: 'horizontal="center" vertical="center"' });                       // 12 total bg center
    addXf({ f: 4, fl: 4, bd: 1, al: 'horizontal="center" vertical="center"' });                       // 13 total bold center
    addXf({ f: 6, fl: 3, bd: 0, al: 'vertical="center"' });                                            // 14 section soft
    addXf({ f: 6, fl: 3, bd: 0, al: 'vertical="center"' });                                            // 15 section bold
    // 16..27: status cells (left / center), 2 style per status
    statusKeys.forEach((k, i) => {
      addXf({ f: 8 + i, fl: 6 + i, bd: 1, al: 'horizontal="left" vertical="center"' });
      addXf({ f: 8 + i, fl: 6 + i, bd: 1, al: 'horizontal="center" vertical="center"' });
    });
    // 28..39: status count cells (bold), 2 style per status
    statusKeys.forEach((k, i) => {
      addXf({ f: 14 + i, fl: 6 + i, bd: 1, al: 'horizontal="center" vertical="center"' });
      addXf({ f: 14 + i, fl: 6 + i, bd: 1, al: 'horizontal="center" vertical="center"' });
    });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="' + fonts.length + '">' + fonts.join('') + '</fonts>' +
      '<fills count="' + fills.length + '">' + fills.join('') + '</fills>' +
      '<borders count="2">' + noBorder + border(THIN) + '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' + xfs.length + '">' + xfs.join('') + '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>';
  }

  // ---------- Laporan Excel Harian / Mingguan / Bulanan ----------
  function buildDetailSheet(ctx, opts) {
    // opts: title, periodLabel, records (sorted asc by date/checkin), styles, withDayCol
    const S = STYLE;
    const records = opts.records;
    const cellS = (v, s) => ({ v: ctx.si(v), s, t: 's' });
    const cellN = (v, s) => ({ v: Number(v) || 0, s, t: 'n' });
    const headerLabels = opts.withDayCol
      ? ['No', 'Tanggal', 'Hari', 'NIK', 'Nama Karyawan', 'Posisi / Jabatan', 'Divisi', 'Jam Masuk', 'Jam Pulang', 'Durasi Kerja', 'Posisi Attendance', 'Lokasi', 'Status', 'Catatan']
      : ['No', 'Tanggal', 'NIK', 'Nama Karyawan', 'Posisi / Jabatan', 'Divisi', 'Jam Masuk', 'Jam Pulang', 'Durasi Kerja', 'Posisi Attendance', 'Lokasi', 'Status', 'Catatan'];
    const nCols = headerLabels.length;
    const rows = [];
    const title = [{ v: ctx.si(opts.title), s: S.title, t: 's' }];
    rows.push(title);
    rows.push([{ v: ctx.si(opts.subtitle), s: S.subtitle, t: 's' }]);
    rows.push([]); // spacer
    rows.push(headerLabels.map((h) => ({ v: ctx.si(h), s: S.header, t: 's' })));
    // heights: 3 title rows
    rows[0].__h = 26; rows[1].__h = 18;
    rows[3].__h = 24;
    const merges = [
      'A1:' + colName(nCols) + '1',
      'A2:' + colName(nCols) + '2',
    ];
    let totalMinutes = 0;
    records.forEach((r, idx) => {
      totalMinutes += durationMinutes(r.checkIn, r.checkOut);
      const dt = parseISO(r.date);
      const dayName = dt.getDay();
      const row = [
        cellN(idx + 1, S.center),
        cellS(r.date, S.center),
      ];
      if (opts.withDayCol) row.push(cellS(DAY_NAMES_SHORT[dayName], S.center));
      row.push(
        cellS(r.nik, S.center),
        cellS(r.name, S.text),
        cellS(r.position, S.text),
        cellS(r.department, S.text),
        cellS(r.checkIn || '-', S.center),
        cellS(r.checkOut || '-', S.center),
        cellS(calcDuration(r.checkIn, r.checkOut), S.center),
        cellS(r.workMode || '-', S.text),
        cellS(r.location && r.location !== '-' ? r.location : '-', S.text),
        { v: ctx.si(r.status || '-'), s: statusStyleLeft(r.status), t: 's' },
        cellS(r.notes || '-', S.text),
      );
      rows.push(row);
    });
    // Baris TOTAL di bawah data
    const lastDataRow = 4 + records.length;
    const totalRow = [];
    for (let i = 0; i < nCols; i++) totalRow.push({ v: '', s: S.totalBg, t: 's' });
    totalRow[0] = { v: ctx.si('TOTAL'), s: S.totalBold, t: 's' };
    const durColIdx = opts.withDayCol ? 9 : 8; // 0-based kolom Durasi Kerja
    const nameColIdx = opts.withDayCol ? 4 : 3;
    totalRow[nameColIdx] = { v: ctx.si(records.length + ' data absensi'), s: S.totalBold, t: 's' };
    totalRow[durColIdx] = { v: ctx.si(nameMinutes(totalMinutes)), s: S.totalBold, t: 's' };
    rows.push(totalRow);
    // Freeze header (baris 1-4) & filter hanya pada area data
    const lastColLetter = colName(nCols);
    const filterRef = 'A4:' + lastColLetter + lastDataRow;
    return {
      name: opts.sheetName,
      cols: opts.cols,
      rows,
      merges,
      freezeRow: 4,
      autoFilter: filterRef,
      printTitleRows: '1:4',
      tabSelected: !!opts.tabSelected,
    };
  }



  function buildSummarySheet(ctx, opts) {
    const S = STYLE;
    const records = opts.records;
    const statusOrder = Object.keys(STATUS_FILL);
    const sumStatus = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Cuti: 0, Alpha: 0 };

    // Rekap per karyawan
    const empMap = new Map();
    for (const r of records) {
      const key = r.nik + '|' + r.name;
      if (!empMap.has(key)) empMap.set(key, { nik: r.nik, name: r.name, position: r.position, department: r.department, counts: { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Cuti: 0, Alpha: 0 }, total: 0, minutes: 0 });
      const e = empMap.get(key);
      if (e.counts[r.status] !== undefined) e.counts[r.status]++;
      e.total++;
      e.minutes += durationMinutes(r.checkIn, r.checkOut);
    }
    const empList = [...empMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    let grandMinutes = 0;
    for (const e of empList) {
      for (const st of statusOrder) sumStatus[st] += e.counts[st];
      grandMinutes += e.minutes;
    }

    // Baris 5: header kolom status (warna); Baris 6: angka jumlah per status
    const stHead = [{ v: ctx.si('Status Attendance'), s: S.header, t: 's' }]
      .concat(statusOrder.map((st) => ({ v: ctx.si(st), s: statusCountStyle(st), t: 's' })))
      .concat([{ v: ctx.si('Total Data'), s: S.header, t: 's' }]);
    stHead.__h = 22;
    const stCount = [{ v: ctx.si('Jumlah Data per Status'), s: S.header, t: 's' }]
      .concat(statusOrder.map((st) => ({ v: sumStatus[st], s: statusCountStyle(st), t: 'n' })))
      .concat([{ v: records.length, s: S.header, t: 'n' }]);
    stCount.__h = 22;

    const rows = [];
    rows.push([{ v: ctx.si(opts.title), s: S.title, t: 's' }]); rows[0].__h = 26;
    rows.push([{ v: ctx.si(opts.subtitle), s: S.subtitle, t: 's' }]); rows[1].__h = 18;
    rows.push([]);
    rows.push([{ v: ctx.si('Ringkasan Status Attendance'), s: S.sectionBold, t: 's' }]); rows[3].__h = 22;
    rows.push(stHead);
    rows.push(stCount);
    rows.push([]);
    rows.push([{ v: ctx.si('Rekap per Karyawan'), s: S.sectionBold, t: 's' }]); rows[7].__h = 22;
    const empHeader = ['NIK', 'Nama Karyawan', 'Posisi / Jabatan', 'Divisi', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Cuti', 'Alpha', 'Total Hari Hadir', 'Total Data', 'Total Jam Kerja'];
    const hRow = empHeader.map((h, i) => ({ v: ctx.si(h), s: (i >= 4 && i <= 9) ? statusCountStyle(statusOrder[i - 4]) : S.header, t: 's' }));
    hRow.__h = 26;
    rows.push(hRow);
    for (const e of empList) {
      rows.push([
        { v: ctx.si(e.nik), s: S.center, t: 's' },
        { v: ctx.si(e.name), s: S.text, t: 's' },
        { v: ctx.si(e.position), s: S.text, t: 's' },
        { v: ctx.si(e.department), s: S.text, t: 's' },
        { v: e.counts.Hadir, s: statusCountStyle('Hadir'), t: 'n' },
        { v: e.counts.Terlambat, s: statusCountStyle('Terlambat'), t: 'n' },
        { v: e.counts.Izin, s: statusCountStyle('Izin'), t: 'n' },
        { v: e.counts.Sakit, s: statusCountStyle('Sakit'), t: 'n' },
        { v: e.counts.Cuti, s: statusCountStyle('Cuti'), t: 'n' },
        { v: e.counts.Alpha, s: statusCountStyle('Alpha'), t: 'n' },
        { v: e.counts.Hadir + e.counts.Terlambat, s: S.intBold, t: 'n' },
        { v: e.total, s: S.int, t: 'n' },
        { v: ctx.si(nameMinutes(e.minutes)), s: S.center, t: 's' },
      ]);
    }
    rows.push([
      { v: ctx.si('TOTAL'), s: S.totalBold, t: 's' },
      { v: '', s: S.totalBg, t: 's' },
      { v: '', s: S.totalBg, t: 's' },
      { v: '', s: S.totalBg, t: 's' },
      ...statusOrder.map((st) => ({ v: sumStatus[st], s: statusCountStyle(st), t: 'n' })),
      { v: sumStatus.Hadir + sumStatus.Terlambat, s: S.totalBold, t: 'n' },
      { v: records.length, s: S.totalBold, t: 'n' },
      { v: ctx.si(nameMinutes(grandMinutes)), s: S.totalBold, t: 's' },
    ]);
    const merges = ['A1:M1', 'A2:M2', 'A4:M4', 'A8:M8'];
    return {
      name: opts.sheetName,
      cols: opts.cols,
      rows,
      merges,
      freezeRow: 8,
      tabSelected: !!opts.tabSelected,
    };
  }

  function nameMinutes(min) {
    if (!min) return '0j 00m';
    return Math.floor(min / 60) + 'j ' + pad2(min % 60) + 'm';
  }

  function sortRecordsForReport(records) {
    return [...records].sort((a, b) =>
      (a.date || '').localeCompare(b.date || '') ||
      (a.checkIn || '').localeCompare(b.checkIn || '') ||
      (a.name || '').localeCompare(b.name || '', 'id'));
  }

  function exportExcel(kind) {
    if (!requireAdmin('unduh laporan Excel')) return;
    const all = state.attendance;
    if (!all.length) { showToast('Belum ada data absensi untuk diunduh.', 'warning'); return; }
    const anchor = getTodayISO();
    let records = [];
    let title = ''; let periodLabel = ''; let filename = ''; let sheetName = '';
    const detailBaseCols = [
      { width: 5 },  { width: 11 }, { width: 9 }, { width: 11 }, { width: 24 }, { width: 22 }, { width: 16 },
      { width: 10 }, { width: 10 }, { width: 11 }, { width: 20 }, { width: 22 }, { width: 12 }, { width: 28 },
    ];
    const detailColsWithDay = [
      { width: 5 }, { width: 11 }, { width: 7 }, { width: 11 }, { width: 24 }, { width: 22 }, { width: 16 },
      { width: 10 }, { width: 10 }, { width: 11 }, { width: 20 }, { width: 22 }, { width: 12 }, { width: 28 },
    ];
    const summaryCols = [
      { width: 12 }, { width: 24 }, { width: 22 }, { width: 16 }, { width: 9 }, { width: 10 }, { width: 8 }, { width: 8 }, { width: 8 }, { width: 8 }, { width: 12 }, { width: 10 }, { width: 14 },
    ];
    const periodOpts = getExcelPeriodOptions();
    const ranges = computeExcelRanges(periodOpts.from || anchor, periodOpts.to || periodOpts.from || anchor);
    const rangeText = formatDateID(ranges.daily.start) + ' s.d. ' + formatDateID(ranges.daily.end) + ' (' + ranges.daily.start + ' s.d. ' + ranges.daily.end + ')';
    if (kind === 'harian') {
      const rStart = ranges.daily.start;
      const rEnd = ranges.daily.end;
      records = sortRecordsForReport(all.filter((r) => r.date >= rStart && r.date <= rEnd));
      title = 'Laporan Absensi Harian';
      periodLabel = rangeText;
      filename = 'absen-harian-' + rStart + '_' + rEnd + '.xlsx';
      sheetName = 'Absensi Harian';
    } else if (kind === 'mingguan') {
      const weekStart = ranges.weekly.start;
      const weekEnd = ranges.weekly.end;
      records = sortRecordsForReport(all.filter((r) => r.date >= weekStart && r.date <= weekEnd));
      title = 'Laporan Absensi Mingguan';
      periodLabel = formatDateID(weekStart) + ' s.d. ' + formatDateID(weekEnd) + ' (' + weekStart + ' s.d. ' + weekEnd + ')';
      filename = 'absen-mingguan-' + weekStart + '_' + weekEnd + '.xlsx';
      sheetName = 'Absensi Mingguan';
    } else {
      const monthStart = ranges.monthly.start;
      const monthEnd = ranges.monthly.end;
      const firstMonth = monthStart.slice(0, 7);
      const lastMonth = monthEnd.slice(0, 7);
      const [y1, m1] = firstMonth.split('-').map(Number);
      const [y2, m2] = lastMonth.split('-').map(Number);
      records = sortRecordsForReport(all.filter((r) => r.date >= monthStart && r.date <= monthEnd));
      title = 'Laporan Absensi Bulanan';
      const monthText = firstMonth === lastMonth
        ? (MONTH_NAMES_ID[m1 - 1] + ' ' + y1)
        : (MONTH_NAMES_ID[m1 - 1] + ' ' + y1 + ' s.d. ' + MONTH_NAMES_ID[m2 - 1] + ' ' + y2);
      periodLabel = monthText + ' (' + monthStart + ' s.d. ' + monthEnd + ')';
      filename = firstMonth === lastMonth
        ? ('absen-bulanan-' + firstMonth + '.xlsx')
        : ('absen-bulanan-' + firstMonth + '_' + lastMonth + '.xlsx');
      sheetName = 'Absensi Bulanan';
    }

    if (!records.length) {
      showToast('Tidak ada data absensi pada periode ' + periodLabel + '.', 'warning');
      return;
    }
    const ctx = createExcelContext();
    const withDayCol = kind !== 'harian';
    const summary = buildSummarySheet(ctx, {
      title, subtitle: 'Periode: ' + periodLabel,
      sheetName: 'Rekap', records, cols: summaryCols, tabSelected: true,
    });
    const detail = buildDetailSheet(ctx, {
      title, subtitle: 'Periode: ' + periodLabel + '  ·  Total ' + records.length + ' data',
      sheetName, records, cols: withDayCol ? detailColsWithDay : detailBaseCols, withDayCol,
    });
    const blob = buildWorkbook([summary, detail], excelStylesXml(), ctx.sharedStringsXml());
    triggerDownloadBlob(blob, filename);
    showToast('Laporan Excel ' + kind + ' berhasil diunduh (' + records.length + ' data).');
  }

  function triggerDownloadBlob(blob, filename) {
    if (!requireAdmin('unduh file')) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function getExcelPeriodOptions() {
    const fromEl = document.getElementById('excelDateFrom');
    const toEl = document.getElementById('excelDateTo');
    const fallback = state.selectedDate || getTodayISO();
    let from = (fromEl && fromEl.value) ? fromEl.value : fallback;
    let to = (toEl && toEl.value) ? toEl.value : from;
    if (to < from) { const t = from; from = to; to = t; }
    return { from, to };
  }

  // Rentang efektif per jenis laporan (Harian/Mingguan/Bulanan) berdasarkan pilihan Dari–Sampai
  function computeExcelRanges(from, to) {
    const start = from;
    const end = to;
    // Harian: gunakan rentang persis yang dipilih pengguna
    const daily = { start, end };
    // Mingguan: rentang mencakup minggu-minggu yang bersinggungan dengan pilihan
    const weekly = { start: startOfWeekISO(start), end: addDaysISO(startOfWeekISO(end), 6) };
    // Bulanan: bulan pertama s.d. bulan terakhir yang dicakup rentang
    const firstMonth = start.slice(0, 7);
    const lastMonth = end.slice(0, 7);
    const [y, m] = lastMonth.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const monthly = { start: firstMonth + '-01', end: lastMonth + '-' + pad2(lastDay) };
    return { daily, weekly, monthly };
  }

  function renderExcelPeriodInfo() {
    const opts = getExcelPeriodOptions();
    const infoEl = document.getElementById('excelPeriodInfo');
    if (!infoEl) return;
    const fromEl = document.getElementById('excelDateFrom');
    const toEl = document.getElementById('excelDateTo');
    const r = computeExcelRanges(opts.from, opts.to);
    const days = dateDiffDays(opts.from, opts.to);

    // Validasi inline jika rentang terbalik (sebelum normalisasi)
    const rawFrom = fromEl ? fromEl.value : '';
    const rawTo = toEl ? toEl.value : '';
    const inverted = rawFrom && rawTo && rawTo < rawFrom;
    // Jangan mengunci atribut min/max agar pengguna bebas menggeser rentang kapan saja
    if (fromEl) fromEl.removeAttribute('max');
    if (toEl) toEl.removeAttribute('min');

    if (fromEl) fromEl.title = 'Mulai tanggal ' + formatDateID(opts.from);
    if (toEl) toEl.title = 'Sampai tanggal ' + formatDateID(opts.to);

    const inRange = state.attendance.filter((rec) => rec.date >= opts.from && rec.date <= opts.to).length;
    infoEl.innerHTML =
      (inverted ? '<div class="excel-range-warn">Tanggal selesai lebih awal dari tanggal mulai — urutan otomatis dibalik menjadi ' + escapeHtml(opts.from) + ' s.d. ' + escapeHtml(opts.to) + '.</div>' : '') +
      '<div class="excel-range-row"><span class="excel-range-label">Rentang dipilih:</span> <span class="mono strong">' + escapeHtml(opts.from) + '</span> s.d. <span class="mono strong">' + escapeHtml(opts.to) + '</span> · <span class="strong">' + days + ' hari</span> · <span class="strong">' + inRange + ' data absensi</span></div>' +
      '<div class="excel-range-row"><span class="excel-range-label">Harian:</span> <span class="mono strong">' + escapeHtml(r.daily.start) + '</span> s.d. <span class="mono strong">' + escapeHtml(r.daily.end) + '</span></div>' +
      '<div class="excel-range-row"><span class="excel-range-label">Mingguan:</span> <span class="mono strong">' + escapeHtml(r.weekly.start) + '</span> s.d. <span class="mono strong">' + escapeHtml(r.weekly.end) + '</span></div>' +
      '<div class="excel-range-row"><span class="excel-range-label">Bulanan:</span> <span class="mono strong">' + escapeHtml(r.monthly.start) + '</span> s.d. <span class="mono strong">' + escapeHtml(r.monthly.end) + '</span></div>';
  }

  function bindExcelExportControls() {
    const fromEl = document.getElementById('excelDateFrom');
    const toEl = document.getElementById('excelDateTo');
    if (!fromEl || !toEl) return;
    const initDate = state.selectedDate || getTodayISO();
    fromEl.value = initDate;
    toEl.value = initDate;
    const onChange = () => {
      if (fromEl.value && toEl.value && toEl.value < fromEl.value) {
        // Biarkan pengguna melihat peringatan, nilai dinormalisasi saat dipakai
      }
      renderExcelPeriodInfo();
    };
    fromEl.addEventListener('change', onChange);
    toEl.addEventListener('change', onChange);
    document.getElementById('btnExcelToday').addEventListener('click', () => {
      const today = getTodayISO();
      fromEl.value = today;
      toEl.value = today;
      renderExcelPeriodInfo();
    });
    document.getElementById('btnExcelDaily').addEventListener('click', () => exportExcel('harian'));
    document.getElementById('btnExcelWeekly').addEventListener('click', () => exportExcel('mingguan'));
    document.getElementById('btnExcelMonthly').addEventListener('click', () => exportExcel('bulanan'));
    renderExcelPeriodInfo();
  }

  // ---------- Events ----------
