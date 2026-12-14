import { useCallback, useMemo } from 'react';
import { TrendingUp, Scale } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C, MARKET_COLOR, alpha } from '../../lib/palette';
import { dateLabel, money, moneyAxis, move, num, pct0, pct1, MONTHS_LONG } from '../../lib/format';
import { runs, shareOf, smoothRuns, yearWindow } from '../../lib/metrics';
import { plainLine } from '../../lib/checklist';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner } from '../../components/ui/Banner';
import { EChart } from '../../components/charts/EChart';
import { Butterfly, type ButterflyRow } from '../../components/charts/Butterfly';
import { htmlTooltip } from '../../lib/echartsTheme';
import type { TipContent } from '../../components/charts/ChartBase';
import { isoFromAxis, linkedFrame, monthBarSeries, monthlyTrades, monthsBetween } from './shared';
import { marketMove } from '../checklist/monthly';

const START = '2022-01-01';

export default function MarketTrend({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const m = filters.market;
  const isCount = filters.measure === 'count';
  const w = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);
  const fmt = useCallback((v: number) => (isCount ? num(v) : moneyAxis(v, filters.ccy)), [isCount, filters.ccy]);
  const mk = data.market.markets[m];
  const mName = data.meta.markets[m].name;
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;

  const buys = trades.filter((t) => t.side === 'Buy');
  const sells = trades.filter((t) => t.side === 'Sell');
  const upNormal = data.baseRates.markets[m]?.up_3m.pct ?? null;
  const fellB = shareOf(buys, (t) => (t.checks.markets?.[m]?.up_3m == null ? null : !t.checks.markets[m].up_3m), w);
  const fellS = shareOf(sells, (t) => (t.checks.markets?.[m]?.up_3m == null ? null : !t.checks.markets[m].up_3m), w);
  const roseB = shareOf(buys, (t) => t.checks.markets?.[m]?.up_3m ?? null, w);
  const roseS = shareOf(sells, (t) => t.checks.markets?.[m]?.up_3m ?? null, w);

  const banner = fellB.pct == null ? 'No buys in this view' : `${pct0(fellB.pct)} of buys followed a market fall (normal ${pct0(upNormal == null ? null : 100 - upNormal)})`;

  const option = useMemo(() => {
    const idx = data.market.dates.findIndex((d) => d >= START);
    const dates = data.market.dates.slice(idx);
    const close = mk.close.slice(idx);
    const allClose = mk.close;
    const fell = (i: number) => {
      const j = idx + i;
      const a = allClose[j - 63];
      const b = allClose[j];
      return a != null && b != null ? b < a : null;
    };
    const tint = smoothRuns(runs(dates, fell)).map(([a, b]) => [{ xAxis: a }, { xAxis: b }]);
    const last = dates[dates.length - 1];
    const months = monthsBetween(START, last);
    const mt = monthlyTrades(trades, w, amountOf);
    const { frame, height } = linkedFrame({ first: START, last, zoom: yearWindow(filters.year, START, last), narrow, topH: narrow ? 180 : 230, botH: narrow ? 90 : 110, fmtBottom: fmt });
    const color = MARKET_COLOR[m];
    return {
      height,
      option: {
        ...frame,
        legend: { data: [mName, 'Market falling', 'Buys', 'Sells'], type: narrow ? 'scroll' : 'plain' },
        tooltip: htmlTooltip((p) => {
          const arr = p as { axisValue: number | string }[];
          if (!arr.length) return null;
          const d = isoFromAxis(arr[0].axisValue);
          const k = d.slice(0, 7);
          const [y, mo] = k.split('-').map(Number);
          const i = dates.findIndex((x) => x >= d);
          const v = i >= 0 ? close[i] : null;
          const mm = mt.get(k);
          return {
            title: `${MONTHS_LONG[mo - 1]} ${y}`,
            color,
            rows: [
              { label: `${mName} that month`, value: move(marketMove(data.market, m, y, mo)), color },
              ...(v != null ? [{ label: `Level on ${dateLabel(dates[i])}`, value: num(v, 0) }] : []),
              { label: 'Buys', value: isCount ? num(mm?.buyN ?? 0) : `${mm?.buyN ?? 0} · ${money(mm?.buyAmt ?? 0, filters.ccy)}`, color: C.buy },
              { label: 'Sells', value: isCount ? num(mm?.sellN ?? 0) : `${mm?.sellN ?? 0} · ${money(mm?.sellAmt ?? 0, filters.ccy)}`, color: C.sell },
            ],
            note: i >= 0 && fell(i) ? 'Market was lower than 3 months earlier' : undefined,
          };
        }),
        yAxis: [{ type: 'value', gridIndex: 0, scale: true, splitNumber: 4, axisLabel: { formatter: (x: number) => (x >= 1000 ? `${(x / 1000).toFixed(0)}K` : String(x)) } }, frame.yAxisBottom],
        series: [
          {
            name: mName,
            type: 'line',
            xAxisIndex: 0,
            yAxisIndex: 0,
            data: dates.map((d, i) => [d, close[i]]),
            symbol: 'none',
            lineStyle: { width: 1.8, color },
            itemStyle: { color },
            areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: alpha(color, 0.25) }, { offset: 1, color: alpha(color, 0.02) }] } },
            markArea: { silent: true, itemStyle: { color: alpha(C.sell, 0.1) }, data: tint },
          },
          { name: 'Market falling', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: [], itemStyle: { color: alpha(C.sell, 0.35) }, lineStyle: { width: 0 } },
          ...monthBarSeries(months, mt),
        ],
      },
    };
  }, [data.market, mk, m, mName, trades, w, amountOf, fmt, filters.year, filters.ccy, isCount, narrow]);

  const rows: ButterflyRow[] = [
    { key: 'fell', label: 'Market had fallen (3 months before)', buy: fellB.pct, sell: fellS.pct, buyNormal: upNormal == null ? null : 100 - upNormal, sellNormal: upNormal == null ? null : 100 - upNormal, dimSell: true },
    { key: 'rose', label: 'Market had risen (3 months before)', buy: roseB.pct, sell: roseS.pct, buyNormal: upNormal, sellNormal: upNormal, dimBuy: true },
  ];
  const tip = (r: ButterflyRow, side: 'Buy' | 'Sell'): TipContent => {
    const sh = r.key === 'fell' ? (side === 'Buy' ? fellB : fellS) : side === 'Buy' ? roseB : roseS;
    const normal = r.key === 'fell' ? (upNormal == null ? null : 100 - upNormal) : upNormal;
    const smart = (r.key === 'fell' && side === 'Buy') || (r.key === 'rose' && side === 'Sell');
    return {
      title: `${side === 'Buy' ? 'Bought' : 'Sold'} after the market had ${r.key === 'fell' ? 'fallen' : 'risen'}`,
      color: side === 'Buy' ? C.buy : C.sell,
      rows: [
        { label: 'Trades', value: `${sh.yesCount} of ${sh.totalCount} ${side === 'Buy' ? 'buys' : 'sells'}`, color: side === 'Buy' ? C.buy : C.sell },
        { label: isCount ? 'Share' : 'Share (by amount)', value: pct1(sh.pct) },
        { label: 'Normal day', value: pct1(normal), color: C.ink },
      ],
      note: smart ? plainLine(side, sh.pct, normal, r.key === 'fell' ? 'the market had fallen (well-timed)' : 'the market had risen (well-timed)') : plainLine(side, sh.pct, normal, `the market had ${r.key === 'fell' ? 'fallen' : 'risen'}`),
    };
  };

  return (
    <div>
      <AnswerBanner tab="mood" text={banner} />
      <Card className="mb-4">
        <CardHeader icon={TrendingUp} title={`${mName} and our trades`} subtitle="Rose tint = market lower than 3 months before" accent={MARKET_COLOR[m]} />
        <EChart option={option.option} height={option.height} ariaLabel="Market level with monthly buys and sells" />
      </Card>
      <Card>
        <CardHeader icon={Scale} title="Did we buy after falls and sell after rises?" subtitle="Bright bars = the well-timed move · dark tick = normal day" accent={C.vix} />
        <Butterfly rows={rows} max={100} fmt={pct0} tip={tip} compact height={narrow ? 150 : 140} ariaLabel="Buys after market falls and sells after market rises" />
      </Card>
    </div>
  );
}
