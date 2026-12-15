import { useCallback, useMemo, useState } from 'react';
import { FastForward, ShoppingBag, HandCoins, Hourglass, Trophy } from 'lucide-react';
import type { AppData, HorizonKey, Trade } from '../../lib/types';
import { useAppState, useFilteredTrades } from '../../lib/state';
import { C, X } from '../../lib/palette';
import { dateLabel, money, moneyAxis, num, pct1 } from '../../lib/format';
import { inTen, weightedMedian } from '../../lib/metrics';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { Segmented } from '../../components/ui/Controls';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip, focusSeries } from '../../lib/echartsTheme';
import { DataTable, Num, Chip as TChip, Meaning, meaningCol, type MeaningValue, type Tone } from '../../components/ui/DataTable';
import { vsMarketShort } from '../../lib/words';
import { CardViewToggle, ChartOrTable, useCardView } from '../../components/ui/ViewSwitch';

const H_LABEL: Record<HorizonKey, string> = { '3m': '3 months', '6m': '6 months', '12m': '12 months' };
const BUCKETS: { key: string; label: string; short: string; color: string; tone: Tone; say: string; mean: MeaningValue; test: (v: number) => boolean }[] = [
  { key: 'b20', label: 'Much worse (20%+)', short: 'Much worse (20%+)', color: C.risky, tone: 'bad', say: 'did more than 20% worse than {m}', mean: { v: 'bad', text: 'Did much worse than the market' }, test: (v: number) => v < -20 },
  { key: 'b5', label: 'Worse (5–20%)', short: 'Worse (5–20%)', color: X.redSoft, tone: 'bad', say: 'did 5–20% worse than {m}', mean: { v: 'bad', text: 'Did slightly worse than market' }, test: (v: number) => v >= -20 && v < -5 },
  { key: 'eq', label: 'About the same', short: 'About the same', color: C.mixed, tone: 'mixed', say: 'moved within 5% of {m}', mean: { v: 'same', text: 'Same as the market' }, test: (v: number) => v >= -5 && v <= 5 },
  { key: 'a5', label: 'Better (5–20%)', short: 'Better (5–20%)', color: X.greenSoft, tone: 'good', say: 'did 5–20% better than {m}', mean: { v: 'good', text: 'Did slightly better than market' }, test: (v: number) => v > 5 && v <= 20 },
  { key: 'a20', label: 'Much better (20%+)', short: 'Much better (20%+)', color: C.smart, tone: 'good', say: 'did more than 20% better than {m}', mean: { v: 'good', text: 'Did much better than the market' }, test: (v: number) => v > 20 },
];

