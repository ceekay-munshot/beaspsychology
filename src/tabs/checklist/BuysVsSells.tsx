import { useCallback, useMemo, useState } from 'react';
import { Scale, ShoppingBag, HandCoins, Sparkles, TrafficCone } from 'lucide-react';
import type { AppData, Trade } from '../../lib/types';
import { useAppState, useFilteredTrades } from '../../lib/state';
import { C, VERDICT_COLOR } from '../../lib/palette';
import { money, num, pct0, pct1 } from '../../lib/format';
import { CHECK_ROWS, plainLine } from '../../lib/checklist';
import { shareOf, inTen } from '../../lib/metrics';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { Segmented } from '../../components/ui/Controls';
import { Butterfly, type ButterflyRow } from '../../components/charts/Butterfly';
import { HundredBar, type Segment } from '../../components/ui/HundredBar';
import { Drawer } from '../../components/ui/Drawer';
import { TradeList } from '../../components/TradeList';
import type { TipContent } from '../../components/charts/ChartBase';

type Mode = 'pct' | 'abs';

const BUY_LABELS = ['Well-timed buy', 'Mixed', 'Poorly timed buy', 'Not enough data', 'Bought before listing (IPO)'] as const;
const SELL_LABELS = ['Well-timed sell', 'Mixed', 'Poorly timed sell', 'Not enough data'] as const;
const SHORT: Record<string, string> = { 'Bought before listing (IPO)': 'Bought before listing' };

