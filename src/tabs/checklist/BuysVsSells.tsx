import { useCallback, useMemo, useState } from 'react';
import { ShoppingBag, HandCoins, Sparkles, Gauge, ThumbsUp } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useAppState, useFilteredTrades } from '../../lib/state';
import { C, type MarketKey } from '../../lib/palette';
import { money, num, pct0, pct1 } from '../../lib/format';
import { BUY_HABITS, SELL_HABITS, VERDICT_ICON, VERDICT_WORDS, type Side, type Verdict } from '../../lib/checklist';
import { inTen } from '../../lib/metrics';
import { habitBars, habitModel, habitSkips, lightsModel, lightsTableRows, type HabitRow } from '../../lib/cardData';
import { KIND_COLOR, kindInk, kindName, labelKind, RANDOM_DAY, type Kind } from '../../lib/words';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { HabitBars, VERDICT_BAR } from '../../components/charts/HabitBars';
import { HundredBar, type Segment } from '../../components/ui/HundredBar';
import { Drawer } from '../../components/ui/Drawer';
import { TradeList } from '../../components/TradeList';
import { DataTable, Num, Chip as TChip, meaningCol, type MeaningValue, type Tone } from '../../components/ui/DataTable';
import { CardViewToggle, ChartOrTable, useCardView, type CardView } from '../../components/ui/ViewSwitch';
import type { TipContent } from '../../components/charts/ChartBase';
import { PriceRangeCard } from '../timing/BuyTheDip';

const KIND_TONE: Record<Kind, Tone> = { good: 'good', mixed: 'mixed', bad: 'bad', na: 'na', ipo: 'na' };
const KIND_MEANING: Record<Kind, MeaningValue> = {
  good: { v: 'good', text: 'Most signs said go' },
  mixed: { v: 'same', text: 'The signs were split' },
  bad: { v: 'bad', text: 'Most signs said wait' },
  na: { v: 'wait', text: 'Too little data to score' },
  ipo: { v: 'wait', text: 'No price before listing' },
};
const KIND_SAY: Record<Kind, string> = { good: 'came at a good time', mixed: 'were mixed', bad: 'came at a bad time', na: 'had too little data to score', ipo: 'was bought before the stock was listed' };
const VERDICT_TONE: Record<Verdict, Tone> = { better: 'good', same: 'na', worse: 'bad' };
const EXPLAIN: Record<string, string> = {
  'P/E': 'P/E = the price compared with yearly profit',
  'P/B': 'P/B = the price compared with what the company owns',
};

