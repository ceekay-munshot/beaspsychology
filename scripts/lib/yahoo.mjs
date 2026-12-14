// Yahoo Finance (free, no key): ISIN search and daily price history with split events.
import fs from 'node:fs';
import { httpGet, cachePath, cacheAgeHours, readJson, writeJson, isoToUnix, unixToIso, todayIso } from './util.mjs';
import { PRICE_START } from './config.mjs';
const IST = 19800; // seconds; Yahoo daily bars are stamped at 09:15 IST

/** Search Yahoo by ISIN (cached forever). Returns the quotes array. */
export async function yahooSearch(q) {
  const p = cachePath('yahoo-search', q);
  const hit = readJson(p);
  if (hit) return hit;
  const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=3&newsCount=0`;
  const { status, text } = await httpGet(url, { gapMs: 250 });
  if (status !== 200) throw new Error(`Yahoo search ${q}: HTTP ${status}`);
  const quotes = (JSON.parse(text).quotes ?? []).map((x) => ({
    symbol: x.symbol,
    exchange: x.exchange,
    shortname: x.shortname,
    longname: x.longname,
    quoteType: x.quoteType,
    sector: x.sector ?? null,
    industry: x.industry ?? null,
  }));
  writeJson(p, quotes);
  return quotes;
}

/**
 * Daily history for a Yahoo symbol from PRICE_START to today.
 * Returns { symbol, dates[], close[], splits:[{date, ratio}], firstDate, lastDate } or null if the symbol has no data.
 * Cached in data/cache/yahoo/; refreshed when older than maxAgeHours.
 */
export async function yahooChart(symbol, { start = PRICE_START, maxAgeHours = 18 } = {}) {
  const p = cachePath('yahoo', `${symbol}|${start}`);
  if (cacheAgeHours(p) < maxAgeHours) return readJson(p);
  const p1 = isoToUnix(start);
  const p2 = Math.floor(Date.now() / 1000) + 86400;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${p1}&period2=${p2}&interval=1d&events=split`;
  let res;
  try {
    res = await httpGet(url, { gapMs: 250 });
  } catch (e) {
    // network failure: fall back to a stale cache rather than failing the build
    if (fs.existsSync(p)) return readJson(p);
    throw e;
  }
  let out = null;
  if (res.status === 200) {
    const j = JSON.parse(res.text);
    const r = j?.chart?.result?.[0];
    if (r && Array.isArray(r.timestamp) && r.timestamp.length) {
      const q = r.indicators?.quote?.[0] ?? {};
      const dates = [];
      const close = [];
      const seen = new Set();
      for (let i = 0; i < r.timestamp.length; i++) {
        const c = q.close?.[i];
        if (c == null || !isFinite(c) || c <= 0) continue;
        const d = unixToIso(r.timestamp[i] + IST);
        if (seen.has(d)) {
          close[close.length - 1] = c; // same day twice (live bar) → keep the last
          continue;
        }
        seen.add(d);
        dates.push(d);
        close.push(c);
      }
      const splits = Object.values(r.events?.splits ?? {})
        .map((s) => ({ date: unixToIso(s.date + IST), ratio: s.numerator / s.denominator, text: s.splitRatio }))
        .filter((s) => isFinite(s.ratio) && s.ratio > 0 && s.ratio !== 1)
        .sort((a, b) => a.date.localeCompare(b.date));
      if (dates.length) {
        out = {
          symbol,
          exchange: r.meta?.exchangeName ?? null,
          currency: r.meta?.currency ?? null,
          dates,
          close,
          splits,
          firstDate: dates[0],
          lastDate: dates[dates.length - 1],
          fetched: todayIso(),
        };
      }
    }
  } else if (res.status !== 404 && res.status !== 400) {
    if (fs.existsSync(p)) return readJson(p);
    throw new Error(`Yahoo chart ${symbol}: HTTP ${res.status}`);
  }
  writeJson(p, out);
  return out;
}

/** Cumulative split factor for a trade on `date`: product of ratios of splits strictly after that date. */
export function splitFactorAfter(splits, date) {
  let f = 1;
  for (const s of splits ?? []) if (s.date > date) f *= s.ratio;
  return f;
}
