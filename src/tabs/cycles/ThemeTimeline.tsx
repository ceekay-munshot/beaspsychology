import { useCallback, useMemo, useState } from 'react';
import { GanttChart, Layers, CheckCircle2, Hourglass, Loader2, ClipboardList } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C } from '../../lib/palette';
import { dateLabel, money, num } from '../../lib/format';
import { weightedMedian, yearWindow } from '../../lib/metrics';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip } from '../../lib/echartsTheme';
import type { TipContent } from '../../components/charts/ChartBase';
import { DataTable, Chip as TChip, meaningCol, type Tone } from '../../components/ui/DataTable';
import { ROLE } from '../../lib/dataKeys';
import { ROLE_HINT, ROLE_NAME, isDirect, vsMarketMid, vsMarketShort } from '../../lib/words';
import { CardViewToggle, ChartOrTable, useCardView } from '../../components/ui/ViewSwitch';
import { ThemeDetail } from './ThemeDetail';
import { ReviewDrawer } from './ReviewDrawer';
import { STAGE_NAME, STAGE_SHORT, peakLine, useThemeStats, useThemesFile, type Stage, type ThemeStat } from './useThemes';

type TFile = NonNullable<ReturnType<typeof useThemesFile>['file']>;
const STAGE_TONE: Record<Stage, Tone> = { Early: 'good', Middle: 'mixed', 'Near the top': 'bad' };

const START = '2022-01-01';
// a five-point star, for the sector's highest point and its legend icon
const STAR = 'path://M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z';

