// Charts or tables: one switch at the top flips every card.
import type { ReactNode } from 'react';
import { useAppState } from '../../lib/state';

export type CardView = 'chart' | 'table';

/** Every card follows the one Charts | Tables switch at the top (cards no longer have their own). */
export function useCardView(): [CardView, (v: CardView) => void] {
  const { filters } = useAppState();
  return [filters.view === 'tables' ? 'table' : 'chart', () => undefined];
}

/** Cards no longer carry their own Chart | Table switch; kept so existing card headers need no change. */
export function CardViewToggle(_props: { value: CardView; onChange: (v: CardView) => void; compact?: boolean }) {
  return null;
}

/** Keeps the card about the same height whichever view is showing. */
export function ChartOrTable({ view, minHeight, chart, table }: { view: CardView; minHeight: number; chart: ReactNode; table: ReactNode }) {
  return <div style={{ minHeight }}>{view === 'chart' ? chart : table}</div>;
}
