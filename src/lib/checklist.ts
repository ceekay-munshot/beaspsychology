// The client's notebook checks, phrased as GOOD habits for each side, so a higher share is always better.
// A buy is well placed when the market is nervous, after a fall, below its averages, and when the stock is
// cheap vs its own past; a sell is well placed in the opposite case (the same flip the label scoring uses).
import type { BaseRates, Check, Trade } from './types';
import type { MarketKey } from './palette';

export type Side = 'Buy' | 'Sell';

export interface Habit {
  key: string;
  side: Side;
  /** the row name, e.g. "Bought when the market was nervous (VIX above 15)" */
  label: string;
  /** shortest form, for the answer banner: "…came when {short}" */
  short: string;
  /** "What it means" words (each at most 6) when we did it more / less often than on a random day */
  good: string;
  bad: string;
  /** true = this trade followed the good habit, false = it did not, null = couldn't be compared */
  pred: (t: Trade, m: MarketKey) => boolean | null;
  reason: (t: Trade, m: MarketKey) => string | undefined;
  /** % of all trading days when the habit's condition held */
  random: (br: BaseRates, m: MarketKey) => number | null;
}

const v = (c: Check | undefined) => (c ? c.value : null);
const flip = (x: boolean | null | undefined) => (x == null ? null : !x);
const inv = (p: number | null | undefined) => (p == null ? null : 100 - p);
const mkt = (t: Trade, m: MarketKey) => t.checks.markets?.[m]?.up_3m ?? null;
const mktReason = (t: Trade, m: MarketKey) => t.checks.markets?.[m]?.reason ?? t.checks.reason;

type ValKey = 'pe_vs_3y' | 'pb_vs_3y' | 'pe_vs_5y' | 'pb_vs_5y';
const VALUE_ROWS: { key: ValKey; years: number; tag: string }[] = [
  { key: 'pe_vs_3y', years: 3, tag: 'P/E' },
  { key: 'pb_vs_3y', years: 3, tag: 'P/B' },
  { key: 'pe_vs_5y', years: 5, tag: 'P/E' },
  { key: 'pb_vs_5y', years: 5, tag: 'P/B' },
];

export const BUY_HABITS: Habit[] = [
  {
    key: 'nervous',
    side: 'Buy',
    label: 'Bought when the market was nervous (VIX above 15)',
    short: 'the market was nervous',
    good: 'Often bought when others were scared',
    bad: 'Tended to buy in calm markets',
    pred: (t) => v(t.checks.vix_above_15),
    reason: (t) => t.checks.vix_above_15?.reason,
    random: (b) => b.vix_above_15.pct,
  },
  {
    key: 'after_fall',
    side: 'Buy',
    label: 'Bought after the market had fallen in the last 3 months',
    short: 'the market had fallen',
    good: 'Often bought after the market fell',
    bad: 'Tended to buy after market rises',
    pred: (t, m) => flip(mkt(t, m)),
    reason: mktReason,
    random: (b, m) => inv(b.markets[m]?.up_3m.pct),
  },
  {
    key: 'below_100d',
    side: 'Buy',
    label: 'Bought when the price was below its 100-day average',
    short: 'the price had dipped',
    good: 'Often bought after the price dipped',
    bad: 'Tended to buy after price jumps',
    pred: (t) => flip(v(t.checks.above_100d)),
    reason: (t) => t.checks.above_100d?.reason,
    random: (b) => inv(b.stock.above_100d.pct),
  },
  {
    key: 'below_200d',
    side: 'Buy',
    label: 'Bought when the price was below its 200-day average',
    short: 'the price had dipped',
    good: 'Often bought after a long dip',
    bad: 'Tended to buy after long climbs',
    pred: (t) => flip(v(t.checks.above_200d)),
    reason: (t) => t.checks.above_200d?.reason,
    random: (b) => inv(b.stock.above_200d.pct),
  },
  ...VALUE_ROWS.map(
    (r): Habit => ({
      key: `cheap_${r.key}`,
      side: 'Buy',
      label: `Bought when the stock was cheap vs its last ${r.years} years (${r.tag})`,
      short: 'the stock was cheap',
      good: 'Often bought when it was cheap',
      bad: 'Tended to buy pricey stocks',
      pred: (t) => flip(v(t.checks[r.key])),
      reason: (t) => t.checks[r.key]?.reason,
      random: (b) => inv(b.stock[r.key].pct),
    })
  ),
];

export const SELL_HABITS: Habit[] = [
  {
    key: 'calm',
    side: 'Sell',
    label: 'Sold when the market was calm (VIX below 15)',
    short: 'the market was calm',
    good: 'Often sold when others felt safe',
    bad: 'Tended to sell in nervous markets',
    pred: (t) => flip(v(t.checks.vix_above_15)),
    reason: (t) => t.checks.vix_above_15?.reason,
    random: (b) => inv(b.vix_above_15.pct),
  },
  {
    key: 'after_rise',
    side: 'Sell',
    label: 'Sold after the market had gone up in the last 3 months',
    short: 'the market had gone up',
    good: 'Often sold after the market rose',
    bad: 'Tended to sell after market falls',
    pred: (t, m) => mkt(t, m),
    reason: mktReason,
    random: (b, m) => b.markets[m]?.up_3m.pct ?? null,
  },
  {
    key: 'above_100d',
    side: 'Sell',
    label: 'Sold when the price was above its 100-day average',
    short: 'the price had jumped',
    good: 'Often sold after the price jumped',
    bad: 'Tended to sell after price dips',
    pred: (t) => v(t.checks.above_100d),
    reason: (t) => t.checks.above_100d?.reason,
    random: (b) => b.stock.above_100d.pct,
  },
  {
    key: 'above_200d',
    side: 'Sell',
    label: 'Sold when the price was above its 200-day average',
    short: 'the price had jumped',
    good: 'Often sold after a long climb',
    bad: 'Tended to sell after long dips',
    pred: (t) => v(t.checks.above_200d),
    reason: (t) => t.checks.above_200d?.reason,
    random: (b) => b.stock.above_200d.pct,
  },
  ...VALUE_ROWS.map(
    (r): Habit => ({
      key: `pricey_${r.key}`,
      side: 'Sell',
      label: `Sold when the stock was expensive vs its last ${r.years} years (${r.tag})`,
      short: 'the stock was expensive',
      good: 'Often sold when it was pricey',
      bad: 'Tended to sell cheap stocks',
      pred: (t) => v(t.checks[r.key]),
      reason: (t) => t.checks[r.key]?.reason,
      random: (b) => b.stock[r.key].pct,
    })
  ),
];

export type Verdict = 'better' | 'same' | 'worse';
/** ✅ Better than chance if we did it ≥5 points more than on a random day; ❌ worse if ≥5 points less. */
export function verdictOf(did: number | null, random: number | null): Verdict | null {
  if (did == null || random == null) return null;
  const d = did - random;
  return d >= 5 ? 'better' : d <= -5 ? 'worse' : 'same';
}
export const VERDICT_WORDS: Record<Verdict, string> = { better: 'Better than chance', same: 'About the same', worse: 'Worse than chance' };
export const VERDICT_ICON: Record<Verdict, string> = { better: '✅', same: '➖', worse: '❌' };

/** Why a trade couldn't be compared, in plain words. */
export function skipKind(reason: string | undefined): 'new' | 'loss' {
  return reason && /losses|losing/i.test(reason) ? 'loss' : 'new';
}
