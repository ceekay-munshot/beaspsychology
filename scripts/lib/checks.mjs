// The checks for every decision (§8) and the traffic-light label (§9).
import { idxOnOrBefore, pctChange, positionMeter, positionBand, weeklyAt, meanBetween } from './series.mjs';
import { addYears, addDays, daysBetween, round } from './util.mjs';
import { HORIZONS, MARKETS, VIX_LINE } from './config.mjs';
import { splitFactorAfter } from './yahoo.mjs';

export const REASONS = {
  prelisting: 'Bought before the stock was listed',
  noPrice: 'No price history for this stock',
  tooNew100: 'Too new to judge (under 100 days of prices)',
  tooNew200: 'Too new to judge (under 200 days of prices)',
  tooNewVal: 'Company too new: less than 1 year of history',
  noVal: 'No price tag history for this company',
  loss: 'Price tag not meaningful (company was making losses)',
  noIndex: 'No index data for this date',
  tooNew3m: 'Too new to judge (under 3 months of index data)',
  future: 'Not enough time has passed yet',
};

/** At least this much positive history (52 weeks) before the trade date, or the check is skipped. */
export const MIN_HISTORY_DAYS = 364;
/** History that starts within this many days of the window start counts as the full period. */
const FULL_PERIOD_SLACK_DAYS = 120;

/**
 * One valuation check: value on D vs the mean of the positive weekly values in (D − years, D].
 * - Less than 52 weeks of positive history before D → skipped ("company too new").
 * - At least 52 weeks → compared with whatever history exists, up to `years`; when that is shorter than
 *   the full period the result carries `short_months` (months of history used).
 * - Losses: skipped when the latest positive value is not recent (the company was making losses on D).
 * The same function feeds the "random day" numbers, so both sides of the comparison follow one rule.
 */
export function valuationCheck(points, D, years) {
  if (!points || !points.length) return { value: null, reason: REASONS.noVal };
  const first = points[0][0];
  if (first > D || daysBetween(first, D) < MIN_HISTORY_DAYS) return { value: null, reason: REASONS.tooNewVal, history_from: first };
  const k = weeklyAt(points, D);
  if (k < 0) return { value: null, reason: REASONS.tooNewVal };
  // weekly data: the latest positive value must be recent, else the company had losses on D
  if (daysBetween(points[k][0], D) > 21) return { value: null, reason: REASONS.loss };
  const start = addYears(D, -years);
  const now = points[k][1];
  const avg = meanBetween(points, start, D);
  if (avg == null) return { value: null, reason: REASONS.tooNewVal };
  const out = { value: now > avg, now: round(now, 2), avg: round(avg, 2) };
  if (first > addDays(start, FULL_PERIOD_SLACK_DAYS)) out.short_months = Math.round(daysBetween(first, D) / 30.44);
  return out;
}

function techCheck(series, i, n) {
  const avg = n === 100 ? series.sma100[i] : series.sma200[i];
  if (avg == null) return { value: null, reason: n === 100 ? REASONS.tooNew100 : REASONS.tooNew200 };
  return { value: series.close[i] > avg, close: round(series.close[i], 2), avg: round(avg, 2) };
}

/**
 * Compute every check for one decision.
 * @param d decision; @param stock company series; @param val {pe, pb} weekly points
 * @param idx { vix, markets: {key: series} }
 */
