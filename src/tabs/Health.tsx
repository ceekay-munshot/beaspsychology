// Internal data-health page (#/health). Not linked in the navigation.
import { Stethoscope, CheckCircle2, XCircle, Hash, Database, ArrowLeftRight, Sparkles, AlertTriangle, Scale, ArrowLeft, Divide, Tag, ShieldCheck } from 'lucide-react';
import type { AppData, Coverage, PriceFactor } from '../lib/types';
import { C } from '../lib/palette';
import { dateLabel, num, usd, relativeTime, pct1 } from '../lib/format';
import { Badge, Card, CardHeader, PageHeader } from '../components/ui/Card';
import { Table, type Column } from '../components/ui/Table';
import { useAppState } from '../lib/state';
import { plainTag } from '../lib/words';

const TRIAL: { key: string; label: string; trial: number; unit?: string }[] = [
  { key: 'buys_above_100d', label: 'Buys above 100-day average', trial: 42 },
  { key: 'sells_above_200d', label: 'Sells above 200-day average', trial: 64 },
  { key: 'sells_pe_above_3y', label: 'Sells when the stock was expensive vs its last 3 years (P/E)', trial: 77 },
  { key: 'buys_vix_above_15', label: 'Buys when the market was nervous (VIX above 15)', trial: 56 },
  { key: 'sells_vix_above_15', label: 'Sells when the market was nervous (VIX above 15)', trial: 20 },
  { key: 'normal_day_vix_above_15', label: 'Random days when the market was nervous', trial: 38 },
  { key: 'new_money_buys', label: 'Buys with new investor money (count)', trial: 116, unit: '' },
];