export default function BuysVsSells({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const { navigate } = useAppState();
  const [drawer, setDrawer] = useState<{ side: Side; kind: Kind } | null>(null);
  const [lightView, setLightView] = useCardView();
  const [buyView, setBuyView] = useCardView();
  const [sellView, setSellView] = useCardView();
  const m = filters.market;
  const isCount = filters.measure === 'count';
  const weight = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);
  const buys = useMemo(() => trades.filter((t) => t.side === 'Buy'), [trades]);
  const sells = useMemo(() => trades.filter((t) => t.side === 'Sell'), [trades]);

  // one model per habit card feeds both its bars and its table
  const buyModel = useMemo(() => habitModel(trades, data.baseRates, m, weight, 'Buy'), [trades, data.baseRates, m, weight]);
  const sellModel = useMemo(() => habitModel(trades, data.baseRates, m, weight, 'Sell'), [trades, data.baseRates, m, weight]);

  // the strongest good habit (furthest above a random day) → banner
  const banner = useMemo(() => {
    let best: { text: string; gap: number } | null = null;
    for (const [side, model] of [['Buy', buyModel], ['Sell', sellModel]] as const) {
      model.forEach((r, i) => {
        if (r.did == null || r.random == null || r.share.totalCount < 10) return;
        const gap = r.did - r.random;
        const short = (side === 'Buy' ? BUY_HABITS : SELL_HABITS)[i].short;
        if (!best || gap > best.gap) best = { text: `${inTen(r.did)} ${side === 'Buy' ? 'buys' : 'sells'} came when ${short}`, gap };
      });
    }
    return (best as { text: string } | null)?.text ?? 'Not enough trades in this view';
  }, [buyModel, sellModel]);

  // timing score (same model for bars and table)
  const lm = useMemo(() => lightsModel(trades, m, weight), [trades, m, weight]);
  const lightRows = useMemo(() => lightsTableRows(lm), [lm]);
  const goodPct = lightRows.find((r) => r.kind === 'good')?.buyPct ?? null;
  const segs = (side: Side): Segment[] =>
    (side === 'Buy' ? lm.buy : lm.sell)
      .filter((s) => s.value > 0 || ['good', 'mixed', 'bad'].includes(s.kind))
      .map((s) => ({ key: s.kind, label: s.kind === 'ipo' ? 'Before listing' : kindName(s.kind, side), value: s.value, color: KIND_COLOR[s.kind] }));
  const lightTip = (side: Side) => (s: Segment, share: number): TipContent => {
    const kind = s.key as Kind;
    const seg = (side === 'Buy' ? lm.buy : lm.sell).find((x) => x.kind === kind)!;
    const all = side === 'Buy' ? buys : sells;
    const list = all.filter((t) => labelKind(t.label[m]) === kind);
    return {
      title: kindName(kind, side),
      color: kindInk(kind),
      lead: `${seg.count} of ${all.length} ${side === 'Buy' ? 'buys' : 'sells'} ${KIND_SAY[kind]}.`,
      rows: [
        { label: isCount ? 'Share' : 'Share of money', value: pct1(share), color: s.color },
        { label: 'Amount', value: money(list.reduce((a, t) => a + amountOf(t), 0), filters.ccy) },
      ],
      note: 'Click to list them',
    };
  };
  const drawerTrades = drawer ? (drawer.side === 'Buy' ? buys : sells).filter((t) => labelKind(t.label[m]) === drawer.kind) : [];
  const vCell = (v: number, pct: number | null, count: number) => (count ? <Num main={isCount ? num(count) : money(v, filters.ccy)} sub={pct1(pct)} /> : <span className="tnum text-grey">—</span>);

  return (
    <div>
      <AnswerBanner tab="checklist" text={banner} />
      <ChipStrip>
        <Chip icon={ShoppingBag} value={isCount ? num(buys.length) : money(buys.reduce((a, t) => a + amountOf(t), 0), filters.ccy)} label={isCount ? 'buys' : 'bought'} color={C.buy} />
        <Chip icon={HandCoins} value={isCount ? num(sells.length) : money(sells.reduce((a, t) => a + amountOf(t), 0), filters.ccy)} label={isCount ? 'sells' : 'sold'} color={C.sell} />
        <Chip icon={Sparkles} value={pct0(goodPct)} label="of buys came at a good time" color={C.smart} />
      </ChipStrip>

      {/* side by side as charts; stacked full width as tables so every column fits */}
      <div className={`mb-4 grid grid-cols-1 gap-4 ${buyView === 'chart' && sellView === 'chart' ? 'lg:grid-cols-2' : ''}`}>
        <HabitCard side="Buy" view={buyView} setView={setBuyView} model={buyModel} trades={trades} market={m} isCount={isCount} ccy={filters.ccy} />
        <HabitCard side="Sell" view={sellView} setView={setSellView} model={sellModel} trades={trades} market={m} isCount={isCount} ccy={filters.ccy} />
      </div>

      <PriceRangeCard data={data} />

      <Card>
        <CardHeader icon={Gauge} title="Timing score" subtitle="Good time = most of our 6 signs said go · click to list" accent={C.mixed} right={<CardViewToggle value={lightView} onChange={setLightView} />} />
        <ChartOrTable
          view={lightView}
          minHeight={0}
          chart={
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <HundredBar title="Buys" titleColor={C.buy} segments={segs('Buy')} tip={lightTip('Buy')} onSegmentClick={(s) => setDrawer({ side: 'Buy', kind: s.key as Kind })} />
              <HundredBar title="Sells" titleColor={C.sell} segments={segs('Sell')} tip={lightTip('Sell')} onSegmentClick={(s) => setDrawer({ side: 'Sell', kind: s.key as Kind })} />
            </div>
          }
          table={
            <DataTable
              ariaLabel="Timing score"
              rows={lightRows}
              rowKey={(r) => r.kind}
              onRowClick={(r) => setDrawer({ side: r.buyCount ? 'Buy' : 'Sell', kind: r.kind })}
              columns={[
                { key: 'score', header: 'Timing score', cell: (r) => <TChip tone={KIND_TONE[r.kind]}>{r.kind === 'good' ? 'Good time' : r.kind === 'bad' ? 'Bad time' : kindName(r.kind, 'Buy')}</TChip>, total: <span className="font-bold">Total</span> },
                {
                  key: 'buys',
                  header: 'Buys',
                  info: 'Click a number to list those buys',
                  align: 'right',
                  sort: (r) => r.buyValue,
                  bar: { value: (r) => r.buyPct, max: 100, color: C.buy },
                  total: vCell(lm.buy.reduce((a, s) => a + s.value, 0), 100, buys.length),
                  cell: (r) => (
                    <button onClick={(e) => (e.stopPropagation(), r.buyCount && setDrawer({ side: 'Buy', kind: r.kind }))} className="hover:underline">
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
                    <button onClick={(e) => (e.stopPropagation(), r.sellCount && setDrawer({ side: 'Sell', kind: r.kind }))} className="hover:underline">
                      {vCell(r.sellValue, r.sellPct, r.sellCount)}
                    </button>
                  ),
                },
                meaningCol<(typeof lightRows)[number]>((r) => KIND_MEANING[r.kind]),
              ]}
            />
          }
        />
      </Card>

      <Drawer
        open={!!drawer}
        onClose={() => setDrawer(null)}
        color={drawer ? kindInk(drawer.kind) : C.brand}
        title={drawer ? `${kindName(drawer.kind, drawer.side)} · ${drawerTrades.length} ${drawer.side === 'Buy' ? 'buys' : 'sells'}` : ''}
        subtitle="✓ = the sign said go · ✗ = the sign said wait"
      >
        {drawer && (
          <button
            onClick={() => navigate('stocks', null, drawer.kind === 'ipo' ? { side: drawer.side, label: 'na', tag: 'ipo' } : { side: drawer.side, label: drawer.kind })}
            className="mb-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-black/10 bg-white text-ctl font-semibold text-brand shadow-sm hover:border-brand/40"
          >
            Open these in the All trades list →
          </button>
        )}
        <TradeList trades={drawerTrades} market={m} ccy={filters.ccy} onOpen={(t) => navigate('stocks', null, { q: t.name, open: t.id })} />
      </Drawer>
    </div>
  );
}

