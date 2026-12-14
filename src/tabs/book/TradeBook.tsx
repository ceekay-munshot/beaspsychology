import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Table2, Search, Download, ChevronDown, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown, ListChecks, ShoppingBag, HandCoins, Check, X as XIcon, Minus } from 'lucide-react';
import type { AppData, HorizonKey, Trade } from '../../lib/types';
import { useAppState, useFilteredTrades } from '../../lib/state';
import { C, VERDICT_COLOR, MARKET_COLOR } from '../../lib/palette';
import { dateLabel, inr, money, num, pct0 } from '../../lib/format';
import { signed } from '../../lib/metrics';
import { signsOf, type Sign } from '../../lib/signs';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { Segmented } from '../../components/ui/Controls';
import { FloatingTooltip, type TipContent } from '../../components/charts/ChartBase';

type Kind = 'well' | 'mixed' | 'poor' | 'na';
type TagKey = 'new' | 'ipo' | 'deal';
const KIND_OF: Record<string, Kind> = { green: 'well', amber: 'mixed', red: 'poor', not_enough_data: 'na' };
const KINDS: { key: Kind; label: string; color: string }[] = [
  { key: 'well', label: 'Well-timed', color: C.smart },
  { key: 'mixed', label: 'Mixed', color: C.mixed },
  { key: 'poor', label: 'Poorly timed', color: C.risky },
  { key: 'na', label: 'Not enough data', color: C.na },
];
const TAGS: { key: TagKey; label: string; color: string }[] = [
  { key: 'new', label: 'New money', color: C.brand },
  { key: 'ipo', label: 'Bought before listing', color: C.violet },
  { key: 'deal', label: 'Special deal', color: C.pink },
];
const H_LABEL: Record<HorizonKey, string> = { '3m': '3 months', '6m': '6 months', '12m': '12 months' };
const SPOT: Record<string, { label: string; color: string }> = {
  'Near bottom': { label: 'Bottom', color: C.buy },
  Middle: { label: 'Middle', color: C.mixed },
  'Near top': { label: 'Top', color: C.sell },
};

function tagsOf(t: Trade): TagKey[] {
  const out: TagKey[] = [];
  if (t.new_money) out.push('new');
  if (t.tags.some((g) => g.kind === 'ipo')) out.push('ipo');
  if (t.tags.some((g) => g.kind === 'special_deal')) out.push('deal');
  return out;
}

type SortKey = 'date' | 'stock' | 'side' | 'amount' | 'qty' | 'price' | 'label' | 'spot' | 'after';

