// "What the dashboard tells us": the main conclusions, worked out live from the same models the cards use,
// so an insight can never disagree with its proof. Each one names the tab and the card (or row) that proves it.
// Imports are type-only or explicit .ts paths so the Node test can load this file.
import type { BaseRates, Flow, Trade } from './types';
import type { MarketKey } from './palette';
import { BUY_HABITS, SELL_HABITS, type Side } from './checklist.ts';
import { habitModel, lightsModel, lightsTableRows } from './cardData.ts';
import { weightedMedian } from './metrics.ts';
import { BAND } from './dataKeys.ts';

export type InsightTone = 'good' | 'bad' | 'same';
export interface Insight {
  key: string;
  tone: InsightTone;
  text: string;
  /** where the proof is: the tab, and the element id on that tab (without the "proof-" prefix) */
  tab: string;
  proof: string;
}

const pct = (n: number) => `${Math.round(n)}%`;
const one = () => 1;

export function buildInsights(o: {
  trades: Trade[];
  allTrades: Trade[];
  baseRates: BaseRates;
  flows: Flow[];
  market: MarketKey;
  year: 'all' | number;
  sectors: { exited: number; soldBefore: number } | null;
}): Insight[] {
  const { trades, market } = o;
  const out: Insight[] = [];
  const buys = trades.filter((t) => t.side === 'Buy');
  const sells = trades.filter((t) => t.side === 'Sell');

  // 1) habits: the two strongest real habits per side (different stories), and every opposite habit
  for (const side of ['Buy', 'Sell'] as Side[]) {
    const habits = side === 'Buy' ? BUY_HABITS : SELL_HABITS;
    const word = side === 'Buy' ? 'buys' : 'sells';
    const rows = habitModel(trades, o.baseRates, market, one, side).map((r, i) => ({ r, h: habits[i] }));
    const strong = rows.filter(({ r }) => r.verdict === 'better' && r.share.totalCount >= 10).sort((a, b) => b.r.did! - b.r.random! - (a.r.did! - a.r.random!));
    const seen = new Set<string>();
    for (const { r, h } of strong) {
      if (seen.has(h.short) || seen.size >= 2) continue;
      seen.add(h.short);
      out.push({ key: `habit-${h.key}`, tone: 'good', text: `${pct(r.did!)} of ${word} came when ${h.short} (pure luck: ${pct(r.random!)})`, tab: 'habits', proof: `habit-${h.key}` });
    }
    for (const { r, h } of rows.filter(({ r }) => r.verdict === 'worse' && r.share.totalCount >= 10)) {
      out.push({ key: `habit-${h.key}`, tone: 'bad', text: `Only ${pct(r.did!)} of ${word} came when ${h.short} (pure luck: ${pct(r.random!)})`, tab: 'habits', proof: `habit-${h.key}` });
    }
  }

  // 2) where the price was when we bought (lowest third vs highest third of the 6 months around the trade)
  const judgedBuys = buys.filter((t) => t.checks.position_band && !t.checks.position_partial);
  if (judgedBuys.length >= 10) {
    const low = (judgedBuys.filter((t) => t.checks.position_band === BAND.low).length / judgedBuys.length) * 100;
    const high = (judgedBuys.filter((t) => t.checks.position_band === BAND.high).length / judgedBuys.length) * 100;
    const d = low - high;
    out.push({
      key: 'price-range',
      tone: d >= 5 ? 'good' : d <= -5 ? 'bad' : 'same',
      text: `${pct(low)} of buys came close to the lowest price, ${pct(high)} close to the highest`,
      tab: 'habits',
      proof: 'price-range',
    });
  }

  // 3) timing score of buys
  const lights = Object.fromEntries(lightsTableRows(lightsModel(trades, market, one)).map((r) => [r.kind, r]));
  const good = lights.good?.buyPct ?? null;
  const bad = lights.bad?.buyPct ?? null;
  if (good != null && bad != null) {
    out.push({ key: 'timing-score', tone: good - bad >= 5 ? 'good' : bad - good >= 5 ? 'bad' : 'same', text: `${pct(good)} of buys came at a good time, ${pct(bad)} at a bad time`, tab: 'habits', proof: 'timing-score' });
  }

  // 4) what happened 6 months after we bought / sold
  const beat = (t: Trade) => t.checks.after['6m']?.markets[market]?.beat_market ?? null;
  const judged = buys.filter((t) => beat(t) != null);
  if (judged.length >= 10) {
    const share = (judged.filter((t) => (beat(t) as number) > 0).length / judged.length) * 100;
    const med = weightedMedian(judged.map((t) => ({ v: beat(t) as number, w: 1 })));
    if (med != null) out.push({ key: 'after-bought', tone: med >= 0 ? 'good' : 'bad', text: `6 months later, ${pct(share)} of buys did better than the market (typical buy: ${Math.abs(med).toFixed(1)}% ${med >= 0 ? 'better' : 'worse'})`, tab: 'after', proof: 'after-bought' });
  }
  const sold = sells.filter((t) => t.checks.after['6m']);
  if (sold.length >= 5) {
    const med = weightedMedian(sold.map((t) => ({ v: t.checks.after['6m']!.stock, w: 1 })));
    if (med != null) out.push({ key: 'after-sold', tone: med <= 0 ? 'good' : 'bad', text: med <= 0 ? `After we sold, the stock typically fell ${Math.abs(med).toFixed(1)}% in 6 months` : `After we sold, the stock typically rose ${med.toFixed(1)}% in 6 months (sold too early)`, tab: 'after', proof: 'after-sold' });
  }

  // 5) sectors: did we get out before the top?
  if (o.sectors && o.sectors.exited > 0) {
    const { exited, soldBefore } = o.sectors;
    out.push({ key: 'sectors', tone: soldBefore / exited >= 0.5 ? 'good' : 'bad', text: `We sold before the top in ${soldBefore} of ${exited} sectors we fully sold`, tab: 'sectors', proof: 'sectors' });
  }

  // 6) investor money: did big new money get invested quickly?
  const inYear = (d: string) => o.year === 'all' || d.startsWith(String(o.year));
  const yearTrades = o.allTrades.filter((t) => inYear(t.trade_date));
  const bigIn = o.flows.filter((f) => inYear(f.date) && f.direction === 'in' && f.usd >= 200000);
  if (bigIn.length) {
    const fast = bigIn.filter((f) => yearTrades.some((t) => t.new_money && t.flow_link?.date === f.date)).length;
    out.push({ key: 'market', tone: 'same', text: `${fast} of ${bigIn.length} big amounts of new investor money were invested within a week`, tab: 'market', proof: 'market' });
  }

  const order: Record<InsightTone, number> = { good: 0, bad: 1, same: 2 };
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}
