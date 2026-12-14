// Reads the fund administrator's "Purchases and Sales" report (Sheet1) and validates it.
// Layout: header rows, then 4 rows per transaction (line 1, line 2, blank, blank), then a "Total:" row.
// Columns are located by their header text, never by fixed letters.
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { isoFromUTC, BuildError, ROOT } from './util.mjs';

const LINE1_HEADERS = {
  tradeDate: 'Trade Date',
  settleDate: 'Settle Date',
  tranType: 'Tran Type',
  investmentId: 'Investment ID',
  description: 'Investment Description',
  custodian: 'Custodian Account',
  quantity: 'Quantity',
  price: 'Price',
  secFee: 'SEC Fee',
  amount: 'Amount',
  bookAmount: 'Book Amount',
};
const LINE2_HEADERS = {
  contractDate: 'Contract Date',
  tranId: 'Tran ID',
  currency: 'Currency',
};

/** Find the newest .xlsx in data/raw (by modified time, then name). */
export function newestRawFile(dir = path.join(ROOT, 'data', 'raw')) {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$'))
    .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }));
  if (!files.length) throw new BuildError(`No .xlsx file found in ${dir}`);
  files.sort((a, b) => b.t - a.t || b.f.localeCompare(a.f));
  return path.join(dir, files[0].f);
}

/** Value of a cell, reading merged ranges from their top-left (master) cell. */
function cellValue(ws, r, c) {
  const cell = ws.getCell(r, c);
  const src = cell.isMerged ? cell.master : cell;
  // only the master cell carries a value; a slave of a merge that starts in another row/col is formatting
  if (cell.isMerged && src.address !== cell.address) return null;
  let v = src.value;
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    if ('result' in v) v = v.result; // formula
    else if ('richText' in v) v = v.richText.map((t) => t.text).join('');
    else if ('text' in v) v = v.text;
  }
  if (typeof v === 'string' && v.trim() === '') return null;
  return v ?? null;
}

const isDate = (v) => v instanceof Date && !isNaN(v.getTime());
const isText = (v) => typeof v === 'string' && v.trim() !== '' && !/^\s*-?\d+(\.\d+)?\s*$/.test(v);
const toNum = (v) => (typeof v === 'number' ? v : v == null ? null : Number(String(v).replace(/,/g, '')));

function rowIsEmpty(ws, r, maxCol) {
  for (let c = 1; c <= maxCol; c++) if (cellValue(ws, r, c) != null) return false;
  return true;
}

function findHeaderRow(ws, maxCol) {
  for (let r = 1; r <= 40; r++) {
    for (let c = 1; c <= maxCol; c++) {
      const v = cellValue(ws, r, c);
      if (typeof v === 'string' && v.trim() === 'Trade Date') return r;
    }
  }
  throw new BuildError('Could not find the "Trade Date" header row in Sheet1.');
}

function mapHeaders(ws, row, wanted, maxCol) {
  const found = {};
  for (let c = 1; c <= maxCol; c++) {
    const v = cellValue(ws, row, c);
    if (typeof v !== 'string') continue;
    for (const [key, title] of Object.entries(wanted)) if (v.trim() === title) found[key] = c;
  }
  const missing = Object.entries(wanted).filter(([k]) => !found[k]).map(([, t]) => t);
  if (missing.length) throw new BuildError(`Header row ${row} is missing columns: ${missing.join(', ')}`);
  return found;
}

/**
 * Parse and validate the report. Throws BuildError (with a clear message) if any check fails.
 * Returns { file, fund, updatedThrough, period, sheetRows, transactions, total, exceptions, validation }.
 */