export default function ThemeTimeline({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const isCount = filters.measure === 'count';
  const w = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);
  const { file, err } = useThemesFile();
  const stats = useThemeStats(file, trades, filters.market, w);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = stats.find((s) => s.theme.name === picked) ?? stats[0] ?? null;
  const [view, setView] = useCardView();
  const [review, setReview] = useState(false);
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;

  const exited = stats.filter((s) => s.theme.cycle && !s.theme.cycle.still_held);
  const before = exited.filter((s) => (s.theme.cycle!.days_sold_before_peak ?? 0) > 0);
  const banner = !stats.length
    ? 'No sectors in this view'
    : exited.length
      ? `We sold before the top in ${before.length} of ${exited.length} sectors`
      : `We still hold all ${stats.length} sectors in this view`;

  if (err) return <p className="py-16 text-center text-body text-grey">Couldn’t load the sectors ({err}).</p>;
  if (!file)
    return (
      <div className="grid h-[480px] place-items-center text-grey">
        <Loader2 className="animate-spin" />
      </div>
    );

  return (
    <div>
      <AnswerBanner tab="cycles" text={banner} />
      <ChipStrip
        right={
          <button onClick={() => setReview(true)} className="inline-flex h-9 items-center gap-2 rounded-xl border border-black/10 bg-white px-3 text-ctl font-semibold text-ink shadow-sm hover:border-brand/40">
            <ClipboardList size={15} className="text-brand" /> Review sectors
            <span className="tnum rounded-md bg-canvas px-1.5 text-label text-grey">
              {Object.values(file.stocks).filter((x) => x.checked_by_human).length}/{Object.keys(file.stocks).length} checked
            </span>
          </button>
        }
      >
        <Chip icon={Layers} value={num(stats.length)} label="sectors we traded" color={C.brand} />
        <Chip icon={CheckCircle2} value={num(exited.length)} label="fully sold" color={C.smart} />
        <Chip icon={Hourglass} value={num(stats.length - exited.length)} label="still held" color={C.midcap150} />
      </ChipStrip>
      <Card id="proof-sectors">
        <CardHeader icon={GanttChart} title="How long we held each sector" subtitle="Bars = time held · ▲ first buy · ▼ last sell · ★ sector’s highest point" accent="#14B8A6" right={<CardViewToggle value={view} onChange={setView} />} />
        <ChartOrTable
          view={view}
          minHeight={(narrow ? 56 : 40) + stats.length * 64 + 44}
          chart={<Timeline stats={stats} file={file} year={filters.year} end={data.meta.prices_as_of} ccy={filters.ccy} market={filters.market} onPick={setPicked} selected={selected?.theme.name ?? null} />}
          table={<ThemeTable stats={stats} onPick={setPicked} />}
        />
      </Card>
      {selected && <ThemeDetail stat={selected} file={file} market={filters.market} ccy={filters.ccy} isCount={isCount} year={filters.year} />}
      <ReviewDrawer open={review} onClose={() => setReview(false)} file={file} />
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
  stat: ThemeStat;
}

function Timeline({ stats, file, year, end, ccy, market, onPick, selected }: { stats: ThemeStat[]; file: TFile; year: 'all' | number; end: string; ccy: 'inr' | 'usd'; market: string; onPick: (n: string) => void; selected: string | null }) {
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const { option, height } = useMemo(() => {
    const rows = stats.map((s) => s.theme.name);
    const holds: Hold[] = [];
    const laneOf = new Map<string, { row: number; lane: number; lanes: number }>();
    stats.forEach((s, i) => {
      const mem = [...s.theme.members].sort((a, b) => (a.role === b.role ? a.company.localeCompare(b.company) : isDirect(a.role) ? -1 : 1)).filter((m) => file.stocks[m.symbol]?.holding);
      mem.forEach((m, lane) => {
        const h = file.stocks[m.symbol].holding!;
        laneOf.set(m.symbol, { row: i, lane, lanes: mem.length });
        holds.push({ row: i, lane, lanes: mem.length, start: Date.parse(h.from), end: Date.parse(h.to), color: s.theme.color, side: !isDirect(m.role), name: m.company, symbol: m.symbol, stat: s });
      });
    });
    // only the first buy and (once fully sold) the last sell of each stock
    const tradeItems = stats.flatMap((s) =>
      s.theme.members.flatMap((m) => {
        const mine = s.trades.filter((t) => t.company === m.symbol);
        const firstBuy = mine.filter((t) => t.side === 'Buy').sort((a, b) => a.trade_date.localeCompare(b.trade_date))[0];
        const lastSell = file.stocks[m.symbol]?.holding?.still_holding ? undefined : mine.filter((t) => t.side === 'Sell').sort((a, b) => b.trade_date.localeCompare(a.trade_date))[0];
        return [firstBuy, lastSell].filter((t): t is Trade => !!t).map((t) => ({ t, theme: s.theme.name, ...(laneOf.get(t.company) ?? { row: 0, lane: 0, lanes: 1 }) }));
      })
    );
    const peaks = stats.map((s, i) => (s.theme.cycle?.peak ? [Date.parse(s.theme.cycle.peak.date), i] : null)).filter(Boolean) as number[][];
    const [zs, ze] = yearWindow(year, START, end);
    const bandH = 64;
    const top = narrow ? 56 : 40;
    const h = top + rows.length * bandH + 44;

    type Api = { value: (i: number) => number; coord: (v: number[]) => number[]; size: (v: number[]) => number[] };
    type Params = { coordSys: { x: number; y: number; width: number; height: number } };
    const laneBox = (api: Api, row: number, lane: number, lanes: number) => {
      const yc = api.coord([Date.parse(START), row])[1];
      const band = api.size([0, 1])[1];
      const pad = 5;
      const lh = (band - pad * 2) / lanes;
      return { y: yc - band / 2 + pad + lane * lh, lh };
    };
    const holdSeries = (side: boolean) => ({
      name: side ? ROLE_NAME[ROLE.indirect] : ROLE_NAME[ROLE.direct],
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
      name: side === 'Buy' ? 'First buy' : 'Last sell',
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
        const s = 5.5;
        const pts = side === 'Buy' ? [[x, yc - s], [x - s, yc + s * 0.8], [x + s, yc + s * 0.8]] : [[x, yc + s], [x - s, yc - s * 0.8], [x + s, yc - s * 0.8]];
        return { type: 'polygon', shape: { points: pts }, style: { fill: side === 'Buy' ? C.buy : C.sell, stroke: '#fff', lineWidth: 0.8 } };
      },
    });
    const option = {
      grid: { left: 8, right: 16, top, bottom: 40, containLabel: true },
      legend: {
        data: [
          { name: ROLE_NAME[ROLE.direct], icon: 'roundRect' },
          { name: ROLE_NAME[ROLE.indirect], icon: 'roundRect' },
          { name: 'First buy', icon: 'triangle' },
          { name: 'Last sell', icon: 'path://M0 0h10L5 9z' },
          { name: 'Highest point', icon: STAR },
        ],
        type: narrow ? 'scroll' : 'plain',
      },
      tooltip: htmlTooltip((p) => {
        const q = p as { seriesName: string; data: number[] };
        if (q.seriesName === 'First buy' || q.seriesName === 'Last sell') {
          const it = tradeItems[q.data[2]];
          return tradeTip(it.t, it.theme, ccy);
        }
        if (q.seriesName.endsWith('player')) return holdTip(holds[q.data[3]], file, market);
        const row = q.data[1];
        return stats[row] ? rowTip(stats[row]) : null;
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
          name: 'Highest point',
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
            const right = x + r + 34 < cs.x + cs.width;
            return {
              type: 'group',
              children: [
                { type: 'polygon', shape: { points: pts }, style: { fill: '#F59E0B', stroke: '#fff', lineWidth: 1 } },
                { type: 'text', style: { text: 'Top', x: right ? x + r + 2 : x - r - 2, y: cy, align: right ? 'left' : 'right', verticalAlign: 'middle', fill: '#B45309', font: '700 11px Rubik, sans-serif', backgroundColor: 'rgba(255,255,255,0.85)', padding: [1, 3], borderRadius: 3 } },
              ],
            };
          },
        },
      ],
    };
    return { option, height: h };
  }, [stats, file, year, end, ccy, market, narrow, selected]);

  const onEvents = useMemo(
    () => ({
      click: (p: unknown) => {
        const q = p as { seriesName: string; data: number[] };
        let row: number | undefined;
        if (q.seriesName === 'rows' || q.seriesName === 'Highest point') row = q.data[1];
        else if (q.seriesName.endsWith('play')) row = q.data[2];
        if (row != null && stats[row]) onPick(stats[row].theme.name);
      },
    }),
    [stats, onPick]
  );
  return <EChart option={option} height={height} onEvents={onEvents} ariaLabel="Timeline of how long we held each sector" />;
}

