// "Normal day" markers (§10): how often each condition was true on ordinary trading days
// over the fund's life (first trade → last trade).
import { idxOnOrBefore, pctChange } from './series.mjs';
import { valuationCheck } from './checks.mjs';
import { round } from './util.mjs';
import { VIX_LINE } from './config.mjs';

const share = (arr) => {
  const v = arr.filter((x) => x != null);
  return v.length ? { pct: round((v.filter(Boolean).length / v.length) * 100, 1), days: v.length } : { pct: null, days: 0 };
};

function daysIn(dates, from, to) {
  const out = [];
  for (let i = 0; i < dates.length; i++) if (dates[i] >= from && dates[i] <= to) out.push(i);
  return out;
}

/** VIX > 15 and market-up-3m shares. */
export function marketBaseRates(idx, from, to) {
  const vixDays = daysIn(idx.vix.dates, from, to);
  const out = { vix_above_15: share(vixDays.map((i) => idx.vix.close[i] > VIX_LINE)), markets: {} };
  for (const [m, s] of Object.entries(idx.markets)) {
    if (!s) continue;
    const days = daysIn(s.dates, from, to);
    out.markets[m] = {
      up_3m: share(days.map((i) => (i >= 63 ? pctChange(s.close[i - 63], s.close[i]) > 0 : null))),
      above_200d: share(days.map((i) => (s.sma200[i] == null ? null : s.close[i] > s.sma200[i]))),
    };
  }
  return out;
}

/** Per-company shares for the six stock checks, on that company's own trading days in [from, to]. */
export function companyBaseRates(stock, val, from, to) {
  if (!stock) return null;
  const days = daysIn(stock.dates, from, to);
  const keys = { above_100d: [], above_200d: [], pe_vs_3y: [], pe_vs_5y: [], pb_vs_3y: [], pb_vs_5y: [] };
  // valuation checks change weekly at most → evaluate once per distinct week-ending value for speed
  const memo = new Map();
  const valAt = (kind, years, D) => {
    const k = `${kind}|${years}|${D}`;
    if (!memo.has(k)) memo.set(k, valuationCheck(val?.[kind], D, years).value ?? null);
    return memo.get(k);
  };
  for (const i of days) {
    const D = stock.dates[i];
    keys.above_100d.push(stock.sma100[i] == null ? null : stock.close[i] > stock.sma100[i]);
    keys.above_200d.push(stock.sma200[i] == null ? null : stock.close[i] > stock.sma200[i]);
    keys.pe_vs_3y.push(valAt('pe', 3, D));
    keys.pe_vs_5y.push(valAt('pe', 5, D));
    keys.pb_vs_3y.push(valAt('pb', 3, D));
    keys.pb_vs_5y.push(valAt('pb', 5, D));
  }
  return Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, share(v)]));
}

/** Simple mean across companies of each per-company share. */
export function meanOfCompanies(perCompany) {
  const keys = ['above_100d', 'above_200d', 'pe_vs_3y', 'pe_vs_5y', 'pb_vs_3y', 'pb_vs_5y'];
  const out = {};
  for (const k of keys) {
    const vals = Object.values(perCompany)
      .map((c) => c?.[k]?.pct)
      .filter((x) => x != null);
    out[k] = { pct: vals.length ? round(vals.reduce((a, b) => a + b, 0) / vals.length, 1) : null, companies: vals.length };
  }
  return out;
}
