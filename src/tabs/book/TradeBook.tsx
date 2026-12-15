import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Table2, Search, Download, ChevronDown, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown, ListChecks, ShoppingBag, HandCoins, Check, X as XIcon, Minus } from 'lucide-react';
import type { AppData, HorizonKey, Trade } from '../../lib/types';
import { useAppState, useFilteredTrades } from '../../lib/state';
import { C, MARKET_COLOR } from '../../lib/palette';
import { BAND_NAME, KIND_COLOR, NEW_MONEY, kindInk, labelKind, labelName, plainTag, vsMarketShort, type BandKey } from '../../lib/words';
import { BAND } from '../../lib/dataKeys';
import { Meaning, type MeaningValue } from '../../components/ui/DataTable';
import { dateLabel, inr, money, num, pct0 } from '../../lib/format';
import { signed } from '../../lib/metrics';
import { signsOf, type Sign } from '../../lib/signs';
import { Card, CardHeader } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { Segmented } from '../../components/ui/Controls';
import { FloatingTooltip, type TipContent } from '../../components/charts/ChartBase';

type Kind = 'good' | 'mixed' | 'bad' | 'na';
type TagKey = 'new' | 'ipo' | 'deal';
const KIND_OF: Record<string, Kind> = { green: 'good', amber: 'mixed', red: 'bad', not_enough_data: 'na' };
const KINDS: { key: Kind; label: string; color: string }[] = [
  { key: 'good', label: 'Good time', color: KIND_COLOR.good },
  { key: 'mixed', label: 'Mixed', color: KIND_COLOR.mixed },
  { key: 'bad', label: 'Bad time', color: KIND_COLOR.bad },
  { key: 'na', label: 'Not enough data', color: KIND_COLOR.na },
];
const TAGS: { key: TagKey; label: string; color: string }[] = [
  { key: 'new', label: NEW_MONEY, color: C.brand },
  { key: 'ipo', label: 'Bought before it was listed', color: C.violet },
  { key: 'deal', label: 'Special deal', color: C.pink },
];
const SHORT_KIND: Record<string, string> = { good: 'Good time', mixed: 'Mixed', bad: 'Bad time', na: 'Not enough data', ipo: 'Before listing' };
const H_LABEL: Record<HorizonKey, string> = { '3m': '3 months', '6m': '6 months', '12m': '12 months' };
const RANGE: Record<BandKey, { label: string; color: string }> = {
  [BAND.low]: { label: 'Close to low', color: C.buy },
  [BAND.mid]: { label: 'In between', color: C.mixed },
  [BAND.high]: { label: 'Close to high', color: C.sell },
};

function tagsOf(t: Trade): TagKey[] {
  const out: TagKey[] = [];
  if (t.new_money) out.push('new');
  if (t.tags.some((g) => g.kind === 'ipo')) out.push('ipo');
  if (t.tags.some((g) => g.kind === 'special_deal')) out.push('deal');
  return out;
}

type SortKey = 'date' | 'stock' | 'side' | 'amount' | 'qty' | 'price' | 'label' | 'range' | 'after';

