import { useCallback, useMemo } from 'react';
import { Gauge, CalendarRange, ArrowDownToLine, ArrowUpToLine, Hourglass } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C } from '../../lib/palette';
import { dateLabel, money, num, pct0, pct1 } from '../../lib/format';
import { inTen } from '../../lib/metrics';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { HundredBar, type Segment } from '../../components/ui/HundredBar';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip, focusSeries } from '../../lib/echartsTheme';
import type { TipContent, TipRow } from '../../components/charts/ChartBase';

type Band = 'Near bottom' | 'Middle' | 'Near top';
const BANDS: Band[] = ['Near bottom', 'Middle', 'Near top'];
const COLOR_BUY: Record<Band, string> = { 'Near bottom': C.smart, Middle: C.mixed, 'Near top': C.risky };
const COLOR_SELL: Record<Band, string> = { 'Near top': C.smart, Middle: C.mixed, 'Near bottom': C.risky };

export default function BuyTheDip({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const isCount = filters.measure === 'count';
  const w = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);

  const judged = useMemo(() => trades.filter((t) => t.checks.position_band && !t.checks.position_partial), [trades]);
  const partial = useMemo(() => trades.filter((t) => t.checks.position_partial), [trades]);
  const buys = judged.filter((t) => t.side === 'Buy');
  const sells = judged.filter((t) => t.side === 'Sell');

  const share = (list: Trade[], band: Band) => {
    const tot = list.reduce((a, t) => a + w(t), 0);
    return tot ? (list.filter((t) => t.checks.position_band === band).reduce((a, t) => a + w(t), 0) / tot) * 100 : null;
  };
  const buyBottom = share(buys, 'Near bottom');
  const sellTop = share(sells, 'Near top');

  const examples = (list: Trade[]): TipRow[] =>
    [...list]
      .sort((a, b) => amountOf(b) - amountOf(a))
      .slice(0, 5)
      .map((t) => ({ label: `${t.name} · ${dateLabel(t.trade_date)}`, value: `spot ${Math.round(t.checks.position ?? 0)}`, color: t.side === 'Buy' ? C.buy : C.sell }));

  const segs = (list: Trade[], side: 'Buy' | 'Sell'): Segment[] => {
    const order: Band[] = side === 'Buy' ? BANDS : [...BANDS].reverse();
    return order.map((b) => ({ key: b, label: b, value: list.filter((t) => t.checks.position_band === b).reduce((a, t) => a + w(t), 0), color: (side === 'Buy' ? COLOR_BUY : COLOR_SELL)[b] }));
  };
  const tip = (side: 'Buy' | 'Sell') => (s: Segment, sh: number): TipContent => {
    const list = (side === 'Buy' ? buys : sells).filter((t) => t.checks.position_band === s.key);
    return {
      title: `${side === 'Buy' ? 'Buys' : 'Sells'} · ${s.label}`,
      color: side === 'Buy' ? C.buy : C.sell,
      rows: [
        { label: side === 'Buy' ? 'Buys' : 'Sells', value: `${list.length} of ${(side === 'Buy' ? buys : sells).length}`, color: s.color },
        { label: isCount ? 'Share' : 'Share (by amount)', value: pct1(sh) },
        { label: 'Examples', heading: true },
        ...examples(list),
      ],
      note: 'Spot 0 = lowest price, 100 = highest, 3 months either side',
    };
  };

  const avgPos = (list: Trade[]) => {
    const tot = list.reduce((a, t) => a + w(t), 0);
    return tot ? list.reduce((a, t) => a + (t.checks.position ?? 0) * w(t), 0) / tot : null;
  };

  const banner = buyBottom == null ? 'Not enough trades in this view' : buyBottom < 33 ? `Only ${inTen(buyBottom).replace('Under', 'under')} buys came near the bottom` : `${inTen(buyBottom)} buys came near the bottom`;

  return (
    <div>
      <AnswerBanner tab="timing" text={banner} />
      <ChipStrip>
        <Chip icon={ArrowDownToLine} value={pct0(buyBottom)} label="bought near the bottom" color={C.buy} />
        <Chip icon={ArrowUpToLine} value={pct0(sellTop)} label="sold near the top" color={C.sell} />
        <Chip icon={Hourglass} value={num(partial.length)} label="too recent to judge fully" color={C.na} />
      </ChipStrip>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="flex flex-col">
          <CardHeader icon={Gauge} title="Where in the price range we traded" subtitle="Looking 3 months before and after each trade" accent={C.buy} />
          <div className="flex flex-1 flex-col justify-between gap-6">
            <HundredBar title="Buys" titleColor={C.buy} segments={segs(buys, 'Buy')} tip={tip('Buy')} height={32} />
            <HundredBar title="Sells" titleColor={C.sell} segments={segs(sells, 'Sell')} tip={tip('Sell')} height={32} />
            <RangeScale buy={avgPos(buys)} sell={avgPos(sells)} />
          </div>
        </Card>
        <Card>
          <CardHeader icon={CalendarRange} title="Year by year" subtitle="Buys near the bottom vs sells near the top" accent={C.violet} />
          <ByYear buys={buys} sells={sells} w={w} amountOf={amountOf} ccy={filters.ccy} isCount={isCount} />
        </Card>
      </div>
    </div>
  );
}

