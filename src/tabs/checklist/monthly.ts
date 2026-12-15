// Month-level aggregation shared by the By Month heatmap and its bar chart.
import type { MarketFile, Trade } from '../../lib/types';
import type { MarketKey } from '../../lib/palette';
import { plainTag } from '../../lib/words';

export interface SideAgg {
  count: number;
  amount: number;
}
export interface CoAgg {
  name: string;
  buys: number;
  sells: number;
  amount: number;
}
export interface MonthAgg {
  year: number;
  month: number; // 1..12, 0 = whole year
  buy: SideAgg;
  sell: SideAgg;
  cos: Map<string, CoAgg>;
  /** tagged trades in the period, e.g. "SBFC Finance: Bought before listing (IPO)" */
  notes: string[];
}

const empty = (year: number, month: number): MonthAgg => ({ year, month, buy: { count: 0, amount: 0 }, sell: { count: 0, amount: 0 }, cos: new Map(), notes: [] });

/** key "2024-3" (month) or "2024-0" (year total) → aggregate */
export function aggregate(trades: Trade[], amountOf: (t: Trade) => number): Map<string, MonthAgg> {
  const out = new Map<string, MonthAgg>();
  const add = (k: string, y: number, m: number, t: Trade) => {
    if (!out.has(k)) out.set(k, empty(y, m));
    const a = out.get(k)!;
    const side = t.side === 'Buy' ? a.buy : a.sell;
    const amt = amountOf(t);
    side.count += 1;
    side.amount += amt;
    const c = a.cos.get(t.company) ?? { name: t.name, buys: 0, sells: 0, amount: 0 };
    if (t.side === 'Buy') c.buys += 1;
    else c.sells += 1;
    c.amount += amt;
    a.cos.set(t.company, c);
    for (const tag of t.tags ?? []) a.notes.push(`${t.name}: ${plainTag(tag.kind, tag.text)}`);
  };
  for (const t of trades) {
    add(`${t.year}-${t.month}`, t.year, t.month, t);
    add(`${t.year}-0`, t.year, 0, t);
  }
  return out;
}

export function topCompanies(a: MonthAgg | undefined, n = 5): CoAgg[] {
  if (!a) return [];
  return [...a.cos.values()].sort((x, y) => y.amount - x.amount || y.buys + y.sells - (x.buys + x.sells)).slice(0, n);
}

/** Last close on or before a date (binary search over the market file's dates). */
function closeOnOrBefore(dates: string[], close: (number | null)[], d: string): { date: string; close: number } | null {
  let lo = 0,
    hi = dates.length - 1,
    ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] <= d) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  for (let i = ans; i >= 0; i--) if (close[i] != null) return { date: dates[i], close: close[i] as number };
  return null;
}

const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);

/** % move of a market over a calendar month (m = 1..12) or a whole year (m = 0). */
export function marketMove(market: MarketFile, key: MarketKey, y: number, m: number): number | null {
  const s = market.markets[key];
  if (!s) return null;
  const startRef = m === 0 ? `${y - 1}-12-31` : m === 1 ? `${y - 1}-12-31` : lastDay(y, m - 1);
  const endRef = m === 0 ? `${y}-12-31` : lastDay(y, m);
  const a = closeOnOrBefore(market.dates, s.close, startRef);
  const b = closeOnOrBefore(market.dates, s.close, endRef);
  if (!a || !b || b.date <= a.date) return null;
  // the period must actually have started inside our data
  const periodStart = m === 0 ? `${y}-01-01` : `${y}-${String(m).padStart(2, '0')}-01`;
  if (b.date < periodStart) return null;
  return (b.close / a.close - 1) * 100;
}
