import { useCallback, useMemo } from 'react';
import { Gauge, CalendarRange, ArrowDownToLine, ArrowUpToLine, Hourglass } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C } from '../../lib/palette';
import { money, num, pct0, pct1 } from '../../lib/format';
import { inTen } from '../../lib/metrics';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { HundredBar, type Segment } from '../../components/ui/HundredBar';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip, focusSeries } from '../../lib/echartsTheme';
import { DataTable, Num } from '../../components/ui/DataTable';
import { CardViewToggle, ChartOrTable, useCardView } from '../../components/ui/ViewSwitch';
import type { TipContent } from '../../components/charts/ChartBase';

type Band = 'Near bottom' | 'Middle' | 'Near top';
const BANDS: Band[] = ['Near bottom', 'Middle', 'Near top'];
const BAND_NAME: Record<Band, string> = { 'Near bottom': 'Near the bottom', Middle: 'Middle', 'Near top': 'Near the top' };
const BAND_SAY: Record<Band, string> = {
  'Near bottom': 'near the lowest price of the 6 months around them',
  Middle: 'in the middle of the price range of the 6 months around them',
  'Near top': 'near the highest price of the 6 months around them',
};
const COLOR_BUY: Record<Band, string> = { 'Near bottom': C.smart, Middle: C.mixed, 'Near top': C.risky };
const COLOR_SELL: Record<Band, string> = { 'Near top': C.smart, Middle: C.mixed, 'Near bottom': C.risky };
const upFromLow = (t: Trade) => (t.checks.position == null ? '—' : Math.round(t.checks.position) <= 2 ? 'at the lowest' : `${Math.round(t.checks.position)}% up from the lowest`);

export default function BuyTheDip({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const isCount = filters.measure === 'count';
  const w = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);
  const [rangeView, setRangeView] = useCardView();
  const [yearView, setYearView] = useCardView();

  const judged = useMemo(() => trades.filter((t) => t.checks.position_band && !t.checks.position_partial), [trades]);
  const partial = useMemo(() => trades.filter((t) => t.checks.position_partial), [trades]);
  const buys = judged.filter((t) => t.side === 'Buy');
  const sells = judged.filter((t) => t.side === 'Sell');

  const sumW = (list: Trade[]) => list.reduce((a, t) => a + w(t), 0);
  const share = (list: Trade[], band: Band) => {
    const tot = sumW(list);
    return tot ? (sumW(list.filter((t) => t.checks.position_band === band)) / tot) * 100 : null;
  };
  const buyBottom = share(buys, 'Near bottom');
  const sellTop = share(sells, 'Near top');
  const biggest = (list: Trade[]) => [...list].sort((a, b) => amountOf(b) - amountOf(a))[0];

  const segs = (list: Trade[], side: 'Buy' | 'Sell'): Segment[] => {
    const order: Band[] = side === 'Buy' ? BANDS : [...BANDS].reverse();
    return order.map((b) => ({ key: b, label: BAND_NAME[b], value: sumW(list.filter((t) => t.checks.position_band === b)), color: (side === 'Buy' ? COLOR_BUY : COLOR_SELL)[b] }));
  };
  const tip = (side: 'Buy' | 'Sell') => (s: Segment, sh: number): TipContent => {
    const all = side === 'Buy' ? buys : sells;
    const list = all.filter((t) => t.checks.position_band === s.key);
    const big = biggest(list);
    return {
      title: `${side === 'Buy' ? 'Buys' : 'Sells'} ${BAND_NAME[s.key as Band].toLowerCase()}`,
      color: side === 'Buy' ? C.buy : C.sell,
      lead: `${list.length} of ${all.length} ${side === 'Buy' ? 'buys' : 'sells'} were made ${BAND_SAY[s.key as Band]}.`,
      rows: [
        { label: isCount ? 'Share' : 'Share of money', value: pct1(sh), color: s.color },
        ...(big ? [{ label: `Biggest: ${big.name}`, value: upFromLow(big) }] : []),
      ],
    };
  };

  const avgPos = (list: Trade[]) => {
    const tot = sumW(list);
    return tot ? list.reduce((a, t) => a + (t.checks.position ?? 0) * w(t), 0) / tot : null;
  };

  const banner = buyBottom == null ? 'Not enough trades in this view' : buyBottom < 33 ? `Only ${inTen(buyBottom).replace('Under', 'under')} buys came near the bottom` : `${inTen(buyBottom)} buys came near the bottom`;

  // table rows (same numbers as the bars)
  const rangeRows = (['Buy', 'Sell'] as const).map((side) => {
    const list = side === 'Buy' ? buys : sells;
    const recent = partial.filter((t) => t.side === side).length;
    return { side, list, recent, ...Object.fromEntries(BANDS.map((b) => [b, { n: list.filter((t) => t.checks.position_band === b).length, pct: share(list, b) }])) } as {
      side: 'Buy' | 'Sell';
      list: Trade[];
      recent: number;
    } & Record<Band, { n: number; pct: number | null }>;
  });
  const bandCol = (b: Band) => ({
    key: b,
    header: BAND_NAME[b],
    info: b === 'Near bottom' ? 'Within the lowest third of prices in the 3 months before and after' : b === 'Near top' ? 'Within the highest third of prices in the 3 months before and after' : 'In the middle third of that price range',
    align: 'right' as const,
    bar: { value: (r: (typeof rangeRows)[number]) => r[b].pct, max: 100, color: (r: (typeof rangeRows)[number]) => (r.side === 'Buy' ? COLOR_BUY : COLOR_SELL)[b] },
    cell: (r: (typeof rangeRows)[number]) => <Num main={pct1(r[b].pct)} sub={`${r[b].n} trades`} color={(r.side === 'Buy' ? COLOR_BUY : COLOR_SELL)[b] === C.mixed ? '#B45309' : (r.side === 'Buy' ? COLOR_BUY : COLOR_SELL)[b] === C.smart ? '#15803D' : '#B91C1C'} />,
  });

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
          <CardHeader icon={Gauge} title="Where in the price range we traded" subtitle="Looking 3 months before and after each trade" accent={C.buy} right={<CardViewToggle value={rangeView} onChange={setRangeView} />} />
          <ChartOrTable
            view={rangeView}
            minHeight={300}
            chart={
              <div className="flex flex-1 flex-col justify-between gap-6">
                <HundredBar title="Buys" titleColor={C.buy} segments={segs(buys, 'Buy')} tip={tip('Buy')} height={32} />
                <HundredBar title="Sells" titleColor={C.sell} segments={segs(sells, 'Sell')} tip={tip('Sell')} height={32} />
                <RangeScale buy={avgPos(buys)} sell={avgPos(sells)} />
              </div>
            }
            table={
              <DataTable
                ariaLabel="Where in the price range we traded"
                rows={rangeRows}
                rowKey={(r) => r.side}
                columns={[
                  { key: 'side', header: 'Side', cell: (r) => <span className="font-bold" style={{ color: r.side === 'Buy' ? C.buy : C.sell }}>{r.side === 'Buy' ? 'Buys' : 'Sells'}</span> },
                  bandCol('Near bottom'),
                  bandCol('Middle'),
                  bandCol('Near top'),
                  { key: 'recent', header: 'Too recent', info: 'Trades with fewer than 3 months of prices after them', align: 'right', cell: (r) => <span className="tnum text-grey">{r.recent}</span> },
                ]}
              />
            }
          />
        </Card>
        <Card>
          <CardHeader icon={CalendarRange} title="Year by year" subtitle="Buys near the bottom vs sells near the top" accent={C.violet} right={<CardViewToggle value={yearView} onChange={setYearView} />} />
          <ChartOrTable
            view={yearView}
            minHeight={300}
            chart={<ByYear buys={buys} sells={sells} w={w} amountOf={amountOf} ccy={filters.ccy} isCount={isCount} />}
            table={<YearTable buys={buys} sells={sells} w={w} isCount={isCount} ccy={filters.ccy} />}
          />
        </Card>
      </div>
    </div>
  );
}

