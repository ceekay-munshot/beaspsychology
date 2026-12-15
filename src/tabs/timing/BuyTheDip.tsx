import { useCallback, useMemo } from 'react';
import { Gauge } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C } from '../../lib/palette';
import { pct1 } from '../../lib/format';
import { Card, CardHeader } from '../../components/ui/Card';
import { HundredBar, type Segment } from '../../components/ui/HundredBar';
import { DataTable, Num, meaningCol, type MeaningValue } from '../../components/ui/DataTable';
import { BAND } from '../../lib/dataKeys';
import { BAND_NAME, type BandKey } from '../../lib/words';
import { ChartOrTable, useCardView } from '../../components/ui/ViewSwitch';
import type { TipContent } from '../../components/charts/ChartBase';

type Band = BandKey;
const BANDS: Band[] = [BAND.low, BAND.mid, BAND.high];
const BAND_SAY: Record<Band, string> = {
  [BAND.low]: 'close to the lowest price of the 6 months around them',
  [BAND.mid]: 'in between the lowest and highest price of the 6 months around them',
  [BAND.high]: 'close to the highest price of the 6 months around them',
};
const COLOR_BUY: Record<Band, string> = { [BAND.low]: C.smart, [BAND.mid]: C.mixed, [BAND.high]: C.risky };
const COLOR_SELL: Record<Band, string> = { [BAND.high]: C.smart, [BAND.mid]: C.mixed, [BAND.low]: C.risky };
const upFromLow = (t: Trade) => (t.checks.position == null ? '—' : Math.round(t.checks.position) <= 2 ? 'at the lowest' : `${Math.round(t.checks.position)}% up from the lowest`);

/** "Where was the price when we traded?": one card on the Our habits page. */
export function PriceRangeCard({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const isCount = filters.measure === 'count';
  const w = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);
  const [rangeView] = useCardView();

  const judged = useMemo(() => trades.filter((t) => t.checks.position_band && !t.checks.position_partial), [trades]);
  const partial = useMemo(() => trades.filter((t) => t.checks.position_partial), [trades]);
  const buys = judged.filter((t) => t.side === 'Buy');
  const sells = judged.filter((t) => t.side === 'Sell');

  const sumW = (list: Trade[]) => list.reduce((a, t) => a + w(t), 0);
  const share = (list: Trade[], band: Band) => {
    const tot = sumW(list);
    return tot ? (sumW(list.filter((t) => t.checks.position_band === band)) / tot) * 100 : null;
  };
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
    info: b === BAND.low ? 'In the lowest third of prices from 3 months before to 3 months after' : b === BAND.high ? 'In the highest third of prices from 3 months before to 3 months after' : 'In the middle third of that price range',
    align: 'right' as const,
    bar: { value: (r: (typeof rangeRows)[number]) => r[b].pct, max: 100, color: (r: (typeof rangeRows)[number]) => (r.side === 'Buy' ? COLOR_BUY : COLOR_SELL)[b] },
    cell: (r: (typeof rangeRows)[number]) => <Num main={pct1(r[b].pct)} sub={`${r[b].n} trades`} color={(r.side === 'Buy' ? COLOR_BUY : COLOR_SELL)[b] === C.mixed ? '#B45309' : (r.side === 'Buy' ? COLOR_BUY : COLOR_SELL)[b] === C.smart ? '#15803D' : '#B91C1C'} />,
  });

  return (
    <Card className="mb-4" id="proof-price-range">
      <CardHeader icon={Gauge} title="Where was the price when we traded?" subtitle="Compared with 3 months before and after each trade" accent={C.buy} />
      <ChartOrTable
        view={rangeView}
        minHeight={rangeView === 'chart' ? 200 : 0}
        chart={
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <HundredBar title="Buys" titleColor={C.buy} segments={segs(buys, 'Buy')} tip={tip('Buy')} height={32} />
              <HundredBar title="Sells" titleColor={C.sell} segments={segs(sells, 'Sell')} tip={tip('Sell')} height={32} />
            </div>
            <RangeScale buy={avgPos(buys)} sell={avgPos(sells)} />
          </div>
        }
        table={
          <DataTable
            ariaLabel="Where in the price range we traded"
            rows={rangeRows}
            rowKey={(r) => r.side}
            columns={[
              { key: 'side', header: 'Buys or sells', cell: (r) => <span className="font-bold" style={{ color: r.side === 'Buy' ? C.buy : C.sell }}>{r.side === 'Buy' ? 'Buys' : 'Sells'}</span> },
              bandCol(BAND.low),
              bandCol(BAND.mid),
              bandCol(BAND.high),
              { key: 'recent', header: 'Too recent', info: 'Trades with less than 3 months of prices after them', align: 'right', cell: (r) => <span className="tnum text-grey">{r.recent}</span> },
              meaningCol<(typeof rangeRows)[number]>((r) => rangeMeaning(r.side, r[BAND.low].pct, r[BAND.high].pct)),
            ]}
          />
        }
      />
    </Card>
  );
}

/** Buys: did we buy low more often than high? Sells: the mirror. */
function rangeMeaning(side: 'Buy' | 'Sell', low: number | null, high: number | null): MeaningValue | null {
  if (low == null || high == null) return null;
  const d = side === 'Buy' ? low - high : high - low;
  if (side === 'Buy') return d >= 5 ? { v: 'good', text: 'Bought low more than high' } : d <= -5 ? { v: 'bad', text: 'Bought high more than low' } : { v: 'same', text: 'As often low as high' };
  return d >= 5 ? { v: 'good', text: 'Sold high more than low' } : d <= -5 ? { v: 'bad', text: 'Sold low more than high' } : { v: 'same', text: 'As often high as low' };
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
