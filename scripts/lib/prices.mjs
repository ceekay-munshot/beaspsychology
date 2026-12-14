// Company price series (NSE first, BSE backfill before NSE history began) and split handling.
import { yahooChart } from './yahoo.mjs';
import { idxOnOrBefore, sma } from './series.mjs';
import { warn, log, addDays } from './util.mjs';

const BACKFILL_TRADING_DAYS = 300;

/**
 * Build one daily close series for a company.
 * Returns { dates, close, sma100, sma200, splits, exchange: 'NSE'|'NSE+BSE'|'BSE', ns_first, bo_first, backfill_days, warnings[] } or null.
 */
export async function loadCompanySeries(company, firstTrade) {
  const ns = company.yahoo_ns ? await yahooChart(company.yahoo_ns) : null;
  let dates = ns ? [...ns.dates] : [];
  let close = ns ? [...ns.close] : [];
  let splits = ns ? [...ns.splits] : [];
  let exchange = ns ? 'NSE' : null;
  let bo_first = null;
  let backfill = 0;
  const corrections = [];

  const before = ns ? Math.max(0, idxOnOrBefore(ns.dates, firstTrade) + 1) : 0;
  if (!ns || before < BACKFILL_TRADING_DAYS) {
    const bo = company.yahoo_bo ? await yahooChart(company.yahoo_bo).catch(() => null) : null;
    if (bo) {
      bo_first = bo.firstDate;
      const cut = ns ? ns.firstDate : '9999-12-31';
      const pre = [];
      for (let i = 0; i < bo.dates.length && bo.dates[i] < cut; i++) pre.push(i);
      if (pre.length) {
        // check the two exchanges line up where they overlap (same split basis)
        let scale = 1;
        if (ns) {
          const j = idxOnOrBefore(bo.dates, ns.firstDate);
          const k = bo.dates[j] === ns.firstDate ? j : -1;
          if (k >= 0) {
            const ratio = ns.close[0] / bo.close[k];
            if (Math.abs(ratio - 1) > 0.05) {
              warn(`${company.symbol}: BSE and NSE prices differ by ${((ratio - 1) * 100).toFixed(1)}% where they meet; BSE history rescaled`);
              scale = ratio;
              corrections.push({
                symbol: company.symbol,
                date: ns.firstDate,
                factor: +ratio.toFixed(4),
                kind: 'bse_rescale',
                reason: `BSE prices before NSE listing rescaled to meet NSE (they differed by ${((ratio - 1) * 100).toFixed(1)}%)`,
              });
            }
          }
        }
        dates = [...pre.map((i) => bo.dates[i]), ...dates];
        close = [...pre.map((i) => bo.close[i] * scale), ...close];
        backfill = pre.length;
        exchange = ns ? 'NSE+BSE' : 'BSE';
        // splits seen only on BSE (before NSE history) still matter for old fills
        for (const s of bo.splits) {
          if (!splits.some((x) => Math.abs(Date.parse(x.date) - Date.parse(s.date)) < 5 * 86400000)) splits.push(s);
        }
        splits.sort((a, b) => a.date.localeCompare(b.date));
        log(`    ${company.symbol}: added ${pre.length} BSE days before NSE history (${bo.firstDate} → ${addDays(cut, -1)})`);
      }
    }
  }
  if (!dates.length) return null;
  return {
    dates,
    close,
    sma100: sma(close, 100),
    sma200: sma(close, 200),
    splits,
    exchange,
    ns_first: ns?.firstDate ?? null,
    bo_first,
    backfill_days: backfill,
    corrections,
    first: dates[0],
    last: dates[dates.length - 1],
  };
}

/** Load an index series (market, VIX or sector) with its 200-day average. */
export async function loadIndex(symbol) {
  const s = await yahooChart(symbol);
  if (!s) return null;
  return { symbol, dates: s.dates, close: s.close, sma200: sma(s.close, 200), first: s.firstDate, last: s.lastDate };
}

const CLEAN_FACTORS = [1.25, 4 / 3, 1.5, 2, 2.5, 3, 4, 5, 10];

/**
 * Yahoo's split list is sometimes incomplete (e.g. a bonus and a split on the same day listed as one 2:1).
 * For trades between two splits, compare the split-adjusted trade price with Yahoo's close that day.
 * If they are consistently off by a clean factor (2×, 4×…), fold that factor into the split that follows.
 * Mutates stock.splits; returns structured correction records.
 */
export function calibrateSplits(symbol, decisions, stock) {
  const notes = [];
  if (!stock?.splits?.length) return notes;
  const splits = stock.splits;
  const factorAfter = (date) => splits.reduce((f, s) => (s.date > date ? f * s.ratio : f), 1);
  for (let k = splits.length - 1; k >= 0; k--) {
    const sp = splits[k];
    const prev = k > 0 ? splits[k - 1].date : '0000-00-00';
    const group = decisions.filter((d) => d.trade_date < sp.date && d.trade_date >= prev && d.trade_date >= stock.first && d.avg_price);
    if (!group.length) continue;
    const ratios = group
      .map((d) => d.avg_price / factorAfter(d.trade_date) / stock.close[idxOnOrBefore(stock.dates, d.trade_date)])
      .sort((a, b) => a - b);
    const r = ratios[Math.floor(ratios.length / 2)];
    if (Math.abs(r - 1) <= 0.15) continue;
    const m = CLEAN_FACTORS.find((f) => Math.abs(r / f - 1) < 0.05);
    if (!m) {
      warn(`${symbol}: trades before ${sp.date} are ${r.toFixed(2)}× Yahoo's close — not a clean split factor, left as is`);
      continue;
    }
    const before = sp.text ?? String(sp.ratio);
    const yahooFactor = sp.ratio;
    sp.ratio *= m;
    sp.yahoo_ratio = yahooFactor;
    sp.text = `${before} (×${m % 1 ? m.toFixed(2) : m} from trade prices)`;
    sp.calibrated = true;
    const reason = `Yahoo lists only a ${before} split here, but even after that the ${group.length} earlier trades sat at ${m}× Yahoo's price — most likely a bonus and a split on the same day`;
    warn(`${symbol}: ${reason}; used a total factor of ${+sp.ratio.toFixed(4)} on ${sp.date}`);
    notes.push({ symbol, date: sp.date, yahoo_factor: yahooFactor, factor: +sp.ratio.toFixed(4), kind: 'corrected', reason, trades: group.length });
  }
  return notes;
}