/** A 0–100 scale with three bands and the average spot for buys (▲) and sells (▼). */
function RangeScale({ buy, sell }: { buy: number | null; sell: number | null }) {
  return (
    <div>
      <div className="mb-1 text-label font-semibold uppercase tracking-wide text-grey">Average spot · 0 = bottom, 100 = top</div>
      <div className="relative pt-5 pb-5">
        <div className="flex h-3 overflow-hidden rounded-full">
          <span className="w-1/3" style={{ background: `${C.smart}55` }} />
          <span className="w-1/3" style={{ background: `${C.mixed}55` }} />
          <span className="w-1/3" style={{ background: `${C.risky}55` }} />
        </div>
        {buy != null && (
          <span className="tnum absolute top-0 -translate-x-1/2 text-label font-bold" style={{ left: `${buy}%`, color: C.buy }}>
            ▼ Buys {Math.round(buy)}
          </span>
        )}
        {sell != null && (
          <span className="tnum absolute bottom-0 -translate-x-1/2 text-label font-bold" style={{ left: `${sell}%`, color: C.sell }}>
            ▲ Sells {Math.round(sell)}
          </span>
        )}
      </div>
      <div className="flex justify-between text-label text-grey">
        <span>Near bottom</span>
        <span>Middle</span>
        <span>Near top</span>
      </div>
    </div>
  );
}

function ByYear({ buys, sells, w, amountOf, ccy, isCount }: { buys: Trade[]; sells: Trade[]; w: (t: Trade) => number; amountOf: (t: Trade) => number; ccy: 'inr' | 'usd'; isCount: boolean }) {
  const option = useMemo(() => {
    const years = [...new Set([...buys, ...sells].map((t) => t.year))].sort();
    const pct = (list: Trade[], band: Band) => {
      const tot = list.reduce((a, t) => a + w(t), 0);
      return tot ? (list.filter((t) => t.checks.position_band === band).reduce((a, t) => a + w(t), 0) / tot) * 100 : null;
    };
    const bY = years.map((y) => buys.filter((t) => t.year === y));
    const sY = years.map((y) => sells.filter((t) => t.year === y));
    return {
      grid: { left: 4, right: 8, top: 40, bottom: 4, containLabel: true },
      legend: { data: ['Buys near the bottom', 'Sells near the top'] },
      tooltip: htmlTooltip((p) => {
        const q = p as { dataIndex: number; seriesName: string };
        const isBuy = q.seriesName.startsWith('Buys');
        const list = (isBuy ? bY : sY)[q.dataIndex];
        const band: Band = isBuy ? 'Near bottom' : 'Near top';
        const hit = list.filter((t) => t.checks.position_band === band);
        return {
          title: `${years[q.dataIndex]} · ${q.seriesName}`,
          color: isBuy ? C.buy : C.sell,
          rows: [
            { label: isBuy ? 'Buys' : 'Sells', value: `${hit.length} of ${list.length}`, color: isBuy ? C.buy : C.sell },
            { label: isCount ? 'Share' : 'Share (by amount)', value: pct1(pct(list, band)) },
            ...(isCount ? [] : [{ label: 'Amount', value: money(hit.reduce((a, t) => a + amountOf(t), 0), ccy) }]),
            ...(hit.length ? [{ label: 'Examples', heading: true } as TipRow] : []),
            ...[...hit]
              .sort((a, b) => amountOf(b) - amountOf(a))
              .slice(0, 5)
              .map((t) => ({ label: `${t.name} · ${dateLabel(t.trade_date)}`, value: `spot ${Math.round(t.checks.position ?? 0)}`, color: isBuy ? C.buy : C.sell })),
          ],
        };
      }, 'item'),
      xAxis: { type: 'category', data: years.map(String) },
      yAxis: { type: 'value', min: 0, max: 100, interval: 25, axisLabel: { formatter: (v: number) => `${v}%` } },
      series: [
        { name: 'Buys near the bottom', type: 'bar', data: bY.map((l) => pct(l, 'Near bottom')), itemStyle: { color: C.buy }, barMaxWidth: 28, label: { show: true, position: 'top', fontSize: 11, color: C.ink, formatter: (x: { value: number | null }) => pct0(x.value) }, ...focusSeries },
        { name: 'Sells near the top', type: 'bar', data: sY.map((l) => pct(l, 'Near top')), itemStyle: { color: C.sell }, barMaxWidth: 28, label: { show: true, position: 'top', fontSize: 11, color: C.ink, formatter: (x: { value: number | null }) => pct0(x.value) }, ...focusSeries },
      ],
    };
  }, [buys, sells, w, amountOf, ccy, isCount]);
  return <EChart option={option} height={300} ariaLabel="Share of buys near the bottom and sells near the top by year" />;
}
