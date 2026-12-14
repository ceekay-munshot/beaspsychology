// Butterfly bars: buys to the left (emerald), sells to the right (rose), a thin dark "normal day" marker
// on each bar, and small group-label rows. Used by Buys vs Sells and Market Trend.
import { useMemo } from 'react';
import { EChart } from './EChart';
import { htmlTooltip, focusSeries } from '../../lib/echartsTheme';
import { C, alpha } from '../../lib/palette';
import type { TipContent } from './ChartBase';

export interface ButterflyRow {
  key: string;
  label: string;
  group?: string;
  buy: number | null;
  sell: number | null;
  buyNormal?: number | null;
  sellNormal?: number | null;
  dimBuy?: boolean;
  dimSell?: boolean;
}

const G = '__g:';

export function Butterfly({
  rows,
  max,
  fmt,
  tip,
  height,
  compact = false,
  ariaLabel,
}: {
  rows: ButterflyRow[];
  /** axis extent for one side (100 for %) */
  max: number;
  fmt: (v: number) => string;
  tip: (row: ButterflyRow, side: 'Buy' | 'Sell') => TipContent;
  height?: number;
  compact?: boolean;
  ariaLabel?: string;
}) {
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const { cats, items } = useMemo(() => {
    const cats: string[] = [];
    const items: (ButterflyRow | null)[] = [];
    let g: string | undefined;
    for (const r of rows) {
      if (r.group && r.group !== g) {
        g = r.group;
        cats.push(G + r.group);
        items.push(null);
      }
      cats.push(r.label);
      items.push(r);
    }
    return { cats, items };
  }, [rows]);

  const option = useMemo(() => {
    const ext = max * 1.24;
    const bar = (side: 'Buy' | 'Sell') =>
      items.map((r) => {
        if (!r) return '-';
        const v = side === 'Buy' ? r.buy : r.sell;
        if (v == null) return '-';
        const dim = side === 'Buy' ? r.dimBuy : r.dimSell;
        const color = side === 'Buy' ? C.buy : C.sell;
        return { value: side === 'Buy' ? -v : v, itemStyle: { color: dim ? alpha(color, 0.35) : color } };
      });
    const markers: [number, number, string][] = [];
    items.forEach((r, i) => {
      if (!r) return;
      if (r.buy != null && r.buyNormal != null) markers.push([-r.buyNormal, i, 'Buy']);
      if (r.sell != null && r.sellNormal != null) markers.push([r.sellNormal, i, 'Sell']);
    });
    const barWidth = compact ? 18 : narrow ? 12 : 16;
    // [x position, row, value]: label sits past the farther of bar end and normal tick
    const labels: [number, number, number][] = [];
    items.forEach((r, i) => {
      if (!r) return;
      if (r.buy != null) labels.push([-Math.max(r.buy, r.buyNormal ?? 0), i, r.buy]);
      if (r.sell != null) labels.push([Math.max(r.sell, r.sellNormal ?? 0), i, r.sell]);
    });
    return {
      grid: { left: 4, right: 12, top: 32, bottom: 22, containLabel: true },
      legend: {
        data: [
          { name: 'Buys', icon: 'roundRect' },
          { name: 'Sells', icon: 'roundRect' },
          { name: 'Normal day', icon: 'rect', itemStyle: { color: C.ink } },
        ],
        itemWidth: 10,
        itemHeight: 10,
      },
      tooltip: htmlTooltip((p) => {
        const q = p as { seriesName: string; dataIndex: number; data: unknown };
        if (q.seriesName === 'Normal day') {
          const [, i, side] = q.data as [number, number, 'Buy' | 'Sell'];
          const r = items[i];
          return r ? tip(r, side) : null;
        }
        const r = items[q.dataIndex];
        if (!r) return null;
        return tip(r, q.seriesName === 'Sells' ? 'Sell' : 'Buy');
      }, 'item'),
      xAxis: {
        type: 'value',
        min: -ext,
        max: ext,
        splitLine: { show: false },
        axisLabel: { show: false },
      },
      yAxis: {
        type: 'category',
        data: cats,
        inverse: true,
        axisLabel: {
          width: narrow ? 108 : 196,
          overflow: 'break',
          lineHeight: 13,
          color: C.slate,
          fontSize: 11,
          formatter: (v: string) => (v.startsWith(G) ? `{g|${v.slice(G.length).toUpperCase()}}` : v),
          rich: { g: { color: C.axis, fontSize: 11, fontWeight: 700, padding: [6, 0, 0, 0] } },
        },
      },
      series: [
        {
          name: 'Buys',
          type: 'bar',
          stack: 'side',
          barWidth,
          data: bar('Buy'),
          itemStyle: { color: C.buy, borderRadius: [4, 0, 0, 4] },
          markLine: {
            silent: true,
            symbol: 'none',
            animation: false,
            label: { show: true, position: 'end', distance: 6, color: C.axis, fontSize: 11, formatter: (q: { value: number }) => fmt(Math.abs(q.value)) },
            lineStyle: { color: C.line, type: 'dashed', width: 1 },
            data: [-max, -max / 2, max / 2, max].map((x) => ({ xAxis: x })).concat([{ xAxis: 0, lineStyle: { color: '#CBD5E1', type: 'solid', width: 1 } } as never]),
          },
          ...focusSeries,
        },
        {
          name: 'Sells',
          type: 'bar',
          stack: 'side',
          barWidth,
          data: bar('Sell'),
          itemStyle: { color: C.sell, borderRadius: [0, 4, 4, 0] },
          ...focusSeries,
        },
        {
          name: 'Normal day',
          type: 'custom',
          z: 10,
          data: markers,
          encode: { x: 0, y: 1 },
          itemStyle: { color: C.ink },
          renderItem: (_: unknown, api: { value: (i: number) => number; coord: (v: number[]) => number[]; size: (v: number[]) => number[] }) => {
            const pt = api.coord([api.value(0), api.value(1)]);
            const h = barWidth + 8;
            return { type: 'rect', shape: { x: pt[0] - 1.5, y: pt[1] - h / 2, width: 3, height: h, r: 1.5 }, style: { fill: C.ink } };
          },
        },
        {
          // value labels placed beyond both the bar end and the normal-day tick, so they never collide
          name: 'labels',
          type: 'custom',
          silent: true,
          blur: { itemStyle: { opacity: 0.9 } },
          z: 11,
          data: labels,
          encode: { x: 0, y: 1 },
          renderItem: (_: unknown, api: { value: (i: number) => number; coord: (v: number[]) => number[] }) => {
            const x = api.value(0);
            const pt = api.coord([x, api.value(1)]);
            const right = x >= 0;
            return {
              type: 'text',
              x: pt[0] + (right ? 6 : -6),
              y: pt[1],
              style: { text: fmt(Math.abs(api.value(2))), textAlign: right ? 'left' : 'right', textVerticalAlign: 'middle', fill: C.ink, font: '600 11px Rubik, sans-serif' },
            };
          },
        },
      ],
    };
  }, [items, cats, max, fmt, tip, compact, narrow]);

  const h = height ?? 40 + cats.length * (narrow ? 38 : 32);
  return <EChart option={option} height={h} ariaLabel={ariaLabel} />;
}
