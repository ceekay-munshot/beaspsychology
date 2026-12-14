// data/stock-master.json: ISIN → NSE symbol, friendly name, Yahoo and Screener ids.
// Generated once, then hand-editable. Later runs only resolve NEW ISINs and never overwrite edits.
import path from 'node:path';
import { ROOT, readJson, writeJson, log, warn } from './util.mjs';
import { SAME_COMPANY, MANUAL_SYMBOLS } from './config.mjs';
import { yahooSearch, yahooChart } from './yahoo.mjs';
import { screenerLookup } from './screener.mjs';

export const MASTER_PATH = path.join(ROOT, 'data', 'stock-master.json');

/** Friendly short names a client would use. Used only when an ISIN is first added. */
const FRIENDLY = {
  ARVINDFASN: 'Arvind Fashions',
  ASTRAL: 'Astral',
  CSBBANK: 'CSB Bank',
  HDFCLIFE: 'HDFC Life',
  ICRA: 'ICRA',
  NAUKRI: 'Info Edge (Naukri)',
  KIMS: 'KIMS Hospitals',
  PVRINOX: 'PVR INOX',
  QUESS: 'Quess Corp',
  RELAXO: 'Relaxo Footwears',
  SAFARI: 'Safari Industries',
  ENDURANCE: 'Endurance Technologies',
  PDSL: 'PDS',
  ICICIBANK: 'ICICI Bank',
  TCS: 'TCS',
  '360ONE': '360 ONE WAM',
  ZENSARTECH: 'Zensar Technologies',
  POLYMED: 'Poly Medicure',
  GLOBUSSPR: 'Globus Spirits',
  CUB: 'City Union Bank',
  SBFC: 'SBFC Finance',
  LANDMARK: 'Landmark Cars',
  EUREKAFORB: 'Eureka Forbes',
  POLYCAB: 'Polycab',
  PERMAGN: 'Permanent Magnets',
  ENTERO: 'Entero Healthcare',
  E2E: 'E2E Networks',
  CMSINFO: 'CMS Info Systems',
  CREDITACC: 'CreditAccess Grameen',
  MANKIND: 'Mankind Pharma',
  SAMHI: 'SAMHI Hotels',
  VIPIND: 'VIP Industries',
  DIGITIDE: 'Digitide Solutions',
  INDUSINDBK: 'IndusInd Bank',
  TIINDIA: 'Tube Investments',
  RELIGARE: 'Religare Enterprises',
};

/** Fallback friendly name from a long legal name. */
function tidyName(s) {
  return String(s || '')
    .replace(/\b(Limited|Ltd\.?|LTD\.?|Pvt\.?|Private)\b/gi, '')
    .replace(/[.,]+\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b([A-Z])([A-Z]+)\b/g, (m, a, b) => (m.length <= 4 ? m : a + b.toLowerCase()));
}

function groupOf(isin) {
  return SAME_COMPANY.find((g) => g.isins.includes(isin)) ?? null;
}

export function loadMaster() {
  return readJson(MASTER_PATH, { _about: '', isins: {} });
}

/**
 * Make sure every ISIN in `items` ([{isin, description}]) is in the master. Only new ISINs are looked up.
 * Returns the master object (also written to disk when it changed).
 */
export async function updateMaster(items) {
  const master = loadMaster();
  master._about =
    'ISIN → company map. Hand-edit freely: the pipeline only adds NEW ISINs and never overwrites existing rows. ' +
    '"symbol" is the company (old and new ISINs of one company share it); "name" is the short display name.';
  master.isins ??= {};
  let changed = false;

  for (const { isin, description } of items) {
    if (master.isins[isin]) continue;
    log(`  stock master: resolving new ISIN ${isin} (${description})`);
    const grp = groupOf(isin);
    let code = MANUAL_SYMBOLS[isin] ?? null;
    let quotes = [];
    let longname = null;
    let boSymbol = null;
    if (!code) {
      try {
        quotes = await yahooSearch(isin);
      } catch (e) {
        warn(`Yahoo search failed for ${isin}: ${e.message}`);
      }
      const eq = quotes.find((q) => /\.(NS|BO)$/.test(q.symbol ?? ''));
      if (eq) {
        code = eq.symbol.replace(/\.(NS|BO)$/, '');
        longname = eq.longname ?? eq.shortname;
        if (eq.symbol.endsWith('.BO')) boSymbol = eq.symbol;
      }
    }
    if (!code && grp) code = grp.symbol;
    if (!code) {
      warn(`Could not resolve ${isin} (${description}) to a ticker — add it to data/stock-master.json by hand`);
      continue;
    }
    // ALWAYS try the NSE series first
    let ns = `${code}.NS`;
    const nsChart = await yahooChart(ns).catch(() => null);
    if (!nsChart) {
      warn(`${ns} has no Yahoo history for ${isin}; check data/stock-master.json`);
      ns = null;
    }
    const symbol = grp ? grp.symbol : code;
    let scr = null;
    try {
      scr = await screenerLookup(symbol);
    } catch (e) {
      warn(`Screener lookup failed for ${symbol}: ${e.message}`);
    }
    master.isins[isin] = {
      isin,
      symbol,
      name: FRIENDLY[symbol] ?? tidyName(longname ?? description),
      file_name: description,
      yahoo_ns: ns,
      yahoo_bo: boSymbol ?? `${code}.BO`,
      screener_id: scr?.id ?? null,
      screener_slug: scr?.slug ?? null,
      screener_url: scr?.url ?? null,
    };
    changed = true;
  }

  if (changed) {
    const sorted = Object.fromEntries(Object.entries(master.isins).sort((a, b) => a[1].symbol.localeCompare(b[1].symbol) || a[0].localeCompare(b[0])));
    master.isins = sorted;
    writeJson(MASTER_PATH, master, true);
    log(`  stock master: saved ${Object.keys(master.isins).length} ISINs`);
  }
  return master;
}

/** Companies (one per symbol) from the master, keeping the newest ISIN's ids. */
export function companiesFromMaster(master, isinsInUse) {
  const bySym = new Map();
  for (const isin of isinsInUse) {
    const row = master.isins[isin];
    if (!row) continue;
    if (!bySym.has(row.symbol)) bySym.set(row.symbol, { symbol: row.symbol, name: row.name, isins: [], rows: [] });
    const c = bySym.get(row.symbol);
    c.isins.push(isin);
    c.rows.push(row);
  }
  for (const c of bySym.values()) {
    // prefer a row that has an NSE symbol / screener id (the newest ISIN usually does)
    const best = [...c.rows].reverse().find((r) => r.yahoo_ns) ?? c.rows[c.rows.length - 1];
    c.yahoo_ns = best.yahoo_ns;
    c.yahoo_bo = best.yahoo_bo;
    c.screener_id = c.rows.map((r) => r.screener_id).find(Boolean) ?? null;
    c.screener_url = c.rows.map((r) => r.screener_url).find(Boolean) ?? null;
    c.name = best.name;
    delete c.rows;
  }
  return bySym;
}