export default function TradeBook({ data, embedded = false }: { data: AppData; embedded?: boolean }) {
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
        case 'range':
          return t.checks.position ?? -1;
        case 'after':
          return (t.side === 'Buy' ? t.checks.after[h]?.markets[m]?.beat_market : t.checks.after[h] ? -t.checks.after[h]!.stock : null) ?? -1e9;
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
  const goodPct = list.length ? (list.filter((t) => t.label[m].label === 'green').length / list.length) * 100 : null;
  const banner = list.length ? `${num(list.length)} trades in view, ${pct0(goodPct)} at a good time` : 'No trades match these filters';

  const head = (key: SortKey, label: string, align: 'left' | 'right' | 'center' = 'left', extraCls = '') => (
    <th
      onClick={() => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'stock' ? 1 : -1 }))}
      className={`cursor-pointer select-none px-1.5 py-2 text-label font-semibold uppercase tracking-wide hover:bg-white/10 text-${align} ${extraCls}`}
      style={extraCls.includes('sticky') ? { background: C.deep } : undefined}
    >
      <span className={`inline-flex items-center gap-1 ${align === 'right' ? 'flex-row-reverse' : ''}`}>
        <span className="max-w-[8.5rem] leading-tight">{label}</span>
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
        lead: s.good == null ? 'This sign couldn’t be checked for this trade.' : `This sign said ${s.good ? 'go' : 'wait'} for this ${t.side.toLowerCase()}.`,
        rows: [],
        note: s.detail,
      },
    });

  return (
    <div>
      {!embedded && <AnswerBanner tab="book" text={banner} />}
      {!embedded && (
      <ChipStrip>
        <Chip icon={ListChecks} value={num(list.length)} label="trades shown" color={C.violet} />
        <Chip icon={ShoppingBag} value={money(bought, filters.ccy)} label="bought" color={C.buy} />
        <Chip icon={HandCoins} value={money(sold, filters.ccy)} label="sold" color={C.sell} />
      </ChipStrip>
      )}

      <Card>
        <CardHeader
          icon={Table2}
          accent={C.violet}
          title={embedded ? `All trades · ${num(list.length)} shown` : 'Every decision'}
          subtitle="Click a row for the details, the signs and what happened after"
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
                { value: '3m', label: '3 months' },
                { value: '6m', label: '6 months' },
                { value: '12m', label: '12 months' },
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

        <div ref={box} className="thin-scroll relative isolate z-0 max-h-[620px] overflow-auto rounded-xl border border-black/[0.06]" onMouseLeave={() => setTip(null)} onScroll={() => setTip(null)}>
          <table className="w-full min-w-[1080px] border-collapse text-body">
            <thead className="sticky top-0 z-10 text-white" style={{ background: C.deep }}>
              <tr>
                <th className="hidden w-7 sm:table-cell" />
                {head('date', 'Date', 'left', 'hidden sm:table-cell')}
                {head('stock', 'Stock', 'left', 'sticky left-0 z-[11] sm:static')}
                {head('side', 'Buy or sell')}
                {head('amount', 'Amount', 'right')}
                {head('qty', 'Shares', 'right')}
                {head('price', 'Price', 'right')}
                {head('label', 'Timing score')}
                <th className="whitespace-nowrap px-2 py-2 text-left text-label font-semibold uppercase tracking-wide" title="The 6 signs: 100-day average, 200-day average, expensive or cheap (P/E), expensive or cheap (price-to-book), market mood, market in the last 3 months. ✓ = said go, ✗ = said wait">
                  The 6 signs
                </th>
                {head('range', 'Where was the price?')}
                {head('after', `How did it do after ${H_LABEL[h]}?`, 'right')}
                <th className="px-2 py-2 text-left text-label font-semibold uppercase tracking-wide">What it means</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((t, i) => {
                const lab = t.label[m];
                const lk = labelKind(lab);
                const vColor = kindInk(lk);
                const a = t.checks.after[h];
                const beat = a?.markets[m]?.beat_market ?? null;
                const isOpen = open === t.id;
                const band = t.checks.position_band ? RANGE[t.checks.position_band as BandKey] : null;
                return (
                  <Fragment key={t.id}>
                    <tr
                      id={`row-${t.id}`}
                      onClick={() => set({ open: isOpen ? null : t.id })}
                      className="cursor-pointer transition-colors hover:bg-brand/[0.05]"
                      style={{ background: isOpen ? `${C.violet}12` : i % 2 ? '#F8FAFC' : '#FFFFFF' }}
                    >
                      <td className="hidden pl-2 text-grey sm:table-cell">{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                      <td className="tnum hidden whitespace-nowrap px-1.5 py-1.5 text-slate-600 sm:table-cell">{dateLabel(t.trade_date)}</td>
                      {/* on phones the stock column stays pinned and carries the date */}
                      <td className="sticky left-0 z-[1] max-w-[180px] px-1.5 py-1.5 sm:static" style={{ background: isOpen ? '#F3F0FF' : i % 2 ? '#F8FAFC' : '#FFFFFF' }}>
                        <div className="truncate font-semibold text-ink">{t.name}</div>
                        <div className="tnum text-label text-grey sm:hidden">{dateLabel(t.trade_date)}</div>
                        {tagsOf(t).length > 0 && (
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {tagsOf(t).map((k) => {
                              const g = TAGS.find((x) => x.key === k)!;
                              return (
                                <span key={k} className="whitespace-nowrap rounded-md px-1.5 py-0.5 text-label font-semibold" style={{ background: `${g.color}1A`, color: g.color }}>
                                  {g.label}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td className="px-1.5 py-1.5">
                        <span className="rounded-md px-1.5 py-0.5 text-label font-bold text-white" style={{ background: t.side === 'Buy' ? C.buy : C.sell }}>
                          {t.side}
                        </span>
                      </td>
                      <td className="tnum whitespace-nowrap px-1.5 py-1.5 text-right font-semibold text-ink">{money(amountOf(t), filters.ccy)}</td>
                      <td className="tnum whitespace-nowrap px-1.5 py-1.5 text-right text-slate-600">{num(t.qty)}</td>
                      <td className="tnum whitespace-nowrap px-1.5 py-1.5 text-right text-slate-600">{inr(t.avg_price)}</td>
                      <td className="whitespace-nowrap px-1.5 py-1.5">
                        <span className="rounded-full px-2 py-0.5 text-label font-semibold" style={{ background: `${vColor}22`, color: lk === 'ipo' || lk === 'na' ? C.slate : vColor }} title={labelName(lab, t.side)}>
                          {SHORT_KIND[lk]}
                        </span>
                      </td>
                      <td className="px-1.5 py-1.5">
                        <span className="flex gap-0.5">
                          {signsOf(t, m).map((s) => (
                            <span
                              key={s.key}
                              onMouseEnter={(e) => showTip(e, s, t)}
                              onMouseMove={(e) => showTip(e, s, t)}
                              onMouseLeave={() => setTip(null)}
                              className="grid h-5 w-5 place-items-center rounded"
                              style={{ background: s.good == null ? '#F1F5F9' : s.good ? `${C.smart}22` : `${C.risky}1C`, color: s.good == null ? C.na : s.good ? '#15803D' : '#B91C1C' }}
                              aria-label={`${s.short}: ${s.good == null ? 'not known' : s.good ? 'said go' : 'said wait'}`}
                            >
                              {s.good == null ? <Minus size={11} strokeWidth={3} /> : s.good ? <Check size={11} strokeWidth={3} /> : <XIcon size={11} strokeWidth={3} />}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-1.5 py-1.5">
                        {band ? (
                          <span className="rounded-md px-1.5 py-0.5 text-label font-semibold" style={{ background: `${band.color}1C`, color: band.color }}>
                            {band.label}
                          </span>
                        ) : (
                          <span className="text-grey">—</span>
                        )}
                      </td>
                      <td className="tnum whitespace-nowrap px-1.5 py-1.5 text-right font-bold" style={{ color: !a ? C.na : (t.side === 'Buy' ? (beat ?? 0) >= 0 : a.stock < 0) ? '#15803D' : '#B91C1C' }}>
                        {!a ? 'Too recent' : t.side === 'Buy' ? vsMarketShort(beat) : `${a.stock < 0 ? 'Fell' : 'Rose'} ${Math.abs(a.stock).toFixed(0)}%`}
                      </td>
                      <td className="whitespace-nowrap px-1.5 py-1.5">
                        <Meaning {...tradeMeaning(t.side, beat, a?.stock ?? null, !!a)} />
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

/** A trade's result in plain words (buys vs the market; sells: did the stock fall after?). */
function tradeMeaning(side: 'Buy' | 'Sell', beat: number | null, after: number | null, judged: boolean): MeaningValue {
  if (!judged) return { v: 'wait', text: 'Too recent to tell' };
  if (side === 'Buy') {
    if (beat == null) return { v: 'wait', text: 'Too recent to tell' };
    return beat > 5 ? { v: 'good', text: 'Did better than the market' } : beat < -5 ? { v: 'bad', text: 'Did worse than the market' } : { v: 'same', text: 'Same as the market' };
  }
  return after != null && after < 0 ? { v: 'good', text: 'Sold before a fall' } : { v: 'bad', text: 'Sold too early' };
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
        <div className="mb-2 text-label font-semibold uppercase tracking-wide text-grey">Each part of the order</div>
        <table className="w-full text-body">
          <thead>
            <tr className="text-label text-grey">
              <th className="pb-1 text-left font-semibold">Ref no.</th>
              <th className="pb-1 text-right font-semibold">Shares</th>
              <th className="pb-1 text-right font-semibold">Price</th>
              <th className="pb-1 text-right font-semibold">Completed</th>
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
          {t.tags.map((g) => ` · ${plainTag(g.kind, g.text)}`)}
          {t.new_money && t.flow_link ? ` · ${money(t.flow_link.usd, 'usd')} of new investor money arrived on ${dateLabel(t.flow_link.date)}` : ''}
        </div>
      </div>
      <div>
        <div className="mb-2 text-label font-semibold uppercase tracking-wide text-grey">The 6 signs on {dateLabel(t.trade_date)}</div>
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
        <div className="mb-2 text-label font-semibold uppercase tracking-wide text-grey">What happened after</div>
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
              <th className="pb-1 text-right font-semibold">Better or worse</th>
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
                        {vsMarketShort(mk?.beat_market ?? null, 1)}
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
  const good = (g: boolean | null) => (g == null ? 'Not known' : g ? 'Said go' : 'Said wait');
  const header = [
    'Date',
    'Stock',
    'Symbol',
    'Buy or sell',
    ccy === 'usd' ? 'Amount ($)' : 'Amount (₹)',
    'Quantity',
    'Average price (₹)',
    `Timing score (vs ${marketName})`,
    'Sign: price vs 100-day average',
    'Sign: price vs 200-day average',
    'Sign: expensive or cheap (P/E)',
    'Sign: expensive or cheap (price-to-book)',
    'Sign: market mood (nervous or calm)',
    'Sign: market in the last 3 months',
    'Market fear gauge (VIX)',
    '% up from the lowest price (3 months either side)',
    'Where was the price?',
    ...(['3m', '6m', '12m'] as HorizonKey[]).flatMap((x) => [`Stock move after ${H_LABEL[x]} (%)`, `${marketName} move after ${H_LABEL[x]} (%)`, `Better (+) or worse (−) than the market after ${H_LABEL[x]} (points)`]),
    NEW_MONEY,
    'Notes',
    'Our own decision',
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
      labelName(t.label[m], t.side),
      good(s[0].good),
      good(s[1].good),
      good(s[2].good),
      good(s[3].good),
      good(s[4].good),
      good(s[5].good),
      t.checks.vix,
      t.checks.position,
      t.checks.position_band ? BAND_NAME[t.checks.position_band as BandKey] : null,
      ...(['3m', '6m', '12m'] as HorizonKey[]).flatMap((x) => {
        const a = t.checks.after[x];
        return [a?.stock ?? null, a?.markets[m]?.change ?? null, a?.markets[m]?.beat_market ?? null];
      }),
      t.new_money ? 'Yes' : 'No',
      t.tags.map((g) => plainTag(g.kind, g.text)).join('; '),
      t.own_choice ? 'Yes' : 'No',
    ];
  });
  import('../../lib/xlsx').then(({ downloadXlsx }) =>
    downloadXlsx(`Beas all trades ${new Date().toISOString().slice(0, 10)}.xlsx`, 'All trades', header, data, [12, 24, 12, 10, 14, 10, 14, 20, 16, 16, 14, 16, 14, 16, 8, 14, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 10, 28, 10])
  );
}
