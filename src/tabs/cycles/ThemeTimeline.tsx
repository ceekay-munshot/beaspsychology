import { useCallback, useMemo, useState } from 'react';
import { GanttChart, Layers, CheckCircle2, Hourglass, Loader2 } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C } from '../../lib/palette';
import { dateLabel, money, num } from '../../lib/format';
import { yearWindow } from '../../lib/metrics';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip } from '../../lib/echartsTheme';
import type { TipContent, TipRow } from '../../components/charts/ChartBase';
import { ThemeDetail } from './ThemeDetail';
import { peakLine, useThemeStats, useThemesFile, type ThemeStat } from './useThemes';

const START = '2022-01-01';
// a five-point star, for the theme peak marker and its legend icon
const STAR = 'path://M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z';

export default function ThemeTimeline({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const isCount = filters.measure === 'count';
  const w = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);
  const { file, err } = useThemesFile();
  const stats = useThemeStats(file, trades, filters.market, w);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = stats.find((s) => s.theme.name === picked) ?? stats[0] ?? null;

  const exited = stats.filter((s) => s.theme.cycle && !s.theme.cycle.still_held);
  const before = exited.filter((s) => (s.theme.cycle!.days_sold_before_peak ?? 0) > 0);
  const banner = !stats.length
    ? 'No themes in this view'
    : exited.length
      ? `We sold before the theme peaked in ${before.length} of ${exited.length} themes`
      : `We still hold all ${stats.length} themes in this view`;

  if (err) return <p className="py-16 text-center text-body text-grey">Couldn’t load themes ({err}).</p>;
  if (!file)
    return (
      <div className="grid h-[480px] place-items-center text-grey">
        <Loader2 className="animate-spin" />
      </div>
    );

  return (
    <div>
      <AnswerBanner tab="cycles" text={banner} />
      <ChipStrip>
        <Chip icon={Layers} value={num(stats.length)} label="themes we traded" color={C.brand} />
        <Chip icon={CheckCircle2} value={num(exited.length)} label="fully sold" color={C.smart} />
        <Chip icon={Hourglass} value={num(stats.length - exited.length)} label="still held" color={C.midcap150} />
      </ChipStrip>
      <Card>
        <CardHeader icon={GanttChart} title="Our time in each theme" subtitle="Bars = holding · ▲ buy · ▼ sell · ★ theme peak · click a row" accent="#14B8A6" />
        <Timeline stats={stats} file={file} year={filters.year} end={data.meta.prices_as_of} ccy={filters.ccy} onPick={setPicked} selected={selected?.theme.name ?? null} />
      </Card>
      {selected && <ThemeDetail stat={selected} file={file} market={filters.market} ccy={filters.ccy} isCount={isCount} year={filters.year} />}
    </div>
  );
}

interface Hold {
  row: number;
  lane: number;
  lanes: number;
  start: number;
  end: number;
  color: string;
  side: boolean;
  name: string;
  symbol: string;
}

