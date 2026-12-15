// Shared models for cards: ONE function builds the numbers, and both the chart and the table read them,
// so the two views can never disagree. Imports are type-only or use explicit .ts paths so the Node test
// (scripts/tests) can load this file directly.
import type { BaseRates, Flow, Trade } from './types';
import type { MarketKey } from './palette';
import { BUY_HABITS, SELL_HABITS, skipKind, verdictOf, type Habit, type Side, type Verdict } from './checklist.ts';
import { monthsBetween, shareOf, type ShareResult } from './metrics.ts';
import { KINDS, labelKind, type Kind } from './words.ts';

export type Weight = (t: Trade) => number;

/* ---------------- Our buying / selling habits ---------------- */
export interface HabitRow {
  key: string;
  label: string;
  good: string;
  bad: string;
  share: ShareResult;
  /** % of our trades that followed the habit */
  did: number | null;
  /** % of all trading days when the habit's condition held */
  random: number | null;
  verdict: Verdict | null;
}

/** One model for each habit card: the bars (chart view) and the rows (table view) both read it. */
export function habitModel(trades: Trade[], br: BaseRates, m: MarketKey, w: Weight, side: Side): HabitRow[] {
  const list = trades.filter((t) => t.side === side);
  return (side === 'Buy' ? BUY_HABITS : SELL_HABITS).map((h: Habit) => {
    const share = shareOf(list, (t) => h.pred(t, m), w, (t) => h.reason(t, m));
    const random = h.random(br, m);
    return { key: h.key, label: h.label, good: h.good, bad: h.bad, share, did: share.pct, random, verdict: verdictOf(share.pct, random) };
  });
}

/** Chart view: one bar per habit, with the random-day marker. */
export function habitBars(model: HabitRow[]) {
  return model.map((r) => ({ key: r.key, label: r.label, value: r.did, marker: r.random, verdict: r.verdict }));
}

/** Trades left out of at least one habit, by reason (company too new to compare / company losing money). */
export function habitSkips(trades: Trade[], m: MarketKey, side: Side) {
  const habits = side === 'Buy' ? BUY_HABITS : SELL_HABITS;
  let tooNew = 0;
  let losses = 0;
  for (const t of trades) {
    if (t.side !== side) continue;
    const kinds = new Set(habits.filter((h) => h.pred(t, m) == null).map((h) => skipKind(h.reason(t, m))));
    if (kinds.has('new')) tooNew++;
    if (kinds.has('loss')) losses++;
  }
  return { tooNew, losses };
}

/* ---------------- Timing score ---------------- */
export interface LightSeg {
  kind: Kind;
  count: number;
  value: number; // weight (count or amount)
}

export function lightsModel(trades: Trade[], m: MarketKey, w: Weight) {
  const seg = (side: Side): LightSeg[] =>
    KINDS.filter((k) => side === 'Buy' || k !== 'ipo').map((kind) => {
      const list = trades.filter((t) => t.side === side && labelKind(t.label[m]) === kind);
      return { kind, count: list.length, value: list.reduce((a, t) => a + w(t), 0) };
    });
  return { buy: seg('Buy'), sell: seg('Sell') };
}

export function lightsTableRows(model: ReturnType<typeof lightsModel>) {
  const tb = model.buy.reduce((a, s) => a + s.value, 0);
  const ts = model.sell.reduce((a, s) => a + s.value, 0);
  return KINDS.map((kind) => {
    const b = model.buy.find((s) => s.kind === kind);
    const s = model.sell.find((x) => x.kind === kind);
    return {
      kind,
      buyCount: b?.count ?? 0,
      buyValue: b?.value ?? 0,
      buyPct: tb && b ? (b.value / tb) * 100 : null,
      sellCount: s?.count ?? 0,
      sellValue: s?.value ?? 0,
      sellPct: ts && s ? (s.value / ts) * 100 : null,
    };
  }).filter((r) => r.buyCount || r.sellCount);
}

/* ---------------- Money in & out ---------------- */
export interface MoneyMonth {
  month: string; // YYYY-MM
  inV: number;
  outV: number;
  inN: number;
  outN: number;
  buyN: number;
  sellN: number;
  buyV: number; // weight (count or amount)
  sellV: number;
  newMoneyBuys: number;
}

export function moneyModel(allTrades: Trade[], trades: Trade[], flows: Flow[], ccy: 'inr' | 'usd', w: Weight): MoneyMonth[] {
  const first = [flows[0]?.date, allTrades[0]?.trade_date].filter(Boolean).sort()[0] as string;
  const last = [flows[flows.length - 1]?.date, allTrades[allTrades.length - 1]?.trade_date].filter(Boolean).sort().at(-1) as string;
  const byMonth = new Map<string, MoneyMonth>(monthsBetween(first, last).map((k) => [k, { month: k, inV: 0, outV: 0, inN: 0, outN: 0, buyN: 0, sellN: 0, buyV: 0, sellV: 0, newMoneyBuys: 0 }]));
  for (const f of flows) {
    const a = byMonth.get(f.date.slice(0, 7));
    if (!a) continue;
    const v = ccy === 'usd' ? f.usd : f.inr;
    if (f.direction === 'in') {
      a.inV += v;
      a.inN++;
    } else {
      a.outV += v;
      a.outN++;
    }
  }
  // new-money buys are counted from every trade, so the number stays true when "Own choices" hides them
  for (const t of allTrades) {
    const a = t.new_money && t.side === 'Buy' ? byMonth.get(t.trade_date.slice(0, 7)) : undefined;
    if (a) a.newMoneyBuys++;
  }
  for (const t of trades) {
    const a = byMonth.get(t.trade_date.slice(0, 7));
    if (!a) continue;
    if (t.side === 'Buy') {
      a.buyN++;
      a.buyV += w(t);
    } else {
      a.sellN++;
      a.sellV += w(t);
    }
  }
  return [...byMonth.values()];
}

/** Chart view: one value per month for each bar series. */
export function moneyChartSeries(model: MoneyMonth[]) {
  return {
    months: model.map((m) => m.month),
    moneyIn: model.map((m) => m.inV),
    moneyOut: model.map((m) => -m.outV),
    buys: model.map((m) => m.buyV),
    sells: model.map((m) => -m.sellV),
  };
}

/** Table view: one row per month that had any money or trades. */
export function moneyTableRows(model: MoneyMonth[]) {
  return model.filter((m) => m.inN || m.outN || m.buyN || m.sellN);
}