/** Average position on a lowest → highest scale, for buys (▼) and sells (▲). */
function RangeScale({ buy, sell }: { buy: number | null; sell: number | null }) {
  return (
    <div>
      <div className="mb-1 text-label font-semibold uppercase tracking-wide text-grey">On average · % up from the lowest price</div>
      <div className="relative pt-5 pb-5">
        <div className="flex h-3 overflow-hidden rounded-full">
          <span className="w-1/3" style={{ background: `${C.smart}55` }} />
          <span className="w-1/3" style={{ background: `${C.mixed}55` }} />
          <span className="w-1/3" style={{ background: `${C.risky}55` }} />
        </div>
        {buy != null && (
          <span className="tnum absolute top-0 -translate-x-1/2 whitespace-nowrap text-label font-bold" style={{ left: `${buy}%`, color: C.buy }}>
            ▼ Buys {Math.round(buy)}%
          </span>
        )}
        {sell != null && (
          <span className="tnum absolute bottom-0 -translate-x-1/2 whitespace-nowrap text-label font-bold" style={{ left: `${sell}%`, color: C.sell }}>
            ▲ Sells {Math.round(sell)}%
          </span>
        )}
      </div>
      <div className="flex justify-between text-label text-grey">
        <span>Lowest price</span>
        <span>Middle</span>
        <span>Highest price</span>
      </div>
    </div>
  );
}

function yearStats(buys: Trade[], sells: Trade[], w: (t: Trade) => number) {
  const years = [...new Set([...buys, ...sells].map((t) => t.year))].sort();
  const pct = (list: Trade[], band: Band) => {
    const tot = list.reduce((a, t) => a + w(t), 0);
    return tot ? (list.filter((t) => t.checks.position_band === band).reduce((a, t) => a + w(t), 0) / tot) * 100 : null;
  };
  return years.map((y) => {
    const b = buys.filter((t) => t.year === y);
    const s = sells.filter((t) => t.year === y);
    return { year: y, buys: b, sells: s, buyPct: pct(b, 'Near bottom'), sellPct: pct(s, 'Near top') };
  });
}