function Timeline({ stats, file, year, end, ccy, onPick, selected }: { stats: ThemeStat[]; file: NonNullable<ReturnType<typeof useThemesFile>['file']>; year: 'all' | number; end: string; ccy: 'inr' | 'usd'; onPick: (n: string) => void; selected: string | null }) {
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const { option, height } = useMemo(() => {
    const rows = stats.map((s) => s.theme.name);
    const holds: Hold[] = [];
    const laneOf = new Map<string, { row: number; lane: number; lanes: number }>();
    stats.forEach((s, i) => {
      const mem = [...s.theme.members].sort((a, b) => (a.role === b.role ? a.company.localeCompare(b.company) : a.role === 'Main player' ? -1 : 1)).filter((m) => file.stocks[m.symbol]?.holding);
      mem.forEach((m, lane) => {
        const h = file.stocks[m.symbol].holding!;
        laneOf.set(m.symbol, { row: i, lane, lanes: mem.length });
        holds.push({ row: i, lane, lanes: mem.length, start: Date.parse(h.from), end: Date.parse(h.to), color: s.theme.color, side: m.role === 'Side player', name: m.company, symbol: m.symbol });
      });
    });
    const tradeItems = stats.flatMap((s) => s.trades.map((t) => ({ t, theme: s.theme.name, ...(laneOf.get(t.company) ?? { row: 0, lane: 0, lanes: 1 }) })));
    const peaks = stats.map((s, i) => (s.theme.cycle?.peak ? [Date.parse(s.theme.cycle.peak.date), i] : null)).filter(Boolean) as number[][];
    const [zs, ze] = yearWindow(year, START, end);
    const bandH = narrow ? 50 : 52;
    const top = narrow ? 56 : 40;
    const h = top + rows.length * bandH + 44;

    type Api = { value: (i: number) => number; coord: (v: number[]) => number[]; size: (v: number[]) => number[] };
    type Params = { coordSys: { x: number; y: number; width: number; height: number } };
    const laneBox = (api: Api, row: number, lane: number, lanes: number) => {
      const yc = api.coord([Date.parse(START), row])[1];
      const band = api.size([0, 1])[1];
      const pad = 7;
      const lh = (band - pad * 2) / lanes;
      return { y: yc - band / 2 + pad + lane * lh, lh };
    };
    const holdSeries = (side: boolean) => ({
      name: side ? 'Side player' : 'Main player',
      type: 'custom',
      itemStyle: { color: side ? '#CBD5E1' : '#475569' },
      encode: { x: [0, 1], y: 2 },
      data: holds.map((x, k) => [x.start, x.end, x.row, k]).filter((d) => holds[d[3]].side === side),
      renderItem: (params: Params, api: Api) => {
        const it = holds[api.value(3)];
        const x0 = api.coord([it.start, it.row])[0];
        const x1 = api.coord([it.end, it.row])[0];
        const cs = params.coordSys;
        const xa = Math.max(x0, cs.x);
        const xb = Math.min(x1, cs.x + cs.width);
        if (xb <= xa) return null;
        const { y, lh } = laneBox(api, it.row, it.lane, it.lanes);
        const hgt = Math.max(3, lh - 2);
        return { type: 'rect', shape: { x: xa, y: y + 1, width: xb - xa, height: hgt, r: Math.min(5, hgt / 2) }, style: { fill: it.color, opacity: it.side ? 0.45 : 0.95 } };
      },
    });
    const markerSeries = (side: 'Buy' | 'Sell') => ({
      name: side === 'Buy' ? 'Buys' : 'Sells',
      type: 'custom',
      z: 5,
      itemStyle: { color: side === 'Buy' ? C.buy : C.sell },
      encode: { x: 0, y: 1 },
      data: tradeItems.map((x, k) => [Date.parse(x.t.trade_date), x.row, k]).filter((d) => tradeItems[d[2]].t.side === side),
      renderItem: (params: Params, api: Api) => {
        const it = tradeItems[api.value(2)];
        const x = api.coord([api.value(0), it.row])[0];
        const cs = params.coordSys;
        if (x < cs.x || x > cs.x + cs.width) return null;
        const { y, lh } = laneBox(api, it.row, it.lane, it.lanes);
        const yc = y + 1 + Math.max(3, lh - 2) / 2;
        const s = 4.5;
        const pts = side === 'Buy' ? [[x, yc - s], [x - s, yc + s * 0.8], [x + s, yc + s * 0.8]] : [[x, yc + s], [x - s, yc - s * 0.8], [x + s, yc - s * 0.8]];
        return { type: 'polygon', shape: { points: pts }, style: { fill: side === 'Buy' ? C.buy : C.sell, stroke: '#fff', lineWidth: 0.8 } };
      },
    });
    const option = {
      grid: { left: 8, right: 16, top, bottom: 40, containLabel: true },
      legend: {
        data: [
          { name: 'Main player', icon: 'roundRect' },
          { name: 'Side player', icon: 'roundRect' },
          { name: 'Buys', icon: 'triangle' },
          { name: 'Sells', icon: 'path://M0 0h10L5 9z' },
          { name: 'Theme peak', icon: STAR },
        ],
        type: narrow ? 'scroll' : 'plain',
      },
      tooltip: htmlTooltip((p) => {
        const q = p as { seriesName: string; data: number[] };
        if (q.seriesName === 'Buys' || q.seriesName === 'Sells') {
          const it = tradeItems[q.data[2]];
          return tradeTip(it.t, it.theme, ccy);
        }
        const row = q.seriesName === 'Theme peak' ? q.data[1] : q.seriesName === 'rows' ? q.data[1] : q.data[2];
        return stats[row] ? rowTip(stats[row], file) : null;
      }, 'item'),
      xAxis: { type: 'time', min: START, max: end, splitNumber: narrow ? 4 : 7, axisLabel: { hideOverlap: true }, splitLine: { show: true, lineStyle: { color: '#E2E8F0', type: 'dashed' } } },
      yAxis: {
        type: 'category',
        data: rows,
        inverse: true,
        axisLabel: {
          width: narrow ? 92 : 170,
          overflow: 'break',
          lineHeight: 13,
          fontSize: 11,
          color: C.slate,
          formatter: (v: string, i: number) => `{d${i}|●} ${v}`,
          rich: Object.fromEntries(stats.map((s, i) => [`d${i}`, { color: s.theme.color, fontSize: 12 }])),
        },
      },
      dataZoom: [
        { type: 'inside', xAxisIndex: 0, filterMode: 'none', startValue: zs, endValue: ze },
        { type: 'slider', xAxisIndex: 0, filterMode: 'none', startValue: zs, endValue: ze, height: 14, bottom: 4, showDetail: false, brushSelect: false, borderColor: 'transparent', backgroundColor: '#F1F5F9', fillerColor: 'rgba(20,184,166,0.14)', handleStyle: { color: '#fff', borderColor: '#14B8A6' } },
      ],
      series: [
        {
          name: 'rows',
          type: 'custom',
          z: 0,
          encode: { x: 0, y: 1 },
          data: rows.map((_, i) => [Date.parse(START), i]),
          renderItem: (params: Params, api: Api) => {
            const i = api.value(1);
            const yc = api.coord([Date.parse(START), i])[1];
            const band = api.size([0, 1])[1];
            const cs = params.coordSys;
            const isSel = stats[i]?.theme.name === selected;
            return { type: 'rect', shape: { x: cs.x, y: yc - band / 2 + 1, width: cs.width, height: band - 2, r: 8 }, style: { fill: isSel ? `${stats[i].theme.color}14` : i % 2 ? '#F8FAFC' : '#FFFFFF', stroke: isSel ? `${stats[i].theme.color}66` : 'transparent', lineWidth: 1 } };
          },
        },
        holdSeries(false),
        holdSeries(true),
        markerSeries('Buy'),
        markerSeries('Sell'),
        {
          name: 'Theme peak',
          type: 'custom',
          z: 6,
          itemStyle: { color: '#F59E0B' },
          encode: { x: 0, y: 1 },
          data: peaks,
          renderItem: (params: Params, api: Api) => {
            const x = api.coord([api.value(0), api.value(1)])[0];
            const cs = params.coordSys;
            if (x < cs.x || x > cs.x + cs.width) return null;
            const yc = api.coord([api.value(0), api.value(1)])[1];
            const band = api.size([0, 1])[1];
            const r = 7;
            const cy = yc - band / 2 + 2 + r;
            const pts: number[][] = [];
            for (let k = 0; k < 10; k++) {
              const ang = -Math.PI / 2 + (k * Math.PI) / 5;
              const rr = k % 2 ? r * 0.45 : r;
              pts.push([x + rr * Math.cos(ang), cy + rr * Math.sin(ang)]);
            }
            return { type: 'polygon', shape: { points: pts }, style: { fill: '#F59E0B', stroke: '#fff', lineWidth: 1 } };
          },
        },
      ],
    };
    return { option, height: h };
  }, [stats, file, year, end, ccy, narrow, selected]);

  const onEvents = useMemo(
    () => ({
      click: (p: unknown) => {
        const q = p as { seriesName: string; data: number[] };
        let row: number | undefined;
        if (q.seriesName === 'rows' || q.seriesName === 'Theme peak') row = q.data[1];
        else if (q.seriesName.endsWith('player')) row = q.data[2];
        if (row != null && stats[row]) onPick(stats[row].theme.name);
      },
    }),
    [stats, onPick]
  );
  return <EChart option={option} height={height} onEvents={onEvents} ariaLabel="Timeline of our holdings in each theme" />;
}