export default function Health({ data }: { data: AppData }) {
  const { meta } = data;
  const { navigate } = useAppState();
  const c = meta.counts;

  const cols: Column<Coverage>[] = [
    {
      key: 'name',
      header: 'Company',
      sticky: true,
      sortValue: (r) => r.name,
      render: (r) => (
        <div className="min-w-[132px]">
          <div className="font-semibold text-ink">{r.name}</div>
          <div className="text-label text-grey">
            {r.symbol}
            {r.isins.length > 1 ? ` · ${r.isins.length} ISINs` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'exchange',
      header: 'Prices from',
      sortValue: (r) => r.exchange,
      render: (r) => (
        <Badge color={r.exchange === 'NSE' ? C.brand : r.exchange === 'none' ? C.risky : C.vix}>
          {r.exchange === 'NSE+BSE' ? `BSE + NSE` : r.exchange}
        </Badge>
      ),
    },
    { key: 'price_from', header: 'History starts', sortValue: (r) => r.price_from ?? '', render: (r) => <span className="tnum whitespace-nowrap">{dateLabel(r.price_from)}</span> },
    { key: 'first_trade', header: 'First trade', sortValue: (r) => r.first_trade ?? '', render: (r) => <span className="tnum whitespace-nowrap">{dateLabel(r.first_trade)}</span> },
    { key: 'pe', header: 'P/E history points', align: 'right', sortValue: (r) => r.pe_points, render: (r) => <span className="tnum">{num(r.pe_points)}</span> },
    { key: 'pb', header: 'Price-to-book history points', align: 'right', sortValue: (r) => r.pb_points, render: (r) => <span className="tnum">{num(r.pb_points)}</span> },
    {
      key: 'decisions',
      header: 'Decisions',
      align: 'right',
      sortValue: (r) => r.decisions,
      render: (r) => (
        <span className="tnum whitespace-nowrap">
          <span style={{ color: C.buy }}>{r.buys}</span> · <span style={{ color: C.sell }}>{r.sells}</span>
        </span>
      ),
    },
    {
      key: 'answered',
      header: 'Signs we could check',
      align: 'right',
      sortValue: (r) => r.checks_answered_pct,
      heat: (r) => (r.checks_answered_pct == null ? null : r.checks_answered_pct / 100),
      heatColor: C.smart,
      render: (r) => <span className="tnum font-semibold">{pct1(r.checks_answered_pct)}</span>,
    },
    {
      key: 'notes',
      header: 'Notes',
      render: (r) => {
        const notes: string[] = [];
        if (r.bse_days_added) notes.push(`${num(r.bse_days_added)} BSE days before NSE (${dateLabel(r.nse_from)})`);
        if (r.prelisting_trades) notes.push(`${r.prelisting_trades} bought before listing`);
        if (r.splits.length) notes.push(`Splits: ${r.splits.join('; ')}`);
        if (r.valuation_basis && r.valuation_basis !== 'consolidated/consolidated') {
          const [pe, pb] = r.valuation_basis.split('/').map((b) => (b.startsWith('standalone (') ? 'standalone, longer history' : b));
          notes.push(pe === pb ? `Profit figures: ${pe}` : `P/E from ${pe}; price-to-book from ${pb}`);
        }
        return <span className="block min-w-[200px] text-label text-grey">{notes.join(' · ') || '—'}</span>;
      },
    },
  ];

  const allOk = meta.validation.every((v) => v.ok);

  return (
    <div>
      <PageHeader
        icon={Stethoscope}
        title="Data health"
        subtitle={`${meta.source_file} · built ${relativeTime(meta.generated_at)} in ${meta.build_seconds}s`}
        color={allOk ? C.smart : C.risky}
        right={
          <button onClick={() => navigate('checklist')} className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3 py-2 text-ctl font-semibold text-slate-700 shadow-sm hover:border-brand/40">
            <ArrowLeft size={14} /> Back to dashboard
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {meta.validation.map((v) => (
          <span
            key={v.key}
            title={v.detail}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-body font-semibold"
            style={{ borderColor: `${v.ok ? C.smart : C.risky}40`, background: `${v.ok ? C.smart : C.risky}12`, color: v.ok ? '#15803D' : '#B91C1C' }}
          >
            {v.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
            {v.label}
            <span className="tnum font-normal opacity-80">· {v.detail}</span>
          </span>
        ))}
        {meta.excel_exceptions && <Badge color={C.grey}>{meta.excel_exceptions}</Badge>}
      </div>

      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader icon={Hash} title="Counts" subtitle={meta.period?.raw ?? ''} />
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-body">
            {[
              ['Sheet rows', num(c.sheet_rows)],
              ['Transactions', num(c.transactions)],
              ['Buy / sell / currency rows', `${c.buy_fills} / ${c.sell_fills} / ${c.spotfx}`],
              ['Share codes (ISIN) → companies', `${c.isins} → ${c.companies}`],
              ['Decisions', num(c.decisions)],
              ['Buys / Sells', `${c.buy_decisions} / ${c.sell_decisions}`],
              ['Total amount in the file', usd(c.book_amount_total) + ` (${num(c.book_amount_total, 2)})`],
              ['Trades', `${dateLabel(meta.first_trade)} → ${dateLabel(meta.trades_till)}`],
              ['Prices as of', dateLabel(meta.prices_as_of)],
            ].map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-grey">{k}</dt>
                <dd className="tnum text-right font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card>
          <CardHeader icon={ArrowLeftRight} title="Investor money in and out" subtitle="From the currency exchange rows (SpotFX)" accent={C.midcap150} />
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-body">
            {[
              ['Money in', `${meta.flows.in_count} × · ${usd(meta.flows.in_usd)}`],
              ['Money out', `${meta.flows.out_count} × · ${usd(meta.flows.out_usd)}`],
              ['Buys with new investor money', num(meta.flows.new_money_buys)],
              ['Sells forced by investors taking money out', num(meta.flows.withdrawal_sells)],
              ['Our own decisions', num(meta.flows.own_choice_decisions)],
            ].map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-grey">{k}</dt>
                <dd className="tnum text-right font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          {meta.flows.withdrawal_sells === 0 && (
            <p className="mt-4 flex items-center gap-2 rounded-xl px-3 py-2 text-body font-semibold" style={{ background: `${C.smart}14`, color: '#15803D' }}>
              <ShieldCheck size={15} className="shrink-0" /> No sells were forced by investors taking money out
            </p>
          )}
        </Card>

        <Card>
          <CardHeader icon={Sparkles} title="Sectors" subtitle="Sorted into sectors by Claude (Amazon Bedrock)" accent="#14B8A6" />
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-body">
            {[
              ['Status', meta.themes.status === 'pending' ? 'Being prepared' : meta.themes.status],
              ['Model used', meta.themes.model ?? '—'],
              ['Sectors', num(meta.themes.theme_count)],
              ['Rows checked by a human', `${meta.themes.rows_checked_by_human} of ${meta.themes.rows_total}`],
              ['Waiting to be sorted', num(meta.themes.tagging?.waiting ?? 0)],
            ].map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-grey">{k}</dt>
                <dd className="truncate text-right font-semibold text-ink" title={String(v)}>
                  {v}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <Card className="mb-4">
        <CardHeader icon={Scale} title="Compared with the earlier trial" subtitle="Small gaps expected: BSE prices now cover 38 more trades" accent={C.violet} />
        <Table
          dense
          rows={TRIAL}
          getKey={(r) => r.key}
          columns={[
            { key: 'label', header: 'What we counted', render: (r) => <span className="font-semibold text-ink">{r.label}</span> },
            { key: 'ours', header: 'Now', align: 'right', render: (r) => <span className="tnum font-semibold">{fmtTrial(meta.trial[r.key], r.unit)}</span> },
            { key: 'trial', header: 'Trial', align: 'right', render: (r) => <span className="tnum">{fmtTrial(r.trial, r.unit)}</span> },
            {
              key: 'gap',
              header: 'Gap',
              align: 'right',
              render: (r) => {
                const v = meta.trial[r.key];
                if (v == null) return '—';
                const g = v - r.trial;
                const big = r.unit === '' ? Math.abs(g) > 10 : Math.abs(g) > 5;
                return <Badge color={big ? C.mixed : C.smart}>{`${g >= 0 ? '+' : ''}${g.toFixed(1)}${r.unit ?? ' pts'}`}</Badge>;
              },
            },
          ]}
        />
      </Card>

      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader icon={Divide} title="Price fixes (splits and bonus shares)" subtitle="Every fix applied to the file’s trade prices" accent={C.vix} />
          <Table<PriceFactor>
            dense
            rows={meta.price_factors}
            getKey={(r) => `${r.symbol}-${r.date}-${r.kind}`}
            empty="No price factors were needed."
            columns={[
              {
                key: 'stock',
                header: 'Stock',
                render: (r) => (
                  <div className="min-w-[110px]">
                    <div className="font-semibold text-ink">{r.name}</div>
                    <div className="text-label text-grey">{r.symbol}</div>
                  </div>
                ),
              },
              { key: 'date', header: 'Date', render: (r) => <span className="tnum whitespace-nowrap">{dateLabel(r.date)}</span> },
              {
                key: 'factor',
                header: 'Multiplied by',
                align: 'right',
                render: (r) => (
                  <span className="tnum whitespace-nowrap font-semibold">
                    ÷{fmtFactor(r.factor)}
                    {r.yahoo_factor != null && r.yahoo_factor !== r.factor && <span className="ml-1 font-normal text-grey line-through">÷{fmtFactor(r.yahoo_factor)}</span>}
                  </span>
                ),
              },
              {
                key: 'reason',
                header: 'Reason',
                render: (r) => (
                  <div className="min-w-[220px]">
                    <Badge color={r.kind === 'yahoo' ? C.grey : C.vix}>{r.kind === 'yahoo' ? 'From Yahoo' : r.kind === 'corrected' ? 'Corrected by us' : 'Rescaled to BSE prices'}</Badge>
                    <div className="mt-1 text-label text-grey">{r.reason}</div>
                  </div>
                ),
              },
              { key: 'n', header: 'Trades', align: 'right', render: (r) => <span className="tnum">{r.trades_adjusted}</span> },
            ]}
          />
        </Card>

        <Card>
          <CardHeader icon={Tag} title="Tagged trades" subtitle="Explained, not removed" accent={C.pink} />
          {meta.tagged_trades.length ? (
            <ul className="space-y-2">
              {meta.tagged_trades.map((t) => (
                <li key={t.id} className="rounded-xl border border-black/[0.06] px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{t.name}</span>
                    <span className="tnum text-label text-grey">{dateLabel(t.date)}</span>
                  </div>
                  {t.tags.map((g) => (
                    <Badge key={g.text} color={g.kind === 'ipo' ? C.violet : C.pink} className="mt-1">
                      {plainTag(g.kind, g.text)}
                    </Badge>
                  ))}
                  <div className="mt-1 text-label text-grey">
                    {t.side === 'Buy' ? 'Buy' : 'Sell'} · {t.own_choice ? 'kept in “Only our own decisions”' : 'hidden in “Only our own decisions”'}
                    {t.price_vs_close != null ? ` · ${t.price_vs_close > 0 ? '+' : ''}${t.price_vs_close}% vs that day’s closing price` : ' · signs left blank'}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body text-grey">No tagged trades.</p>
          )}
        </Card>
      </div>

      <Card className="mb-4">
        <CardHeader icon={Database} title="Coverage by company" subtitle="Where prices and profit history come from" />
        <Table rows={meta.coverage} getKey={(r) => r.symbol} columns={cols} initialSort={{ key: 'decisions', dir: 'desc' }} maxHeight={560} dense />
      </Card>

      <Card>
        <CardHeader icon={AlertTriangle} title={`Warnings (${meta.warnings.length})`} accent={meta.warnings.length ? C.mixed : C.smart} />
        {meta.warnings.length ? (
          <ul className="space-y-2">
            {meta.warnings.map((w, i) => (
              <li key={i} className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-body text-amber-900">
                <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-500" />
                <span>{w}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body text-grey">No warnings.</p>
        )}
      </Card>
    </div>
  );
}

function fmtFactor(f: number) {
  return Number.isInteger(f) ? String(f) : f.toFixed(2);
}

function fmtTrial(v: number | null | undefined, unit?: string) {
  if (v == null) return '—';
  return unit === '' ? num(v) : `${v.toFixed(1)}%`;
}
