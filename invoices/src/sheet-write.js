// Writes an Excel file that looks finished: bold headings on a colour, column
// widths, real dates and money, a heading row that stays put, filters, and sums
// that are live formulas. Cells are plain values, or { v, f, kind, style }:
//   f      an Excel formula (without the =); v is its answer, so the file reads right before Excel works it out
//   kind   text | number | money | date | percent | int
//   style  head | title | label | total | big | note | link
// A sheet is { name, rows, widths?, freeze?, filter?, currency?, accent?, merges?, gridlines? }.
import { deflateEntry, writeZip } from './office-zip.js';
import { currencyOf } from './invoice-model.js';

const encoder = new TextEncoder();
const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
export const columnName = (index) => { let name = ''; for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name; return name; };
const isIso = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
export const serialOf = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86400000);

// How Excel should show money in a currency: "$"#,##0.00, with the sign quoted so it is never read as a format code.
export function moneyFormat(code, places) { const c = currencyOf(code || ''), n = places ?? c.decimals, zeros = n ? '.' + '0'.repeat(n) : '', sign = code ? '"' + c.sign.trim().replace(/"/g, '') + (/[A-Za-z]$/.test(c.sign.trim()) ? ' ' : '') + '"' : ''; return sign + '#,##0' + zeros + ';[Red]-' + sign + '#,##0' + zeros; }
const DATES = { iso: 'yyyy\\-mm\\-dd', dmy: 'dd/mm/yyyy', mdy: 'mm/dd/yyyy', 'dmy-dot': 'dd\\.mm\\.yyyy', long: 'd mmmm yyyy', 'us-long': 'mmmm d, yyyy', short: 'd mmm yyyy' };

function styleBook(accent, dates) {
  const formats = [], cells = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], seen = new Map();
  const formatId = (code) => { let i = formats.indexOf(code); if (i < 0) { formats.push(code); i = formats.length - 1; } return 164 + i; };
  const FONT = { body: 0, head: 1, title: 2, label: 3, total: 4, big: 5, note: 6, link: 7 };
  const FILL = { head: 2, total: 3, big: 2 }, BORDER = { body: 1, head: 0, total: 2 };
  return {
    of(kind, style, currency, places) {
      const key = [kind, style, kind === 'money' ? currency : '', places ?? ''].join('|');
      if (seen.has(key)) return seen.get(key);
      const num = kind === 'money' ? formatId(moneyFormat(currency, places)) : kind === 'date' ? formatId(DATES[dates] || DATES.iso) : kind === 'percent' ? formatId('0.##"%"') : kind === 'int' ? 1 : 0;
      const right = ['money', 'number', 'percent', 'int'].includes(kind), wrap = kind === 'text' && (!style || style === 'body' || style === 'note');
      cells.push('<xf numFmtId="' + num + '" fontId="' + (FONT[style] ?? 0) + '" fillId="' + (FILL[style] ?? 0) + '" borderId="' + (BORDER[style] ?? 0) + '" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="' + (style === 'head' || style === 'big' ? 'center' : 'top') + '"' + (right ? ' horizontal="right"' : kind === 'date' ? ' horizontal="left"' : '') + (wrap ? ' wrapText="1"' : '') + '/></xf>');
      seen.set(key, cells.length - 1);
      return cells.length - 1;
    },
    xml() {
      const light = parseInt(accent.slice(0, 2), 16) * 0.3 + parseInt(accent.slice(2, 4), 16) * 0.59 + parseInt(accent.slice(4, 6), 16) * 0.11 > 160, on = light ? 'FF1A1C20' : 'FFFFFFFF';
      const mix = (h) => [0, 2, 4].map((i) => Math.round(255 - (255 - parseInt(h.slice(i, i + 2), 16)) * 0.14).toString(16).padStart(2, '0')).join('').toUpperCase();
      const font = (size, extra = '', color = 'FF1A1C20') => '<font>' + extra + '<sz val="' + size + '"/><color rgb="' + color + '"/><name val="Calibri"/><family val="2"/></font>';
      const fill = (rgb) => '<fill><patternFill patternType="solid"><fgColor rgb="FF' + rgb + '"/><bgColor indexed="64"/></patternFill></fill>';
      const line = (side, style, rgb) => '<' + side + ' style="' + style + '"><color rgb="FF' + rgb + '"/></' + side + '>';
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        + (formats.length ? '<numFmts count="' + formats.length + '">' + formats.map((f, i) => '<numFmt numFmtId="' + (164 + i) + '" formatCode="' + esc(f) + '"/>').join('') + '</numFmts>' : '')
        + '<fonts count="8">' + font(11) + font(11, '<b/>', on) + font(22, '<b/>', 'FF' + accent) + font(10, '<b/>', 'FF6B7280') + font(11, '<b/>') + font(14, '<b/>', on) + font(10, '<i/>', 'FF6B7280') + font(11, '<u/>', 'FF1D4ED8') + '</fonts>'
        + '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' + fill(accent) + fill(mix(accent)) + '</fills>'
        + '<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/>' + line('bottom', 'hair', 'C9CED6') + '<diagonal/></border><border><left/><right/>' + line('top', 'thin', accent) + '<bottom/><diagonal/></border></borders>'
        + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + cells.length + '">' + cells.join('') + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    },
  };
}

const kindOfValue = (v) => typeof v === 'number' && Number.isFinite(v) ? 'number' : isIso(v) ? 'date' : 'text';
const cellOf = (c) => c && typeof c === 'object' && !Array.isArray(c) ? c : { v: c };
const shown = (cell) => { const v = cell.v; return v === null || v === undefined ? '' : (cell.kind === 'money' && typeof v === 'number' ? v.toFixed(2) + '    ' : String(v)); };

export async function writeStyledXlsx({ sheets, accent = '0B4A37', dates = 'iso' }) {
  accent = /^[0-9a-f]{6}$/i.test(accent) ? accent.toUpperCase() : '0B4A37';
  const styles = styleBook(accent, dates), used = new Set(), names = [], parts = [];
  for (const [i, sheet] of sheets.entries()) {
    let base = String(sheet.name || 'Sheet' + (i + 1)).replace(/[\\/?*[\]:\u0000-\u001f]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31).trim() || 'Sheet' + (i + 1), name = base, n = 2;
    while (used.has(name.toLowerCase()) || name.toLowerCase() === 'history') name = base.slice(0, 27) + ' ' + n++;
    used.add(name.toLowerCase()); names.push(name);
    const wide = Math.max(1, ...sheet.rows.map((r) => r.length));
    const widths = Array.from({ length: wide }, (_, c) => sheet.widths?.[c] || Math.min(46, Math.max(9, 2 + Math.max(0, ...sheet.rows.slice(0, 400).filter((r) => cellOf(r[c]).style !== 'title').map((r) => Math.max(0, ...shown(cellOf(r[c])).split('\n').map((t) => t.length)))))));
    const body = sheet.rows.map((row, r) => '<row r="' + (r + 1) + '"' + (row.some((c) => ['head', 'big'].includes(cellOf(c).style)) ? ' ht="22" customHeight="1"' : '') + '>' + row.map((raw, c) => {
      const cell = cellOf(raw), v = cell.v, kind = cell.kind || kindOfValue(v), ref = columnName(c) + (r + 1);
      const empty = v === null || v === undefined || v === '';
      if (empty && !cell.f && !cell.style) return '';
      const s = ' s="' + styles.of(kind, cell.style || 'body', cell.currency || sheet.currency || '', cell.places) + '"';
      if (cell.f) return '<c r="' + ref + '"' + s + (typeof v === 'string' && v ? ' t="str"' : '') + '><f>' + esc(cell.f) + '</f>' + (empty ? '' : '<v>' + esc(v) + '</v>') + '</c>';
      if (empty) return '<c r="' + ref + '"' + s + '/>';
      if (kind === 'date' && isIso(v)) return '<c r="' + ref + '"' + s + '><v>' + serialOf(v) + '</v></c>';
      if (kind !== 'text' && typeof v === 'number' && Number.isFinite(v)) return '<c r="' + ref + '"' + s + '><v>' + v + '</v></c>';
      // Excel refuses a file with more than 32,767 letters in a cell.
      return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + esc(String(v).slice(0, 32000)) + '</t></is></c>';
    }).join('') + '</row>').join('');
    const freeze = sheet.freeze ? '<pane ySplit="' + sheet.freeze + '" topLeftCell="A' + (sheet.freeze + 1) + '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>' : '';
    parts.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"' + (sheet.gridlines === false ? ' showGridLines="0"' : '') + (i ? '' : ' tabSelected="1"') + '>' + freeze + '</sheetView></sheetViews><cols>'
      + widths.map((w, c) => '<col min="' + (c + 1) + '" max="' + (c + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols><sheetData>' + body + '</sheetData>' + (sheet.filter ? '<autoFilter ref="' + sheet.filter + '"/>' : '')
      + (sheet.merges?.length ? '<mergeCells count="' + sheet.merges.length + '">' + sheet.merges.map((m) => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>' : '') + '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="' + (wide > 8 ? 'landscape' : 'portrait') + '" fitToHeight="0"/></worksheet>');
  }
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.', head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const filters = sheets.map((s, i) => s.filter ? '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' + esc(names[i].replace(/'/g, "''")) + '\'!' + s.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2') + '</definedName>' : '').join('');
  const files = [
    ['[Content_Types].xml', head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + TYPE + 'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' + TYPE + 'styles+xml"/>' + names.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + TYPE + 'worksheet+xml"/>').join('') + '</Types>'],
    ['_rels/.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', head + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheets>' + names.map((n, i) => '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets>' + (filters ? '<definedNames>' + filters + '</definedNames>' : '') + '<calcPr calcId="0" fullCalcOnLoad="1"/></workbook>'],
    ['xl/_rels/workbook.xml.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + names.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + REL + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rIdS" Type="' + REL + '/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', styles.xml()],
    ...parts.map((x, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', x]),
  ];
  const entries = new Map();
  for (const [name, text] of files) await deflateEntry(entries, name, encoder.encode(text));
  return writeZip(entries);
}
