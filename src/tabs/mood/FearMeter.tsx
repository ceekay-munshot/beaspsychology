import { useCallback, useMemo } from 'react';
import { Activity, Thermometer } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C, X, alpha } from '../../lib/palette';
import { dateLabel, money, moneyAxis, num, pct0, pct1, MONTHS_LONG } from '../../lib/format';
import { shareOf, yearWindow } from '../../lib/metrics';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner } from '../../components/ui/Banner';
import { HundredBar, type Segment } from '../../components/ui/HundredBar';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip } from '../../lib/echartsTheme';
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

  const buys = trades.filter((t) => t.side === 'Buy');
  const sells = trades.filter((t) => t.side === 'Sell');
  const scared = (t: Trade) => t.checks.vix_above_15?.value ?? null;
  const sb = shareOf(buys, scared, w);
  const ss = shareOf(sells, scared, w);
  const banner = sb.pct == null ? 'No buys in this view' : `${pct0(sb.pct)} of buys came when the market was scared`;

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
    const { frame, height } = linkedFrame({ first: START, last, zoom: yearWindow(filters.year, START, last), narrow, topH: narrow ? 170 : 220, botH: narrow ? 90 : 110, fmtBottom: fmt });
    return {
      height,
      option: {
        ...frame,
        legend: { data: ['India VIX', 'Scared (above 15)', 'Calm (below 15)', 'Buys', 'Sells'], type: narrow ? 'scroll' : 'plain' },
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
            rows: [
              ...(v != null ? [{ label: `VIX on ${dateLabel(dates[i])}`, value: v.toFixed(1), color: C.vix }] : []),
              { label: 'Scared days that month', value: inMonth.length ? `${scaredDays} of ${inMonth.length}` : '—', color: X.scared },
              { label: 'Buys', value: isCount ? num(mm?.buyN ?? 0) : `${mm?.buyN ?? 0} · ${money(mm?.buyAmt ?? 0, filters.ccy)}`, color: C.buy },
              { label: 'Sells', value: isCount ? num(mm?.sellN ?? 0) : `${mm?.sellN ?? 0} · ${money(mm?.sellAmt ?? 0, filters.ccy)}`, color: C.sell },
            ],
            note: v != null ? (v > LINE ? 'Above 15 = the market was scared' : '15 or below = the market was calm') : undefined,
          };
        }),
        yAxis: [{ type: 'value', gridIndex: 0, min: vixMin, max: vixMax, interval: 4 }, frame.yAxisBottom],
        series: [
          {
            name: 'India VIX',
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
          { name: 'Scared (above 15)', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: [], itemStyle: { color: alpha(X.scared, 0.45) }, lineStyle: { width: 0 } },
          { name: 'Calm (below 15)', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: [], itemStyle: { color: alpha(X.calm, 0.45) }, lineStyle: { width: 0 } },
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

  const seg = (sh: ReturnType<typeof shareOf>): Segment[] => [
    { key: 'scared', label: 'Scared', value: sh.yes, color: X.scared },
    { key: 'calm', label: 'Calm', value: sh.total - sh.yes, color: X.calm },
  ];
  const tip = (side: 'Buy' | 'Sell') => (s: Segment, share: number): TipContent => {
    const sh = side === 'Buy' ? sb : ss;
    const n = s.key === 'scared' ? sh.yesCount : sh.totalCount - sh.yesCount;
    return {
      title: `${side === 'Buy' ? 'Buys' : 'Sells'} when the market was ${s.label.toLowerCase()}`,
      color: side === 'Buy' ? C.buy : C.sell,
      rows: [
        { label: side === 'Buy' ? 'Buys' : 'Sells', value: `${n} of ${sh.totalCount}`, color: s.color },
        { label: isCount ? 'Share' : 'Share (by amount)', value: pct1(share) },
        { label: 'Normal day', value: pct1(s.key === 'scared' ? normal : normal == null ? null : 100 - normal), color: C.ink },
      ],
      note: side === 'Buy' ? 'Buying when the market is scared is usually well-timed' : 'Selling when the market is calm is usually well-timed',
    };
  };

  return (
    <div>
      <AnswerBanner tab="mood" text={banner} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader icon={Activity} title="Market fear meter (VIX) and our trades" subtitle="Orange = scared (above 15) · teal = calm" accent={C.vix} />
          <EChart option={chart.option} height={chart.height} ariaLabel="India VIX with monthly buys and sells" />
        </Card>
        <Card className="flex flex-col">
          <CardHeader icon={Thermometer} title="Scared or calm?" subtitle="Dark tick = a normal day" accent={X.calm} />
          <div className="flex flex-col gap-4">
            <HundredBar title="Buys" titleColor={C.buy} segments={seg(sb)} marker={{ pct: normal, label: 'Normal day' }} tip={tip('Buy')} />
            <HundredBar title="Sells" titleColor={C.sell} segments={seg(ss)} marker={{ pct: normal, label: 'Normal day' }} tip={tip('Sell')} />
          </div>
          <div className="mt-4 border-t border-black/[0.06] pt-4">
            <div className="mb-2 text-label font-semibold uppercase tracking-wide text-grey">Share made when scared, by year</div>
            <div className="space-y-2">
              {perYear.map((r) => (
                <div key={r.y} className="grid grid-cols-[40px_1fr] items-center gap-2">
                  <span className="tnum text-body font-bold text-ink">{r.y}</span>
                  <div className="space-y-1">
                    {(['b', 's'] as const).map((k) => (
                      <div key={k} className="relative h-2.5 rounded-full bg-slate-100" title={`${k === 'b' ? 'Buys' : 'Sells'}: ${pct0(r[k])} · normal ${pct0(r.normal)}`}>
                        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${r[k] ?? 0}%`, background: k === 'b' ? C.buy : C.sell }} />
                        {r.normal != null && <span className="absolute -bottom-0.5 -top-0.5 w-[2px] rounded bg-ink" style={{ left: `${r.normal}%` }} />}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
