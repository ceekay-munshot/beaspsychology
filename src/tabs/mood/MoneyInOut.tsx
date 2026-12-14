import { useCallback, useMemo } from 'react';
import { ArrowLeftRight, BadgeDollarSign, ShieldCheck, ShieldAlert } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C, X } from '../../lib/palette';
import { money, moneyAxis, num, MONTHS, MONTHS_LONG } from '../../lib/format';
import { monthsBetween } from '../../lib/metrics';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip, thinInterval } from '../../lib/echartsTheme';
import { monthlyTrades } from './shared';

export default function MoneyInOut({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const isCount = filters.measure === 'count';
  const w = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const inYear = (d: string) => filters.year === 'all' || d.startsWith(String(filters.year));
  const flows = data.flows.flows.filter((f) => inYear(f.date));

  // live counts (Year applies; All/Own does not, so the number stays true when new-money buys are hidden)
  const yearTrades = data.trades.filter((t) => inYear(t.trade_date));
  const newMoneyBuys = yearTrades.filter((t) => t.new_money).length;
  const forcedSells = yearTrades.filter((t) => t.withdrawal).length;
  const bigIn = flows.filter((f) => f.direction === 'in' && f.usd >= 200000);
  const investedFast = bigIn.filter((f) => yearTrades.some((t) => t.new_money && t.flow_link?.date === f.date)).length;
  const banner = bigIn.length ? `${investedFast} of ${bigIn.length} big money arrivals were invested within a week` : 'No big money arrivals in this view';

  const option = useMemo(() => {
    const first = [data.flows.flows[0]?.date, data.trades[0]?.trade_date].filter(Boolean).sort()[0] as string;
    const last = [data.flows.flows.at(-1)?.date, data.trades.at(-1)?.trade_date].filter(Boolean).sort().at(-1) as string;
    const months = monthsBetween(first, last);
    const fm = new Map<string, { inV: number; outV: number; inN: number; outN: number }>();
    for (const f of data.flows.flows) {
      const k = f.date.slice(0, 7);
      const a = fm.get(k) ?? { inV: 0, outV: 0, inN: 0, outN: 0 };
      const v = filters.ccy === 'usd' ? f.usd : f.inr;
      if (f.direction === 'in') (a.inV += v), a.inN++;
      else (a.outV += v), a.outN++;
      fm.set(k, a);
    }
    const mt = monthlyTrades(trades, w, amountOf);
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
        legend: { data: ['Money in', 'Money out', 'Buys', 'Sells'] },
        axisPointer: { link: [{ xAxisIndex: 'all' }] },
        tooltip: htmlTooltip((p) => {
          const arr = p as { dataIndex: number }[];
          if (!arr.length) return null;
          const k = months[arr[0].dataIndex];
          const f = fm.get(k);
          const mm = mt.get(k);
          return {
            title: `${MONTHS_LONG[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`,
            color: (f?.inV ?? 0) > 0 ? X.moneyIn : (f?.outV ?? 0) > 0 ? X.moneyOut : C.slate,
            rows: [
              { label: 'Money in', value: f?.inN ? `${f.inN}× · ${money(f.inV, filters.ccy)}` : '—', color: X.moneyIn },
              { label: 'Money out', value: f?.outN ? `${f.outN}× · ${money(f.outV, filters.ccy)}` : '—', color: X.moneyOut },
              { label: 'Buys', value: isCount ? num(mm?.buyN ?? 0) : `${mm?.buyN ?? 0} · ${money(mm?.buyAmt ?? 0, filters.ccy)}`, color: C.buy },
              { label: 'Sells', value: isCount ? num(mm?.sellN ?? 0) : `${mm?.sellN ?? 0} · ${money(mm?.sellAmt ?? 0, filters.ccy)}`, color: C.sell },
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
          { name: 'Money in', type: 'bar', xAxisIndex: 0, yAxisIndex: 0, stack: 'f', barMaxWidth: 14, data: months.map((k) => fm.get(k)?.inV ?? 0), itemStyle: { color: X.moneyIn, borderRadius: [3, 3, 0, 0] }, emphasis: { focus: 'series' } },
          { name: 'Money out', type: 'bar', xAxisIndex: 0, yAxisIndex: 0, stack: 'f', barMaxWidth: 14, data: months.map((k) => -(fm.get(k)?.outV ?? 0)), itemStyle: { color: X.moneyOut, borderRadius: [0, 0, 3, 3] }, emphasis: { focus: 'series' } },
          { name: 'Buys', type: 'bar', xAxisIndex: 1, yAxisIndex: 1, stack: 't', barMaxWidth: 14, data: months.map((k) => mt.get(k)?.buyV ?? 0), itemStyle: { color: C.buy, borderRadius: [3, 3, 0, 0] }, emphasis: { focus: 'series' } },
          { name: 'Sells', type: 'bar', xAxisIndex: 1, yAxisIndex: 1, stack: 't', barMaxWidth: 14, data: months.map((k) => -(mt.get(k)?.sellV ?? 0)), itemStyle: { color: C.sell, borderRadius: [0, 0, 3, 3] }, emphasis: { focus: 'series' } },
        ],
      },
    };
  }, [data.flows.flows, data.trades, trades, w, amountOf, filters.ccy, filters.year, isCount, narrow]);

  const ownHidden = filters.scope === 'own';
  return (
    <div>
      <AnswerBanner tab="mood" text={banner} />
      <ChipStrip>
        <Chip icon={BadgeDollarSign} value={num(newMoneyBuys)} label={ownHidden ? 'buys came right after new money (hidden now)' : 'buys came right after new money'} color={X.moneyIn} />
        <Chip
          icon={forcedSells ? ShieldAlert : ShieldCheck}
          value={forcedSells ? num(forcedSells) : 'No'}
          label={forcedSells ? 'sells were forced by withdrawals' : 'sells were forced by withdrawals'}
          color={forcedSells ? C.risky : C.smart}
        />
      </ChipStrip>
      <Card>
        <CardHeader icon={ArrowLeftRight} title="Money in & out, and our trades" subtitle={`Top: investor money in ${filters.ccy === 'usd' ? '$' : '₹'} · bottom: buys and sells`} accent={X.moneyIn} />
        <EChart option={option.option} height={option.height} ariaLabel="Monthly money in and out, with monthly buys and sells" />
      </Card>
    </div>
  );
}
