import { useCallback, useMemo, useRef, useState } from 'react';
import { CalendarDays, ShoppingBag, HandCoins, Flame, BarChart3 } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C, MARKET_COLOR, ramp, rampText } from '../../lib/palette';
import { MONTHS, MONTHS_LONG, money, num, move, monthLabel } from '../../lib/format';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { Segmented } from '../../components/ui/Controls';
import { ScrollFade } from '../../components/ui/ScrollFade';
import { MoveRight } from 'lucide-react';
import { FloatingTooltip, type TipContent, type TipRow } from '../../components/charts/ChartBase';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip, thinInterval, focusSeries } from '../../lib/echartsTheme';
import { aggregate, topCompanies, marketMove, type MonthAgg } from './monthly';

type View = 'grid' | 'timeline';

const MARKET_NAME = { smallcap250: 'Nifty Smallcap 250', nifty50: 'Nifty 50', midcap150: 'Nifty Midcap 150' } as const;

export default function ByMonth({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const agg = useMemo(() => aggregate(trades, amountOf), [trades, amountOf]);
  const allYears = useMemo(() => [...new Set(data.trades.map((t) => t.year))].sort((a, b) => b - a), [data.trades]);
  const years = filters.year === 'all' ? allYears : [filters.year];
  const isCount = filters.measure === 'count';
  const [view, setView] = useState<View>('grid');
  const val = (s: { count: number; amount: number }) => (isCount ? s.count : s.amount);
  const fmt = (v: number) => (isCount ? num(v) : money(v, filters.ccy));

  // colour scales: one per side for months, one per side for totals
  const scale = useMemo(() => {
    let mb = 0,
      ms = 0,
      tb = 0,
      ts = 0;
    for (const a of agg.values()) {
      if (!years.includes(a.year)) continue;
      if (a.month === 0) {
        tb = Math.max(tb, val(a.buy));
        ts = Math.max(ts, val(a.sell));
      } else {
        mb = Math.max(mb, val(a.buy));
        ms = Math.max(ms, val(a.sell));
      }
    }
    return { mb: mb || 1, ms: ms || 1, tb: tb || 1, ts: ts || 1 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agg, years.join(','), isCount]);

  const tipFor = useCallback(
    (y: number, m: number, side: 'Buy' | 'Sell'): TipContent => {
      const a = agg.get(`${y}-${m}`);
      const b = a?.buy ?? { count: 0, amount: 0 };
      const s = a?.sell ?? { count: 0, amount: 0 };
      const rows: TipRow[] = [
        { label: 'Buys', value: `${b.count} · ${money(b.amount, filters.ccy)}`, color: C.buy },
        { label: 'Sells', value: `${s.count} · ${money(s.amount, filters.ccy)}`, color: C.sell },
      ];
      const top = topCompanies(a, 5);
      if (top.length) {
        rows.push({ label: 'Most traded', heading: true });
        for (const c of top) {
          const n = c.buys + c.sells;
          rows.push({
            label: c.name,
            value: `${n} trade${n === 1 ? '' : 's'} · ${money(c.amount, filters.ccy)}`,
            color: c.sells === 0 ? C.buy : c.buys === 0 ? C.sell : C.axis,
          });
        }
      }
      const mv = marketMove(data.market, filters.market, y, m);
      rows.push({ label: m === 0 ? 'Market that year' : 'Market that month', heading: true });
      rows.push({ label: MARKET_NAME[filters.market], value: move(mv), color: MARKET_COLOR[filters.market] });
      // tagged trades (IPO, special deal) and the Own-choices reminder go in the dashed note
      const notes = [...new Set(a?.notes ?? [])];
      if (filters.scope === 'own') notes.push('Own choices only: buys right after new money are hidden');
      return {
        title: m === 0 ? `${y} · whole year` : `${MONTHS_LONG[m - 1]} ${y}`,
        color: side === 'Buy' ? C.buy : C.sell,
        rows,
        note: notes.length ? notes.join(' · ') : undefined,
      };
    },
    [agg, data.market, filters.ccy, filters.market, filters.scope]
  );

  // stat chips (max 3)
  const totals = useMemo(() => {
    let b = 0,
      s = 0,
      best: MonthAgg | null = null;
    for (const a of agg.values()) {
      if (a.month === 0) {
        b += val(a.buy);
        s += val(a.sell);
      } else if (!best || val(a.buy) + val(a.sell) > val(best.buy) + val(best.sell)) best = a;
    }
    return { b, s, best };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agg, isCount]);

  const banner = useMemo(() => {
    let best: MonthAgg | null = null;
    for (const a of agg.values()) if (a.month === 0 && (!best || val(a.buy) + val(a.sell) > val(best.buy) + val(best.sell))) best = a;
    if (!best) return 'No trades in this view';
    const v = val(best.buy) + val(best.sell);
    if (filters.year !== 'all') return `${best.year}: ${fmt(val(best.buy))} ${isCount ? 'buys' : 'bought'}, ${fmt(val(best.sell))} ${isCount ? 'sells' : 'sold'}`;
    return isCount ? `${best.year} was our busiest year: ${fmt(v)} trades` : `${best.year} saw the most money moved: ${fmt(v)}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agg, isCount, filters.year, filters.ccy]);

  return (
    <div>
      <AnswerBanner tab="checklist" text={banner} />
      <ChipStrip>
        <Chip icon={ShoppingBag} value={fmt(totals.b)} label={isCount ? 'buys' : 'bought'} color={C.buy} />
        <Chip icon={HandCoins} value={fmt(totals.s)} label={isCount ? 'sells' : 'sold'} color={C.sell} />
        <Chip
          icon={Flame}
          value={totals.best ? monthLabel(totals.best.year, totals.best.month) : '—'}
          label={totals.best ? `busiest · ${fmt(val(totals.best.buy) + val(totals.best.sell))}` : 'busiest month'}
          color={C.mixed}
        />
      </ChipStrip>

      <Card>
        <CardHeader
          icon={view === 'grid' ? CalendarDays : BarChart3}
          accent={view === 'grid' ? C.brand : C.violet}
          title="Buys and sells by month"
          subtitle={view === 'timeline' ? 'Buys above the line, sells below' : isCount ? 'Darker colour = more trades that month' : 'Darker colour = more money that month'}
          right={
            <Segmented<View>
              ariaLabel="Grid or timeline"
              value={view}
              onChange={setView}
              options={[
                { value: 'grid', label: 'Grid' },
                { value: 'timeline', label: 'Timeline' },
              ]}
            />
          }
        />
        {view === 'grid' ? (
          <>
            <div className="-mt-1 mb-2 flex flex-wrap items-center justify-between gap-2">
              <RampLegend isCount={isCount} />
              <span className="flex items-center gap-1 text-label font-semibold text-grey sm:hidden">
                Swipe for more months <MoveRight size={12} />
              </span>
            </div>
            <Heatmap years={years} agg={agg} scale={scale} val={val} fmt={fmt} tipFor={tipFor} />
          </>
        ) : (
          <MonthBars trades={trades} years={years} isCount={isCount} amountOf={amountOf} fmt={fmt} tipFor={tipFor} />
        )}
      </Card>
    </div>
  );
}

function RampLegend({ isCount }: { isCount: boolean }) {
  const steps = [0.1, 0.35, 0.6, 0.85, 1];
  return (
    <div className="flex items-center gap-4 text-label text-grey">
      {[
        { c: C.buy, l: 'Buys' },
        { c: C.sell, l: 'Sells' },
      ].map((x) => (
        <span key={x.l} className="inline-flex items-center gap-1.5">
          <span className="font-semibold text-slate-600">{x.l}</span>
          <span className="flex overflow-hidden rounded">
            {steps.map((t) => (
              <span key={t} className="h-2.5 w-3" style={{ background: ramp(x.c, t) }} />
            ))}
          </span>
        </span>
      ))}
      <span className="hidden sm:inline">{isCount ? 'few → many' : 'less → more'}</span>
    </div>
  );
}

function Heatmap({
  years,
  agg,
  scale,
  val,
  fmt,
  tipFor,
}: {
  years: number[];
  agg: Map<string, MonthAgg>;
  scale: { mb: number; ms: number; tb: number; ts: number };
  val: (s: { count: number; amount: number }) => number;
  fmt: (v: number) => string;
  tipFor: (y: number, m: number, side: 'Buy' | 'Sell') => TipContent;
}) {
  const [tip, setTip] = useState<{ x: number; y: number; content: TipContent } | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const show = (e: React.MouseEvent, y: number, m: number, side: 'Buy' | 'Sell') => {
    setTip({ x: e.clientX, y: e.clientY, content: tipFor(y, m, side) });
    setActive(`${y}-${m}-${side}`);
  };
  const hide = () => {
    setTip(null);
    setActive(null);
  };

  const cell = (y: number, m: number, side: 'Buy' | 'Sell', i: number) => {
    const a = agg.get(`${y}-${m}`);
    const s = side === 'Buy' ? a?.buy : a?.sell;
    const v = s ? val(s) : 0;
    const max = m === 0 ? (side === 'Buy' ? scale.tb : scale.ts) : side === 'Buy' ? scale.mb : scale.ms;
    const t = v / max;
    const hue = side === 'Buy' ? C.buy : C.sell;
    const key = `${y}-${m}-${side}`;
    const isTotal = m === 0;
    return (
      <td key={key} className={`p-0.5 ${isTotal ? 'pl-2' : ''}`}>
        <div
          onMouseMove={(e) => show(e, y, m, side)}
          onMouseLeave={hide}
          onClick={(e) => show(e, y, m, side)}
          className={`anim-cell tnum flex h-9 cursor-default items-center justify-center rounded-lg px-1 text-body transition-[transform,box-shadow] duration-150 ${
            active === key ? 'scale-[1.06] shadow-md ring-2 ring-white' : ''
          } ${isTotal ? 'font-extrabold' : 'font-semibold'}`}
          style={{
            background: v ? ramp(hue, t) : '#F8FAFC',
            color: v ? rampText(t) : '#CBD5E1',
            animationDelay: `${Math.min(i, 30) * 12}ms`,
            boxShadow: isTotal && v ? `inset 0 0 0 1px ${hue}33` : undefined,
          }}
        >
          {v ? fmt(v) : '·'}
        </div>
      </td>
    );
  };

  return (
    <div ref={box} onMouseLeave={hide}>
    <ScrollFade fadeFrom="#FFFFFF" onScroll={hide}>
      <table className="w-full min-w-[760px] table-fixed border-separate" style={{ borderSpacing: 0 }}>
        <colgroup>
          <col style={{ width: 92 }} />
          {MONTHS.map((m) => (
            <col key={m} />
          ))}
          <col style={{ width: 104 }} />
        </colgroup>
        <thead>
          <tr>
            <th className="sticky left-0 z-[2] bg-white" />
            {MONTHS.map((m) => (
              <th key={m} className="pb-2 text-center text-label font-semibold uppercase tracking-wide text-grey">
                {m}
              </th>
            ))}
            <th className="pb-2 pl-2 text-center text-label font-semibold uppercase tracking-wide text-ink">Total</th>
          </tr>
        </thead>
        <tbody>
          {years.map((y, yi) => (
            <YearRows key={y} y={y} first={yi === 0} cell={cell} />
          ))}
        </tbody>
      </table>
    </ScrollFade>
      <FloatingTooltip tip={tip} bounds={box} />
    </div>
  );
}

function YearRows({ y, first, cell }: { y: number; first: boolean; cell: (y: number, m: number, side: 'Buy' | 'Sell', i: number) => JSX.Element }) {
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  return (
    <>
      {!first && (
        <tr aria-hidden>
          <td colSpan={14} className="h-2" />
        </tr>
      )}
      {(['Buy', 'Sell'] as const).map((side, si) => (
        <tr key={side}>
          <th scope="row" className="sticky left-0 z-[1] bg-white pr-2 text-left">
            <div className="flex h-9 items-center gap-2">
              <span className={`tnum w-9 text-ctl font-extrabold text-ink ${si === 1 ? 'invisible' : ''}`}>{y}</span>
              <span className="inline-flex items-center gap-1 text-label font-semibold" style={{ color: side === 'Buy' ? C.buy : C.sell }}>
                <span className="h-2 w-2 rounded-sm" style={{ background: side === 'Buy' ? C.buy : C.sell }} />
                {side === 'Buy' ? 'Buys' : 'Sells'}
              </span>
            </div>
          </th>
          {months.map((m, i) => cell(y, m, side, i + si * 12))}
          {cell(y, 0, side, 24 + si)}
        </tr>
      ))}
    </>
  );
}

function MonthBars({
  trades,
  years,
  isCount,
  amountOf,
  fmt,
  tipFor,
}: {
  trades: Trade[];
  years: number[];
  isCount: boolean;
  amountOf: (t: Trade) => number;
  fmt: (v: number) => string;
  tipFor: (y: number, m: number, side: 'Buy' | 'Sell') => TipContent;
}) {
  const option = useMemo(() => {
    const ys = [...years].sort((a, b) => a - b);
    // continuous months from the first to the last month that has a trade in view
    const keys: { y: number; m: number }[] = [];
    const firstY = ys[0];
    const lastY = ys[ys.length - 1];
    const inView = trades.filter((t) => ys.includes(t.year));
    const minKey = inView.reduce((mn, t) => Math.min(mn, t.year * 12 + t.month - 1), Infinity);
    const maxKey = inView.reduce((mx, t) => Math.max(mx, t.year * 12 + t.month - 1), -Infinity);
    const from = isFinite(minKey) ? minKey : firstY * 12;
    const to = isFinite(maxKey) ? maxKey : lastY * 12 + 11;
    for (let k = from; k <= to; k++) keys.push({ y: Math.floor(k / 12), m: (k % 12) + 1 });
    const idx = new Map(keys.map((k, i) => [`${k.y}-${k.m}`, i]));
    const buys = new Array(keys.length).fill(0);
    const sells = new Array(keys.length).fill(0);
    for (const t of inView) {
      const i = idx.get(`${t.year}-${t.month}`);
      if (i == null) continue;
      const v = isCount ? 1 : amountOf(t);
      if (t.side === 'Buy') buys[i] += v;
      else sells[i] -= v;
    }
    const labels = keys.map((k) => `${MONTHS[k.m - 1]} ’${String(k.y).slice(2)}`);
    return {
      grid: { left: 8, right: 8, top: 36, bottom: 8, containLabel: true },
      legend: { data: ['Buys', 'Sells'] },
      // item trigger: the header colour follows the hovered bar (buys emerald, sells rose)
      tooltip: htmlTooltip((p) => {
        const q = p as { dataIndex: number; seriesName: string };
        const k = keys[q.dataIndex];
        return k ? tipFor(k.y, k.m, q.seriesName === 'Sells' ? 'Sell' : 'Buy') : null;
      }, 'item'),
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { interval: thinInterval(labels.length) },
      },
      yAxis: {
        type: 'value',
        splitNumber: 4,
        axisLabel: { formatter: (v: number) => (v === 0 ? '0' : fmt(Math.abs(v))) },
      },
      series: [
        {
          name: 'Buys',
          type: 'bar',
          stack: 'flow',
          data: buys,
          itemStyle: { color: C.buy, borderRadius: [4, 4, 0, 0] },
          barMaxWidth: 18,
          ...focusSeries,
        },
        {
          name: 'Sells',
          type: 'bar',
          stack: 'flow',
          data: sells,
          itemStyle: { color: C.sell, borderRadius: [0, 0, 4, 4] },
          barMaxWidth: 18,
          ...focusSeries,
        },
      ],
    };
  }, [trades, years, isCount, amountOf, fmt, tipFor]);

  return <EChart option={option} height={260} ariaLabel="Buys and sells per month" />;
}