function rowTip(s: ThemeStat): TipContent {
  const t = s.theme;
  const c = t.cycle;
  const pl = peakLine(t).text;
  return {
    title: t.name,
    color: t.color,
    lead: `${pl}${c?.peak && !c.peak.window_complete && !c.still_held ? ' (this may still change)' : ''}.`,
    rows: [
      { label: 'Our first buy', value: s.firstBuy ? `${dateLabel(s.firstBuy)}${s.stageAtFirstBuy ? ` · ${STAGE_NAME[s.stageAtFirstBuy].toLowerCase()}` : ''}` : '—' },
      { label: 'Sector’s highest point', value: c?.peak ? dateLabel(c.peak.date) : '—', color: '#F59E0B' },
      { label: 'Our last sell', value: c?.still_held ? 'Still held' : dateLabel(c?.last_sell) },
    ],
  };
}

/** One stock's holding: who it is, how long we held it, and how it went. */
function holdTip(h: Hold, file: TFile, market: string): TipContent {
  const st = file.stocks[h.symbol];
  const hold = st?.holding;
  const mine = h.stat.trades.filter((t) => t.company === h.symbol);
  const buys = mine.filter((t) => t.side === 'Buy');
  const beat = weightedMedian(buys.filter((t) => t.checks.after['6m']?.markets[market as 'smallcap250']?.beat_market != null).map((t) => ({ v: t.checks.after['6m']!.markets[market as 'smallcap250'].beat_market as number, w: 1 })));
  const d = st?.sell_vs_peak_days;
  return {
    title: h.name,
    color: h.color,
    lead: hold ? `${h.side ? 'Indirect' : 'Direct'} play on ${h.stat.theme.name}. Held from ${dateLabel(hold.from)} to ${hold.still_holding ? 'today' : dateLabel(hold.to)}.` : `${h.side ? 'Indirect' : 'Direct'} play on ${h.stat.theme.name}.`,
    rows: [
      { label: 'Our trades', value: `${buys.length} buy${buys.length === 1 ? '' : 's'} · ${mine.length - buys.length} sell${mine.length - buys.length === 1 ? '' : 's'}` },
      { label: 'Result', value: hold?.still_holding ? 'Still held' : d == null ? 'Sold' : d < 0 ? `Sold ${Math.abs(d)} days before the top` : `Sold ${d} days after the top`, color: hold?.still_holding ? C.brand : d == null ? C.slate : d < 0 ? C.smart : C.risky },
      ...(beat != null ? [{ label: '6 months later', value: vsMarketMid(beat, 1), color: beat >= 0 ? C.smart : C.risky }] : []),
    ],
  };
}

function tradeTip(t: Trade, theme: string, ccy: 'inr' | 'usd'): TipContent {
  return {
    title: `${t.side === 'Buy' ? '▲ First buy' : '▼ Last sell'}: ${t.name}`,
    color: t.side === 'Buy' ? C.buy : C.sell,
    lead: `${t.side === 'Buy' ? 'Our first buy of' : 'We sold the last of'} ${t.name} on ${dateLabel(t.trade_date)}.`,
    rows: [
      { label: 'Amount', value: money(ccy === 'usd' ? t.value_usd : t.value_inr, ccy) },
      { label: 'Sector', value: theme },
    ],
  };
}