function YearTable({ buys, sells, w, isCount, ccy }: { buys: Trade[]; sells: Trade[]; w: (t: Trade) => number; isCount: boolean; ccy: 'inr' | 'usd' }) {
  const rows = yearStats(buys, sells, w);
  const amt = (l: Trade[]) => (isCount ? num(l.length) : money(l.reduce((a, t) => a + w(t), 0), ccy));
  return (
    <DataTable
      ariaLabel="Year by year"
      rows={rows}
      rowKey={(r) => String(r.year)}
      initialSort={{ key: 'year', dir: 1 }}
      columns={[
        { key: 'year', header: 'Year', sort: (r) => r.year, cell: (r) => <span className="tnum font-semibold text-ink">{r.year}</span> },
        { key: 'buys', header: 'Buys', align: 'right', sort: (r) => r.buys.length, cell: (r) => <span className="tnum">{amt(r.buys)}</span> },
        { key: 'bpct', header: '% near the bottom', info: 'Share of that year’s buys made in the lowest third of their price range', align: 'right', sort: (r) => r.buyPct, bar: { value: (r) => r.buyPct, max: 100, color: C.buy }, cell: (r) => <Num main={pct1(r.buyPct)} /> },
        { key: 'sells', header: 'Sells', align: 'right', sort: (r) => r.sells.length, cell: (r) => <span className="tnum">{amt(r.sells)}</span> },
        { key: 'spct', header: '% near the top', info: 'Share of that year’s sells made in the highest third of their price range', align: 'right', sort: (r) => r.sellPct, bar: { value: (r) => r.sellPct, max: 100, color: C.sell }, cell: (r) => <Num main={pct1(r.sellPct)} /> },
      ]}
    />
  );
}

function ByYear({ buys, sells, w, amountOf, ccy, isCount }: { buys: Trade[]; sells: Trade[]; w: (t: Trade) => number; amountOf: (t: Trade) => number; ccy: 'inr' | 'usd'; isCount: boolean }) {
  const option = useMemo(() => {
    const ys = yearStats(buys, sells, w);
    return {
      grid: { left: 4, right: 8, top: 40, bottom: 4, containLabel: true },
      legend: { data: ['Buys near the bottom', 'Sells near the top'] },
      tooltip: htmlTooltip((p) => {
        const q = p as { dataIndex: number; seriesName: string };
        const isBuy = q.seriesName.startsWith('Buys');
        const r = ys[q.dataIndex];
        const list = isBuy ? r.buys : r.sells;
        const band: Band = isBuy ? 'Near bottom' : 'Near top';
        const hit = list.filter((t) => t.checks.position_band === band);
        const big = [...hit].sort((a, b) => amountOf(b) - amountOf(a))[0];
        return {
          title: `${r.year} · ${q.seriesName.toLowerCase().replace(/^./, (c) => c.toUpperCase())}`,
          color: isBuy ? C.buy : C.sell,
          lead: `${hit.length} of ${list.length} ${isBuy ? 'buys' : 'sells'} in ${r.year} were made ${isBuy ? 'near the lowest price' : 'near the highest price'} of the 6 months around them.`,
          rows: [
            { label: isCount ? 'Share' : 'Share of money', value: pct1(isBuy ? r.buyPct : r.sellPct), color: isBuy ? C.buy : C.sell },
            ...(isCount ? [] : [{ label: 'Amount', value: money(hit.reduce((a, t) => a + amountOf(t), 0), ccy) }]),
            ...(big ? [{ label: 'Biggest', value: big.name }] : []),
          ],
        };
      }, 'item'),
      xAxis: { type: 'category', data: ys.map((r) => String(r.year)) },
      yAxis: { type: 'value', min: 0, max: 100, interval: 25, axisLabel: { formatter: (v: number) => `${v}%` } },
      series: [
        { name: 'Buys near the bottom', type: 'bar', data: ys.map((r) => r.buyPct), itemStyle: { color: C.buy }, barMaxWidth: 28, label: { show: true, position: 'top', fontSize: 11, color: C.ink, formatter: (x: { value: number | null }) => pct0(x.value) }, ...focusSeries },
        { name: 'Sells near the top', type: 'bar', data: ys.map((r) => r.sellPct), itemStyle: { color: C.sell }, barMaxWidth: 28, label: { show: true, position: 'top', fontSize: 11, color: C.ink, formatter: (x: { value: number | null }) => pct0(x.value) }, ...focusSeries },
      ],
    };
  }, [buys, sells, w, amountOf, ccy, isCount]);
  return <EChart option={option} height={300} ariaLabel="Share of buys near the bottom and sells near the top by year" />;
}