export default function WhatNext({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const { navigate } = useAppState();
  const [h, setH] = useState<HorizonKey>('6m');
  const [table, setTable] = useState<'buys' | 'sells'>('buys');
  const [buyView, setBuyView] = useCardView();
  const [sellView, setSellView] = useCardView();
  const m = filters.market;
  const mName = data.meta.markets[m].name;
  const isCount = filters.measure === 'count';
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const w = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);

  const beat = (t: Trade) => t.checks.after[h]?.markets[m]?.beat_market ?? null;
  const judged = useMemo(() => trades.filter((t) => t.checks.after[h] && (t.side === 'Sell' || t.checks.after[h]!.markets[m]?.beat_market != null)), [trades, h, m]);
  const tooRecent = useMemo(() => trades.filter((t) => !t.checks.prelisting && t.checks.close != null && !t.checks.after[h]).length, [trades, h]);
  const buys = judged.filter((t) => t.side === 'Buy');
  const sells = judged.filter((t) => t.side === 'Sell');

  const medBeat = weightedMedian(buys.map((t) => ({ v: beat(t) as number, w: w(t) })));
  const medAfterSell = weightedMedian(sells.map((t) => ({ v: t.checks.after[h]!.stock, w: w(t) })));
  const beatShare = (() => {
    const tot = buys.reduce((a, t) => a + w(t), 0);
    return tot ? (buys.filter((t) => (beat(t) ?? 0) > 0).reduce((a, t) => a + w(t), 0) / tot) * 100 : null;
  })();
  const banner = beatShare == null ? 'Not enough time has passed for these trades' : `${H_LABEL[h]} on, ${inTen(beatShare).replace('Under', 'under')} buys did better than the market`;

  const histOption = useMemo(() => {
    const groups = BUCKETS.map((b) => buys.filter((t) => b.test(beat(t) as number)));
    const tot = buys.reduce((a, t) => a + w(t), 0);
    return {
      grid: { left: 4, right: 8, top: 40, bottom: 4, containLabel: true },
      legend: { data: BUCKETS.map((b) => ({ name: b.short, itemStyle: { color: b.color } })), selectedMode: false },
      tooltip: htmlTooltip((p) => {
        const q = p as { dataIndex: number };
        const b = BUCKETS[q.dataIndex];
        const list = groups[q.dataIndex];
        const v = list.reduce((a, t) => a + w(t), 0);
        const big = [...list].sort((a, c) => amountOf(c) - amountOf(a))[0];
        return {
          title: b.label,
          color: b.color === X.redSoft ? C.risky : b.color === X.greenSoft ? C.smart : b.color,
          lead: `${list.length} of ${buys.length} buys ${b.say.replace('{m}', mName)} in the ${H_LABEL[h]} after.`,
          rows: [
            { label: isCount ? 'Share' : 'Share of money', value: pct1(tot ? (v / tot) * 100 : null), color: C.buy },
            ...(isCount ? [] : [{ label: 'Amount', value: money(v, filters.ccy) }]),
            ...(big ? [{ label: `Biggest: ${big.name}`, value: `${vsMarketShort(beat(big))} than market` }] : []),
          ],
        };
      }, 'item'),
      xAxis: { type: 'category', data: BUCKETS.map((b) => b.short), axisLabel: { interval: 0, fontSize: 11, width: narrow ? 52 : 72, overflow: 'break', lineHeight: 13 } },
      yAxis: { type: 'value', splitNumber: 4, axisLabel: { formatter: (v: number) => (isCount ? String(v) : moneyAxis(v, filters.ccy)) } },
      series: [
        {
          name: 'Buys',
          type: 'bar',
          stack: 'h',
          barMaxWidth: 56,
          data: groups.map((l, i) => ({ value: l.reduce((a, t) => a + w(t), 0), itemStyle: { color: BUCKETS[i].color, borderRadius: [6, 6, 0, 0] } })),
          label: { show: true, position: 'top', fontSize: 11, color: C.ink, fontWeight: 600, formatter: (x: { value: number }) => (isCount ? String(x.value) : money(x.value, filters.ccy)) },
        },
        // legend-only entries so every bucket colour is named
        ...BUCKETS.map((b) => ({ name: b.short, type: 'bar', stack: 'h', data: [], itemStyle: { color: b.color } })),
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buys, h, m, w, isCount, filters.ccy, narrow]);

  const t0 = (t: Trade) => t.checks.after[h]!.stock;
  const sellOption = useMemo(() => {
    const years = [...new Set(sells.map((t) => t.year))].sort();
    const fell = years.map((y) => sells.filter((t) => t.year === y && t.checks.after[h]!.stock < 0));
    const rose = years.map((y) => sells.filter((t) => t.year === y && t.checks.after[h]!.stock >= 0));
    const sum = (l: Trade[]) => l.reduce((a, t) => a + w(t), 0);
    return {
      grid: { left: 4, right: 8, top: 40, bottom: 4, containLabel: true },
      legend: { data: ['It fell (good sell)', 'It kept rising (sold early)'] },
      tooltip: htmlTooltip((p) => {
        const q = p as { dataIndex: number; seriesName: string };
        const good = q.seriesName.startsWith('It fell');
        const list = (good ? fell : rose)[q.dataIndex];
        const all = [...fell[q.dataIndex], ...rose[q.dataIndex]];
        const big = [...list].sort((a, c) => amountOf(c) - amountOf(a))[0];
        return {
          title: `${years[q.dataIndex]} · ${good ? 'It fell after we sold' : 'It kept rising after we sold'}`,
          color: good ? C.smart : C.risky,
          lead: `${list.length} of ${all.length} stocks we sold in ${years[q.dataIndex]} ${good ? 'fell' : 'kept rising'} in the next ${H_LABEL[h]}.`,
          rows: [
            { label: isCount ? 'Share' : 'Share of money', value: pct1(sum(all) ? (sum(list) / sum(all)) * 100 : null), color: C.sell },
            ...(big ? [{ label: `Biggest: ${big.name}`, value: moveWord(t0(big)) }] : []),
          ],
        };
      }, 'item'),
      xAxis: { type: 'category', data: years.map(String) },
      yAxis: { type: 'value', splitNumber: 4, axisLabel: { formatter: (v: number) => (isCount ? String(v) : moneyAxis(v, filters.ccy)) } },
      series: [
        { name: 'It fell (good sell)', type: 'bar', stack: 's', data: fell.map(sum), itemStyle: { color: C.smart }, barMaxWidth: 44, ...focusSeries },
        { name: 'It kept rising (sold early)', type: 'bar', stack: 's', data: rose.map(sum), itemStyle: { color: C.risky, borderRadius: [6, 6, 0, 0] }, barMaxWidth: 44, ...focusSeries },
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sells, h, w, isCount, filters.ccy]);

  const bucketRows = useMemo(() => {
    const tot = buys.reduce((a, t) => a + w(t), 0);
    return BUCKETS.map((b) => {
      const list = buys.filter((t) => b.test(beat(t) as number));
      const v = list.reduce((a, t) => a + w(t), 0);
      const names: string[] = [];
      for (const t of [...list].sort((a, c) => amountOf(c) - amountOf(a))) {
        if (!names.includes(t.name)) names.push(t.name);
        if (names.length === 3) break;
      }
      return { b, n: list.length, v, pct: tot ? (v / tot) * 100 : null, names };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buys, h, m, w, amountOf]);
  const sellRows = useMemo(() => {
    const years = [...new Set(sells.map((t) => t.year))].sort();
    return years.map((y) => {
      const l = sells.filter((t) => t.year === y);
      const fell = l.filter((t) => t0(t) < 0);
      const sum = (x: Trade[]) => x.reduce((a, t) => a + w(t), 0);
      return { year: y, all: l, fell, rose: l.filter((t) => t0(t) >= 0), fellPct: sum(l) ? (sum(fell) / sum(l)) * 100 : null, typical: weightedMedian(l.map((t) => ({ v: t0(t), w: w(t) }))) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sells, h, w]);
  const amt = (v: number) => (isCount ? num(v) : money(v, filters.ccy));
  const sumW = (l: Trade[]) => l.reduce((a, t) => a + w(t), 0);

  // each stock appears once (its single best or worst trade); the rest are counted as "+N more trades"
  const top = (list: Trade[], key: (t: Trade) => number, dir: 1 | -1) => {
    const seen = new Set<string>();
    const out: Trade[] = [];
    for (const t of [...list].sort((a, b) => dir * (key(b) - key(a)))) {
      if (seen.has(t.company)) continue;
      seen.add(t.company);
      out.push(t);
      if (out.length === 5) break;
    }
    return out;
  };
  const moreOf = (list: Trade[], t: Trade) => list.filter((x) => x.company === t.company).length - 1;
  const tables =
    table === 'buys'
      ? [
          { title: 'Best buys', color: C.smart, rows: top(buys, (t) => beat(t) as number, 1), all: buys, val: (t: Trade) => beat(t) as number, head: 'What it means' },
          { title: 'Worst buys', color: C.risky, rows: top(buys, (t) => beat(t) as number, -1), all: buys, val: (t: Trade) => beat(t) as number, head: 'What it means' },
        ]
      : [
          { title: 'Great sells (fell most after)', color: C.smart, rows: top(sells, (t) => t.checks.after[h]!.stock, -1), all: sells, val: (t: Trade) => t.checks.after[h]!.stock, head: 'What it means' },
          { title: 'Sold too early (rose most after)', color: C.risky, rows: top(sells, (t) => t.checks.after[h]!.stock, 1), all: sells, val: (t: Trade) => t.checks.after[h]!.stock, head: 'What it means' },
        ];

  return (
    <div>
      <AnswerBanner tab="timing" text={banner} />
      <ChipStrip
        right={
          <Segmented<HorizonKey>
            ariaLabel="How long after"
            value={h}
            onChange={setH}
            options={[
              { value: '3m', label: '3 months' },
              { value: '6m', label: '6 months' },
              { value: '12m', label: '12 months' },
            ]}
          />
        }
      >
        <Chip icon={Hourglass} value={num(tooRecent)} label="trades too recent" color={C.na} />
      </ChipStrip>

      <div className={`mb-4 grid grid-cols-1 gap-4 ${buyView === 'chart' && sellView === 'chart' ? 'lg:grid-cols-2' : ''}`}>
        <Card id="proof-after-bought">
          <CardHeader
            icon={ShoppingBag}
            title="After we bought"
            subtitle={`Compared with ${mName}, ${H_LABEL[h]} later`}
            accent={C.buy}
            right={
              <div className="flex flex-wrap items-center gap-2">
                <Chip icon={FastForward} value={vsMarketShort(medBeat, 1)} label="than the market, typically" color={medBeat != null && medBeat >= 0 ? C.smart : C.risky} />
                <CardViewToggle value={buyView} onChange={setBuyView} compact />
              </div>
            }
          />
          <ChartOrTable
            view={buyView}
            minHeight={280}
            chart={<EChart option={histOption} height={280} ariaLabel="Buys grouped by how they did against the market" />}
            table={
              <DataTable
                ariaLabel="After we bought"
                rows={bucketRows}
                rowKey={(r) => r.b.key}
                columns={[
                  { key: 'res', header: 'How did it do vs the market?', info: `The stock’s move minus the ${mName} move, ${H_LABEL[h]} after buying`, cell: (r) => <TChip tone={r.b.tone}>{r.b.label}</TChip>, total: <span className="font-bold">All buys</span> },
                  { key: 'n', header: 'Buys', align: 'right', sort: (r) => r.v, cell: (r) => <span className="tnum">{amt(isCount ? r.n : r.v)}</span>, total: <span className="tnum font-bold">{amt(sumW(buys))}</span> },
                  { key: 'pct', header: '%', info: isCount ? 'Share of all buys' : 'Share of money spent on buys', align: 'right', sort: (r) => r.pct, bar: { value: (r) => r.pct, max: 100, color: (r) => r.b.color }, cell: (r) => <Num main={pct1(r.pct)} />, total: <span className="tnum font-bold">100%</span> },
                  { key: 'ex', header: 'Example stocks', info: 'Up to 3 of the biggest buys in this group', cell: (r) => <span className="block min-w-[220px] text-label text-grey">{r.names.join(', ') || '—'}</span> },
                  meaningCol<(typeof bucketRows)[number]>((r) => r.b.mean),
                ]}
              />
            }
          />
        </Card>
        <Card id="proof-after-sold">
          <CardHeader
            icon={HandCoins}
            title="After we sold"
            subtitle={`Did it fall in the next ${H_LABEL[h]}?`}
            accent={C.sell}
            right={
              <div className="flex flex-wrap items-center gap-2">
                <Chip icon={FastForward} value={medAfterSell == null ? '—' : `${medAfterSell <= 0 ? 'Fell' : 'Rose'} ${Math.abs(medAfterSell).toFixed(1)}%`} label="typically, after we sold" color={medAfterSell != null && medAfterSell <= 0 ? C.smart : C.risky} />
                <CardViewToggle value={sellView} onChange={setSellView} compact />
              </div>
            }
          />
          <ChartOrTable
            view={sellView}
            minHeight={280}
            chart={<EChart option={sellOption} height={280} ariaLabel="Sells by year: fell after vs kept rising" />}
            table={
              <DataTable
                ariaLabel="After we sold"
                rows={sellRows}
                rowKey={(r) => String(r.year)}
                initialSort={{ key: 'year', dir: 1 }}
                columns={[
                  { key: 'year', header: 'Year', sort: (r) => r.year, cell: (r) => <span className="tnum font-semibold text-ink">{r.year}</span>, total: <span className="font-bold">All</span> },
                  { key: 'n', header: 'Sells', align: 'right', sort: (r) => sumW(r.all), cell: (r) => <span className="tnum">{amt(sumW(r.all))}</span>, total: <span className="tnum font-bold">{amt(sumW(sells))}</span> },
                  { key: 'fell', header: 'It fell', info: `The stock was lower ${H_LABEL[h]} after we sold (a good sell)`, align: 'right', sort: (r) => r.fellPct, bar: { value: (r) => r.fellPct, max: 100, color: C.smart }, cell: (r) => <Num main={amt(sumW(r.fell))} sub={pct1(r.fellPct)} color="#15803D" />, total: <span className="tnum font-bold">{amt(sumW(sells.filter((t) => t0(t) < 0)))}</span> },
                  { key: 'rose', header: 'It kept rising', info: `The stock was higher ${H_LABEL[h]} after we sold (sold early)`, align: 'right', sort: (r) => sumW(r.rose), cell: (r) => <Num main={amt(sumW(r.rose))} color="#B91C1C" />, total: <span className="tnum font-bold">{amt(sumW(sells.filter((t) => t0(t) >= 0)))}</span> },
                  { key: 'typ', header: 'Typical move after we sold', info: `The middle stock move ${H_LABEL[h]} after selling. A fall is good for a sell`, align: 'right', sort: (r) => r.typical, cell: (r) => <TChip tone={r.typical == null ? 'na' : r.typical <= 0 ? 'good' : 'bad'}>{moveWord(r.typical)}</TChip>, total: <TChip tone={medAfterSell == null ? 'na' : medAfterSell <= 0 ? 'good' : 'bad'}>{moveWord(medAfterSell)}</TChip> },
                  meaningCol<(typeof sellRows)[number]>((r) => (r.fellPct == null ? null : r.fellPct >= 50 ? { v: 'good', text: 'Most stocks fell after we sold' } : { v: 'bad', text: 'Most kept rising after we sold' })),
                ]}
              />
            }
          />
        </Card>
      </div>

      <Card id="proof-best-worst">
        <CardHeader
          icon={Trophy}
          title="Best and worst calls"
          subtitle={`${H_LABEL[h]} after the trade`}
          accent={C.mixed}
          right={
            <Segmented
              ariaLabel="Buys or sells"
              value={table}
              onChange={(v) => setTable(v as 'buys' | 'sells')}
              options={[
                { value: 'buys', label: 'Buys' },
                { value: 'sells', label: 'Sells' },
              ]}
            />
          }
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {tables.map((tb) => (
            <div key={tb.title}>
              <div className="mb-2 flex items-center gap-2 text-ctl font-bold" style={{ color: tb.color }}>
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: tb.color }} />
                {tb.title}
              </div>
              <table className="w-full text-body">
                <thead>
                  <tr className="text-label uppercase tracking-wide text-grey">
                    <th className="pb-1 text-left font-semibold">Stock</th>
                    <th className="pb-1 text-left font-semibold">Date</th>
                    <th className="pb-1 text-right font-semibold">{tb.head}</th>
                  </tr>
                </thead>
                <tbody>
                  {tb.rows.map((t) => (
                    <tr key={t.id} onClick={() => navigate('stocks', null, { q: t.name, open: t.id })} title="Open in the All trades list" className="cursor-pointer border-t border-black/[0.05] transition-colors hover:bg-canvas">
                      <td className="py-1.5 pr-2">
                        <div className="font-semibold text-ink">{t.name}</div>
                        {moreOf(tb.all, t) > 0 && <div className="text-label text-grey">+{moreOf(tb.all, t)} more trade{moreOf(tb.all, t) === 1 ? '' : 's'}</div>}
                      </td>
                      <td className="tnum whitespace-nowrap py-1.5 pr-2 text-grey">{dateLabel(t.trade_date)}</td>
                      <td className="py-1.5 text-right">
                        <Meaning {...callMeaning(table, tb.val(t))} />
                      </td>
                    </tr>
                  ))}
                  {!tb.rows.length && (
                    <tr>
                      <td colSpan={3} className="py-4 text-center text-grey">
                        No trades old enough yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/** "Fell 5.3%" / "Rose 2.1%" */
function moveWord(v: number | null): string {
  return v == null ? '—' : `${v <= 0 ? 'Fell' : 'Rose'} ${Math.abs(v).toFixed(1)}%`;
}

/** Best and worst calls: the result itself, said plainly. */
function callMeaning(table: 'buys' | 'sells', v: number): MeaningValue {
  if (table === 'buys') return { v: v > 5 ? 'good' : v < -5 ? 'bad' : 'same', text: `${vsMarketShort(v)} than market` };
  return { v: v < 0 ? 'good' : 'bad', text: `${v < 0 ? 'Fell' : 'Rose'} ${Math.abs(v).toFixed(0)}% after we sold` };
}
