import { useCallback, useMemo, useState } from 'react';
import { Scale, ShoppingBag, HandCoins, Sparkles, TrafficCone } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useAppState, useFilteredTrades } from '../../lib/state';
import { C, VERDICT_COLOR } from '../../lib/palette';
import { money, num, pct0, pct1 } from '../../lib/format';
import { CHECK_ROWS } from '../../lib/checklist';
import { inTen } from '../../lib/metrics';
import { checkChartRows, checkModel, checkTableRows, lightsModel, lightsTableRows } from '../../lib/cardData';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { Segmented } from '../../components/ui/Controls';
import { Butterfly, type ButterflyRow } from '../../components/charts/Butterfly';
import { HundredBar, type Segment } from '../../components/ui/HundredBar';
import { Drawer } from '../../components/ui/Drawer';
import { TradeList } from '../../components/TradeList';
import { DataTable, Num, Chip as TChip, type Tone } from '../../components/ui/DataTable';
import { CardViewToggle, ChartOrTable, useCardView } from '../../components/ui/ViewSwitch';
import type { TipContent } from '../../components/charts/ChartBase';

type Mode = 'pct' | 'abs';
const SHORT: Record<string, string> = { 'Bought before listing (IPO)': 'Bought before listing' };
const KIND_WORDS: Record<string, string> = { well: 'were well-timed', mixed: 'were mixed', poor: 'were poorly timed', na: "couldn't be judged (not enough data)", ipo: 'was bought before the stock listed' };
const KIND_TONE: Record<string, Tone> = { well: 'good', mixed: 'mixed', poor: 'bad', na: 'na', ipo: 'na' };

/** Is a higher share good for this side? (buys like falling prices and fear; sells like the opposite) */
function goodWhenHigher(key: string, side: 'Buy' | 'Sell'): boolean {
  const buyLikes = key === 'vix_above_15';
  return side === 'Buy' ? buyLikes : !buyLikes;
}

