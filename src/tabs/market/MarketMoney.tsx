// Market & money: ONE timeline with four strips (the market, how nervous it was, investor money, our trades)
// and ONE month table. This replaces three charts that each repeated "our trades per month".
import { useCallback, useMemo } from 'react';
import { Waves, BadgeDollarSign, ShieldCheck, ShieldAlert } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C, X, MARKET_COLOR, alpha } from '../../lib/palette';
import { dateLabel, money, moneyAxis, move, num, MONTHS, MONTHS_LONG } from '../../lib/format';
import { monthsBetween, runs, smoothRuns, yearWindow } from '../../lib/metrics';
import { moneyModel } from '../../lib/cardData';
import { NEW_MONEY } from '../../lib/words';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip, panelLabel } from '../../lib/echartsTheme';
import { DataTable, Num, Chip as TChip, meaningCol, type MeaningValue } from '../../components/ui/DataTable';
import { ChartOrTable, useCardView } from '../../components/ui/ViewSwitch';
import { marketMove } from '../checklist/monthly';

const START = '2022-01-01';
/** Local ISO date from an ECharts time-axis value. */
function isoFromAxis(v: number | string): string {
  if (typeof v === 'string') return v.slice(0, 10);
  const d = new Date(v);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const LINE = 15; // VIX above this = a nervous market

interface MonthRow {
  k: string;
  y: number;
  mo: number;
  move: number | null;
  falling: boolean | null;
  nervous: number;
  days: number;
  inV: number;
  outV: number;
  inN: number;
  outN: number;
  buyN: number;
  sellN: number;
  newMoneyBuys: number;
}

export default function MarketMoney({ data }: { data: AppData }) {
  const { trades, filters } = useFilteredTrades(data.trades);
  const m = filters.market;
  const mName = data.meta.markets[m].name;
  const mk = data.market.markets[m];
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const [view] = useCardView();
  const count = useCallback(() => 1, []);
  const inYear = (d: string) => filters.year === 'all' || d.startsWith(String(filters.year));

  // banner + chips: investor money (the only part of this page the habit cards don't already cover)
  const flows = data.flows.flows.filter((f) => inYear(f.date));
  const yearTrades = data.trades.filter((t) => inYear(t.trade_date));
  const newMoneyBuys = yearTrades.filter((t) => t.new_money).length;
  const forcedSells = yearTrades.filter((t) => t.withdrawal).length;
  const bigIn = flows.filter((f) => f.direction === 'in' && f.usd >= 200000);
  const investedFast = bigIn.filter((f) => yearTrades.some((t) => t.new_money && t.flow_link?.date === f.date)).length;
  const banner = bigIn.length ? `${investedFast} of ${bigIn.length} big money arrivals were invested within a week` : 'No big money arrivals in this view';

  // one row per month: the market, how nervous it was, investor money, our trades
  const months = useMemo(() => {
    const dates = data.market.dates;
    const vix = data.market.vix.close;
    const money = new Map(moneyModel(data.trades, trades as Trade[], data.flows.flows, 'inr', count).map((r) => [r.month, r]));
    return monthsBetween(START, dates[dates.length - 1]).map((k): MonthRow => {
      const [y, mo] = k.split('-').map(Number);
      let j = -1;
      for (let i = dates.length - 1; i >= 0; i--) if (dates[i].startsWith(k)) { j = i; break; }
      const a = j >= 63 ? mk.close[j - 63] : null;
      const b = j >= 0 ? mk.close[j] : null;
      const vals = dates.map((d, i) => (d.startsWith(k) ? vix[i] : null)).filter((x): x is number => x != null);
      const r = money.get(k);
      return {
        k, y, mo,
        move: marketMove(data.market, m, y, mo),
        falling: a != null && b != null ? b < a : null,
        nervous: vals.filter((x) => x > LINE).length,
        days: vals.length,
        inV: r?.inV ?? 0, outV: r?.outV ?? 0, inN: r?.inN ?? 0, outN: r?.outN ?? 0,
        buyN: r?.buyN ?? 0, sellN: r?.sellN ?? 0, newMoneyBuys: r?.newMoneyBuys ?? 0,
      };
    });
  }, [data.market, data.trades, data.flows.flows, trades, mk, m, count]);
  const byMonth = useMemo(() => new Map(months.map((r) => [r.k, r])), [months]);

  const chart = useMemo(() => {
    const idx = data.market.dates.findIndex((d) => d >= START);
    const dates = data.market.dates.slice(idx);
    const close = mk.close.slice(idx);
    const vix = data.market.vix.close.slice(idx);
    const last = dates[dates.length - 1];
    const fell = (i: number) => {
      const a = mk.close[idx + i - 63];
      const b = mk.close[idx + i];
      return a != null && b != null ? b < a : null;
    };
    const tint = smoothRuns(runs(dates, fell)).map(([a, b]) => [{ xAxis: a }, { xAxis: b }]);
    const vals = vix.filter((x): x is number => x != null);
    const vMin = Math.floor(Math.min(...vals)) - 1;
    const vMax = Math.ceil(Math.max(...vals)) + 1;
    const left = narrow ? 44 : 60;
    const gap = 30;
    const hs = narrow ? [150, 64, 64, 80] : [190, 76, 76, 96];
    const tops: number[] = [];
    let y0 = 44;
    for (const h of hs) {
      tops.push(y0);
      y0 += h + gap;
    }
    const height = y0 + 20;
    const [zs, ze] = yearWindow(filters.year, START, last);
    const mid = (k: string) => `${k}-15`;
    const color = MARKET_COLOR[m];
    const axes = hs.map((_, g) => ({ type: 'time', gridIndex: g, min: START, max: last, axisLabel: { show: g === hs.length - 1, hideOverlap: true }, splitLine: { show: false }, splitNumber: narrow ? 4 : 7 }));
    const rows = months;
    return {
      height,
      option: {
        grid: hs.map((h, g) => ({ left, right: 14, top: tops[g], height: h })),
        graphic: [
          panelLabel(mName, left, tops[0]),
          panelLabel('How nervous (above 15 = nervous)', left, tops[1]),
          panelLabel('Investor money', left, tops[2]),
          panelLabel('Our trades per month', left, tops[3]),
        ],
        legend: { data: [mName, 'Market falling', 'Nervous', 'Money in', 'Money out', 'Buys', 'Sells'], type: narrow ? 'scroll' : 'plain' },
        axisPointer: { link: [{ xAxisIndex: 'all' }], lineStyle: { color: '#94A3B8', type: 'dashed' } },
        tooltip: htmlTooltip((p) => {
          const arr = p as { axisValue: number | string }[];
          if (!arr.length) return null;
          const d = isoFromAxis(arr[0].axisValue);
          const r = byMonth.get(d.slice(0, 7));
          if (!r) return null;
          const moneyBits = [r.inN ? `${money(r.inV, 'inr')} in` : '', r.outN ? `${money(r.outV, 'inr')} out` : ''].filter(Boolean).join(' · ');
          return {
            title: `${MONTHS_LONG[r.mo - 1]} ${r.y}`,
            color,
            lead: `${mName} ${r.move == null ? 'had no full month of prices' : `${r.move >= 0 ? 'rose' : 'fell'} ${Math.abs(r.move).toFixed(1)}%`}. ${r.days ? `Nervous on ${r.nervous} of ${r.days} days.` : ''}`,
            rows: [
              { label: 'Investor money', value: moneyBits || 'None', color: X.moneyIn },
              { label: 'Our trades', value: `${r.buyN} buy${r.buyN === 1 ? '' : 's'} · ${r.sellN} sell${r.sellN === 1 ? '' : 's'}`, color: C.buy },
              ...(r.newMoneyBuys ? [{ label: NEW_MONEY, value: num(r.newMoneyBuys), color: X.moneyIn }] : []),
            ],
          };
        }),
        xAxis: axes,
        yAxis: [
          { type: 'value', gridIndex: 0, scale: true, splitNumber: 3, axisLabel: { formatter: (x: number) => (x >= 1000 ? `${(x / 1000).toFixed(0)}K` : String(x)) } },
          { type: 'value', gridIndex: 1, min: vMin, max: vMax, splitNumber: 2 },
          { type: 'value', gridIndex: 2, splitNumber: 2, axisLabel: { formatter: (v: number) => moneyAxis(Math.abs(v), 'inr') } },
          { type: 'value', gridIndex: 3, splitNumber: 2, axisLabel: { formatter: (v: number) => String(Math.abs(v)) } },
        ],
        dataZoom: [
          { type: 'inside', xAxisIndex: [0, 1, 2, 3], startValue: zs, endValue: ze },
          { type: 'slider', xAxisIndex: [0, 1, 2, 3], startValue: zs, endValue: ze, height: 16, bottom: 4, left, right: 14, showDetail: false, brushSelect: false, borderColor: 'transparent', backgroundColor: '#F1F5F9', fillerColor: 'rgba(99,102,241,0.12)', handleStyle: { color: '#fff', borderColor: C.brand } },
        ],
        series: [
          {
            name: mName, type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: dates.map((d, i) => [d, close[i]]), symbol: 'none',
            lineStyle: { width: 1.8, color }, itemStyle: { color },
            areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: alpha(color, 0.22) }, { offset: 1, color: alpha(color, 0.02) }] } },
            markArea: { silent: true, itemStyle: { color: alpha(C.sell, 0.1) }, data: tint },
          },
          { name: 'Market falling', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: [], itemStyle: { color: alpha(C.sell, 0.35) }, lineStyle: { width: 0 } },
          {
            name: 'Nervous', type: 'line', xAxisIndex: 1, yAxisIndex: 1, data: dates.map((d, i) => [d, vix[i]]), symbol: 'none',
            lineStyle: { width: 1.4, color: C.vix }, itemStyle: { color: C.vix },
            markArea: { silent: true, data: [[{ yAxis: LINE, itemStyle: { color: alpha(X.scared, 0.12) } }, { yAxis: 'max' }]] },
            markLine: { silent: true, symbol: 'none', lineStyle: { color: C.slate, type: 'dashed', width: 1 }, label: { show: false }, data: [{ yAxis: LINE }] },
          },
          { name: 'Money in', type: 'bar', xAxisIndex: 2, yAxisIndex: 2, stack: 'f', barMaxWidth: 10, barMinWidth: 2, data: rows.map((r) => [mid(r.k), r.inV]), itemStyle: { color: X.moneyIn, borderRadius: [3, 3, 0, 0] } },
          { name: 'Money out', type: 'bar', xAxisIndex: 2, yAxisIndex: 2, stack: 'f', barMaxWidth: 10, barMinWidth: 2, data: rows.map((r) => [mid(r.k), -r.outV]), itemStyle: { color: '#64748B', borderRadius: [0, 0, 3, 3] } },
          { name: 'Buys', type: 'bar', xAxisIndex: 3, yAxisIndex: 3, stack: 't', barMaxWidth: 10, barMinWidth: 2, data: rows.map((r) => [mid(r.k), r.buyN]), itemStyle: { color: C.buy, borderRadius: [3, 3, 0, 0] } },
          { name: 'Sells', type: 'bar', xAxisIndex: 3, yAxisIndex: 3, stack: 't', barMaxWidth: 10, barMinWidth: 2, data: rows.map((r) => [mid(r.k), -r.sellN]), itemStyle: { color: C.sell, borderRadius: [0, 0, 3, 3] } },
        ],
      },
    };
  }, [data.market, mk, m, mName, months, byMonth, filters.year, narrow]);

  const tableRows = months.filter((r) => inYear(r.k) && (r.buyN || r.sellN || r.inN || r.outN || r.move != null));
  const maxTrades = Math.max(1, ...tableRows.map((r) => r.buyN + r.sellN));
  return (
    <div>
      <AnswerBanner tab="mood" text={banner} />
      <ChipStrip>
        <Chip icon={BadgeDollarSign} value={num(newMoneyBuys)} label={filters.scope === 'own' ? 'buys made with new investor money (hidden now)' : 'buys made with new investor money'} color={X.moneyIn} />
        <Chip icon={forcedSells ? ShieldAlert : ShieldCheck} value={forcedSells ? num(forcedSells) : 'No'} label="sells were forced by investors taking money out" color={forcedSells ? C.risky : C.smart} />
      </ChipStrip>
      <Card>
        <CardHeader icon={Waves} title="The market, investor money and our trades" subtitle="One timeline · rose tint = market falling · orange = nervous" accent={MARKET_COLOR[m]} />
        <ChartOrTable
          view={view}
          minHeight={view === 'chart' ? chart.height : 0}
          chart={<EChart option={chart.option} height={chart.height} ariaLabel="The market, how nervous it was, investor money and our trades, month by month" />}
          table={
            <DataTable
              ariaLabel="The market, investor money and our trades by month"
              rows={tableRows}
              rowKey={(r) => r.k}
              initialSort={{ key: 'month', dir: -1 }}
              columns={[
                { key: 'month', header: 'Month', sort: (r) => r.k, cell: (r) => <span className="tnum whitespace-nowrap font-semibold text-ink">{MONTHS[r.mo - 1]} {r.y}</span>, total: <span className="font-bold">Total</span> },
                {
                  key: 'market',
                  header: 'Market that month',
                  info: `How much ${mName} moved that month, and whether it was lower (falling) or higher (rising) than 3 months before`,
                  sort: (r) => r.move,
                  cell: (r) => (
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      <Num main={move(r.move)} color={r.move == null ? C.slate : r.move >= 0 ? '#15803D' : '#B91C1C'} />
                      {r.falling != null && <TChip tone={r.falling ? 'sell' : 'good'}>{r.falling ? 'Falling' : 'Rising'}</TChip>}
                    </span>
                  ),
                },
                { key: 'nervous', header: 'Nervous days', info: 'Trading days when the VIX (the market’s fear gauge) closed above 15', align: 'right', sort: (r) => (r.days ? r.nervous / r.days : null), cell: (r) => <Num main={r.nervous} sub={`of ${r.days}`} color={r.days && r.nervous / r.days >= 0.5 ? '#C2410C' : C.ink} /> },
                {
                  key: 'money',
                  header: 'Investor money',
                  info: 'New investor money that came into the fund, and money that went out',
                  align: 'right',
                  sort: (r) => r.inV - r.outV,
                  cell: (r) => (r.inN || r.outN ? <span className="tnum whitespace-nowrap">{[r.inN ? `+${money(r.inV, 'inr')}` : '', r.outN ? `−${money(r.outV, 'inr')}` : ''].filter(Boolean).join(' / ')}</span> : <span className="text-grey">—</span>),
                  total: <span className="tnum font-bold whitespace-nowrap">+{money(tableRows.reduce((a, r) => a + r.inV, 0), 'inr')}</span>,
                },
                {
                  key: 'trades',
                  header: 'Our trades',
                  align: 'right',
                  sort: (r) => r.buyN + r.sellN,
                  bar: { value: (r) => r.buyN + r.sellN, max: maxTrades, color: C.buy },
                  cell: (r) => (r.buyN || r.sellN ? <span className="tnum whitespace-nowrap">{r.buyN} buy{r.buyN === 1 ? '' : 's'} · {r.sellN} sell{r.sellN === 1 ? '' : 's'}</span> : <span className="text-grey">—</span>),
                  total: <span className="tnum font-bold whitespace-nowrap">{tableRows.reduce((a, r) => a + r.buyN, 0)} buys · {tableRows.reduce((a, r) => a + r.sellN, 0)} sells</span>,
                },
                { key: 'nm', header: NEW_MONEY, info: 'Buys made within a week of new investor money arriving', align: 'right', sort: (r) => r.newMoneyBuys, cell: (r) => <span className="tnum">{r.newMoneyBuys || '—'}</span>, total: <span className="tnum font-bold">{tableRows.reduce((a, r) => a + r.newMoneyBuys, 0)}</span> },
                meaningCol<MonthRow>(monthMeaning),
              ]}
            />
          }
        />
        <p className="mt-2 text-label text-grey">Prices till {dateLabel(data.meta.prices_as_of)}</p>
      </Card>
    </div>
  );
}

/** One month in plain words: what we mostly did, and what the market and investor money were doing. */
function monthMeaning(r: MonthRow): MeaningValue {
  const buys = r.buyN;
  const sells = r.sellN;
  if (!buys && !sells) return { v: 'same', text: r.inN ? 'New investor money arrived' : 'No trades this month' };
  if (r.newMoneyBuys) return { v: 'same', text: 'New investor money was invested' };
  const nervous = r.days ? r.nervous / r.days >= 0.5 : false;
  if (buys >= sells) {
    if (r.falling) return { v: 'good', text: 'Bought while the market fell' };
    if (nervous) return { v: 'good', text: 'Bought while the market was nervous' };
    return { v: 'same', text: 'Bought while the market rose' };
  }
  if (r.falling === false) return { v: 'good', text: 'Sold while the market rose' };
  if (!nervous) return { v: 'good', text: 'Sold while the market was calm' };
  return { v: 'bad', text: 'Sold while the market fell' };
}
