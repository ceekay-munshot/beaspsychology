import { useCallback, useMemo } from 'react';
import { ArrowLeftRight, BadgeDollarSign, ShieldCheck, ShieldAlert } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C, X } from '../../lib/palette';
import { money, moneyAxis, num, MONTHS, MONTHS_LONG } from '../../lib/format';
import { moneyChartSeries, moneyModel, moneyTableRows, type MoneyMonth } from '../../lib/cardData';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip, panelLabel, thinInterval } from '../../lib/echartsTheme';
import { DataTable, Num, meaningCol, type MeaningValue } from '../../components/ui/DataTable';
import { NEW_MONEY } from '../../lib/words';
import { CardViewToggle, ChartOrTable, useCardView } from '../../components/ui/ViewSwitch';

export default function MoneyInOut({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const isCount = filters.measure === 'count';
  const w = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const [view, setView] = useCardView();
  const inYear = (d: string) => filters.year === 'all' || d.startsWith(String(filters.year));
  const flows = data.flows.flows.filter((f) => inYear(f.date));

  // live counts (Year applies; All/Own does not, so the number stays true when new-money buys are hidden)
  const yearTrades = data.trades.filter((t) => inYear(t.trade_date));
  const newMoneyBuys = yearTrades.filter((t) => t.new_money).length;
  const forcedSells = yearTrades.filter((t) => t.withdrawal).length;
  const bigIn = flows.filter((f) => f.direction === 'in' && f.usd >= 200000);
  const investedFast = bigIn.filter((f) => yearTrades.some((t) => t.new_money && t.flow_link?.date === f.date)).length;
  const banner = bigIn.length ? `${investedFast} of ${bigIn.length} big money arrivals were invested within a week` : 'No big money arrivals in this view';

  // one shared model for the chart, the table and the card-data test
  const model = useMemo(() => moneyModel(data.trades, trades, data.flows.flows, filters.ccy, w), [data.trades, trades, data.flows.flows, filters.ccy, w]);
  const tableRows = useMemo(() => moneyTableRows(model).filter((r) => inYear(r.month)), [model, filters.year]); // eslint-disable-line react-hooks/exhaustive-deps

  const option = useMemo(() => {
    const s = moneyChartSeries(model);
    const months = s.months;
    const labels = months.map((k) => `${MONTHS[Number(k.slice(5)) - 1]} ’${k.slice(2, 4)}`);
    const zIdx = filters.year === 'all' ? [0, months.length - 1] : [Math.max(0, months.indexOf(`${filters.year}-01`)), months.lastIndexOf(months.filter((k) => k.startsWith(String(filters.year))).at(-1) ?? months.at(-1)!)];
    const left = narrow ? 48 : 64;
    const topH = narrow ? 150 : 190;
    const botH = narrow ? 110 : 140;
    const top2 = 40 + topH + 40;
    const fmtMoney = (v: number) => moneyAxis(v, filters.ccy);
    return {
      height: top2 + botH + 44,
      option: {
        grid: [
          { left, right: 14, top: 40, height: topH },
          { left, right: 14, top: top2, height: botH },
        ],
        graphic: [panelLabel('Investor money', left, 40), panelLabel('Our trades per month', left, top2)],
        legend: { data: ['Money in', 'Money out', 'Buys', 'Sells'] },
        axisPointer: { link: [{ xAxisIndex: 'all' }] },
        tooltip: htmlTooltip((p) => {
          const arr = p as { dataIndex: number }[];
          if (!arr.length) return null;
          const r = model[arr[0].dataIndex];
          const flowBits = [r.inN ? `${money(r.inV, filters.ccy)} came in` : '', r.outN ? `${money(r.outV, filters.ccy)} went out` : ''].filter(Boolean).join(' and ');
          return {
            title: `${MONTHS_LONG[Number(r.month.slice(5)) - 1]} ${r.month.slice(0, 4)}`,
            color: r.inV > 0 ? X.moneyIn : r.outV > 0 ? X.moneyOut : C.slate,
            lead: `${flowBits ? `${flowBits[0].toUpperCase()}${flowBits.slice(1)}. ` : 'No investor money moved. '}We made ${r.buyN} buy${r.buyN === 1 ? '' : 's'} and ${r.sellN} sell${r.sellN === 1 ? '' : 's'}.`,
            rows: [
              ...(isCount ? [] : [{ label: 'Bought', value: money(r.buyV, filters.ccy), color: C.buy }, { label: 'Sold', value: money(r.sellV, filters.ccy), color: C.sell }]),
              ...(r.newMoneyBuys ? [{ label: NEW_MONEY, value: num(r.newMoneyBuys), color: X.moneyIn }] : []),
            ],
          };
        }),
        xAxis: [
          { type: 'category', gridIndex: 0, data: labels, axisLabel: { show: false }, axisPointer: { type: 'shadow' } },
          { type: 'category', gridIndex: 1, data: labels, axisLabel: { interval: thinInterval(zIdx[1] - zIdx[0] + 1) }, axisPointer: { type: 'shadow' } },
        ],
        yAxis: [
          { type: 'value', gridIndex: 0, splitNumber: 3, axisLabel: { formatter: fmtMoney } },
          { type: 'value', gridIndex: 1, splitNumber: 2, axisLabel: { formatter: (v: number) => (isCount ? String(Math.abs(v)) : moneyAxis(v, filters.ccy)) } },
        ],
        dataZoom: [
          { type: 'inside', xAxisIndex: [0, 1], startValue: zIdx[0], endValue: zIdx[1] },
          { type: 'slider', xAxisIndex: [0, 1], startValue: zIdx[0], endValue: zIdx[1], height: 16, bottom: 4, left, right: 14, showDetail: false, brushSelect: false, borderColor: 'transparent', backgroundColor: '#F1F5F9', fillerColor: 'rgba(99,102,241,0.12)', handleStyle: { color: '#fff', borderColor: C.brand } },
        ],
        series: [
          { name: 'Money in', type: 'bar', xAxisIndex: 0, yAxisIndex: 0, stack: 'f', barMaxWidth: 14, data: s.moneyIn, itemStyle: { color: X.moneyIn, borderRadius: [3, 3, 0, 0] }, emphasis: { focus: 'series' } },
          { name: 'Money out', type: 'bar', xAxisIndex: 0, yAxisIndex: 0, stack: 'f', barMaxWidth: 14, data: s.moneyOut, itemStyle: { color: X.moneyOut, borderRadius: [0, 0, 3, 3] }, emphasis: { focus: 'series' } },
          { name: 'Buys', type: 'bar', xAxisIndex: 1, yAxisIndex: 1, stack: 't', barMaxWidth: 14, data: s.buys, itemStyle: { color: C.buy, borderRadius: [3, 3, 0, 0] }, emphasis: { focus: 'series' } },
          { name: 'Sells', type: 'bar', xAxisIndex: 1, yAxisIndex: 1, stack: 't', barMaxWidth: 14, data: s.sells, itemStyle: { color: C.sell, borderRadius: [0, 0, 3, 3] }, emphasis: { focus: 'series' } },
        ],
      },
    };
  }, [model, filters.ccy, filters.year, isCount, narrow]);

  const amt = (v: number) => (isCount ? num(v) : money(v, filters.ccy));
  const sum = (k: keyof Omit<MoneyMonth, 'month'>) => tableRows.reduce((a, r) => a + r[k], 0);
  const maxFlow = Math.max(1, ...tableRows.map((r) => Math.max(r.inV, r.outV)));
  const maxTrade = Math.max(1, ...tableRows.map((r) => Math.max(r.buyV, r.sellV)));
  const ownHidden = filters.scope === 'own';
  return (
    <div>
      <AnswerBanner tab="mood" text={banner} />
      <ChipStrip>
        <Chip icon={BadgeDollarSign} value={num(newMoneyBuys)} label={ownHidden ? 'buys made with new investor money (hidden now)' : 'buys made with new investor money'} color={X.moneyIn} />
        <Chip
          icon={forcedSells ? ShieldAlert : ShieldCheck}
          value={forcedSells ? num(forcedSells) : 'No'}
          label="sells were forced by investors taking money out"
          color={forcedSells ? C.risky : C.smart}
        />
      </ChipStrip>
      <Card>
        <CardHeader
          icon={ArrowLeftRight}
          title="Investor money in and out, and our trades"
          subtitle={`Top: investor money in ${filters.ccy === 'usd' ? '$' : '₹'} · bottom: buys and sells`}
          accent={X.moneyIn}
          right={<CardViewToggle value={view} onChange={setView} />}
        />
        <ChartOrTable
          view={view}
          minHeight={option.height}
          chart={<EChart option={option.option} height={option.height} ariaLabel="Monthly money in and out, with monthly buys and sells" />}
          table={
            <DataTable
              ariaLabel="Money in and out, and our trades, by month"
              rows={tableRows}
              rowKey={(r) => r.month}
              initialSort={{ key: 'month', dir: -1 }}
              columns={[
                { key: 'month', header: 'Month', sort: (r) => r.month, cell: (r) => <span className="tnum whitespace-nowrap font-semibold text-ink">{MONTHS[Number(r.month.slice(5)) - 1]} {r.month.slice(0, 4)}</span>, total: <span className="font-bold">Total</span> },
                { key: 'in', header: 'Money in', info: 'New investor money that arrived in the fund', align: 'right', sort: (r) => r.inV, bar: { value: (r) => r.inV, max: maxFlow, color: X.moneyIn }, cell: (r) => (r.inN ? <Num main={money(r.inV, filters.ccy)} sub={r.inN > 1 ? `${r.inN}×` : undefined} /> : <span className="text-grey">—</span>), total: <span className="tnum font-bold">{money(sum('inV'), filters.ccy)}</span> },
                { key: 'out', header: 'Money out', info: 'Investor money that left the fund', align: 'right', sort: (r) => r.outV, bar: { value: (r) => r.outV, max: maxFlow, color: X.moneyOut }, cell: (r) => (r.outN ? <Num main={money(r.outV, filters.ccy)} sub={r.outN > 1 ? `${r.outN}×` : undefined} /> : <span className="text-grey">—</span>), total: <span className="tnum font-bold">{money(sum('outV'), filters.ccy)}</span> },
                { key: 'buys', header: 'Buys', align: 'right', sort: (r) => r.buyV, bar: { value: (r) => r.buyV, max: maxTrade, color: C.buy }, cell: (r) => <span className="tnum">{r.buyV ? amt(r.buyV) : '—'}</span>, total: <span className="tnum font-bold">{amt(sum('buyV'))}</span> },
                { key: 'sells', header: 'Sells', align: 'right', sort: (r) => r.sellV, bar: { value: (r) => r.sellV, max: maxTrade, color: C.sell }, cell: (r) => <span className="tnum">{r.sellV ? amt(r.sellV) : '—'}</span>, total: <span className="tnum font-bold">{amt(sum('sellV'))}</span> },
                { key: 'nm', header: NEW_MONEY, info: 'Buys made within a week of new investor money arriving (counted even when “Only our own decisions” hides them)', align: 'right', sort: (r) => r.newMoneyBuys, cell: (r) => <span className="tnum" style={{ color: r.newMoneyBuys ? '#4F46E5' : undefined }}>{r.newMoneyBuys || '—'}</span>, total: <span className="tnum font-bold">{num(sum('newMoneyBuys'))}</span> },
                meaningCol<MoneyMonth>((r) => moneyMeaning(r)),
              ]}
            />
          }
        />
      </Card>
    </div>
  );
}

/** One month in plain words: did investor money move, and did our trades follow it? */
function moneyMeaning(r: MoneyMonth): MeaningValue {
  if (r.inN && r.newMoneyBuys) return { v: 'same', text: 'New investor money was invested' };
  if (r.outN && r.sellN) return { v: 'same', text: 'Sold as investors took money out' };
  if (r.inN) return { v: 'same', text: 'New investor money arrived' };
  if (r.outN) return { v: 'same', text: 'Investors took money out' };
  return { v: 'same', text: 'No investor money moved' };
}
