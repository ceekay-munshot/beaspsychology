// Butterfly bars: buys to the left (emerald), sells to the right (rose), with "← Buys" / "Sells →" headers,
// a thin dark "random day" tick on each bar (with its value underneath), and small group-label rows.
// Value labels are always dark and never fade on hover.
import { useMemo } from 'react';
import { EChart } from './EChart';
import { htmlTooltip } from '../../lib/echartsTheme';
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

type Api = { value: (i: number) => number; coord: (v: number[]) => number[] };
type Params = { coordSys: { x: number; y: number; width: number; height: number } };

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

  const rowH = compact ? 50 : narrow ? 44 : 40;
  const top = 56;
  const h = height ?? top + 24 + cats.length * rowH;

  const option = useMemo(() => {
    const ext = max * 1.26;
    const barWidth = compact ? 16 : narrow ? 12 : 14;
    const bar = (side: 'Buy' | 'Sell') =>
      items.map((r) => {
        if (!r) return '-';
        const v = side === 'Buy' ? r.buy : r.sell;
        if (v == null) return '-';
        const dim = side === 'Buy' ? r.dimBuy : r.dimSell;
        const color = side === 'Buy' ? C.buy : C.sell;
        return { value: side === 'Buy' ? -v : v, itemStyle: { color: dim ? alpha(color, 0.35) : color } };
      });
    const ticks: [number, number, string, number][] = [];
    const labels: [number, number, number][] = [];
    items.forEach((r, i) => {
      if (!r) return;
      if (r.buy != null && r.buyNormal != null) ticks.push([-r.buyNormal, i, 'Buy', r.buyNormal]);
      if (r.sell != null && r.sellNormal != null) ticks.push([r.sellNormal, i, 'Sell', r.sellNormal]);
      // the value label sits past the farther of bar end and normal tick, so they never collide
      if (r.buy != null) labels.push([-Math.max(r.buy, r.buyNormal ?? 0), i, r.buy]);
      if (r.sell != null) labels.push([Math.max(r.sell, r.sellNormal ?? 0), i, r.sell]);
    });
    return {
      grid: { left: 4, right: 12, top, bottom: 24, containLabel: true },
      legend: {
        data: [
          { name: 'Buys', icon: 'roundRect' },
          { name: 'Sells', icon: 'roundRect' },
          { name: 'On a random day', icon: 'rect', itemStyle: { color: C.ink } },
        ],
        itemWidth: 10,
        itemHeight: 10,
        selectedMode: false,
      },
      tooltip: htmlTooltip((p) => {
        const q = p as { seriesName: string; dataIndex: number; data: unknown };
        if (q.seriesName === 'On a random day') {
          const [, i, side] = q.data as [number, number, 'Buy' | 'Sell'];
          const r = items[i];
          return r ? tip(r, side) : null;
        }
        const r = items[q.dataIndex];
        if (!r) return null;
        return tip(r, q.seriesName === 'Sells' ? 'Sell' : 'Buy');
      }, 'item'),
      xAxis: { type: 'value', min: -ext, max: ext, splitLine: { show: false }, axisLabel: { show: false } },
      yAxis: {
        type: 'category',
        data: cats,
        inverse: true,
        axisLabel: {
          width: narrow ? 108 : 210,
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
          emphasis: { disabled: true },
          markLine: {
            silent: true,
            symbol: 'none',
            animation: false,
            label: { show: true, position: 'end', distance: 6, color: C.axis, fontSize: 11, formatter: (q: { value: number }) => fmt(Math.abs(q.value)) },
            lineStyle: { color: C.line, type: 'dashed', width: 1 },
            data: [-max, -max / 2, max / 2, max].map((x) => ({ xAxis: x })).concat([{ xAxis: 0, lineStyle: { color: '#CBD5E1', type: 'solid', width: 1 } } as never]),
          },
        },
        { name: 'Sells', type: 'bar', stack: 'side', barWidth, data: bar('Sell'), itemStyle: { color: C.sell, borderRadius: [0, 4, 4, 0] }, emphasis: { disabled: true } },
        {
          name: 'On a random day',
          type: 'custom',
          z: 10,
          data: ticks,
          encode: { x: 0, y: 1 },
          itemStyle: { color: C.ink },
          emphasis: { disabled: true },
          renderItem: (_: Params, api: Api) => {
            const pt = api.coord([api.value(0), api.value(1)]);
            const th = barWidth + 8;
            return {
              type: 'group',
              children: [
                { type: 'rect', shape: { x: pt[0] - 1.5, y: pt[1] - th / 2, width: 3, height: th, r: 1.5 }, style: { fill: C.ink } },
                { type: 'text', silent: true, style: { x: pt[0], y: pt[1] + th / 2 + 2, text: narrow ? fmt(api.value(3)) : `random day ${fmt(api.value(3))}`, textAlign: 'center', textVerticalAlign: 'top', fill: C.grey, font: '400 11px Rubik, sans-serif' } },
              ],
            };
          },
        },
        {
          name: 'labels',
          type: 'custom',
          silent: true,
          z: 11,
          data: labels,
          encode: { x: 0, y: 1 },
          emphasis: { disabled: true },
          renderItem: (_: Params, api: Api) => {
            const x = api.value(0);
            const pt = api.coord([x, api.value(1)]);
            const right = x >= 0;
            return { type: 'text', x: pt[0] + (right ? 6 : -6), y: pt[1], style: { text: fmt(Math.abs(api.value(2))), textAlign: right ? 'left' : 'right', textVerticalAlign: 'middle', fill: C.ink, font: '700 11px Rubik, sans-serif' } };
          },
        },
        {
          // "← Buys" and "Sells →" headers above the two halves
          name: 'headers',
          type: 'custom',
          silent: true,
          data: [[0, 0]],
          encode: { x: 0, y: 1 },
          renderItem: (params: Params, api: Api) => {
            const y = params.coordSys.y - 14;
            return {
              type: 'group',
              children: [
                { type: 'text', style: { x: api.coord([-max * 0.5, 0])[0], y, text: '← Buys', textAlign: 'center', textVerticalAlign: 'middle', fill: C.buy, font: '700 13px Rubik, sans-serif' } },
                { type: 'text', style: { x: api.coord([max * 0.5, 0])[0], y, text: 'Sells →', textAlign: 'center', textVerticalAlign: 'middle', fill: C.sell, font: '700 13px Rubik, sans-serif' } },
              ],
            };
          },
        },
      ],
    };
  }, [items, cats, max, fmt, tip, compact, narrow]);

  return <EChart option={option} height={h} ariaLabel={ariaLabel} />;
}