export async function parseReport(file) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet('Sheet1') ?? wb.worksheets[0];
  if (!ws) throw new BuildError('The workbook has no worksheets.');
  const maxCol = Math.max(ws.columnCount, 22);

  // last row holding any value = the sheet's real length
  let sheetRows = 0;
  for (let r = ws.rowCount; r >= 1; r--) {
    if (!rowIsEmpty(ws, r, maxCol)) {
      sheetRows = r;
      break;
    }
  }

  const h1 = findHeaderRow(ws, maxCol);
  const h2 = h1 + 1;
  const C1 = mapHeaders(ws, h1, LINE1_HEADERS, maxCol);
  const C2 = mapHeaders(ws, h2, LINE2_HEADERS, maxCol);

  // header facts
  let fund = null,
    updatedThrough = null,
    period = null;
  for (let r = 1; r < h1; r++) {
    for (let c = 1; c <= maxCol; c++) {
      const v = cellValue(ws, r, c);
      if (typeof v !== 'string') continue;
      if (!fund && /Fund|Capital/i.test(v) && !/:/.test(v)) fund = v.trim();
      const u = v.match(/Updated Through:\s*(.+)/i);
      if (u) updatedThrough = u[1].trim();
      const p = v.match(/Reporting Period:\s*(\S+)\s*-\s*(\S+)/i);
      if (p) period = { from: usDate(p[1]), to: usDate(p[2]), raw: v.trim() };
    }
  }

  const transactions = [];
  const unexplained = [];
  const missingLine2 = [];
  let total = null,
    totalRow = null;

  let r = h2 + 1;
  while (r <= sheetRows) {
    const a = cellValue(ws, r, C1.tradeDate);
    const f = cellValue(ws, r, C1.tranType);
    if (isDate(a) && isText(f)) {
      // line 1 → line 2 must follow immediately
      const n = r + 1;
      const a2 = cellValue(ws, n, C2.contractDate);
      const f2 = cellValue(ws, n, C2.tranId);
      const g2 = cellValue(ws, n, C2.currency);
      const line2ok = n <= sheetRows && isDate(a2) && f2 != null && /^\s*\d+\s*$/.test(String(f2));
      if (!line2ok) {
        missingLine2.push(r);
        r += 1;
        continue;
      }
      const sd = cellValue(ws, r, C1.settleDate);
      transactions.push({
        row: r,
        trade_date: isoFromUTC(a),
        settle_date: isDate(sd) ? isoFromUTC(sd) : null,
        contract_date: isoFromUTC(a2),
        type: String(f).trim(),
        investment_id: String(cellValue(ws, r, C1.investmentId) ?? '').trim(),
        description: String(cellValue(ws, r, C1.description) ?? '').trim(),
        custodian: String(cellValue(ws, r, C1.custodian) ?? '').trim(),
        quantity: toNum(cellValue(ws, r, C1.quantity)),
        price: toNum(cellValue(ws, r, C1.price)),
        sec_fee: toNum(cellValue(ws, r, C1.secFee)) ?? 0,
        amount: toNum(cellValue(ws, r, C1.amount)),
        book_amount: toNum(cellValue(ws, r, C1.bookAmount)),
        tran_id: String(f2).trim(),
        currency: g2 == null ? null : String(g2).trim(),
      });
      r += 2;
      continue;
    }
    if (rowIsEmpty(ws, r, maxCol)) {
      r += 1;
      continue;
    }
    // the Total row: "Total:" in Amount/SEC Fee area, grand total in Book Amount
    let isTotal = false;
    for (let c = 1; c <= maxCol; c++) {
      const v = cellValue(ws, r, c);
      if (typeof v === 'string' && v.trim() === 'Total:') isTotal = true;
    }
    if (isTotal) {
      total = toNum(cellValue(ws, r, C1.bookAmount));
      totalRow = r;
      r += 1;
      continue;
    }
    unexplained.push(r);
    r += 1;
  }

  // Sheet2 = report settings; only note the accounting-errors line if present
  let exceptions = null;
  const s2 = wb.getWorksheet('Sheet2');
  if (s2) {
    s2.eachRow((row) => {
      row.eachCell((c) => {
        const v = typeof c.value === 'string' ? c.value : null;
        if (v && /Exceptions:\s*\d+\s*Accounting Errors/i.test(v)) exceptions = v.trim();
      });
    });
  }

  const counts = { Buy: 0, Sell: 0, SpotFX: 0, other: 0 };
  for (const t of transactions) counts[t.type in counts ? t.type : 'other']++;
  const sumBook = transactions.reduce((s, t) => s + (t.book_amount ?? 0), 0);
  const cents = (x) => Math.round(x * 100);

  const validation = [
    {
      key: 'line2_follows',
      label: 'Every trade line has its second line',
      ok: missingLine2.length === 0,
      detail: missingLine2.length ? `Missing line 2 after rows ${missingLine2.slice(0, 10).join(', ')}` : `${transactions.length} of ${transactions.length}`,
    },
    {
      key: 'no_unexplained_rows',
      label: 'No unexplained rows',
      ok: unexplained.length === 0,
      detail: unexplained.length ? `Unexplained rows: ${unexplained.slice(0, 10).join(', ')}` : '0 unexplained rows',
    },
    {
      key: 'total_matches',
      label: 'Book Amount adds up to the sheet total',
      ok: total != null && cents(sumBook) === cents(total),
      detail: total == null ? 'No "Total:" row found' : `sum ${sumBook.toFixed(2)} vs sheet ${total.toFixed(2)}`,
    },
    {
      key: 'known_types',
      label: 'Only Buy, Sell and SpotFX rows',
      ok: counts.other === 0,
      detail: `${counts.Buy} Buy · ${counts.Sell} Sell · ${counts.SpotFX} SpotFX${counts.other ? ` · ${counts.other} other` : ''}`,
    },
  ];

  return {
    file: path.basename(file),
    fund,
    updatedThrough,
    period,
    sheetRows,
    headerRow: h1,
    totalRow,
    transactions,
    total,
    sumBook,
    counts,
    exceptions,
    validation,
  };
}

/** "10/29/2026" (US) → "2026-10-29" */
function usDate(s) {
  const m = String(s).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return s;
  return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

/** Throw a loud, readable error if any validation failed. Prints counts either way. */
export function assertValid(rep) {
  console.log(
    `Excel: ${rep.file} · ${rep.sheetRows} rows · ${rep.transactions.length} transactions ` +
      `(${rep.counts.Buy} Buy, ${rep.counts.Sell} Sell, ${rep.counts.SpotFX} SpotFX) · total ${rep.total?.toFixed(2)}`
  );
  if (rep.exceptions) console.log(`Excel Sheet2 note: ${rep.exceptions}`);
  const bad = rep.validation.filter((v) => !v.ok);
  for (const v of rep.validation) console.log(`  ${v.ok ? '✓' : '✗'} ${v.label} — ${v.detail}`);
  if (bad.length) {
    throw new BuildError(
      `The Excel file failed ${bad.length} check(s):\n` + bad.map((v) => `  ✗ ${v.label}: ${v.detail}`).join('\n') +
        `\nFix the file in data/raw/ (or the parser) and run again.`
    );
  }
}
