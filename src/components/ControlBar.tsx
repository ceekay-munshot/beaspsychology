import { CalendarRange } from 'lucide-react';
import { useAppState, type Ccy, type Measure, type Scope } from '../lib/state';
import { Dropdown, Segmented, type Option } from './ui/Controls';
import { ScrollFade } from './ui/ScrollFade';
import { MARKET_COLOR, type MarketKey, C } from '../lib/palette';
import type { Meta } from '../lib/types';

const MARKET_OPTS: Option<MarketKey>[] = [
  { value: 'smallcap250', label: 'Nifty Smallcap 250', color: MARKET_COLOR.smallcap250 },
  { value: 'nifty50', label: 'Nifty 50', color: MARKET_COLOR.nifty50 },
  { value: 'midcap150', label: 'Nifty Midcap 150', color: MARKET_COLOR.midcap150 },
];

/** Sticky global controls. Every chart reads these through useFilteredTrades(). */
export function ControlBar({ years }: { years: number[]; meta?: Meta }) {
  const { filters, setFilter } = useAppState();
  const yearOpts: Option[] = [{ value: 'all', label: 'All years' }, ...years.map((y) => ({ value: String(y), label: String(y) }))];
  return (
    <ScrollFade>
    <div className="flex w-max min-w-full items-center gap-2 py-2">
      <Dropdown
        ariaLabel="Year"
        value={String(filters.year)}
        options={yearOpts}
        onChange={(v) => setFilter('year', v === 'all' ? 'all' : Number(v))}
        width={132}
        icon={<CalendarRange size={15} className="shrink-0 text-grey" />}
      />
      <Segmented<Scope>
        ariaLabel="Which trades"
        value={filters.scope}
        onChange={(v) => setFilter('scope', v)}
        options={[
          { value: 'all', label: 'All trades' },
          { value: 'own', label: 'Own choices' },
        ]}
        hint="Own choices hides buys made right after new investor money arrived"
      />
      <Segmented<Measure>
        ariaLabel="Count or amount"
        value={filters.measure}
        onChange={(v) => setFilter('measure', v)}
        options={[
          { value: 'count', label: 'Count' },
          { value: 'amount', label: 'Amount' },
        ]}
      />
      <Segmented<Ccy>
        ariaLabel="Currency"
        value={filters.ccy}
        onChange={(v) => setFilter('ccy', v)}
        options={[
          { value: 'inr', label: '₹' },
          { value: 'usd', label: '$' },
        ]}
      />
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <span className="hidden text-label font-semibold uppercase tracking-wide text-grey lg:inline" style={{ color: C.grey }}>
          Market
        </span>
        <Dropdown ariaLabel="Market" value={filters.market} options={MARKET_OPTS} onChange={(v) => setFilter('market', v)} width={200} />
      </div>
    </div>
    </ScrollFade>
  );
}