export default function BuysVsSells({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const { navigate } = useAppState();
  const [mode, setMode] = useState<Mode>('pct');
  const [checkView, setCheckView] = useCardView();
  const [lightView, setLightView] = useCardView();
  const [drawer, setDrawer] = useState<{ side: 'Buy' | 'Sell'; label: string } | null>(null);
  const m = filters.market;
  const isCount = filters.measure === 'count';
  const weight = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);
  const buys = useMemo(() => trades.filter((t) => t.side === 'Buy'), [trades]);
  const sells = useMemo(() => trades.filter((t) => t.side === 'Sell'), [trades]);
  const fmtAmt = useCallback((v: number) => (isCount ? num(v) : money(v, filters.ccy)), [isCount, filters.ccy]);

  // one model feeds both the chart and the table
  const model = useMemo(() => checkModel(trades, data.baseRates, m, weight), [trades, data.baseRates, m, weight]);
  const rows: ButterflyRow[] = checkChartRows(model, mode);
  const tableRows = useMemo(() => checkTableRows(model), [model]);
  const max = mode === 'pct' ? 100 : niceMax(Math.max(1, ...rows.flatMap((r) => [r.buy ?? 0, r.sell ?? 0, r.buyNormal ?? 0, r.sellNormal ?? 0])));
  const fmt = useCallback((v: number) => (mode === 'pct' ? pct0(v) : fmtAmt(v)), [mode, fmtAmt]);

  const tip = useCallback(
    (r: ButterflyRow, side: 'Buy' | 'Sell'): TipContent => {
      const s = model.find((x) => x.key === r.key)!;
      const sh = side === 'Buy' ? s.buy : s.sell;
      const word = side === 'Buy' ? 'buys' : 'sells';
      const lead = isCount
        ? `${sh.yesCount} of ${sh.totalCount} ${word} were made when ${s.say}. On a normal day that's true ${pct0(s.normal)} of the time.`
        : `${pct0(sh.pct)} of the money we ${side === 'Buy' ? 'bought' : 'sold'} went through when ${s.say}. On a normal day that's true ${pct0(s.normal)} of the time.`;
      const cant = sh.tooNew + sh.noData;
      return {
        title: r.label,
        color: side === 'Buy' ? C.buy : C.sell,
        lead,
        rows: [
          { label: side === 'Buy' ? 'Buys' : 'Sells', value: pct1(sh.pct), color: side === 'Buy' ? C.buy : C.sell },
          { label: 'Normal day', value: pct1(s.normal), color: C.ink },
          ...(cant ? [{ label: `${cant} trade${cant === 1 ? '' : 's'} couldn't be checked`, muted: true }] : []),
        ],
      };
    },
    [model, isCount]
  );

  // the most striking gap vs a normal day → banner
  const banner = useMemo(() => {
    let best: { text: string; gap: number } | null = null;
    for (const s of model) {
      const short = CHECK_ROWS.find((c) => c.key === s.key)!.short;
      for (const side of ['Buy', 'Sell'] as const) {
        const sh = side === 'Buy' ? s.buy : s.sell;
        if (sh.pct == null || s.normal == null || sh.totalCount < 10) continue;
        const gap = Math.abs(sh.pct - s.normal);
        if (!best || gap > best.gap) {
          const lead = inTen(sh.pct);
          const who = side === 'Buy' ? 'buys' : 'sells';
          best = { text: sh.pct < s.normal && !lead.startsWith('Under') ? `Only ${lead} ${who} came when ${short}` : `${lead} ${who} came when ${short}`, gap };
        }
      }
    }
    return best?.text ?? 'Not enough trades in this view';
  }, [model]);

  // traffic lights (same model for bars and table)
  const lm = useMemo(() => lightsModel(trades, m, weight), [trades, m, weight]);
  const lightRows = useMemo(() => lightsTableRows(lm), [lm]);
  const segs = (side: 'Buy' | 'Sell'): Segment[] =>
    (side === 'Buy' ? lm.buy : lm.sell)
      .filter((s) => s.value > 0 || ['well', 'mixed', 'poor'].includes(s.kind))
      .map((s) => ({ key: s.key, label: SHORT[s.key] ?? s.key, value: s.value, color: VERDICT_COLOR[s.key as keyof typeof VERDICT_COLOR] }));
  const wellPct = lightRows.find((r) => r.kind === 'well')?.buyPct ?? null;

  const lightTip = (side: 'Buy' | 'Sell') => (s: Segment, share: number): TipContent => {
    const seg = (side === 'Buy' ? lm.buy : lm.sell).find((x) => x.key === s.key)!;
    const total = (side === 'Buy' ? buys : sells).length;
    const word = side === 'Buy' ? 'buys' : 'sells';
    const list = (side === 'Buy' ? buys : sells).filter((t) => t.label[m].text === s.key);
    return {
      title: s.key === 'Mixed' ? `Mixed ${side === 'Buy' ? 'buy' : 'sell'}s` : SHORT[s.key] ?? s.key,
      color: s.color === VERDICT_COLOR['Bought before listing (IPO)'] ? C.na : s.color,
      lead: `${seg.count} of ${total} ${word} ${seg.count === 1 && seg.kind === 'ipo' ? KIND_WORDS.ipo : KIND_WORDS[seg.kind]}.`,
      rows: [
        { label: isCount ? 'Share' : 'Share of money', value: pct1(share), color: s.color },
        { label: 'Amount', value: money(list.reduce((a, t) => a + amountOf(t), 0), filters.ccy) },
      ],
      note: 'Click to list them',
    };
  };
  const drawerTrades = drawer ? (drawer.side === 'Buy' ? buys : sells).filter((t) => t.label[m].text === drawer.label) : [];
  const vCell = (v: number, pct: number | null, count: number) => (count ? <Num main={isCount ? num(count) : money(v, filters.ccy)} sub={pct1(pct)} /> : <span className="tnum text-grey">—</span>);

  return (
    <div>
      <AnswerBanner tab="checklist" text={banner} />
      <ChipStrip>
        <Chip icon={ShoppingBag} value={isCount ? num(buys.length) : money(buys.reduce((a, t) => a + amountOf(t), 0), filters.ccy)} label={isCount ? 'buys' : 'bought'} color={C.buy} />
        <Chip icon={HandCoins} value={isCount ? num(sells.length) : money(sells.reduce((a, t) => a + amountOf(t), 0), filters.ccy)} label={isCount ? 'sells' : 'sold'} color={C.sell} />
        <Chip icon={Sparkles} value={pct0(wellPct)} label="well-timed buys" color={C.smart} />
      </ChipStrip>

      <Card className="mb-4">
        <CardHeader
          icon={Scale}
          title="How often each check was true"
          subtitle="Dark tick = how often it is true on a normal day"
          right={
            <div className="flex flex-wrap items-center gap-2">
              {checkView === 'chart' && (
                <Segmented<Mode>
                  size="sm"
                  ariaLabel="Percent or number"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: 'pct', label: '% of trades' },
                    { value: 'abs', label: isCount ? 'Number' : 'Amount' },
                  ]}
                />
              )}
              <CardViewToggle value={checkView} onChange={setCheckView} />
            </div>
          }
        />
        <ChartOrTable
          view={checkView}
          minHeight={420}
          chart={<Butterfly rows={rows} max={max} fmt={fmt} tip={tip} ariaLabel="Share of buys and sells for each check" />}
          table={
            <DataTable
              ariaLabel="How often each check was true"
              rows={tableRows}
              rowKey={(r) => r.key}
              columns={[
                {
                  key: 'check',
                  header: 'Check',
                  cell: (r) => (
                    <div className="min-w-[170px]">
                      <div className="font-semibold text-ink">{r.label}</div>
                      <div className="text-label text-grey">{r.group}</div>
                    </div>
                  ),
                },
                {
                  key: 'buys',
                  header: 'Buys',
                  info: 'Share of our buys where this was true. Green = better timed than a normal day, red = worse',
                  align: 'right',
                  sort: (r) => r.buyPct,
                  bar: { value: (r) => r.buyPct, max: 100, color: C.buy },
                  cell: (r) => <Num main={pct1(r.buyPct)} sub={isCount ? `${r.buyYes} of ${r.buyN}` : money(r.buyYesW, filters.ccy)} color={toneColor(r.key, 'Buy', r.buyPct, r.normal)} />,
                },
                {
                  key: 'sells',
                  header: 'Sells',
                  info: 'Share of our sells where this was true. Green = better timed than a normal day, red = worse',
                  align: 'right',
                  sort: (r) => r.sellPct,
                  bar: { value: (r) => r.sellPct, max: 100, color: C.sell },
                  cell: (r) => <Num main={pct1(r.sellPct)} sub={isCount ? `${r.sellYes} of ${r.sellN}` : money(r.sellYesW, filters.ccy)} color={toneColor(r.key, 'Sell', r.sellPct, r.normal)} />,
                },
                { key: 'normal', header: 'Normal day', info: 'How often this was true on ordinary trading days', align: 'right', sort: (r) => r.normal, cell: (r) => <Num main={pct1(r.normal)} color={C.slate} /> },
                { key: 'cant', header: "Couldn't check", info: 'Trades too new or without data for this check (buys / sells)', align: 'right', cell: (r) => <span className="tnum text-grey">{`${r.cantBuy} / ${r.cantSell}`}</span> },
              ]}
            />
          }
        />
      </Card>

      <Card>
        <CardHeader icon={TrafficCone} title="Traffic lights" subtitle="Click a colour or row to see those trades" accent={C.mixed} right={<CardViewToggle value={lightView} onChange={setLightView} />} />
        <ChartOrTable
          view={lightView}
          minHeight={150}
          chart={
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <HundredBar title="Buys" titleColor={C.buy} segments={segs('Buy')} tip={lightTip('Buy')} onSegmentClick={(s) => setDrawer({ side: 'Buy', label: s.key })} />
              <HundredBar title="Sells" titleColor={C.sell} segments={segs('Sell')} tip={lightTip('Sell')} onSegmentClick={(s) => setDrawer({ side: 'Sell', label: s.key })} />
            </div>
          }
          table={
            <DataTable
              ariaLabel="Traffic lights"
              rows={lightRows}
              rowKey={(r) => r.kind}
              onRowClick={(r) => setDrawer(r.buyCount ? { side: 'Buy', label: r.buyLabel } : { side: 'Sell', label: r.sellLabel! })}
              columns={[
                { key: 'label', header: 'Label', cell: (r) => <TChip tone={KIND_TONE[r.kind]}>{r.name}</TChip>, total: <span className="font-bold">Total</span> },
                {
                  key: 'buys',
                  header: 'Buys',
                  info: 'Click a number to list those buys',
                  align: 'right',
                  sort: (r) => r.buyValue,
                  bar: { value: (r) => r.buyPct, max: 100, color: C.buy },
                  total: vCell(lm.buy.reduce((a, s) => a + s.value, 0), 100, buys.length),
                  cell: (r) => (
                    <button onClick={(e) => (e.stopPropagation(), r.buyCount && setDrawer({ side: 'Buy', label: r.buyLabel }))} className="hover:underline">
                      {vCell(r.buyValue, r.buyPct, r.buyCount)}
                    </button>
                  ),
                },
                {
                  key: 'sells',
                  header: 'Sells',
                  info: 'Click a number to list those sells',
                  align: 'right',
                  sort: (r) => r.sellValue,
                  bar: { value: (r) => r.sellPct, max: 100, color: C.sell },
                  total: vCell(lm.sell.reduce((a, s) => a + s.value, 0), 100, sells.length),
                  cell: (r) => (
                    <button onClick={(e) => (e.stopPropagation(), r.sellCount && r.sellLabel && setDrawer({ side: 'Sell', label: r.sellLabel }))} className="hover:underline">
                      {vCell(r.sellValue, r.sellPct, r.sellCount)}
                    </button>
                  ),
                },
              ]}
            />
          }
        />
      </Card>

      <Drawer
        open={!!drawer}
        onClose={() => setDrawer(null)}
        color={drawer ? (VERDICT_COLOR[drawer.label as keyof typeof VERDICT_COLOR] === VERDICT_COLOR['Bought before listing (IPO)'] ? C.na : VERDICT_COLOR[drawer.label as keyof typeof VERDICT_COLOR]) : C.brand}
        title={drawer ? `${drawer.label} · ${drawerTrades.length} ${drawer.side === 'Buy' ? 'buys' : 'sells'}` : ''}
        subtitle="✓ good signs met · ✗ good signs missed"
      >
        {drawer && (
          <button
            onClick={() => navigate('book', null, bookLink(drawer.side, drawer.label))}
            className="mb-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-black/10 bg-white text-ctl font-semibold text-brand shadow-sm hover:border-brand/40"
          >
            Open these trades in the Trade Book →
          </button>
        )}
        <TradeList trades={drawerTrades} market={m} ccy={filters.ccy} onOpen={(t) => navigate('book', null, { q: t.name, open: t.id })} />
      </Drawer>
    </div>
  );
}

/** Green when this side did better than a normal day, red when worse, amber when about the same. */
function toneColor(key: string, side: 'Buy' | 'Sell', pct: number | null, normal: number | null): string {
  if (pct == null || normal == null) return C.slate;
  const d = (pct - normal) * (goodWhenHigher(key, side) ? 1 : -1);
  return d > 3 ? '#15803D' : d < -3 ? '#B91C1C' : '#B45309';
}

/** Trade Book filters for a traffic-light segment. */
function bookLink(side: 'Buy' | 'Sell', label: string): Record<string, string> {
  if (label === 'Bought before listing (IPO)') return { side, label: 'na', tag: 'ipo' };
  const kind = label.startsWith('Well-timed') ? 'well' : label.startsWith('Poorly') ? 'poor' : label === 'Mixed' ? 'mixed' : 'na';
  return { side, label: kind };
}

function niceMax(v: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
}