export function computeChecks(d, stock, val, idx) {
  const D = d.trade_date;
  const c = { prelisting: false };
  const nullAll = (reason) => {
    c.reason = reason;
    for (const k of ['above_100d', 'above_200d', 'pe_vs_3y', 'pe_vs_5y', 'pb_vs_3y', 'pb_vs_5y']) c[k] = { value: null, reason };
    c.vix = null;
    c.vix_above_15 = { value: null, reason };
    c.markets = Object.fromEntries(Object.keys(MARKETS).map((m) => [m, { up_3m: null, change_3m: null, above_200d: null, reason }]));
    c.position = null;
    c.position_band = null;
    c.position_partial = null;
    c.after = Object.fromEntries(Object.keys(HORIZONS).map((h) => [h, null]));
    c.after_reason = reason;
  };

  if (!stock) {
    nullAll(REASONS.noPrice);
    return c;
  }
  if (stock.first > D) {
    c.prelisting = true;
    nullAll(REASONS.prelisting);
    c.listed_on = stock.first;
    return c;
  }

  const i = idxOnOrBefore(stock.dates, D);
  c.price_date = stock.dates[i];
  c.close = round(stock.close[i], 2);
  c.above_100d = techCheck(stock, i, 100);
  c.above_200d = techCheck(stock, i, 200);
  c.pe_vs_3y = valuationCheck(val?.pe, D, 3);
  c.pe_vs_5y = valuationCheck(val?.pe, D, 5);
  c.pb_vs_3y = valuationCheck(val?.pb, D, 3);
  c.pb_vs_5y = valuationCheck(val?.pb, D, 5);

  // market fear meter
  const vi = idxOnOrBefore(idx.vix.dates, D);
  c.vix = vi >= 0 ? round(idx.vix.close[vi], 2) : null;
  c.vix_above_15 = vi >= 0 ? { value: idx.vix.close[vi] > VIX_LINE } : { value: null, reason: REASONS.noIndex };

  // the three markets
  c.markets = {};
  for (const [m, s] of Object.entries(idx.markets)) {
    const k = s ? idxOnOrBefore(s.dates, D) : -1;
    if (k < 0) {
      c.markets[m] = { up_3m: null, change_3m: null, above_200d: null, reason: REASONS.noIndex };
      continue;
    }
    const ch = k >= 63 ? pctChange(s.close[k - 63], s.close[k]) : null;
    c.markets[m] = {
      up_3m: ch == null ? null : ch > 0,
      change_3m: round(ch, 2),
      above_200d: s.sma200[k] == null ? null : s.close[k] > s.sma200[k],
      ...(ch == null ? { reason: REASONS.tooNew3m } : {}),
    };
  }

  // buy-the-dip meter
  const pm = positionMeter(stock.close, i, 63);
  c.position = round(pm.position, 1);
  c.position_band = positionBand(pm.position);
  c.position_partial = pm.partial;

  // what happened next
  c.after = {};
  for (const [h, n] of Object.entries(HORIZONS)) {
    if (i + n >= stock.close.length) {
      c.after[h] = null;
      continue;
    }
    const endDate = stock.dates[i + n];
    const stockCh = pctChange(stock.close[i], stock.close[i + n]);
    const mk = {};
    for (const [m, s] of Object.entries(idx.markets)) {
      const a = s ? idxOnOrBefore(s.dates, D) : -1;
      const b = s ? idxOnOrBefore(s.dates, endDate) : -1;
      const mc = a >= 0 && b >= 0 ? pctChange(s.close[a], s.close[b]) : null;
      mk[m] = { change: round(mc, 2), beat_market: mc == null ? null : round(stockCh - mc, 2) };
    }
    c.after[h] = { end_date: endDate, stock: round(stockCh, 2), markets: mk };
    if (d.side === 'Sell') c.after[h].verdict = stockCh < 0 ? 'It fell (good sell)' : 'It kept rising (sold early)';
  }
  if (Object.values(c.after).every((x) => x == null)) c.after_reason = REASONS.future;
  return c;
}

/** Split-adjust each fill: Yahoo closes are split-adjusted, the file's prices are not. */
export function adjustFills(d, splits) {
  for (const f of d.fills) {
    const factor = splitFactorAfter(splits, d.trade_date);
    f.split_factor = round(factor, 6);
    f.price_adj = f.price == null ? null : round(f.price / factor, 4);
    f.qty_adj = f.qty == null ? null : round(f.qty * factor, 4);
  }
  const qa = d.fills.reduce((s, f) => s + (f.qty_adj ?? 0), 0);
  d.qty_adj = round(qa, 4);
  d.avg_price_adj = qa ? round(d.value_inr / qa, 4) : null;
}