/** "Our buying habits" / "Our selling habits": each row is a good habit, so higher is always better. */
function HabitCard({ side, view, setView, model, trades, market, isCount, ccy }: { side: Side; view: CardView; setView: (v: CardView) => void; model: HabitRow[]; trades: Trade[]; market: MarketKey; isCount: boolean; ccy: 'inr' | 'usd' }) {
  const habits = side === 'Buy' ? BUY_HABITS : SELL_HABITS;
  const word = side === 'Buy' ? 'buys' : 'sells';
  const skips = useMemo(() => habitSkips(trades, market, side), [trades, market, side]);
  const tip = (key: string): TipContent => {
    const i = model.findIndex((r) => r.key === key);
    const r = model[i];
    const clause = habits[i].label.replace(/^(Bought|Sold) /, '');
    const tag = /\((P\/[EB])\)$/.exec(habits[i].label)?.[1];
    const verdict = r.verdict ? ` That's ${VERDICT_WORDS[r.verdict].toLowerCase()}.` : '';
    const skipped = r.share.tooNew + r.share.noData;
    // P/E and P/B habits: how many of these trades were compared with a short history (under 3 or 5 years)
    const ck = key.replace(/^(cheap|pricey)_/, '') as 'pe_vs_3y' | 'pe_vs_5y' | 'pb_vs_3y' | 'pb_vs_5y';
    const short = /^(cheap|pricey)_/.test(key) ? trades.filter((t) => t.side === side && t.checks[ck]?.value != null && t.checks[ck]?.short_months != null).length : 0;
    const extra = short ? [skipped ? `${skipped} skipped` : '', `${short} on short history`].filter(Boolean).join(' · ') : skipped ? `${skipped} skipped: company too new or losing money` : '';
    return {
      title: habits[i].label.replace(/ \((VIX|P\/[EB])[^)]*\)$/, ''),
      color: r.verdict ? VERDICT_BAR[r.verdict] : C.na,
      lead: isCount
        ? `${r.share.yesCount} of ${r.share.totalCount} ${word} were made ${clause}.${verdict}`
        : `${pct0(r.did)} of the money we ${side === 'Buy' ? 'bought' : 'sold'} went in ${clause}.${verdict}`,
      rows: [
        { label: 'We did it', value: pct1(r.did), color: side === 'Buy' ? C.buy : C.sell },
        { label: RANDOM_DAY, value: pct1(r.random), color: C.ink },
        ...(extra ? [{ label: extra, muted: true }] : []),
      ],
      note: tag ? EXPLAIN[tag] : /VIX/.test(habits[i].label) ? 'VIX = India’s market fear gauge; above 15 means nervous' : undefined,
    };
  };
  const skipLine = [
    skips.tooNew ? `Some trades were skipped because the company was too new: less than 1 year of history (${skips.tooNew} ${skips.tooNew === 1 ? word.slice(0, -1) : word}).` : '',
    skips.losses ? `A few were skipped because the company was losing money (${skips.losses} ${skips.losses === 1 ? word.slice(0, -1) : word}).` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <Card className="flex flex-col">
      <CardHeader
        icon={side === 'Buy' ? ShoppingBag : ThumbsUp}
        title={side === 'Buy' ? 'Our buying habits' : 'Our selling habits'}
        subtitle="Higher than a random day = a good habit"
        accent={side === 'Buy' ? C.buy : C.sell}
        right={<CardViewToggle value={view} onChange={setView} />}
      />
      <ChartOrTable
        view={view}
        minHeight={view === 'chart' ? 560 : 0}
        chart={<HabitBars rows={habitBars(model)} tip={tip} ariaLabel={side === 'Buy' ? 'Our buying habits' : 'Our selling habits'} />}
        table={
          <DataTable
            ariaLabel={side === 'Buy' ? 'Our buying habits' : 'Our selling habits'}
            rows={model}
            rowKey={(r) => r.key}
            columns={[
              {
                key: 'habit',
                header: side === 'Buy' ? 'Good buying habit' : 'Good selling habit',
                info: 'P/E = price vs yearly profit. P/B = price vs what the company owns',
                cell: (r) => <span className="block min-w-[150px] max-w-[340px] whitespace-normal font-semibold text-ink sm:min-w-[220px]">{r.label}</span>,
              },
              {
                key: 'did',
                header: 'We did it',
                info: `Share of our ${isCount ? word : 'money'} that followed this habit`,
                align: 'right',
                sort: (r) => r.did,
                cell: (r) => <Num main={pct1(r.did)} sub={isCount ? `${r.share.yesCount} of ${r.share.totalCount}` : money(r.share.yes, ccy)} color={r.verdict === 'better' ? '#15803D' : r.verdict === 'worse' ? '#B91C1C' : C.ink} />,
              },
              { key: 'random', header: RANDOM_DAY, info: 'How often this was true across all trading days, as if we picked days by chance', align: 'right', sort: (r) => r.random, cell: (r) => <Num main={pct1(r.random)} color={C.slate} /> },
              {
                key: 'verdict',
                header: 'Verdict',
                info: 'Better or worse than chance = at least 5 points above or below a random day',
                sort: (r) => (r.did != null && r.random != null ? r.did - r.random : null),
                cell: (r) => (r.verdict ? <TChip tone={VERDICT_TONE[r.verdict]}>{`${VERDICT_ICON[r.verdict]} ${VERDICT_WORDS[r.verdict]}`}</TChip> : <span className="text-grey">—</span>),
              },
              meaningCol<HabitRow>((r) => (r.verdict === 'better' ? { v: 'good', text: r.good } : r.verdict === 'worse' ? { v: 'bad', text: r.bad } : r.verdict === 'same' ? { v: 'same', text: 'No real pattern either way' } : null)),
            ]}
          />
        }
      />
      {skipLine && <p className="mt-3 text-label text-grey">{skipLine}</p>}
    </Card>
  );
}
