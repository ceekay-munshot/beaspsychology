import { useCallback, useMemo, useState } from 'react';
import { FastForward, ShoppingBag, HandCoins, Hourglass, Trophy } from 'lucide-react';
import type { AppData, HorizonKey, Trade } from '../../lib/types';
import { useAppState, useFilteredTrades } from '../../lib/state';
import { C, X } from '../../lib/palette';
import { dateLabel, money, moneyAxis, num, pct1 } from '../../lib/format';
import { inTen, signed, weightedMedian } from '../../lib/metrics';
import { Card, CardHeader, Badge } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { Segmented } from '../../components/ui/Controls';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip, focusSeries } from '../../lib/echartsTheme';
import type { TipRow } from '../../components/charts/ChartBase';

const H_LABEL: Record<HorizonKey, string> = { '3m': '3 months', '6m': '6 months', '12m': '12 months' };
const BUCKETS = [
  { key: 'b20', label: 'More than 20% behind', short: '>20% behind', color: C.risky, test: (v: number) => v < -20 },
  { key: 'b5', label: '5–20% behind', short: '5–20% behind', color: X.redSoft, test: (v: number) => v >= -20 && v < -5 },
  { key: 'eq', label: 'About the same (±5%)', short: 'About the same', color: C.mixed, test: (v: number) => v >= -5 && v <= 5 },
  { key: 'a5', label: '5–20% ahead', short: '5–20% ahead', color: X.greenSoft, test: (v: number) => v > 5 && v <= 20 },
  { key: 'a20', label: 'More than 20% ahead', short: '>20% ahead', color: C.smart, test: (v: number) => v > 20 },
];

export default function WhatNext({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const { navigate } = useAppState();
  const [h, setH] = useState<HorizonKey>('6m');
  const [table, setTable] = useState<'buys' | 'sells'>('buys');
  const m = filters.market;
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
  const banner = beatShare == null ? 'Not enough time has passed for these trades' : `${H_LABEL[h]} on, ${inTen(beatShare).replace('Under', 'under')} buys beat the market`;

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
        return {
          title: `Beat the market by: ${b.label}`,
          color: b.color === X.redSoft ? C.risky : b.color === X.greenSoft ? C.smart : b.color,
          rows: [
            { label: 'Buys', value: `${list.length} of ${buys.length}`, color: C.buy },
            { label: isCount ? 'Share' : 'Share (by amount)', value: pct1(tot ? (v / tot) * 100 : null) },
            ...(isCount ? [] : [{ label: 'Amount', value: money(v, filters.ccy) }]),
            ...(list.length ? [{ label: 'Examples', heading: true } as TipRow] : []),
            ...[...list]
              .sort((a, c) => amountOf(c) - amountOf(a))
              .slice(0, 5)
              .map((t) => ({ label: `${t.name} · ${dateLabel(t.trade_date)}`, value: signed(beat(t), 0), color: b.color })),
          ],
          note: `Stock move minus ${data.meta.markets[m].name} move, ${H_LABEL[h]} after buying`,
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
        return {
          title: `${years[q.dataIndex]} · ${q.seriesName}`,
          color: good ? C.smart : C.risky,
          rows: [
            { label: 'Sells', value: `${list.length} of ${all.length}`, color: C.sell },
            { label: isCount ? 'Share' : 'Share (by amount)', value: pct1(sum(all) ? (sum(list) / sum(all)) * 100 : null) },
            ...(list.length ? [{ label: 'Examples', heading: true } as TipRow] : []),
            ...[...list]
              .sort((a, c) => amountOf(c) - amountOf(a))
              .slice(0, 5)
              .map((t) => ({ label: `${t.name} · ${dateLabel(t.trade_date)}`, value: signed(t.checks.after[h]!.stock, 0), color: good ? C.smart : C.risky })),
          ],
          note: `Stock move in the ${H_LABEL[h]} after we sold`,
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
          { title: 'Best buys', color: C.smart, rows: top(buys, (t) => beat(t) as number, 1), all: buys, val: (t: Trade) => beat(t) as number, head: 'Beat market' },
          { title: 'Worst buys', color: C.risky, rows: top(buys, (t) => beat(t) as number, -1), all: buys, val: (t: Trade) => beat(t) as number, head: 'Beat market' },
        ]
      : [
          { title: 'Great sells (fell most after)', color: C.smart, rows: top(sells, (t) => t.checks.after[h]!.stock, -1), all: sells, val: (t: Trade) => t.checks.after[h]!.stock, head: 'Move after' },
          { title: 'Sold too early (rose most after)', color: C.risky, rows: top(sells, (t) => t.checks.after[h]!.stock, 1), all: sells, val: (t: Trade) => t.checks.after[h]!.stock, head: 'Move after' },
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

      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            icon={ShoppingBag}
            title="After we bought"
            subtitle={`Beat ${data.meta.markets[m].name} by, ${H_LABEL[h]} later`}
            accent={C.buy}
            right={<Chip icon={FastForward} value={signed(medBeat, 1)} label="median" color={medBeat != null && medBeat >= 0 ? C.smart : C.risky} />}
          />
          <EChart option={histOption} height={280} ariaLabel="Buys grouped by how much they beat the market" />
        </Card>
        <Card>
          <CardHeader
            icon={HandCoins}
            title="After we sold"
            subtitle={`Did it fall in the next ${H_LABEL[h]}?`}
            accent={C.sell}
            right={<Chip icon={FastForward} value={signed(medAfterSell, 1)} label="median move" color={medAfterSell != null && medAfterSell <= 0 ? C.smart : C.risky} />}
          />
          <EChart option={sellOption} height={280} ariaLabel="Sells by year: fell after vs kept rising" />
        </Card>
      </div>

      <Card>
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
                    <tr key={t.id} onClick={() => navigate('book', null, { q: t.name, open: t.id })} title="Open in the Trade Book" className="cursor-pointer border-t border-black/[0.05] transition-colors hover:bg-canvas">
                      <td className="py-1.5 pr-2">
                        <div className="font-semibold text-ink">{t.name}</div>
                        {moreOf(tb.all, t) > 0 && <div className="text-label text-grey">+{moreOf(tb.all, t)} more trade{moreOf(tb.all, t) === 1 ? '' : 's'}</div>}
                      </td>
                      <td className="tnum whitespace-nowrap py-1.5 pr-2 text-grey">{dateLabel(t.trade_date)}</td>
                      <td className="py-1.5 text-right">
                        <Badge color={tb.color}>{signed(tb.val(t), 0)}</Badge>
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
