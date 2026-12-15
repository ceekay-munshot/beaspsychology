import { useCallback, useMemo } from 'react';
import { Activity, Thermometer } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C, X, alpha } from '../../lib/palette';
import { dateLabel, money, moneyAxis, num, pct0, pct1, MONTHS, MONTHS_LONG } from '../../lib/format';
import { shareOf, yearWindow } from '../../lib/metrics';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner } from '../../components/ui/Banner';
import { HundredBar, type Segment } from '../../components/ui/HundredBar';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip, panelLabel } from '../../lib/echartsTheme';
import { DataTable, Num, meaningCol, type MeaningValue } from '../../components/ui/DataTable';
import { RANDOM_DAY } from '../../lib/words';
import { CardViewToggle, ChartOrTable, useCardView } from '../../components/ui/ViewSwitch';
import type { TipContent } from '../../components/charts/ChartBase';
import { isoFromAxis, linkedFrame, monthBarSeries, monthlyTrades, monthsBetween } from './shared';

const START = '2022-01-01';
const LINE = 15;

export default function FearMeter({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const isCount = filters.measure === 'count';
  const w = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);
  const fmt = useCallback((v: number) => (isCount ? num(v) : moneyAxis(v, filters.ccy)), [isCount, filters.ccy]);
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const normal = data.baseRates.vix_above_15.pct;
  const [chartView, setChartView] = useCardView();
  const [sideView, setSideView] = useCardView();

  const buys = trades.filter((t) => t.side === 'Buy');
  const sells = trades.filter((t) => t.side === 'Sell');
  const scared = (t: Trade) => t.checks.vix_above_15?.value ?? null;
  const sb = shareOf(buys, scared, w);
  const ss = shareOf(sells, scared, w);
  const banner = sb.pct == null ? 'No buys in this view' : `${pct0(sb.pct)} of buys came when the market was nervous`;

  const chart = useMemo(() => {
    const idx = data.market.dates.findIndex((d) => d >= START);
    const dates = data.market.dates.slice(idx);
    const vix = data.market.vix.close.slice(idx);
    // axis starts just below the lowest VIX value (rounded to a whole number), steps of 4
    const vals = vix.filter((x): x is number => x != null);
    const vixMin = Math.floor(Math.min(...vals)) - 1;
    const vixMax = vixMin + 4 * Math.ceil((Math.max(...vals) - vixMin) / 4);
    const last = dates[dates.length - 1];
    const months = monthsBetween(START, last);
    const mt = monthlyTrades(trades, w, amountOf);
    const { frame, height, top2 } = linkedFrame({ first: START, last, zoom: yearWindow(filters.year, START, last), narrow, topH: narrow ? 170 : 220, botH: narrow ? 90 : 110, fmtBottom: fmt });
    return {
      height,
      option: {
        ...frame,
        graphic: [panelLabel('How nervous the market was', narrow ? 44 : 56, 40), panelLabel('Our trades per month', narrow ? 44 : 56, top2)],
        legend: { data: ['Market nervousness', 'Nervous', 'Calm', 'Buys', 'Sells'], type: narrow ? 'scroll' : 'plain' },
        tooltip: htmlTooltip((p) => {
          const arr = p as { axisValue: number | string }[];
          if (!arr.length) return null;
          const d = isoFromAxis(arr[0].axisValue);
          const k = d.slice(0, 7);
          const [y, mo] = k.split('-').map(Number);
          const i = dates.findIndex((x) => x >= d);
          const v = i >= 0 ? vix[i] : null;
          const inMonth = dates.map((x, j) => (x.startsWith(k) ? vix[j] : null)).filter((x): x is number => x != null);
          const scaredDays = inMonth.filter((x) => x > LINE).length;
          const mm = mt.get(k);
          return {
            title: `${MONTHS_LONG[mo - 1]} ${y}`,
            color: C.vix,
            lead: inMonth.length ? `The market was nervous (VIX above 15) on ${scaredDays} of ${inMonth.length} trading days.` : 'No readings this month.',
            rows: [
              ...(v != null ? [{ label: `VIX on ${dateLabel(dates[i])}`, value: v.toFixed(1), color: C.vix }] : []),
              { label: 'Buys', value: isCount ? num(mm?.buyN ?? 0) : `${mm?.buyN ?? 0} · ${money(mm?.buyAmt ?? 0, filters.ccy)}`, color: C.buy },
              { label: 'Sells', value: isCount ? num(mm?.sellN ?? 0) : `${mm?.sellN ?? 0} · ${money(mm?.sellAmt ?? 0, filters.ccy)}`, color: C.sell },
            ],
          };
        }),
        yAxis: [{ type: 'value', gridIndex: 0, min: vixMin, max: vixMax, interval: 4 }, frame.yAxisBottom],
        series: [
          {
            name: 'Market nervousness',
            type: 'line',
            xAxisIndex: 0,
            yAxisIndex: 0,
            data: dates.map((d, i) => [d, vix[i]]),
            symbol: 'none',
            lineStyle: { width: 1.6, color: C.vix },
            itemStyle: { color: C.vix },
            markArea: {
              silent: true,
              data: [
                [{ yAxis: LINE, itemStyle: { color: alpha(X.scared, 0.1) } }, { yAxis: 'max' }],
                [{ yAxis: 'min', itemStyle: { color: alpha(X.calm, 0.1) } }, { yAxis: LINE }],
              ],
            },
            markLine: { silent: true, symbol: 'none', lineStyle: { color: C.slate, type: 'dashed', width: 1 }, label: { formatter: '15', position: 'insideEndTop', color: C.slate, fontSize: 11 }, data: [{ yAxis: LINE }] },
          },
          { name: 'Nervous', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: [], itemStyle: { color: alpha(X.scared, 0.45) }, lineStyle: { width: 0 } },
          { name: 'Calm', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: [], itemStyle: { color: alpha(X.calm, 0.45) }, lineStyle: { width: 0 } },
          ...monthBarSeries(months, mt),
        ],
      },
    };
  }, [data.market, trades, w, amountOf, fmt, filters.year, filters.ccy, isCount, narrow]);

  // per-year: our share when scared vs how often days were scared that year
  const perYear = useMemo(() => {
    const years = [...new Set(trades.map((t) => t.year))].sort();
    return years.map((y) => {
      const ds = data.market.dates.map((d, i) => (d.startsWith(String(y)) ? data.market.vix.close[i] : null)).filter((x): x is number => x != null);
      return {
        y,
        normal: ds.length ? (ds.filter((x) => x > LINE).length / ds.length) * 100 : null,
        b: shareOf(buys.filter((t) => t.year === y), scared, w).pct,
        s: shareOf(sells.filter((t) => t.year === y), scared, w).pct,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trades, data.market, w]);

  // one row per month: average fear meter, scared days, our trades
  const monthRows = useMemo(() => {
    const dates = data.market.dates;
    const vix = data.market.vix.close;
    const last = dates[dates.length - 1];
    const [from, to] = yearWindow(filters.year, START, last);
    const mt = monthlyTrades(trades, w, amountOf);
    return monthsBetween(START, last)
      .filter((k) => k >= from.slice(0, 7) && k <= to.slice(0, 7))
      .map((k) => {
        const vals = dates.map((d, j) => (d.startsWith(k) ? vix[j] : null)).filter((x): x is number => x != null);
        const mm = mt.get(k);
        return { k, avg: vals.length ? vals.reduce((a, x) => a + x, 0) / vals.length : null, scared: vals.filter((x) => x > LINE).length, days: vals.length, buyV: mm?.buyV ?? 0, sellV: mm?.sellV ?? 0 };
      });
  }, [data.market, trades, w, amountOf, filters.year]);
  const amt = (v: number) => (isCount ? num(v) : money(v, filters.ccy));
  const maxMonth = Math.max(1, ...monthRows.map((r) => Math.max(r.buyV, r.sellV)));
  const sideRows = [
    { side: 'Buy' as const, sh: sb },
    { side: 'Sell' as const, sh: ss },
  ];

  const seg = (sh: ReturnType<typeof shareOf>): Segment[] => [
    { key: 'scared', label: 'Nervous', value: sh.yes, color: X.scared },
    { key: 'calm', label: 'Calm', value: sh.total - sh.yes, color: X.calm },
  ];
  const tip = (side: 'Buy' | 'Sell') => (s: Segment, share: number): TipContent => {
    const sh = side === 'Buy' ? sb : ss;
    const n = s.key === 'scared' ? sh.yesCount : sh.totalCount - sh.yesCount;
    const nd = s.key === 'scared' ? normal : normal == null ? null : 100 - normal;
    const cond = s.key === 'scared' ? 'the market was nervous (VIX above 15)' : 'the market was calm (VIX 15 or below)';
    return {
      title: `${side === 'Buy' ? 'Buys' : 'Sells'} when the market was ${s.label.toLowerCase()}`,
      color: side === 'Buy' ? C.buy : C.sell,
      lead: isCount
        ? `${n} of ${sh.totalCount} ${side === 'Buy' ? 'buys' : 'sells'} came when ${cond}. On a random day it’s true ${pct0(nd)} of the time.`
        : `${pct0(share)} of the money we ${side === 'Buy' ? 'bought' : 'sold'} went in when ${cond}. On a random day: ${pct0(nd)}.`,
      rows: [
        { label: isCount ? 'Share' : 'Share of money', value: pct1(share), color: s.color },
        { label: RANDOM_DAY, value: pct1(nd), color: C.ink },
      ],
    };
  };

  return (
    <div>
      <AnswerBanner tab="mood" text={banner} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className={chartView === 'chart' && sideView === 'chart' ? 'lg:col-span-2' : 'lg:col-span-3'}>
          <CardHeader icon={Activity} title="How nervous was the market?" subtitle="Orange = nervous · teal = calm" accent={C.vix} right={<CardViewToggle value={chartView} onChange={setChartView} />} />
          <ChartOrTable
            view={chartView}
            minHeight={chart.height}
            chart={<EChart option={chart.option} height={chart.height} ariaLabel="How nervous the market was, with monthly buys and sells" />}
            table={
              <DataTable
                ariaLabel="How nervous the market was, and our trades, by month"
                rows={monthRows}
                rowKey={(r) => r.k}
                initialSort={{ key: 'month', dir: -1 }}
                columns={[
                  { key: 'month', header: 'Month', sort: (r) => r.k, cell: (r) => <span className="tnum whitespace-nowrap font-semibold text-ink">{MONTHS[Number(r.k.slice(5)) - 1]} {r.k.slice(0, 4)}</span>, total: <span className="font-bold">Total</span> },
                  { key: 'avg', header: 'How nervous? (average)', info: 'Average India VIX (the market’s fear gauge) that month. Above 15 = nervous', align: 'right', sort: (r) => r.avg, cell: (r) => <Num main={r.avg == null ? '—' : r.avg.toFixed(1)} color={r.avg == null ? C.slate : r.avg > LINE ? '#C2410C' : '#0F766E'} /> },
                  { key: 'scared', header: 'Nervous days', info: 'Trading days when the VIX closed above 15', align: 'right', sort: (r) => (r.days ? r.scared / r.days : null), bar: { value: (r) => (r.days ? (r.scared / r.days) * 100 : null), max: 100, color: X.scared }, cell: (r) => <Num main={r.scared} sub={`of ${r.days}`} /> },
                  { key: 'buys', header: 'Buys', align: 'right', sort: (r) => r.buyV, bar: { value: (r) => r.buyV, max: maxMonth, color: C.buy }, cell: (r) => <span className="tnum">{r.buyV ? amt(r.buyV) : '—'}</span>, total: <span className="tnum font-bold">{amt(monthRows.reduce((a, r) => a + r.buyV, 0))}</span> },
                  { key: 'sells', header: 'Sells', align: 'right', sort: (r) => r.sellV, bar: { value: (r) => r.sellV, max: maxMonth, color: C.sell }, cell: (r) => <span className="tnum">{r.sellV ? amt(r.sellV) : '—'}</span>, total: <span className="tnum font-bold">{amt(monthRows.reduce((a, r) => a + r.sellV, 0))}</span> },
                  meaningCol<(typeof monthRows)[number]>((r) => monthMeaning(r.days ? r.scared / r.days >= 0.5 : null, r.buyV, r.sellV)),
                ]}
              />
            }
          />
        </Card>
        <Card className={`flex flex-col ${chartView === 'chart' && sideView === 'chart' ? '' : 'lg:col-span-3'}`}>
          <CardHeader icon={Thermometer} title="Nervous or calm?" subtitle="Dark tick = a random day" accent={X.calm} right={<CardViewToggle value={sideView} onChange={setSideView} />} />
          {sideView === 'table' ? (
            <div className="flex flex-col gap-4">
              <DataTable
                ariaLabel="Nervous or calm?"
                rows={sideRows}
                rowKey={(r) => r.side}
                columns={[
                  { key: 'side', header: 'Buys or sells', cell: (r) => <span className="font-bold" style={{ color: r.side === 'Buy' ? C.buy : C.sell }}>{r.side === 'Buy' ? 'Buys' : 'Sells'}</span> },
                  { key: 'scared', header: 'Nervous %', info: `Share of our ${isCount ? 'trades' : 'money'} made when the market was nervous (VIX above 15)`, align: 'right', cell: (r) => <Num main={pct1(r.sh.pct)} color="#C2410C" /> },
                  { key: 'calm', header: 'Calm %', align: 'right', cell: (r) => <Num main={pct1(r.sh.pct == null ? null : 100 - r.sh.pct)} color="#0F766E" /> },
                  { key: 'normal', header: 'Random day nervous %', info: 'Share of all trading days when the market was nervous', align: 'right', cell: () => <Num main={pct1(normal)} color={C.slate} /> },
                  meaningCol<(typeof sideRows)[number]>((r) => sideMeaning(r.side, r.sh.pct, normal)),
                ]}
              />
              <DataTable
                ariaLabel="Share made when nervous, by year"
                rows={perYear}
                rowKey={(r) => String(r.y)}
                initialSort={{ key: 'year', dir: 1 }}
                columns={[
                  { key: 'year', header: 'Year', sort: (r) => r.y, cell: (r) => <span className="tnum font-semibold text-ink">{r.y}</span> },
                  { key: 'b', header: 'Buys when nervous', align: 'right', sort: (r) => r.b, bar: { value: (r) => r.b, max: 100, color: C.buy }, cell: (r) => <Num main={pct0(r.b)} /> },
                  { key: 's', header: 'Sells when nervous', align: 'right', sort: (r) => r.s, bar: { value: (r) => r.s, max: 100, color: C.sell }, cell: (r) => <Num main={pct0(r.s)} /> },
                  meaningCol<(typeof perYear)[number]>((r) => sideMeaning('Buy', r.b, r.normal), 'Based on buys, compared with how often that year’s days were nervous'),
                ]}
              />
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-4">
                <HundredBar title="Buys" titleColor={C.buy} segments={seg(sb)} marker={{ pct: normal, label: RANDOM_DAY }} tip={tip('Buy')} />
                <HundredBar title="Sells" titleColor={C.sell} segments={seg(ss)} marker={{ pct: normal, label: RANDOM_DAY }} tip={tip('Sell')} />
              </div>
              <div className="mt-4 border-t border-black/[0.06] pt-4">
                <div className="mb-2 text-label font-semibold uppercase tracking-wide text-grey">Share made when nervous, by year</div>
                <div className="space-y-2">
                  {perYear.map((r) => (
                    <div key={r.y} className="grid grid-cols-[40px_1fr] items-center gap-2">
                      <span className="tnum text-body font-bold text-ink">{r.y}</span>
                      <div className="space-y-1">
                        {(['b', 's'] as const).map((k) => (
                          <div key={k} className="relative h-2.5 rounded-full bg-slate-100" title={`${r.y}: ${pct0(r[k])} of ${k === 'b' ? 'buys' : 'sells'} came when the market was nervous · random day ${pct0(r.normal)}`}>
                            <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${r[k] ?? 0}%`, background: k === 'b' ? C.buy : C.sell }} />
                            {r.normal != null && <span className="absolute -bottom-0.5 -top-0.5 w-[2px] rounded bg-ink" style={{ left: `${r.normal}%` }} />}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

/** Buys: more often when nervous than a random day is good. Sells: more often when calm is good. */
function sideMeaning(side: 'Buy' | 'Sell', nervousPct: number | null, random: number | null): MeaningValue | null {
  if (nervousPct == null || random == null) return null;
  const d = nervousPct - random;
  if (Math.abs(d) < 5) return { v: 'same', text: 'About the same as chance' };
  if (side === 'Buy') return d > 0 ? { v: 'good', text: 'Bought more when nervous' } : { v: 'bad', text: 'Bought less when nervous' };
  return d < 0 ? { v: 'good', text: 'Sold more when calm' } : { v: 'bad', text: 'Sold less when calm' };
}

/** One month: was it mostly a nervous month, and what did we mostly do? */
function monthMeaning(nervous: boolean | null, buys: number, sells: number): MeaningValue | null {
  if (!buys && !sells) return { v: 'same', text: 'No trades this month' };
  if (nervous == null) return null;
  if (nervous) return buys >= sells ? { v: 'good', text: 'Bought while the market was nervous' } : { v: 'bad', text: 'Sold while the market was nervous' };
  return sells > buys ? { v: 'good', text: 'Sold while the market was calm' } : { v: 'same', text: 'Bought while the market was calm' };
}