function rowTip(s: ThemeStat, file: NonNullable<ReturnType<typeof useThemesFile>['file']>): TipContent {
  const t = s.theme;
  const c = t.cycle;
  const rows: TipRow[] = [{ label: 'Our stocks', heading: true }];
  for (const m of t.members) {
    const h = file.stocks[m.symbol]?.holding;
    rows.push({ label: `${m.company} · ${m.role === 'Main player' ? 'Main' : 'Side'}`, value: h ? (h.still_holding ? 'held' : 'sold') : '—', color: m.role === 'Main player' ? t.color : `${t.color}66` });
  }
  rows.push({ label: 'The theme', heading: true });
  rows.push({ label: 'At our first buy', value: s.stageAtFirstBuy ?? '—' });
  rows.push({ label: 'Theme peak', value: c?.peak ? dateLabel(c.peak.date) : '—', color: '#F59E0B' });
  rows.push({ label: 'Our last sell', value: c?.still_held ? 'Still held' : dateLabel(c?.last_sell) });
  return { title: t.name, color: t.color, rows, note: peakLine(t).text + (c?.peak && !c.peak.window_complete && !c.still_held ? ' (peak may not be final)' : '') };
}

function tradeTip(t: Trade, theme: string, ccy: 'inr' | 'usd'): TipContent {
  return {
    title: `${t.side === 'Buy' ? '▲ Bought' : '▼ Sold'} ${t.name}`,
    color: t.side === 'Buy' ? C.buy : C.sell,
    rows: [
      { label: 'Date', value: dateLabel(t.trade_date) },
      { label: 'Amount', value: money(ccy === 'usd' ? t.value_usd : t.value_inr, ccy) },
      { label: 'Theme', value: theme },
    ],
  };
}