const SIGN_TEXT = {
  Buy: {
    below_100d: ['Below its 100-day average price', 'Above its 100-day average price'],
    below_200d: ['Below its 200-day average price', 'Above its 200-day average price'],
    pe_low: ['Price tag (P/E) below its usual level', 'Price tag (P/E) above its usual level'],
    pb_low: ['Price-to-book (P/B) below its usual level', 'Price-to-book (P/B) above its usual level'],
    vix_high: ['Market fear meter (VIX) above 15', 'Market fear meter (VIX) at 15 or below'],
    market_fell: ['Market fell in the 3 months before', 'Market rose in the 3 months before'],
  },
  Sell: {
    below_100d: ['Above its 100-day average price', 'Below its 100-day average price'],
    below_200d: ['Above its 200-day average price', 'Below its 200-day average price'],
    pe_low: ['Price tag (P/E) above its usual level', 'Price tag (P/E) below its usual level'],
    pb_low: ['Price-to-book (P/B) above its usual level', 'Price-to-book (P/B) below its usual level'],
    vix_high: ['Market fear meter (VIX) at 15 or below', 'Market fear meter (VIX) above 15'],
    market_fell: ['Market rose in the 3 months before', 'Market fell in the 3 months before'],
  },
};

/** Cut-offs: green = at least two-thirds of answerable signs good, red = one-third or fewer, else Mixed. */
export const GREEN_AT = 0.66;
export const RED_AT = 0.34;
export const PRELISTING_TEXT = 'Bought before listing (IPO)';

const pick = (a, b) => (a?.value != null ? a.value : b?.value != null ? b.value : null);

/** Traffic-light label for one decision under one market (§9, cut-offs revised: ≥0.66 green, ≤0.34 red). */
export function trafficLight(d, c, market) {
  if (c.prelisting) return { label: 'not_enough_data', text: PRELISTING_TEXT, score: null, met: [], missed: [], answerable: 0 };
  if (!c.above_100d) return { label: 'not_enough_data', text: 'Not enough data', score: null, met: [], missed: [], answerable: 0 };
  // "condition true" values for a BUY's good sign; a SELL's good sign is the opposite
  const raw = {
    below_100d: c.above_100d.value == null ? null : !c.above_100d.value,
    below_200d: c.above_200d.value == null ? null : !c.above_200d.value,
    pe_low: (() => {
      const v = pick(c.pe_vs_3y, c.pe_vs_5y);
      return v == null ? null : !v;
    })(),
    pb_low: (() => {
      const v = pick(c.pb_vs_3y, c.pb_vs_5y);
      return v == null ? null : !v;
    })(),
    vix_high: c.vix_above_15?.value ?? null,
    market_fell: c.markets?.[market]?.up_3m == null ? null : !c.markets[market].up_3m,
  };
  const met = [],
    missed = [];
  for (const [k, v] of Object.entries(raw)) {
    if (v == null) continue;
    const good = d.side === 'Buy' ? v : !v;
    const [yes, no] = SIGN_TEXT[d.side][k];
    (good ? met : missed).push(good ? yes : no);
  }
  const answerable = met.length + missed.length;
  if (answerable < 3) return { label: 'not_enough_data', text: 'Not enough data', score: null, met, missed, answerable };
  const score = met.length / answerable;
  let label, text;
  if (score >= GREEN_AT) {
    label = 'green';
    text = d.side === 'Buy' ? 'Well-timed buy' : 'Well-timed sell';
  } else if (score <= RED_AT) {
    label = 'red';
    text = d.side === 'Buy' ? 'Poorly timed buy' : 'Poorly timed sell';
  } else {
    label = 'amber';
    text = 'Mixed';
  }
  return { label, text, score: round(score, 3), met, missed, answerable };
}
