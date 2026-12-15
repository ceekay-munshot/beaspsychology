// Per-card "Chart | Table" switch. Each card starts at the global Charts | Tables value and can be
// flipped on its own; changing the global value resets every card to it.
import { useEffect, useState, type ReactNode } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import { useAppState } from '../../lib/state';
import { Segmented } from './Controls';

export type CardView = 'chart' | 'table';

export function useCardView(): [CardView, (v: CardView) => void] {
  const { filters } = useAppState();
  const global: CardView = filters.view === 'tables' ? 'table' : 'chart';
  const [local, setLocal] = useState<CardView | null>(null);
  useEffect(() => setLocal(null), [global]);
  return [local ?? global, setLocal];
}

export function CardViewToggle({ value, onChange, compact = false }: { value: CardView; onChange: (v: CardView) => void; compact?: boolean }) {
  return (
    <Segmented<CardView>
      size="sm"
      iconOnly={compact}
      ariaLabel="Chart or table"
      value={value}
      onChange={onChange}
      options={[
        { value: 'chart', label: 'Chart', short: '', icon: BarChart3 },
        { value: 'table', label: 'Table', short: '', icon: Table2 },
      ]}
    />
  );
}

/** Keeps the card about the same height whichever view is showing. */
export function ChartOrTable({ view, minHeight, chart, table }: { view: CardView; minHeight: number; chart: ReactNode; table: ReactNode }) {
  return <div style={{ minHeight }}>{view === 'chart' ? chart : table}</div>;
}
