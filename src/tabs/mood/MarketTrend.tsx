import { useCallback, useMemo } from 'react';
import { TrendingUp, Scale } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C, MARKET_COLOR, alpha } from '../../lib/palette';
import { money, moneyAxis, move, num, pct0, pct1, MONTHS, MONTHS_LONG } from '../../lib/format';
import { runs, shareOf, smoothRuns, yearWindow } from '../../lib/metrics';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner } from '../../components/ui/Banner';
import { EChart } from '../../components/charts/EChart';
import { Butterfly, type ButterflyRow } from '../../components/charts/Butterfly';
import { htmlTooltip, panelLabel } from '../../lib/echartsTheme';
import { DataTable, Num, Chip as TChip, meaningCol, type MeaningValue } from '../../components/ui/DataTable';
import { RANDOM_DAY } from '../../lib/words';
import { CardViewToggle, ChartOrTable, useCardView } from '../../components/ui/ViewSwitch';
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
  const [trendView, setTrendView] = useCardView();
  const [qView, setQView] = useCardView();

  const buys = trades.filter((t) => t.side === 'Buy');
  const sells = trades.filter((t) => t.side === 'Sell');
  const upNormal = data.baseRates.markets[m]?.up_3m.pct ?? null;
  const fellB = shareOf(buys, (t) => (t.checks.markets?.[m]?.up_3m == null ? null : !t.checks.markets[m].up_3m), w);
  const fellS = shareOf(sells, (t) => (t.checks.markets?.[m]?.up_3m == null ? null : !t.checks.markets[m].up_3m), w);
  const roseB = shareOf(buys, (t) => t.checks.markets?.[m]?.up_3m ?? null, w);
  const roseS = shareOf(sells, (t) => t.checks.markets?.[m]?.up_3m ?? null, w);

  const banner = fellB.pct == null ? 'No buys in this view' : `${pct0(fellB.pct)} of buys came after a market fall (random day ${pct0(upNormal == null ? null : 100 - upNormal)})`;

  // one row per month: market move, market vs 3 months before (at month end), our trades
  const monthRows = useMemo(() => {
    const dates = data.market.dates;
    const last = dates[dates.length - 1];
    const [from, to] = yearWindow(filters.year, START, last);
    const mt = monthlyTrades(trades, w, amountOf);
    return monthsBetween(START, last)
      .filter((k) => k >= from.slice(0, 7) && k <= to.slice(0, 7))
      .map((k) => {
        const [y, mo] = k.split('-').map(Number);
        let j = -1;
        for (let i = dates.length - 1; i >= 0; i--) if (dates[i].startsWith(k)) { j = i; break; }
        const a = j >= 63 ? mk.close[j - 63] : null;
        const b = j >= 0 ? mk.close[j] : null;
        const mm = mt.get(k);
        return { k, y, mo, move: marketMove(data.market, m, y, mo), falling: a != null && b != null ? b < a : null, buyN: mm?.buyN ?? 0, sellN: mm?.sellN ?? 0, buyV: mm?.buyV ?? 0, sellV: mm?.sellV ?? 0, buyAmt: mm?.buyAmt ?? 0, sellAmt: mm?.sellAmt ?? 0 };
      });
  }, [data.market, mk, m, trades, w, amountOf, filters.year]);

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
    const { frame, height, top2 } = linkedFrame({ first: START, last, zoom: yearWindow(filters.year, START, last), narrow, topH: narrow ? 180 : 230, botH: narrow ? 90 : 110, fmtBottom: fmt });
    const color = MARKET_COLOR[m];
    return {
      height,
      option: {
        ...frame,
        graphic: [panelLabel(mName, narrow ? 44 : 56, 40), panelLabel('Our trades per month', narrow ? 44 : 56, top2)],
        legend: { data: [mName, 'Market falling', 'Buys', 'Sells'], type: narrow ? 'scroll' : 'plain' },
        tooltip: htmlTooltip((p) => {
          const arr = p as { axisValue: number | string }[];
          if (!arr.length) return null;
          const d = isoFromAxis(arr[0].axisValue);
          const k = d.slice(0, 7);
          const [y, mo] = k.split('-').map(Number);
          const i = dates.findIndex((x) => x >= d);
          const mm = mt.get(k);
          const mv = marketMove(data.market, m, y, mo);
          const bn = mm?.buyN ?? 0;
          const sn = mm?.sellN ?? 0;
          const f = i >= 0 ? fell(i) : null;
          return {
            title: `${MONTHS_LONG[mo - 1]} ${y}`,
            color,
            lead: `${mName} ${mv == null ? 'had no full month of prices' : `${mv >= 0 ? 'rose' : 'fell'} ${Math.abs(mv).toFixed(1)}%`}. We made ${bn} buy${bn === 1 ? '' : 's'} and ${sn} sell${sn === 1 ? '' : 's'}.`,
            rows: [
              ...(isCount ? [] : [{ label: 'Bought', value: money(mm?.buyAmt ?? 0, filters.ccy), color: C.buy }, { label: 'Sold', value: money(mm?.sellAmt ?? 0, filters.ccy), color: C.sell }]),
              ...(f == null ? [] : [{ label: 'Compared with 3 months before', value: f ? 'Lower (falling)' : 'Higher (rising)', color: f ? C.sell : C.smart }]),
            ],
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
    { key: 'fell', label: 'Market had fallen in the last 3 months', buy: fellB.pct, sell: fellS.pct, buyNormal: upNormal == null ? null : 100 - upNormal, sellNormal: upNormal == null ? null : 100 - upNormal, dimSell: true },
    { key: 'rose', label: 'Market had gone up in the last 3 months', buy: roseB.pct, sell: roseS.pct, buyNormal: upNormal, sellNormal: upNormal, dimBuy: true },
  ];
  const shareFor = (key: string, side: 'Buy' | 'Sell') => (key === 'fell' ? (side === 'Buy' ? fellB : fellS) : side === 'Buy' ? roseB : roseS);
  const normalFor = (key: string) => (key === 'fell' ? (upNormal == null ? null : 100 - upNormal) : upNormal);
  const tip = (r: ButterflyRow, side: 'Buy' | 'Sell'): TipContent => {
    const sh = shareFor(r.key, side);
    const normal = normalFor(r.key);
    const word = side === 'Buy' ? 'buys' : 'sells';
    const cond = `${mName} was ${r.key === 'fell' ? 'lower' : 'higher'} than 3 months before`;
    const cant = sh.tooNew + sh.noData;
    return {
      title: `${side === 'Buy' ? 'Bought' : 'Sold'} after the market had ${r.key === 'fell' ? 'fallen' : 'risen'}`,
      color: side === 'Buy' ? C.buy : C.sell,
      lead: isCount
        ? `${sh.yesCount} of ${sh.totalCount} ${word} came when ${cond}. On a random day it’s true ${pct0(normal)} of the time.`
        : `${pct0(sh.pct)} of the money we ${side === 'Buy' ? 'bought' : 'sold'} went in when ${cond}. On a random day: ${pct0(normal)}.`,
      rows: [
        { label: side === 'Buy' ? 'Buys' : 'Sells', value: pct1(sh.pct), color: side === 'Buy' ? C.buy : C.sell },
        { label: RANDOM_DAY, value: pct1(normal), color: C.ink },
        ...(cant ? [{ label: `${cant} skipped: no price to compare`, muted: true }] : []),
      ],
    };
  };
  const questions = [
    { key: 'fell', side: 'Buy' as const, q: 'Bought after the market had fallen', good: true },
    { key: 'rose', side: 'Sell' as const, q: 'Sold after the market had risen', good: true },
    { key: 'rose', side: 'Buy' as const, q: 'Bought after the market had risen', good: false },
    { key: 'fell', side: 'Sell' as const, q: 'Sold after the market had fallen', good: false },
  ].map((x) => ({ ...x, sh: shareFor(x.key, x.side), normal: normalFor(x.key) }));
  const amt = (v: number) => (isCount ? num(v) : money(v, filters.ccy));
  const maxMonth = Math.max(1, ...monthRows.map((r) => Math.max(r.buyV, r.sellV)));

  return (
    <div>
      <AnswerBanner tab="mood" text={banner} />
      <Card className="mb-4">
        <CardHeader icon={TrendingUp} title={`${mName} and our trades`} subtitle="Rose tint = market lower than 3 months before" accent={MARKET_COLOR[m]} right={<CardViewToggle value={trendView} onChange={setTrendView} />} />
        <ChartOrTable
          view={trendView}
          minHeight={option.height}
          chart={<EChart option={option.option} height={option.height} ariaLabel="Market level with monthly buys and sells" />}
          table={
            <DataTable
              ariaLabel={`${mName} and our trades by month`}
              rows={monthRows}
              rowKey={(r) => r.k}
              initialSort={{ key: 'month', dir: -1 }}
              columns={[
                { key: 'month', header: 'Month', sort: (r) => r.k, cell: (r) => <span className="tnum whitespace-nowrap font-semibold text-ink">{MONTHS[r.mo - 1]} {r.y}</span>, total: <span className="font-bold">Total</span> },
                { key: 'move', header: 'Market move that month', info: `How much ${mName} rose or fell from the start to the end of the month`, align: 'right', sort: (r) => r.move, cell: (r) => <Num main={move(r.move)} color={r.move == null ? C.slate : r.move >= 0 ? '#15803D' : '#B91C1C'} /> },
                { key: 'trend', header: 'Going up or down? (vs 3 months before)', info: `At month end: was ${mName} lower (falling) or higher (rising) than 3 months earlier?`, sort: (r) => (r.falling == null ? null : r.falling ? 1 : 0), cell: (r) => (r.falling == null ? <span className="text-grey">—</span> : <TChip tone={r.falling ? 'sell' : 'good'}>{r.falling ? 'Falling' : 'Rising'}</TChip>) },
                { key: 'buys', header: 'Buys', align: 'right', sort: (r) => r.buyV, bar: { value: (r) => r.buyV, max: maxMonth, color: C.buy }, cell: (r) => <span className="tnum">{r.buyV ? amt(r.buyV) : '—'}</span>, total: <span className="tnum font-bold">{amt(monthRows.reduce((a, r) => a + r.buyV, 0))}</span> },
                { key: 'sells', header: 'Sells', align: 'right', sort: (r) => r.sellV, bar: { value: (r) => r.sellV, max: maxMonth, color: C.sell }, cell: (r) => <span className="tnum">{r.sellV ? amt(r.sellV) : '—'}</span>, total: <span className="tnum font-bold">{amt(monthRows.reduce((a, r) => a + r.sellV, 0))}</span> },
                meaningCol<(typeof monthRows)[number]>((r) => monthMeaning(r.falling, r.buyN, r.sellN)),
              ]}
            />
          }
        />
      </Card>
      <Card>
        <CardHeader icon={Scale} title="Did we buy after falls and sell after rises?" subtitle="Bright bars = the good move · dark tick = a random day" accent={C.vix} right={<CardViewToggle value={qView} onChange={setQView} />} />
        <ChartOrTable
          view={qView}
          minHeight={180}
          chart={<Butterfly rows={rows} max={100} fmt={pct0} tip={tip} compact ariaLabel="Buys after market falls and sells after market rises" />}
          table={
            <DataTable
              ariaLabel="Did we buy after falls and sell after rises?"
              rows={questions}
              rowKey={(r) => r.q}
              columns={[
                { key: 'q', header: 'What we did', cell: (r) => <span className="font-semibold" style={{ color: r.side === 'Buy' ? '#047857' : '#BE123C' }}>{r.q}</span> },
                {
                  key: 'ours',
                  header: 'How often we did it',
                  info: `Share of our ${isCount ? 'trades' : 'money'}. Green = better than picking days at random`,
                  align: 'right',
                  bar: { value: (r) => r.sh.pct, max: 100, color: (r) => (r.side === 'Buy' ? C.buy : C.sell) },
                  cell: (r) => {
                    const better = r.sh.pct == null || r.normal == null ? null : r.good ? r.sh.pct > r.normal : r.sh.pct < r.normal;
                    return <Num main={pct1(r.sh.pct)} sub={`${r.sh.yesCount} of ${r.sh.totalCount}`} color={better == null ? C.ink : better ? '#15803D' : '#B91C1C'} />;
                  },
                },
                { key: 'normal', header: RANDOM_DAY, info: `Share of all trading days when ${mName} was in that state`, align: 'right', cell: (r) => <Num main={pct1(r.normal)} color={C.slate} /> },
                meaningCol<(typeof questions)[number]>((r) => chanceMeaning(r.sh.pct, r.normal, r.good)),
              ]}
            />
          }
        />
      </Card>
    </div>
  );
}

/** Did we do this more or less often than picking days at random? (good = a habit we want more of) */
function chanceMeaning(pct: number | null, random: number | null, good: boolean): MeaningValue | null {
  if (pct == null || random == null) return null;
  const d = pct - random;
  if (Math.abs(d) < 5) return { v: 'same', text: 'About the same as chance' };
  const more = d > 0;
  return { v: more === good ? 'good' : 'bad', text: more ? 'Did it more than chance' : 'Did it less than chance' };
}

/** One month: what we mostly did, and which way the market was heading. */
function monthMeaning(falling: boolean | null, buys: number, sells: number): MeaningValue | null {
  if (!buys && !sells) return { v: 'same', text: 'No trades this month' };
  if (falling == null) return null;
  if (falling) return buys >= sells ? { v: 'good', text: 'Bought while the market fell' } : { v: 'bad', text: 'Sold while the market fell' };
  return sells > buys ? { v: 'good', text: 'Sold while the market rose' } : { v: 'same', text: 'Bought while the market rose' };
}
