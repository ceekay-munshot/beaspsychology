import { CalendarRange, BarChart3, Table2 } from 'lucide-react';
import { useAppState, type Ccy, type Measure, type Scope, type ViewMode } from '../lib/state';
import { Dropdown, Segmented, type Option } from './ui/Controls';
import { MARKET_COLOR, type MarketKey } from '../lib/palette';

const MARKET_OPTS: Option<MarketKey>[] = [
  { value: 'smallcap250', label: 'Nifty Smallcap 250', short: 'Smallcap', color: MARKET_COLOR.smallcap250 },
  { value: 'nifty50', label: 'Nifty 50', short: 'Nifty 50', color: MARKET_COLOR.nifty50 },
  { value: 'midcap150', label: 'Nifty Midcap 150', short: 'Midcap', color: MARKET_COLOR.midcap150 },
];

/**
 * Sticky global controls. Every view reads these through useFilteredTrades().
 * Desktop: one row (market on the right). Phone: two tidy full-width rows, no sideways scroll.
 */
export function ControlBar({ years }: { years: number[] }) {
  const { filters, setFilter } = useAppState();
  const yearOpts: Option[] = [{ value: 'all', label: 'All years' }, ...years.map((y) => ({ value: String(y), label: String(y) }))];
  return (
    <div className="flex flex-wrap items-center gap-2 py-2">
      <div className="flex w-full items-center gap-2 sm:contents">
        <Dropdown
          ariaLabel="Year"
          value={String(filters.year)}
          options={yearOpts}
          onChange={(v) => setFilter('year', v === 'all' ? 'all' : Number(v))}
          className="min-w-0 flex-1 sm:w-[132px] sm:flex-none"
          icon={<CalendarRange size={15} className="shrink-0 text-grey" />}
        />
        <Segmented<Scope>
          ariaLabel="Which trades"
          value={filters.scope}
          onChange={(v) => setFilter('scope', v)}
          options={[
            { value: 'all', label: 'All trades', short: 'All' },
            { value: 'own', label: 'Only our own decisions', short: 'Own' },
          ]}
          hint="Hides buys made with new investor money right after it arrived"
        />
        <Segmented<ViewMode>
          ariaLabel="Charts or tables"
          value={filters.view}
          onChange={(v) => setFilter('view', v)}
          options={[
            { value: 'charts', label: 'Charts', short: '', icon: BarChart3 },
            { value: 'tables', label: 'Tables', short: '', icon: Table2 },
          ]}
          hint="Show every card as a chart or as a table"
        />
      </div>
      <div className="flex w-full items-center gap-2 sm:contents">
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
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:ml-auto sm:flex-none">
          <span className="hidden text-label font-semibold uppercase tracking-wide text-grey lg:inline">Market</span>
          <Dropdown ariaLabel="Market" value={filters.market} options={MARKET_OPTS} onChange={(v) => setFilter('market', v)} className="min-w-0 flex-1 sm:w-[216px] sm:flex-none" />
        </div>
      </div>
    </div>
  );
}
