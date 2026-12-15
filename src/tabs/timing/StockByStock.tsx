import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, LineChart, ShoppingBag, Gauge, TrendingDown, Tag, Loader2 } from 'lucide-react';
import type { AppData, StockFile, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { loadFile } from '../../lib/data';
import { C, X } from '../../lib/palette';
import { KIND_COLOR, KINDS, kindName, labelKind, labelName, plainTag, shortHistory, vsMarketMid, vsMarketShort } from '../../lib/words';
import { dateLabel, money, num, pct0, inr } from '../../lib/format';
import { yearWindow } from '../../lib/metrics';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner } from '../../components/ui/Banner';
import { Segmented } from '../../components/ui/Controls';
import { Combobox } from '../../components/ui/Combobox';
import { CardViewToggle, useCardView } from '../../components/ui/ViewSwitch';
import { DataTable, Num, Chip as TChip, LABEL_TONE, meaningCol, type Tone } from '../../components/ui/DataTable';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip, panelLabel } from '../../lib/echartsTheme';
import type { TipRow } from '../../components/charts/ChartBase';

type Metric = 'pe' | 'pb';
type Span = '3y' | '5y';
const SS_KEY = 'beas-tp-stock';
const addDaysIso = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);

export default function StockByStock({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const m = filters.market;
  const isCount = filters.measure === 'count';

  // stock list, sorted by number of trades in view
  const items = useMemo(() => {
    const n = new Map<string, number>();
    for (const t of trades) n.set(t.company, (n.get(t.company) ?? 0) + 1);
    return [...data.meta.coverage]
      .map((c) => ({ value: c.symbol, label: c.name, count: n.get(c.symbol) ?? 0 }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .map((c) => ({ value: c.value, label: c.label, hint: String(c.count) }));
  }, [trades, data.meta.coverage]);

  const [sym, setSym] = useState<string>(() => sessionStorage.getItem(SS_KEY) ?? '');
  const current = items.find((i) => i.value === sym) ? sym : items[0]?.value ?? '';
  useEffect(() => {
    if (current) sessionStorage.setItem(SS_KEY, current);
  }, [current]);
  const idx = items.findIndex((i) => i.value === current);
  const step = (d: number) => items.length && setSym(items[(idx + d + items.length) % items.length].value);

  const [file, setFile] = useState<StockFile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!current) return;
    let alive = true;
    setErr(null);
    loadFile<StockFile>(`stocks/${current}.json`)
      .then((f) => alive && setFile(f))
      .catch((e: Error) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [current]);

  const [metric, setMetric] = useState<Metric>('pe');
  const [view, setView] = useCardView();
  const [span, setSpan] = useState<Span>('3y');

  const mine = useMemo(() => trades.filter((t) => t.company === current), [trades, current]);
  const allMine = useMemo(() => data.trades.filter((t) => t.company === current), [data.trades, current]);
  const name = items.find((i) => i.value === current)?.label ?? current;
  const buys = mine.filter((t) => t.side === 'Buy');
  const sells = mine.filter((t) => t.side === 'Sell');
  const w = (t: Trade) => (isCount ? 1 : amountOf(t));

  const banner = useMemo(() => {
    const short = name.length > 18 ? name.split(' ')[0] : name;
    if (buys.length) {
      if (isCount) return `${short}: ${buys.filter((t) => t.label[m].label === 'green').length} of ${buys.length} buys came at a good time`;
      const tot = buys.reduce((a, t) => a + w(t), 0);
      const g = buys.filter((t) => t.label[m].label === 'green').reduce((a, t) => a + w(t), 0);
      return `${short}: ${pct0(tot ? (g / tot) * 100 : null)} of money was bought at a good time`;
    }
    if (sells.length) return `${short}: ${sells.filter((t) => t.label[m].label === 'green').length} of ${sells.length} sells came at a good time`;
    return `${short}: no trades in this view`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, buys, sells, m, isCount]);

  return (
    <div>
      <AnswerBanner tab="timing" text={banner} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <Card className={view === 'table' ? 'lg:col-span-4' : 'lg:col-span-3'}>
          <CardHeader
            icon={LineChart}
            accent={C.buy}
            title={name}
            subtitle="Price with buys ▲ and sells ▼ · expensive or cheap below"
            right={
              <div className="flex w-full min-w-0 items-center gap-1 sm:w-auto">
                <button aria-label="Previous stock" onClick={() => step(-1)} className="grid h-9 w-9 place-items-center rounded-xl border border-black/10 bg-white text-slate-600 shadow-sm hover:border-brand/40">
                  <ChevronLeft size={16} />
                </button>
                <Combobox ariaLabel="Stock" value={current} items={items} onChange={setSym} className="min-w-0 flex-1 sm:w-[240px] sm:flex-none" />
                <button aria-label="Next stock" onClick={() => step(1)} className="grid h-9 w-9 place-items-center rounded-xl border border-black/10 bg-white text-slate-600 shadow-sm hover:border-brand/40">
                  <ChevronRight size={16} />
                </button>
                <span className="ml-1">
                  <CardViewToggle value={view} onChange={setView} />
                </span>
              </div>
            }
          />
          {view === 'table' ? (
            <div style={{ minHeight: 480 }}>
              <StockTradesTable trades={mine} market={m} ccy={filters.ccy} />
            </div>
          ) : (
          <>
          <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
            <span className="text-label font-semibold uppercase tracking-wide text-grey">Expensive or cheap?</span>
            <Segmented<Metric> ariaLabel="Compare the price with profit or with what the company owns" value={metric} onChange={setMetric} options={[{ value: 'pe', label: 'vs profit (P/E)' }, { value: 'pb', label: 'vs what it owns (P/B)' }]} />
            <Segmented<Span> ariaLabel="Compare with the last 3 or 5 years" value={span} onChange={setSpan} options={[{ value: '3y', label: 'Last 3 years' }, { value: '5y', label: 'Last 5 years' }]} />
          </div>
          {err ? (
            <p className="py-16 text-center text-body text-grey">Couldn’t load prices for this stock ({err}).</p>
          ) : !file || file.symbol !== current ? (
            <div className="grid h-[480px] place-items-center text-grey">
              <Loader2 className="animate-spin" />
            </div>
          ) : (
            <StockChart file={file} trades={mine} market={m} metric={metric} span={span} year={filters.year} ccy={filters.ccy} name={name} />
          )}
          </>
          )}
        </Card>

        <div className={view === 'table' ? 'grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-4' : 'flex flex-col gap-4'}>
          <Card className="flex-1">
            <CardHeader icon={ShoppingBag} title="Trades" accent={C.buy} />
            <div className="grid grid-cols-2 gap-2">
              <Big label={isCount ? 'Buys' : 'Bought'} value={isCount ? num(buys.length) : money(buys.reduce((a, t) => a + amountOf(t), 0), filters.ccy)} color={C.buy} />
              <Big label={isCount ? 'Sells' : 'Sold'} value={isCount ? num(sells.length) : money(sells.reduce((a, t) => a + amountOf(t), 0), filters.ccy)} color={C.sell} />
            </div>
            <dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-label">
              <dt className="text-grey">First trade</dt>
              <dd className="tnum text-right font-semibold text-ink">{dateLabel(allMine[0]?.trade_date)}</dd>
              <dt className="text-grey">Last trade</dt>
              <dd className="tnum text-right font-semibold text-ink">{dateLabel(allMine.at(-1)?.trade_date)}</dd>
              <dt className="text-grey">Status</dt>
              <dd className="text-right font-semibold" style={{ color: holding(allMine) ? C.buy : C.slate }}>{holding(allMine) ? 'Still holding' : 'Fully sold'}</dd>
            </dl>
            {allMine.some((t) => t.tags.length) && (
              <div className="mt-2 flex flex-wrap gap-1">
                {allMine.flatMap((t) => t.tags.map((g) => ({ g, t }))).map(({ g, t }) => (
                  <span key={t.id + g.text} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-label font-semibold" style={{ background: `${C.pink}1A`, color: '#BE185D' }}>
                    <Tag size={11} /> {plainTag(g.kind, g.text)} · {dateLabel(t.trade_date)}
                  </span>
                ))}
              </div>
            )}
          </Card>
          <Card className="flex-1">
            <CardHeader icon={Gauge} title="Timing score" accent={C.mixed} />
            <MiniMix label="Buys" color={C.buy} list={buys} market={m} w={w} />
            <div className="h-2" />
            <MiniMix label="Sells" color={C.sell} list={sells} market={m} w={w} />
          </Card>
          <Card className="flex-1">
            <CardHeader icon={TrendingDown} title="After we sold" subtitle="Did the price fall afterwards?" accent={C.sell} />
            <AfterSold sells={sells} />
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Still holding = bought more shares than sold (split-adjusted). */
function holding(list: Trade[]) {
  const q = list.reduce((a, t) => a + (t.side === 'Buy' ? 1 : -1) * (t.qty_adj ?? t.qty), 0);
  return q > 0.5;
}

function Big({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-xl px-3 py-2" style={{ background: `linear-gradient(135deg, ${color}1A, ${color}08)` }}>
      <div className="text-label font-semibold uppercase tracking-wide text-grey">{label}</div>
      <div className="tnum text-page font-extrabold" style={{ color }}>
        {value}
      </div>
    </div>
  );
}

function MiniMix({ label, color, list, market, w }: { label: string; color: string; list: Trade[]; market: string; w: (t: Trade) => number }) {
  const side = label === 'Buys' ? 'Buy' : 'Sell';
  const tot = list.reduce((a, t) => a + w(t), 0);
  const segs = KINDS.map((k) => ({ k, v: list.filter((t) => labelKind(t.label[market as 'nifty50']) === k).reduce((a, t) => a + w(t), 0) })).filter((s) => s.v > 0);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-label">
        <span className="font-semibold" style={{ color }}>
          {label}
        </span>
        <span className="tnum text-grey">{list.length}</span>
      </div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
        {tot > 0 &&
          segs.map((s) => (
            <span key={s.k} title={`${kindName(s.k, side)}: ${pct0((s.v / tot) * 100)}`} style={{ width: `${(s.v / tot) * 100}%`, background: KIND_COLOR[s.k] }} />
          ))}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-2 text-label text-slate-600">
        {segs.map((s) => (
          <span key={s.k} className="inline-flex items-center gap-1" title={kindName(s.k, side)}>
            <span className="h-2 w-2 rounded-sm" style={{ background: KIND_COLOR[s.k] }} />
            <span className="tnum">{pct0((s.v / tot) * 100)}</span>
          </span>
        ))}
        {!segs.length && <span className="text-grey">No trades</span>}
      </div>
    </div>
  );
}

function AfterSold({ sells }: { sells: Trade[] }) {
  if (!sells.length) return <p className="text-body text-grey">No sells in this view</p>;
  const stat = (h: '3m' | '6m' | '12m') => {
    const judged = sells.filter((t) => t.checks.after[h]);
    return { n: judged.length, fell: judged.filter((t) => t.checks.after[h]!.stock < 0).length };
  };
  const six = stat('6m');
  return (
    <div>
      {six.n ? (
        <div className="tnum text-title font-extrabold text-ink">
          It fell <span style={{ color: six.fell ? C.smart : C.risky }}>{six.fell}</span> of {six.n} times
        </div>
      ) : (
        <div className="text-body text-grey">Too recent to judge</div>
      )}
      <div className="mt-2 space-y-1.5">
        {(['3m', '6m', '12m'] as const).map((h) => {
          const s = stat(h);
          return (
            <div key={h} className="grid grid-cols-[64px_1fr_44px] items-center gap-2 text-label">
              <span className="font-semibold text-slate-600">{h.replace('m', ' months')}</span>
              <span className="flex h-2 overflow-hidden rounded-full bg-slate-100">
                {s.n > 0 && (
                  <>
                    <span style={{ width: `${(s.fell / s.n) * 100}%`, background: C.smart }} />
                    <span style={{ width: `${100 - (s.fell / s.n) * 100}%`, background: C.risky }} />
                  </>
                )}
              </span>
              <span className="tnum text-right text-grey">{s.n ? `${s.fell}/${s.n}` : '—'}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-3 text-label text-slate-600">
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm" style={{ background: C.smart }} />It fell</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm" style={{ background: C.risky }} />It kept rising</span>
      </div>
    </div>
  );
}

function StockChart({ file, trades, market, metric, span, year, ccy, name }: { file: StockFile; trades: Trade[]; market: 'smallcap250' | 'nifty50' | 'midcap150'; metric: Metric; span: Span; year: 'all' | number; ccy: 'inr' | 'usd'; name: string }) {
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const option = useMemo(() => {
    const d = file.daily;
    const first = d.dates[0];
    const last = d.dates[d.dates.length - 1];
    const [zs, ze] = yearWindow(year, first, last);
    const price = d.dates.map((x, i) => [x, d.close[i]]);
    const a100 = d.dates.map((x, i) => [x, d.avg100[i]]);
    const a200 = d.dates.map((x, i) => [x, d.avg200[i]]);
    const val = (file.valuation?.[metric] ?? []).filter((p) => p[0] >= first);
    const ai = span === '3y' ? 2 : 3;
    const vline = val.map((p) => [p[0], p[1]]);
    const aline = val.map((p) => [p[0], p[ai]]);
    const hasAvg = val.some((p) => p[ai] != null);
    // pricey / cheap tints (weekly runs, joined end-to-start so there are no gaps)
    const areas: unknown[] = [];
    let runStart: number | null = null;
    let runKind: 'pricey' | 'cheap' | null = null;
    const flush = (end: number) => {
      if (runStart == null || !runKind) return;
      const endDate = val[Math.min(end, val.length - 1)][0];
      areas.push([{ xAxis: val[runStart][0], itemStyle: { color: runKind === 'pricey' ? `${X.pricey}26` : `${X.cheap}26` } }, { xAxis: endDate }]);
    };
    val.forEach((p, i) => {
      const k = p[ai] == null ? null : p[1] > (p[ai] as number) ? 'pricey' : 'cheap';
      if (k !== runKind) {
        flush(i);
        runStart = k ? i : null;
        runKind = k;
      }
    });
    flush(val.length - 1);

    const byDate = new Map<string, Trade[]>();
    for (const t of trades) (byDate.get(t.trade_date) ?? byDate.set(t.trade_date, []).get(t.trade_date)!).push(t);
    const maxAmt = Math.max(1, ...trades.map((t) => t.value_inr));
    const size = (t: Trade) => 9 + 17 * Math.sqrt(t.value_inr / maxAmt);
    const marker = (side: 'Buy' | 'Sell') =>
      trades
        .filter((t) => t.side === side && t.checks.close != null && t.checks.price_date)
        .map((t) => ({ value: [t.checks.price_date, t.checks.close], symbolSize: size(t) }));

    const pTop = 44;
    const pH = narrow ? 210 : 270;
    const sTop = pTop + pH + 44;
    const sH = narrow ? 84 : 100;
    const metricName = metric === 'pe' ? 'Price vs profit (P/E)' : 'Price vs what it owns (P/B)';
    const avgName = `Its ${span === '3y' ? '3-year' : '5-year'} average`;
    const grids = [
      { left: 56, right: 14, top: pTop, height: pH },
      { left: 56, right: 14, top: sTop, height: sH },
    ];
    const fmtP = (v: number) => (v >= 1000 ? `₹${(v / 1000).toFixed(1)}K` : `₹${Math.round(v)}`);

    return {
      animationDuration: 600,
      grid: grids,
      legend: [
        { top: 0, data: ['Price', '100-day average', '200-day average', 'Buys', 'Sells'], type: narrow ? 'scroll' : 'plain' },
        { top: sTop - 30, data: [metricName, avgName, 'Expensive', 'Cheap'], type: narrow ? 'scroll' : 'plain' },
      ],
      axisPointer: { link: [{ xAxisIndex: 'all' }], lineStyle: { color: '#94A3B8', type: 'dashed' } },
      tooltip: htmlTooltip((p) => {
        const arr = p as { seriesName: string; value: [string, number | null]; axisValue: number }[];
        const pr = arr.find((x) => x.seriesName === 'Price');
        const date = pr?.value?.[0] ?? (arr[0] ? new Date(arr[0].axisValue).toISOString().slice(0, 10) : '');
        if (!date) return null;
        const i = d.dates.indexOf(date);
        let k = -1;
        for (let j = 0; j < val.length && val[j][0] <= date; j++) k = j;
        const tagRow: TipRow | null = k >= 0 ? { label: metricName, value: `${val[k][1].toFixed(1)} (usual ${val[k][ai] == null ? '—' : (val[k][ai] as number).toFixed(1)})` } : null;
        // the usual level used less than the full 3 or 5 years → say so
        const histFrom = file.valuation?.history_from?.[metric] ?? null;
        const shortM = histFrom && k >= 0 && val[k][ai] != null && histFrom > addDaysIso(date, -(span === '3y' ? 3 : 5) * 365 + 120) ? Math.round((Date.parse(date) - Date.parse(histFrom)) / (30.44 * 86400000)) : null;
        const shortNote = shortM != null ? `Usual level: ${shortHistory(shortM)}` : undefined;
        const ts = byDate.get(date) ?? [];
        if (ts.length) {
          const t = ts[0];
          const lab = t.label[market];
          const a6 = t.checks.after['6m'];
          const vs = t.checks.above_100d;
          const more = ts.length > 1 ? ` (+${ts.length - 1} more trade that day)` : '';
          return {
            title: `${name} · ${dateLabel(date)}`,
            color: t.side === 'Buy' ? C.buy : C.sell,
            lead: `${t.side === 'Buy' ? 'Bought' : 'Sold'} ${num(t.qty)} shares at ${inr(t.avg_price)} (${money(ccy === 'usd' ? t.value_usd : t.value_inr, ccy)}). ${labelName(lab, t.side)}${lab.answerable ? `: ${lab.met.length} of ${lab.answerable} signs said go` : ''}.${more}`,
            rows: [
              { label: 'After 6 months', value: a6 ? (t.side === 'Buy' ? vsMarketMid(a6.markets[market]?.beat_market) : `${a6.stock < 0 ? 'Fell' : 'Rose'} ${Math.abs(a6.stock).toFixed(0)}% after we sold`) : 'Too recent', color: a6 ? ((t.side === 'Buy' ? (a6.markets[market]?.beat_market ?? 0) >= 0 : a6.stock < 0) ? C.smart : C.risky) : C.na },
              ...(vs?.value != null && vs.close && vs.avg ? [{ label: 'Price vs 100-day average', value: `${vs.value ? 'Above' : 'Below'} by ${Math.abs((vs.close / vs.avg - 1) * 100).toFixed(0)}%`, color: C.midcap150 }] : []),
              ...(tagRow ? [tagRow] : []),
            ],
            note: shortNote,
          };
        }
        if (i < 0) return null;
        const c = d.close[i];
        const a1 = d.avg100[i];
        return {
          title: `${name} · ${dateLabel(date)}`,
          color: C.slate,
          lead: c != null && a1 != null ? `Price ${inr(c)}, ${c > a1 ? 'above' : 'below'} its 100-day average.` : `Price ${inr(c)}.`,
          rows: [
            { label: '100-day average', value: inr(a1), color: C.midcap150 },
            { label: '200-day average', value: inr(d.avg200[i]), color: C.violet },
            ...(tagRow ? [tagRow] : []),
          ],
          note: shortNote,
        };
      }),
      xAxis: [
        { type: 'time', gridIndex: 0, min: first, max: last, axisLabel: { show: false }, splitLine: { show: false } },
        { type: 'time', gridIndex: 1, min: first, max: last, axisLabel: { hideOverlap: true }, splitNumber: 6, splitLine: { show: false } },
      ],
      yAxis: [
        { type: 'value', gridIndex: 0, scale: true, splitNumber: 4, axisLabel: { formatter: fmtP } },
        { type: 'value', gridIndex: 1, scale: true, splitNumber: 2, axisLabel: { formatter: (v: number) => v.toFixed(0) } },
      ],
      dataZoom: [
        { type: 'inside', xAxisIndex: [0, 1], startValue: zs, endValue: ze },
        {
          type: 'slider',
          xAxisIndex: [0, 1],
          startValue: zs,
          endValue: ze,
          height: 18,
          bottom: 4,
          left: 56,
          right: 14,
          showDetail: false,
          brushSelect: false,
          borderColor: 'transparent',
          backgroundColor: '#F1F5F9',
          fillerColor: 'rgba(16,185,129,0.15)',
          handleStyle: { color: '#fff', borderColor: C.buy },
          moveHandleStyle: { color: C.buy, opacity: 0.4 },
          dataBackground: { lineStyle: { color: '#CBD5E1' }, areaStyle: { color: '#E2E8F0' } },
          selectedDataBackground: { lineStyle: { color: C.buy }, areaStyle: { color: 'rgba(16,185,129,0.12)' } },
        },
      ],
      series: [
        { name: 'Price', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: price, symbol: 'none', lineStyle: { width: 1.6, color: C.slate }, itemStyle: { color: C.slate }, z: 3 },
        { name: '100-day average', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: a100, symbol: 'none', lineStyle: { width: 1.3, type: 'dashed', color: C.midcap150 }, itemStyle: { color: C.midcap150 } },
        { name: '200-day average', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: a200, symbol: 'none', lineStyle: { width: 1.3, type: 'dashed', color: C.violet }, itemStyle: { color: C.violet } },
        { name: 'Buys', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: marker('Buy'), symbol: 'triangle', showSymbol: true, lineStyle: { width: 0, opacity: 0 }, itemStyle: { color: C.buy, borderColor: '#fff', borderWidth: 1 }, z: 6, emphasis: { scale: 1.3 } },
        { name: 'Sells', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: marker('Sell'), symbol: 'triangle', symbolRotate: 180, showSymbol: true, lineStyle: { width: 0, opacity: 0 }, itemStyle: { color: C.sell, borderColor: '#fff', borderWidth: 1 }, z: 6, emphasis: { scale: 1.3 } },
        {
          name: metricName,
          type: 'line',
          xAxisIndex: 1,
          yAxisIndex: 1,
          data: vline,
          symbol: 'none',
          lineStyle: { width: 1.4, color: C.ink },
          itemStyle: { color: C.ink },
          markArea: { silent: true, data: areas },
        },
        { name: avgName, type: 'line', xAxisIndex: 1, yAxisIndex: 1, data: aline, symbol: 'none', connectNulls: false, lineStyle: { width: 1.2, type: 'dashed', color: C.axis }, itemStyle: { color: C.axis } },
        // legend-only entries (line type: an empty bar series would stretch the time axis)
        { name: 'Expensive', type: 'line', xAxisIndex: 1, yAxisIndex: 1, data: [], itemStyle: { color: `${X.pricey}80` }, lineStyle: { width: 0 } },
        { name: 'Cheap', type: 'line', xAxisIndex: 1, yAxisIndex: 1, data: [], itemStyle: { color: `${X.cheap}80` }, lineStyle: { width: 0 } },
      ],
      graphic: [
        panelLabel('Price', 56, pTop),
        panelLabel(metricName, 56, sTop),
        ...(!val.length || !hasAvg
          ? [
              {
                type: 'text',
                left: 'center',
                top: sTop + sH / 2 - 8,
                style: { text: val.length ? 'Company too new to compare' : 'No profit history to compare', fill: C.grey, font: '600 13px Rubik', backgroundColor: '#fff', padding: [4, 8], borderRadius: 6 },
                z: 20,
              },
            ]
          : []),
      ],
    };
  }, [file, trades, market, metric, span, year, ccy, narrow, name]);

  const height = (narrow ? 210 : 270) + (narrow ? 84 : 100) + 44 + 44 + 40;
  return <EChart option={option} height={height} ariaLabel="Price chart with trades, and expensive or cheap below" />;
}

/** Table view: one row per trade in the picked stock. */
function StockTradesTable({ trades, market, ccy }: { trades: Trade[]; market: 'smallcap250' | 'nifty50' | 'midcap150'; ccy: 'inr' | 'usd' }) {
  const toneFor = (good: boolean | null): Tone => (good == null ? 'na' : good ? 'good' : 'bad');
  const avgChip = (t: Trade, c: Trade['checks']['above_100d']) => {
    if (!c || c.value == null || !c.close || !c.avg) return <TChip tone="na">Too new</TChip>;
    const pct = (c.close / c.avg - 1) * 100;
    const good = t.side === 'Buy' ? !c.value : c.value;
    return <TChip tone={toneFor(good)}>{`${c.value ? 'Above' : 'Below'} by ${Math.abs(pct).toFixed(0)}%`}</TChip>;
  };
  const beat = (t: Trade) => t.checks.after['6m']?.markets[market]?.beat_market ?? null;
  const after = (t: Trade) => t.checks.after['6m']?.stock ?? null;
  return (
    <DataTable
      ariaLabel="Trades in this stock"
      rows={trades}
      rowKey={(t) => t.id}
      initialSort={{ key: 'date', dir: -1 }}
      columns={[
        { key: 'date', header: 'Date', sort: (t) => t.trade_date, cell: (t) => <span className="tnum whitespace-nowrap text-slate-600">{dateLabel(t.trade_date)}</span> },
        { key: 'side', header: 'Buy or sell', sort: (t) => t.side, cell: (t) => <TChip tone={t.side === 'Buy' ? 'buy' : 'sell'} solid>{t.side}</TChip> },
        { key: 'qty', header: 'Shares', align: 'right', sort: (t) => t.qty, cell: (t) => <span className="tnum">{num(t.qty)}</span> },
        { key: 'price', header: 'Price', align: 'right', sort: (t) => t.avg_price, cell: (t) => <span className="tnum">{inr(t.avg_price)}</span> },
        { key: 'a100', header: 'Price vs 100-day average', info: 'Green = good for this trade: below the average for a buy, above it for a sell', cell: (t) => avgChip(t, t.checks.above_100d) },
        { key: 'a200', header: 'Price vs 200-day average', info: 'Green = good for this trade: below the average for a buy, above it for a sell', cell: (t) => avgChip(t, t.checks.above_200d) },
        {
          key: 'pe',
          header: 'Expensive or cheap? (P/E)',
          info: 'Price compared with yearly profit, vs its own last 3 years (5 if 3 is missing)',
          cell: (t) => {
            const c = t.checks.pe_vs_3y?.value != null ? t.checks.pe_vs_3y : t.checks.pe_vs_5y;
            if (!c || c.value == null) return <TChip tone="na">Too new</TChip>;
            return (
              <span className="inline-flex flex-col items-start gap-0.5">
                <TChip tone={toneFor(t.side === 'Buy' ? !c.value : c.value)}>{c.value ? 'Expensive' : 'Cheap'}</TChip>
                {c.short_months != null && <span className="whitespace-nowrap text-label text-grey">{shortHistory(c.short_months)}</span>}
              </span>
            );
          },
        },
        {
          key: 'vix',
          header: 'Market mood that day',
          info: 'India VIX (the market’s fear gauge): above 15 = nervous, 15 or below = calm',
          cell: (t) => {
            const v = t.checks.vix_above_15?.value;
            if (v == null) return <TChip tone="na">—</TChip>;
            return <TChip tone={toneFor(t.side === 'Buy' ? v : !v)}>{v ? 'Nervous' : 'Calm'}</TChip>;
          },
        },
        { key: 'label', header: 'Timing score', sort: (t) => t.label[market].score ?? -1, cell: (t) => <TChip tone={LABEL_TONE[t.label[market].label]}>{labelName(t.label[market], t.side)}</TChip> },
        {
          key: 'after',
          header: 'How did it do after 6 months?',
          info: 'Buys: the stock compared with the market. Sells: did the stock fall after we sold?',
          align: 'right',
          sort: (t) => (t.side === 'Buy' ? beat(t) : after(t)),
          cell: (t) => {
            if (t.side === 'Buy') {
              const b = beat(t);
              return b == null ? <span className="text-grey">Too recent</span> : <Num main={vsMarketShort(b)} color={b >= 0 ? '#15803D' : '#B91C1C'} />;
            }
            const a = after(t);
            return a == null ? <span className="text-grey">Too recent</span> : <Num main={`${a < 0 ? 'Fell' : 'Rose'} ${Math.abs(a).toFixed(0)}%`} color={a < 0 ? '#15803D' : '#B91C1C'} />;
          },
        },
        meaningCol<Trade>((t) => {
          if (t.side === 'Buy') {
            const b = beat(t);
            if (b == null) return { v: 'wait', text: 'Too recent to tell' };
            return b > 5 ? { v: 'good', text: 'Did better than the market' } : b < -5 ? { v: 'bad', text: 'Did worse than the market' } : { v: 'same', text: 'Same as the market' };
          }
          const a = after(t);
          if (a == null) return { v: 'wait', text: 'Too recent to tell' };
          return a < 0 ? { v: 'good', text: 'Sold before a fall' } : { v: 'bad', text: 'Sold too early' };
        }),
      ]}
      empty={ccy ? 'No trades in this stock for these filters' : ''}
    />
  );
}