export default function BuysVsSells({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const { navigate } = useAppState();
  const [mode, setMode] = useState<Mode>('pct');
  const [drawer, setDrawer] = useState<{ side: 'Buy' | 'Sell'; label: string } | null>(null);
  const m = filters.market;
  const isCount = filters.measure === 'count';
  const weight = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);
  const buys = useMemo(() => trades.filter((t) => t.side === 'Buy'), [trades]);
  const sells = useMemo(() => trades.filter((t) => t.side === 'Sell'), [trades]);
  const fmtAmt = useCallback((v: number) => (isCount ? num(v) : money(v, filters.ccy)), [isCount, filters.ccy]);

  const stats = useMemo(
    () =>
      CHECK_ROWS.map((row) => ({
        row,
        buy: shareOf(buys, (t) => row.pred(t, m), weight, (t) => row.reason(t, m)),
        sell: shareOf(sells, (t) => row.pred(t, m), weight, (t) => row.reason(t, m)),
        normal: row.normal(data.baseRates, m),
      })),
    [buys, sells, m, weight, data.baseRates]
  );

  const rows: ButterflyRow[] = stats.map(({ row, buy, sell, normal }) => ({
    key: row.key,
    label: row.label,
    group: row.group,
    buy: mode === 'pct' ? buy.pct : buy.totalCount ? buy.yes : null,
    sell: mode === 'pct' ? sell.pct : sell.totalCount ? sell.yes : null,
    buyNormal: normal == null ? null : mode === 'pct' ? normal : (normal / 100) * buy.total,
    sellNormal: normal == null ? null : mode === 'pct' ? normal : (normal / 100) * sell.total,
  }));
  const max = mode === 'pct' ? 100 : niceMax(Math.max(1, ...rows.flatMap((r) => [r.buy ?? 0, r.sell ?? 0, r.buyNormal ?? 0, r.sellNormal ?? 0])));
  const fmt = useCallback((v: number) => (mode === 'pct' ? pct0(v) : fmtAmt(v)), [mode, fmtAmt]);

  const tip = useCallback(
    (r: ButterflyRow, side: 'Buy' | 'Sell'): TipContent => {
      const s = stats.find((x) => x.row.key === r.key)!;
      const sh = side === 'Buy' ? s.buy : s.sell;
      const word = side === 'Buy' ? 'buys' : 'sells';
      const out: TipContent['rows'] = [
        { label: 'Trades', value: `${sh.yesCount} of ${sh.totalCount} ${word}`, color: side === 'Buy' ? C.buy : C.sell },
      ];
      if (!isCount) out.push({ label: 'Amount', value: `${money(sh.yes, filters.ccy)} of ${money(sh.total, filters.ccy)}` });
      out.push({ label: isCount ? 'Share' : 'Share (by amount)', value: pct1(sh.pct) });
      out.push({ label: 'Normal day', value: pct1(s.normal), color: C.ink });
      out.push({ label: 'Too new to judge', value: num(sh.tooNew), muted: true });
      if (sh.noData) out.push({ label: 'No usable data', value: num(sh.noData), muted: true });
      return { title: r.label, color: side === 'Buy' ? C.buy : C.sell, rows: out, note: plainLine(side, sh.pct, s.normal, s.row.cond) };
    },
    [stats, isCount, filters.ccy]
  );

  // the most striking gap vs a normal day → banner
  const banner = useMemo(() => {
    let best: { text: string; gap: number } | null = null;
    for (const s of stats) {
      for (const side of ['Buy', 'Sell'] as const) {
        const sh = side === 'Buy' ? s.buy : s.sell;
        if (sh.pct == null || s.normal == null || sh.totalCount < 10) continue;
        const gap = Math.abs(sh.pct - s.normal);
        if (!best || gap > best.gap) {
          const lead = inTen(sh.pct);
          const who = side === 'Buy' ? 'buys' : 'sells';
          const text = sh.pct < s.normal && !lead.startsWith('Under') ? `Only ${lead} ${who} came when ${s.row.short}` : `${lead} ${who} came when ${s.row.short}`;
          best = { text, gap };
        }
      }
    }
    return best?.text ?? 'Not enough trades in this view';
  }, [stats]);

  // traffic lights
  const lights = useMemo(() => {
    const seg = (list: Trade[], labels: readonly string[]): Segment[] =>
      labels
        .map((l) => ({ key: l, label: SHORT[l] ?? l, value: list.filter((t) => t.label[m].text === l).reduce((a, t) => a + weight(t), 0), color: VERDICT_COLOR[l as keyof typeof VERDICT_COLOR] }))
        .filter((s) => s.value > 0 || ['Well-timed buy', 'Mixed', 'Poorly timed buy', 'Well-timed sell', 'Poorly timed sell'].includes(s.key));
    return { buy: seg(buys, BUY_LABELS), sell: seg(sells, SELL_LABELS) };
  }, [buys, sells, m, weight]);
  const smartPct = useMemo(() => {
    const tot = lights.buy.reduce((a, s) => a + s.value, 0);
    const g = lights.buy.find((s) => s.key === 'Well-timed buy')?.value ?? 0;
    return tot ? (g / tot) * 100 : null;
  }, [lights]);

  const lightTip = (side: 'Buy' | 'Sell') => (s: Segment, share: number): TipContent => {
    const list = (side === 'Buy' ? buys : sells).filter((t) => t.label[m].text === s.key);
    return {
      title: s.key,
      color: s.color === VERDICT_COLOR['Bought before listing (IPO)'] ? C.na : s.color,
      rows: [
        { label: side === 'Buy' ? 'Buys' : 'Sells', value: num(list.length), color: side === 'Buy' ? C.buy : C.sell },
        { label: 'Amount', value: money(list.reduce((a, t) => a + amountOf(t), 0), filters.ccy) },
        { label: isCount ? 'Share' : 'Share (by amount)', value: pct1(share) },
      ],
      note: 'Click to see these trades',
    };
  };
  const drawerTrades = drawer ? (drawer.side === 'Buy' ? buys : sells).filter((t) => t.label[m].text === drawer.label) : [];

  return (
    <div>
      <AnswerBanner tab="checklist" text={banner} />
      <ChipStrip>
        <Chip icon={ShoppingBag} value={isCount ? num(buys.length) : money(buys.reduce((a, t) => a + amountOf(t), 0), filters.ccy)} label={isCount ? 'buys' : 'bought'} color={C.buy} />
        <Chip icon={HandCoins} value={isCount ? num(sells.length) : money(sells.reduce((a, t) => a + amountOf(t), 0), filters.ccy)} label={isCount ? 'sells' : 'sold'} color={C.sell} />
        <Chip icon={Sparkles} value={pct0(smartPct)} label="well-timed buys" color={C.smart} />
      </ChipStrip>

      <Card className="mb-4">
        <CardHeader
          icon={Scale}
          title="How often each check was true"
          subtitle="Buys left, sells right · dark tick = a normal day"
          right={
            <Segmented<Mode>
              ariaLabel="Percent or number"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'pct', label: '% of trades' },
                { value: 'abs', label: isCount ? 'Number of trades' : 'Amount' },
              ]}
            />
          }
        />
        <Butterfly rows={rows} max={max} fmt={fmt} tip={tip} ariaLabel="Share of buys and sells for each check" />
      </Card>

      <Card>
        <CardHeader icon={TrafficCone} title="Traffic lights" subtitle="Click a colour to see those trades" accent={C.mixed} />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <HundredBar title="Buys" titleColor={C.buy} segments={lights.buy} tip={lightTip('Buy')} onSegmentClick={(s) => setDrawer({ side: 'Buy', label: s.key })} />
          <HundredBar title="Sells" titleColor={C.sell} segments={lights.sell} tip={lightTip('Sell')} onSegmentClick={(s) => setDrawer({ side: 'Sell', label: s.key })} />
        </div>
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
