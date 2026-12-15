// Shared models for cards: ONE function builds the numbers, and both the chart and the table read them,
// so the two views can never disagree. Imports are type-only or use explicit .ts paths so the Node test
// (scripts/tests) can load this file directly.
import type { BaseRates, Flow, Trade } from './types';
import type { MarketKey } from './palette';
import { CHECK_ROWS, type Group } from './checklist.ts';
import { monthsBetween, shareOf, type ShareResult } from './metrics.ts';

export type Weight = (t: Trade) => number;

/* ---------------- How often each check was true ---------------- */
export interface CheckModelRow {
  key: string;
  label: string;
  group: Group;
  say: string;
  buy: ShareResult;
  sell: ShareResult;
  normal: number | null;
}

export function checkModel(trades: Trade[], br: BaseRates, m: MarketKey, w: Weight): CheckModelRow[] {
  const buys = trades.filter((t) => t.side === 'Buy');
  const sells = trades.filter((t) => t.side === 'Sell');
  return CHECK_ROWS.map((row) => ({
    key: row.key,
    label: row.label,
    group: row.group,
    say: row.say,
    buy: shareOf(buys, (t) => row.pred(t, m), w, (t) => row.reason(t, m)),
    sell: shareOf(sells, (t) => row.pred(t, m), w, (t) => row.reason(t, m)),
    normal: row.normal(br, m),
  }));
}

/** Butterfly bars (chart view). */
export function checkChartRows(model: CheckModelRow[], mode: 'pct' | 'abs') {
  return model.map((r) => ({
    key: r.key,
    label: r.label,
    group: r.group,
    buy: mode === 'pct' ? r.buy.pct : r.buy.totalCount ? r.buy.yes : null,
    sell: mode === 'pct' ? r.sell.pct : r.sell.totalCount ? r.sell.yes : null,
    buyNormal: r.normal == null ? null : mode === 'pct' ? r.normal : (r.normal / 100) * r.buy.total,
    sellNormal: r.normal == null ? null : mode === 'pct' ? r.normal : (r.normal / 100) * r.sell.total,
  }));
}

/** Table rows (table view). */
export function checkTableRows(model: CheckModelRow[]) {
  return model.map((r) => ({
    key: r.key,
    label: r.label,
    group: r.group,
    buyPct: r.buy.pct,
    buyYes: r.buy.yesCount,
    buyN: r.buy.totalCount,
    buyYesW: r.buy.yes,
    sellPct: r.sell.pct,
    sellYes: r.sell.yesCount,
    sellN: r.sell.totalCount,
    sellYesW: r.sell.yes,
    buyTotW: r.buy.total,
    sellTotW: r.sell.total,
    normal: r.normal,
    cantBuy: r.buy.tooNew + r.buy.noData,
    cantSell: r.sell.tooNew + r.sell.noData,
  }));
}

/* ---------------- Traffic lights ---------------- */
export const LIGHT_KINDS = [
  { kind: 'well', name: 'Well-timed', buy: 'Well-timed buy', sell: 'Well-timed sell' },
  { kind: 'mixed', name: 'Mixed', buy: 'Mixed', sell: 'Mixed' },
  { kind: 'poor', name: 'Poorly timed', buy: 'Poorly timed buy', sell: 'Poorly timed sell' },
  { kind: 'na', name: 'Not enough data', buy: 'Not enough data', sell: 'Not enough data' },
  { kind: 'ipo', name: 'Bought before listing', buy: 'Bought before listing (IPO)', sell: null },
] as const;

export interface LightSeg {
  key: string; // the label text
  kind: string;
  count: number;
  value: number; // weight (count or amount)
}

export function lightsModel(trades: Trade[], m: MarketKey, w: Weight) {
  const seg = (side: 'Buy' | 'Sell'): LightSeg[] =>
    LIGHT_KINDS.filter((k) => (side === 'Buy' ? k.buy : k.sell)).map((k) => {
      const text = (side === 'Buy' ? k.buy : k.sell) as string;
      const list = trades.filter((t) => t.side === side && t.label[m].text === text);
      return { key: text, kind: k.kind, count: list.length, value: list.reduce((a, t) => a + w(t), 0) };
    });
  return { buy: seg('Buy'), sell: seg('Sell') };
}

export function lightsTableRows(model: ReturnType<typeof lightsModel>) {
  const tb = model.buy.reduce((a, s) => a + s.value, 0);
  const ts = model.sell.reduce((a, s) => a + s.value, 0);
  return LIGHT_KINDS.map((k) => {
    const b = model.buy.find((s) => s.kind === k.kind);
    const s = model.sell.find((x) => x.kind === k.kind);
    return {
      kind: k.kind as string,
      name: k.name as string,
      buyLabel: k.buy as string,
      sellLabel: (k.sell ?? null) as string | null,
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
