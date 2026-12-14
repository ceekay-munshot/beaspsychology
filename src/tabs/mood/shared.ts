// Helpers for the Market Mood views: two charts stacked on one shared, linked time axis.
import type { Trade } from '../../lib/types';
import { C } from '../../lib/palette';
import { monthsBetween } from '../../lib/metrics';

export interface MonthTrades {
  buyN: number;
  sellN: number;
  buyV: number; // weight (count or amount)
  sellV: number;
  buyAmt: number;
  sellAmt: number;
}

export function monthlyTrades(trades: Trade[], w: (t: Trade) => number, amountOf: (t: Trade) => number): Map<string, MonthTrades> {
  const out = new Map<string, MonthTrades>();
  for (const t of trades) {
    const k = t.trade_date.slice(0, 7);
    const a = out.get(k) ?? { buyN: 0, sellN: 0, buyV: 0, sellV: 0, buyAmt: 0, sellAmt: 0 };
    if (t.side === 'Buy') {
      a.buyN++;
      a.buyV += w(t);
      a.buyAmt += amountOf(t);
    } else {
      a.sellN++;
      a.sellV += w(t);
      a.sellAmt += amountOf(t);
    }
    out.set(k, a);
  }
  return out;
}

/** Local ISO date from an ECharts time-axis value. */
export function isoFromAxis(v: number | string): string {
  if (typeof v === 'string') return v.slice(0, 10);
  const d = new Date(v);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Bars for buys (up) and sells (down) at mid-month on a time axis, in grid 1. */
export function monthBarSeries(months: string[], mt: Map<string, MonthTrades>) {
  return [
    {
      name: 'Buys',
      type: 'bar',
      xAxisIndex: 1,
      yAxisIndex: 1,
      stack: 'bs',
      barMaxWidth: 12,
      barMinWidth: 2,
      data: months.map((m) => [`${m}-15`, mt.get(m)?.buyV ?? 0]),
      itemStyle: { color: C.buy, borderRadius: [3, 3, 0, 0] },
    },
    {
      name: 'Sells',
      type: 'bar',
      xAxisIndex: 1,
      yAxisIndex: 1,
      stack: 'bs',
      barMaxWidth: 12,
      barMinWidth: 2,
      data: months.map((m) => [`${m}-15`, -(mt.get(m)?.sellV ?? 0)]),
      itemStyle: { color: C.sell, borderRadius: [0, 0, 3, 3] },
    },
  ];
}

/** Grid, axes and zoom for a top chart + monthly bars below, sharing one time axis. */
export function linkedFrame({ first, last, zoom, narrow, topH, botH, fmtBottom }: { first: string; last: string; zoom: [string, string]; narrow: boolean; topH: number; botH: number; fmtBottom: (v: number) => string }) {
  const top1 = 40;
  const top2 = top1 + topH + 40;
  const left = narrow ? 44 : 56;
  return {
    height: top2 + botH + 44,
    top2,
    frame: {
      grid: [
        { left, right: 14, top: top1, height: topH },
        { left, right: 14, top: top2, height: botH },
      ],
      axisPointer: { link: [{ xAxisIndex: 'all' }], lineStyle: { color: '#94A3B8', type: 'dashed' } },
      xAxis: [
        { type: 'time', gridIndex: 0, min: first, max: last, axisLabel: { show: false }, splitLine: { show: false } },
        { type: 'time', gridIndex: 1, min: first, max: last, splitNumber: narrow ? 4 : 7, axisLabel: { hideOverlap: true }, splitLine: { show: false } },
      ],
      dataZoom: [
        { type: 'inside', xAxisIndex: [0, 1], startValue: zoom[0], endValue: zoom[1] },
        {
          type: 'slider',
          xAxisIndex: [0, 1],
          startValue: zoom[0],
          endValue: zoom[1],
          height: 16,
          bottom: 4,
          left,
          right: 14,
          showDetail: false,
          brushSelect: false,
          borderColor: 'transparent',
          backgroundColor: '#F1F5F9',
          fillerColor: 'rgba(99,102,241,0.12)',
          handleStyle: { color: '#fff', borderColor: C.brand },
          dataBackground: { lineStyle: { color: '#CBD5E1' }, areaStyle: { color: '#E2E8F0' } },
          selectedDataBackground: { lineStyle: { color: C.brand }, areaStyle: { color: 'rgba(99,102,241,0.10)' } },
        },
      ],
      yAxisBottom: { type: 'value', gridIndex: 1, splitNumber: 2, axisLabel: { formatter: (v: number) => fmtBottom(Math.abs(v)) } },
    },
  };
}

export { monthsBetween };