/** Table view: one row per sector. */
function ThemeTable({ stats, onPick }: { stats: ThemeStat[]; onPick: (n: string) => void }) {
  return (
    <DataTable
      ariaLabel="How long we held each sector"
      rows={stats}
      rowKey={(s) => s.theme.name}
      onRowClick={(s) => onPick(s.theme.name)}
      columns={[
        {
          key: 'sector',
          header: 'Sector',
          sort: (s) => s.theme.name,
          cell: (s) => (
            <span className="inline-flex max-w-[9.5rem] items-center gap-2 font-semibold text-ink">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.theme.color }} />
              {s.theme.name}
            </span>
          ),
        },
        {
          key: 'stocks',
          header: 'Our stocks',
          info: ROLE_HINT,
          cell: (s) => {
            const mine = s.theme.members.filter((m) => s.trades.some((t) => t.company === m.symbol));
            const line = (main: boolean) => {
              const names = mine.filter((m) => isDirect(m.role) === main).map((m) => m.company).sort();
              return names.length ? (
                <span className="flex items-baseline gap-1.5">
                  <TChip tone={main ? 'neutral' : 'na'}>{main ? 'Direct' : 'Indirect'}</TChip>
                  <span className="text-label text-slate-600">{names.join(', ')}</span>
                </span>
              ) : null;
            };
            return (
              <span className="flex min-w-[180px] max-w-[210px] flex-col gap-1">
                {line(true)}
                {line(false)}
              </span>
            );
          },
        },
        { key: 'first', header: 'First buy', sort: (s) => s.firstBuy, cell: (s) => <span className="tnum whitespace-nowrap">{dateLabel(s.firstBuy)}</span> },
        { key: 'stage', header: 'Sector’s price at first buy', info: 'Compared with the sector’s own lowest and highest prices', cell: (s) => (s.stageAtFirstBuy ? <TChip tone={STAGE_TONE[s.stageAtFirstBuy]}>{STAGE_SHORT[s.stageAtFirstBuy]}</TChip> : <span className="text-grey">—</span>) },
        { key: 'peak', header: 'Sector’s highest point', info: 'When the group of similar companies was at its highest', sort: (s) => s.theme.cycle?.peak?.date ?? null, cell: (s) => <span className="tnum whitespace-nowrap">{s.theme.cycle?.peak ? dateLabel(s.theme.cycle.peak.date) : '—'}</span> },
        {
          key: 'before',
          header: 'Sold before the top?',
          info: 'Did our last sell come before the sector’s highest point?',
          align: 'center',
          sort: (s) => (s.theme.cycle?.still_held ? 0 : (s.theme.cycle?.days_sold_before_peak ?? 0) > 0 ? 2 : 1),
          cell: (s) => {
            const c = s.theme.cycle;
            if (!c || c.still_held) return <TChip tone="na">Still held</TChip>;
            const d = c.days_sold_before_peak ?? 0;
            return d > 0 ? <TChip tone="good">✓ {d} days before</TChip> : <TChip tone="bad">✗ {Math.abs(d)} days after</TChip>;
          },
        },
        {
          key: 'now',
          header: 'Sector today vs its top',
          info: 'How far the sector is below its highest point today (sectors we still hold)',
          align: 'right',
          sort: (s) => s.theme.cycle?.pct_below_peak ?? null,
          cell: (s) => {
            const v = s.theme.cycle?.pct_below_peak;
            return v == null ? <span className="text-grey">—</span> : <span className="tnum font-bold" style={{ color: v > -5 ? '#15803D' : v > -20 ? '#B45309' : '#B91C1C' }}>{v > -0.5 ? 'At its top' : `${v.toFixed(1)}%`}</span>;
          },
        },
        {
          key: 'after',
          header: 'After 6 months',
          info: 'Our buys in this sector compared with the market, 6 months later (the middle result)',
          align: 'right',
          sort: (s) => s.medianBeat6m,
          cell: (s) => (s.medianBeat6m == null ? <span className="text-grey">Too recent</span> : <span className="tnum whitespace-nowrap font-bold" style={{ color: s.medianBeat6m >= 0 ? '#15803D' : '#B91C1C' }}>{vsMarketShort(s.medianBeat6m)}</span>),
        },
        meaningCol<ThemeStat>((s) => {
          const c = s.theme.cycle;
          if (!c) return null;
          if (!c.still_held) return (c.days_sold_before_peak ?? 0) > 0 ? { v: 'good', text: 'Sold before the top' } : { v: 'bad', text: 'Sold after the top' };
          const v = c.pct_below_peak;
          return v == null ? null : v > -5 ? { v: 'good', text: 'Held, near its top' } : v > -20 ? { v: 'same', text: 'Held, a little below top' } : { v: 'bad', text: 'Held, far below its top' };
        }),
      ]}
    />
  );
}