export default function TradeBook({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const { extra, setExtra } = useAppState();
  const m = filters.market;

  // view state lives in the URL so other tabs can link here pre-filtered
  const q = extra.q ?? '';
  const side = (extra.side as 'Buy' | 'Sell' | undefined) ?? 'all';
  const kind = (extra.label as Kind | undefined) ?? null;
  const tag = (extra.tag as TagKey | undefined) ?? null;
  const h = (['3m', '6m', '12m'].includes(extra.h) ? extra.h : '6m') as HorizonKey;
  const open = extra.open ?? null;
  const set = (patch: Record<string, string | null>) => {
    const next = { ...extra };
    for (const [k, v] of Object.entries(patch)) {
      if (v == null || v === '' || v === 'all') delete next[k];
      else next[k] = v;
    }
    setExtra(next);
  };

  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'date', dir: -1 });
  const [tip, setTip] = useState<{ x: number; y: number; content: TipContent } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return trades.filter(
      (t) =>
        (!s || t.name.toLowerCase().includes(s) || t.company.toLowerCase().includes(s)) &&
        (side === 'all' || t.side === side) &&
        (!kind || KIND_OF[t.label[m].label] === kind) &&
        (!tag || tagsOf(t).includes(tag))
    );
  }, [trades, q, side, kind, tag, m]);

  const sorted = useMemo(() => {
    const val = (t: Trade): number | string => {
      switch (sort.key) {
        case 'date':
          return t.trade_date;
        case 'stock':
          return t.name;
        case 'side':
          return t.side;
        case 'amount':
          return amountOf(t);
        case 'qty':
          return t.qty;
        case 'price':
          return t.avg_price;
        case 'label':
          return t.label[m].score ?? -1;
        case 'spot':
          return t.checks.position ?? -1;
        case 'after':
          return t.checks.after[h]?.markets[m]?.beat_market ?? -1e9;
      }
    };
    return [...list].sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return sort.dir * c || b.trade_date.localeCompare(a.trade_date);
    });
  }, [list, sort, amountOf, m, h]);

  // a linked trade opens and scrolls into view
  useEffect(() => {
    if (!open) return;
    const el = document.getElementById(`row-${open}`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [open]);

  const bought = list.filter((t) => t.side === 'Buy').reduce((a, t) => a + amountOf(t), 0);
  const sold = list.filter((t) => t.side === 'Sell').reduce((a, t) => a + amountOf(t), 0);
  const wellPct = list.length ? (list.filter((t) => t.label[m].label === 'green').length / list.length) * 100 : null;
  const banner = list.length ? `${num(list.length)} trades in view, ${pct0(wellPct)} well-timed` : 'No trades match these filters';

  const head = (key: SortKey, label: string, align: 'left' | 'right' | 'center' = 'left', extraCls = '') => (
    <th
      onClick={() => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'stock' ? 1 : -1 }))}
      className={`cursor-pointer select-none whitespace-nowrap px-2 py-2 text-label font-semibold uppercase tracking-wide hover:bg-white/10 text-${align} ${extraCls}`}
      style={extraCls.includes('sticky') ? { background: C.deep } : undefined}
    >
      <span className={`inline-flex items-center gap-1 ${align === 'right' ? 'flex-row-reverse' : ''}`}>
        {label}
        {sort.key === key ? sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} /> : <ArrowUpDown size={10} className="opacity-50" />}
      </span>
    </th>
  );

  const showTip = (e: React.MouseEvent, s: Sign, t: Trade) =>
    setTip({
      x: e.clientX,
      y: e.clientY,
      content: {
        title: `${s.short} · ${t.name}`,
        color: s.good == null ? C.na : s.good ? C.smart : C.risky,
        rows: [{ label: s.good == null ? 'Unknown' : s.good ? `Good sign for a ${t.side.toLowerCase()}` : `Bad sign for a ${t.side.toLowerCase()}`, color: s.good == null ? C.na : s.good ? C.smart : C.risky }],
        note: s.detail,
      },
    });

  return (
    <div>
      <AnswerBanner tab="book" text={banner} />
      <ChipStrip>
        <Chip icon={ListChecks} value={num(list.length)} label="trades shown" color={C.violet} />
        <Chip icon={ShoppingBag} value={money(bought, filters.ccy)} label="bought" color={C.buy} />
        <Chip icon={HandCoins} value={money(sold, filters.ccy)} label="sold" color={C.sell} />
      </ChipStrip>

      <Card>
        <CardHeader
          icon={Table2}
          accent={C.violet}
          title="Every decision"
          subtitle="Click a row for fills, checks and what happened next"
          right={
            <button
              onClick={() => exportXlsx(sorted, m, filters.ccy, data.meta.markets[m].name)}
              className="inline-flex h-9 items-center gap-2 rounded-xl px-3 text-ctl font-semibold text-white shadow-sm"
              style={{ background: `linear-gradient(120deg, ${C.violet}, ${C.pink})` }}
            >
              <Download size={15} /> Download Excel
            </button>
          }
        />

        <div className="mb-2 flex flex-wrap items-center gap-2">
          <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl border border-black/10 bg-white px-3 shadow-sm focus-within:border-brand/50 sm:max-w-[260px]">
            <Search size={14} className="shrink-0 text-grey" />
            <input value={q} onChange={(e) => set({ q: e.target.value, open: null })} placeholder="Search a stock…" className="h-full w-full min-w-0 bg-transparent text-ctl outline-none" aria-label="Search by stock" />
          </label>
          <Segmented
            ariaLabel="Buys or sells"
            value={side}
            onChange={(v) => set({ side: v, open: null })}
            options={[
              { value: 'all', label: 'All' },
              { value: 'Buy', label: 'Buys', color: C.buy },
              { value: 'Sell', label: 'Sells', color: C.sell },
            ]}
          />
          <div className="ml-auto flex items-center gap-2">
            <span className="text-label font-semibold uppercase tracking-wide text-grey">After</span>
            <Segmented<HorizonKey>
              ariaLabel="How long after"
              value={h}
              onChange={(v) => set({ h: v === '6m' ? null : v })}
              options={[
                { value: '3m', label: '3 m' },
                { value: '6m', label: '6 m' },
                { value: '12m', label: '12 m' },
              ]}
            />
          </div>
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          {KINDS.map((k) => (
            <FilterChip key={k.key} active={kind === k.key} color={k.color} onClick={() => set({ label: kind === k.key ? null : k.key, open: null })}>
              {k.label}
            </FilterChip>
          ))}
          <span className="mx-1 h-5 w-px bg-black/10" />
          {TAGS.map((g) => (
            <FilterChip key={g.key} active={tag === g.key} color={g.color} onClick={() => set({ tag: tag === g.key ? null : g.key, open: null })}>
              {g.label}
            </FilterChip>
          ))}
          {(q || side !== 'all' || kind || tag) && (
            <button onClick={() => set({ q: null, side: null, label: null, tag: null, open: null })} className="ml-1 text-label font-semibold text-brand hover:underline">
              Clear filters
            </button>
          )}
        </div>

        <div ref={box} className="thin-scroll max-h-[620px] overflow-auto rounded-xl border border-black/[0.06]" onMouseLeave={() => setTip(null)} onScroll={() => setTip(null)}>
          <table className="w-full min-w-[1080px] border-collapse text-body">
            <thead className="sticky top-0 z-10 text-white" style={{ background: C.deep }}>
              <tr>
                <th className="hidden w-7 sm:table-cell" />
                {head('date', 'Date', 'left', 'hidden sm:table-cell')}
                {head('stock', 'Stock', 'left', 'sticky left-0 z-[11] sm:static')}
                {head('side', 'Side')}
                {head('amount', 'Amount', 'right')}
                {head('qty', 'Qty', 'right')}
                {head('price', 'Price', 'right')}
                {head('label', 'Label')}
                <th className="whitespace-nowrap px-2 py-2 text-left text-label font-semibold uppercase tracking-wide" title="100-day, 200-day, P/E, P/B, fear meter, market 3 months">
                  Signs
                </th>
                {head('spot', 'Spot')}
                {head('after', `After ${h.replace('m', ' m')}`, 'right')}
                <th className="px-2 py-2 text-left text-label font-semibold uppercase tracking-wide">Tags</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((t, i) => {
                const lab = t.label[m];
                const vColor = VERDICT_COLOR[lab.text as keyof typeof VERDICT_COLOR] ?? C.na;
                const a = t.checks.after[h];
                const beat = a?.markets[m]?.beat_market ?? null;
                const isOpen = open === t.id;
                const band = t.checks.position_band ? SPOT[t.checks.position_band] : null;
                return (
                  <Fragment key={t.id}>
                    <tr
                      id={`row-${t.id}`}
                      onClick={() => set({ open: isOpen ? null : t.id })}
                      className="cursor-pointer transition-colors hover:bg-brand/[0.05]"
                      style={{ background: isOpen ? `${C.violet}12` : i % 2 ? '#F8FAFC' : '#FFFFFF' }}
                    >
                      <td className="hidden pl-2 text-grey sm:table-cell">{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                      <td className="tnum hidden whitespace-nowrap px-2 py-1.5 text-slate-600 sm:table-cell">{dateLabel(t.trade_date)}</td>
                      {/* on phones the stock column stays pinned and carries the date */}
                      <td className="sticky left-0 z-[1] max-w-[180px] px-2 py-1.5 sm:static" style={{ background: isOpen ? '#F3F0FF' : i % 2 ? '#F8FAFC' : '#FFFFFF' }}>
                        <div className="truncate font-semibold text-ink">{t.name}</div>
                        <div className="tnum text-label text-grey sm:hidden">{dateLabel(t.trade_date)}</div>
                      </td>
                      <td className="px-2 py-1.5">
                        <span className="rounded-md px-1.5 py-0.5 text-label font-bold text-white" style={{ background: t.side === 'Buy' ? C.buy : C.sell }}>
                          {t.side}
                        </span>
                      </td>
                      <td className="tnum whitespace-nowrap px-2 py-1.5 text-right font-semibold text-ink">{money(amountOf(t), filters.ccy)}</td>
                      <td className="tnum whitespace-nowrap px-2 py-1.5 text-right text-slate-600">{num(t.qty)}</td>
                      <td className="tnum whitespace-nowrap px-2 py-1.5 text-right text-slate-600">{inr(t.avg_price)}</td>
                      <td className="whitespace-nowrap px-2 py-1.5">
                        <span className="rounded-full px-2 py-0.5 text-label font-semibold" style={{ background: `${vColor}22`, color: vColor === VERDICT_COLOR['Bought before listing (IPO)'] ? C.slate : vColor }}>
                          {lab.text}
                        </span>
                      </td>
                      <td className="px-2 py-1.5">
                        <span className="flex gap-0.5">
                          {signsOf(t, m).map((s) => (
                            <span
                              key={s.key}
                              onMouseEnter={(e) => showTip(e, s, t)}
                              onMouseMove={(e) => showTip(e, s, t)}
                              onMouseLeave={() => setTip(null)}
                              className="grid h-5 w-5 place-items-center rounded"
                              style={{ background: s.good == null ? '#F1F5F9' : s.good ? `${C.smart}22` : `${C.risky}1C`, color: s.good == null ? C.na : s.good ? '#15803D' : '#B91C1C' }}
                              aria-label={`${s.short}: ${s.good == null ? 'unknown' : s.good ? 'good' : 'bad'}`}
                            >
                              {s.good == null ? <Minus size={11} strokeWidth={3} /> : s.good ? <Check size={11} strokeWidth={3} /> : <XIcon size={11} strokeWidth={3} />}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5">
                        {band ? (
                          <span className="rounded-md px-1.5 py-0.5 text-label font-semibold" style={{ background: `${band.color}1C`, color: band.color }}>
                            {band.label}
                          </span>
                        ) : (
                          <span className="text-grey">—</span>
                        )}
                      </td>
                      <td className="tnum whitespace-nowrap px-2 py-1.5 text-right font-bold" style={{ color: beat == null ? C.na : beat >= 0 ? '#15803D' : '#B91C1C' }}>
                        {beat == null ? 'Too recent' : signed(beat, 0)}
                      </td>
                      <td className="px-2 py-1.5">
                        <span className="flex flex-wrap gap-1">
                          {tagsOf(t).map((k) => {
                            const g = TAGS.find((x) => x.key === k)!;
                            return (
                              <span key={k} className="whitespace-nowrap rounded-md px-1.5 py-0.5 text-label font-semibold" style={{ background: `${g.color}1A`, color: g.color }}>
                                {g.label}
                              </span>
                            );
                          })}
                        </span>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr style={{ background: `${C.violet}08` }}>
                        <td colSpan={12} className="px-0 py-4 sm:px-4">
                          {/* phones: keep the detail inside the visible width while the table scrolls sideways */}
                          <div className="sticky left-0 w-[calc(100vw-66px)] px-3 sm:static sm:w-auto sm:px-0">
                            <RowDetail t={t} market={m} marketName={data.meta.markets[m].name} ccy={filters.ccy} />
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!sorted.length && (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-grey">
                    No trades match these filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      <FloatingTooltip tip={tip} bounds={box} />
    </div>
  );
}

function FilterChip({ active, color, onClick, children }: { active: boolean; color: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-body font-semibold transition"
      style={active ? { background: color, borderColor: color, color: '#fff' } : { background: '#fff', borderColor: `${color}40`, color }}
    >
      <span className="h-2 w-2 rounded-full" style={{ background: active ? '#fff' : color }} />
      {children}
    </button>
  );
}

function RowDetail({ t, market, marketName, ccy }: { t: Trade; market: 'smallcap250' | 'nifty50' | 'midcap150'; marketName: string; ccy: 'inr' | 'usd' }) {
  const signs = signsOf(t, market);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div>
        <div className="mb-2 text-label font-semibold uppercase tracking-wide text-grey">Fills</div>
        <table className="w-full text-body">
          <thead>
            <tr className="text-label text-grey">
              <th className="pb-1 text-left font-semibold">Tran ID</th>
              <th className="pb-1 text-right font-semibold">Qty</th>
              <th className="pb-1 text-right font-semibold">Price</th>
              <th className="pb-1 text-right font-semibold">Settles</th>
            </tr>
          </thead>
          <tbody>
            {t.fills.map((f) => (
              <tr key={f.tran_id} className="border-t border-black/[0.05]">
                <td className="tnum py-1 text-slate-600">{f.tran_id}</td>
                <td className="tnum py-1 text-right">{num(f.qty)}</td>
                <td className="tnum py-1 text-right">{inr(f.price)}</td>
                <td className="tnum py-1 text-right text-slate-600">{dateLabel(f.settle_date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 text-label text-grey">
          Total {money(ccy === 'usd' ? t.value_usd : t.value_inr, ccy)}
          {t.tags.map((g) => ` · ${g.text}`)}
          {t.new_money && t.flow_link ? ` · new money ${money(t.flow_link.usd, 'usd')} arrived ${dateLabel(t.flow_link.date)}` : ''}
        </div>
      </div>
      <div>
        <div className="mb-2 text-label font-semibold uppercase tracking-wide text-grey">The checks on {dateLabel(t.trade_date)}</div>
        <ul className="space-y-1">
          {signs.map((s) => (
            <li key={s.key} className="flex items-start gap-2 text-body">
              <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded" style={{ background: s.good == null ? '#F1F5F9' : s.good ? `${C.smart}22` : `${C.risky}1C`, color: s.good == null ? C.na : s.good ? '#15803D' : '#B91C1C' }}>
                {s.good == null ? <Minus size={10} strokeWidth={3} /> : s.good ? <Check size={10} strokeWidth={3} /> : <XIcon size={10} strokeWidth={3} />}
              </span>
              <span>
                <span className="font-semibold text-ink">{s.short}: </span>
                <span className="text-slate-600">{s.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <div className="mb-2 text-label font-semibold uppercase tracking-wide text-grey">What happened next</div>
        <table className="w-full text-body">
          <thead>
            <tr className="text-label text-grey">
              <th className="pb-1 text-left font-semibold">After</th>
              <th className="pb-1 text-right font-semibold">Stock</th>
              <th className="pb-1 text-right font-semibold">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm" style={{ background: MARKET_COLOR[market] }} />
                  {marketName.replace('Nifty ', '')}
                </span>
              </th>
              <th className="pb-1 text-right font-semibold">Beat</th>
            </tr>
          </thead>
          <tbody>
            {(['3m', '6m', '12m'] as HorizonKey[]).map((hk) => {
              const a = t.checks.after[hk];
              const mk = a?.markets[market];
              return (
                <tr key={hk} className="border-t border-black/[0.05]">
                  <td className="py-1 text-slate-600">{H_LABEL[hk]}</td>
                  {a ? (
                    <>
                      <td className="tnum py-1 text-right font-semibold" style={{ color: a.stock >= 0 ? '#15803D' : '#B91C1C' }}>
                        {signed(a.stock, 1)}
                      </td>
                      <td className="tnum py-1 text-right text-slate-600">{signed(mk?.change ?? null, 1)}</td>
                      <td className="tnum py-1 text-right font-bold" style={{ color: (mk?.beat_market ?? 0) >= 0 ? '#15803D' : '#B91C1C' }}>
                        {signed(mk?.beat_market ?? null, 1)}
                      </td>
                    </>
                  ) : (
                    <td colSpan={3} className="py-1 text-right text-grey">
                      {t.checks.after_reason ?? 'Too recent'}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {t.side === 'Sell' && t.checks.after['6m']?.verdict && <div className="mt-2 text-label font-semibold text-slate-600">6 months on: {t.checks.after['6m']!.verdict}</div>}
      </div>
    </div>
  );
}

/** Export the rows in view, with readable column names. */
function exportXlsx(rows: Trade[], m: 'smallcap250' | 'nifty50' | 'midcap150', ccy: 'inr' | 'usd', marketName: string) {
  const good = (g: boolean | null) => (g == null ? 'Unknown' : g ? 'Good' : 'Bad');
  const header = [
    'Date',
    'Stock',
    'Symbol',
    'Buy or sell',
    ccy === 'usd' ? 'Amount ($)' : 'Amount (₹)',
    'Quantity',
    'Average price (₹)',
    `Label (vs ${marketName})`,
    'Below / above 100-day average',
    'Below / above 200-day average',
    'Price tag (P/E)',
    'Price-to-book (P/B)',
    'Fear meter (VIX)',
    'Market in the 3 months before',
    'VIX',
    'Spot in 3-month range (0 = bottom, 100 = top)',
    'Spot band',
    ...(['3m', '6m', '12m'] as HorizonKey[]).flatMap((x) => [`Stock move after ${H_LABEL[x]} (%)`, `${marketName} move after ${H_LABEL[x]} (%)`, `Beat the market after ${H_LABEL[x]} (pts)`]),
    'New money',
    'Tags',
    'Own choice',
  ];
  const data = rows.map((t) => {
    const s = signsOf(t, m);
    return [
      { date: t.trade_date },
      t.name,
      t.company,
      t.side,
      Math.round((ccy === 'usd' ? t.value_usd : t.value_inr) * 100) / 100,
      t.qty,
      Math.round(t.avg_price * 100) / 100,
      t.label[m].text,
      good(s[0].good),
      good(s[1].good),
      good(s[2].good),
      good(s[3].good),
      good(s[4].good),
      good(s[5].good),
      t.checks.vix,
      t.checks.position,
      t.checks.position_band,
      ...(['3m', '6m', '12m'] as HorizonKey[]).flatMap((x) => {
        const a = t.checks.after[x];
        return [a?.stock ?? null, a?.markets[m]?.change ?? null, a?.markets[m]?.beat_market ?? null];
      }),
      t.new_money ? 'Yes' : 'No',
      t.tags.map((g) => g.text).join('; '),
      t.own_choice ? 'Yes' : 'No',
    ];
  });
  import('../../lib/xlsx').then(({ downloadXlsx }) =>
    downloadXlsx(`Beas trade book ${new Date().toISOString().slice(0, 10)}.xlsx`, 'Trade book', header, data, [12, 24, 12, 10, 14, 10, 14, 20, 16, 16, 14, 16, 14, 16, 8, 14, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 10, 28, 10])
  );
}
