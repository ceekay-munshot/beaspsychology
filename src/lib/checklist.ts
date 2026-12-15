// The client's notebook checks, as rows for the Buys vs Sells butterfly.
import type { BaseRates, Trade } from './types';
import type { MarketKey } from './palette';

export type Group = 'Price trend' | 'Price tag' | 'Market mood';

export interface CheckRow {
  key: string;
  group: Group;
  label: string;
  /** condition for plain sentences: "…when the stock was pricey" */
  cond: string;
  /** shortest form, for the ≤10-word answer banner */
  short: string;
  /** plain clause for hover sentences: "…were made when {say}" */
  say: string;
  pred: (t: Trade, m: MarketKey) => boolean | null;
  reason: (t: Trade, m: MarketKey) => string | undefined;
  normal: (br: BaseRates, m: MarketKey) => number | null;
}

const v = (c: { value: boolean | null } | undefined) => (c ? c.value : null);

export const CHECK_ROWS: CheckRow[] = [
  {
    key: 'above_100d',
    say: 'the price was above its 100-day average',
    short: 'the price had run up',
    group: 'Price trend',
    label: 'Above 100-day average price',
    cond: 'the price was above its 100-day average',
    pred: (t) => v(t.checks.above_100d),
    reason: (t) => t.checks.above_100d?.reason,
    normal: (b) => b.stock.above_100d.pct,
  },
  {
    key: 'above_200d',
    say: 'the price was above its 200-day average',
    short: 'the price had run up',
    group: 'Price trend',
    label: 'Above 200-day average price',
    cond: 'the price was above its 200-day average',
    pred: (t) => v(t.checks.above_200d),
    reason: (t) => t.checks.above_200d?.reason,
    normal: (b) => b.stock.above_200d.pct,
  },
  {
    key: 'pe_vs_3y',
    say: 'the price tag (P/E) was above its 3-year average',
    short: 'the stock was pricey',
    group: 'Price tag',
    label: 'Price tag (P/E) above 3-yr average',
    cond: 'the stock was pricey',
    pred: (t) => v(t.checks.pe_vs_3y),
    reason: (t) => t.checks.pe_vs_3y?.reason,
    normal: (b) => b.stock.pe_vs_3y.pct,
  },
  {
    key: 'pb_vs_3y',
    say: 'price-to-book (P/B) was above its 3-year average',
    short: 'the stock was pricey',
    group: 'Price tag',
    label: 'Price-to-book (P/B) above 3-yr average',
    cond: 'the stock was pricey on book value',
    pred: (t) => v(t.checks.pb_vs_3y),
    reason: (t) => t.checks.pb_vs_3y?.reason,
    normal: (b) => b.stock.pb_vs_3y.pct,
  },
  {
    key: 'pe_vs_5y',
    say: 'the price tag (P/E) was above its 5-year average',
    short: 'the stock was pricey',
    group: 'Price tag',
    label: 'Price tag (P/E) above 5-yr average',
    cond: 'the stock was pricey',
    pred: (t) => v(t.checks.pe_vs_5y),
    reason: (t) => t.checks.pe_vs_5y?.reason,
    normal: (b) => b.stock.pe_vs_5y.pct,
  },
  {
    key: 'pb_vs_5y',
    say: 'price-to-book (P/B) was above its 5-year average',
    short: 'the stock was pricey',
    group: 'Price tag',
    label: 'Price-to-book (P/B) above 5-yr average',
    cond: 'the stock was pricey on book value',
    pred: (t) => v(t.checks.pb_vs_5y),
    reason: (t) => t.checks.pb_vs_5y?.reason,
    normal: (b) => b.stock.pb_vs_5y.pct,
  },
  {
    key: 'vix_above_15',
    say: 'the fear meter was above 15',
    short: 'the market was scared',
    group: 'Market mood',
    label: 'Fear meter (VIX) above 15',
    cond: 'the market was scared',
    pred: (t) => v(t.checks.vix_above_15),
    reason: (t) => t.checks.vix_above_15?.reason,
    normal: (b) => b.vix_above_15.pct,
  },
  {
    key: 'vix_below_15',
    say: 'the fear meter was below 15',
    short: 'the market was calm',
    group: 'Market mood',
    label: 'Fear meter (VIX) below 15',
    cond: 'the market was calm',
    pred: (t) => {
      const x = v(t.checks.vix_above_15);
      return x == null ? null : !x;
    },
    reason: (t) => t.checks.vix_above_15?.reason,
    normal: (b) => (b.vix_above_15.pct == null ? null : 100 - b.vix_above_15.pct),
  },
  {
    key: 'market_up_3m',
    say: 'the market had risen over the 3 months before',
    short: 'the market had risen',
    group: 'Market mood',
    label: 'Market rose in the 3 months before',
    cond: 'the market had been rising',
    pred: (t, m) => t.checks.markets?.[m]?.up_3m ?? null,
    reason: (t, m) => t.checks.markets?.[m]?.reason ?? t.checks.reason,
    normal: (b, m) => b.markets[m]?.up_3m.pct ?? null,
  },
];

/** "Higher than normal = we bought more often when the stock was pricey" */
export function plainLine(side: 'Buy' | 'Sell', pct: number | null, normal: number | null, cond: string): string {
  if (pct == null || normal == null) return 'Not enough trades to compare with a normal day';
  const verb = side === 'Buy' ? 'bought' : 'sold';
  const d = pct - normal;
  if (Math.abs(d) < 3) return `About normal = we ${verb} as often as usual when ${cond}`;
  return d > 0 ? `Higher than normal = we ${verb} more often when ${cond}` : `Lower than normal = we ${verb} less often when ${cond}`;
}
