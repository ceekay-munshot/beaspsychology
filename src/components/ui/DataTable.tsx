// THE table used by every card's Table view: plain column names, one row per thing, coloured chips and
// small data bars, sortable, sticky header, zebra rows, an optional totals row, ⓘ hints on headers,
// and at most ~12 rows before a "Show all" link.
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Info } from 'lucide-react';
import { C } from '../../lib/palette';
import { Hint } from './Controls';

export type Tone = 'good' | 'mixed' | 'bad' | 'neutral' | 'na' | 'buy' | 'sell';
export const TONE: Record<Tone, string> = { good: C.smart, mixed: C.mixed, bad: C.risky, neutral: C.brand, na: C.na, buy: C.buy, sell: C.sell };
/** Trade label (traffic light) → chip tone. */
export const LABEL_TONE: Record<string, Tone> = { green: 'good', amber: 'mixed', red: 'bad', not_enough_data: 'na' };
const TONE_TEXT: Record<Tone, string> = { good: '#15803D', mixed: '#B45309', bad: '#B91C1C', neutral: C.brand, na: C.slate, buy: '#047857', sell: '#BE123C' };

/** Small coloured chip: green good, amber mixed, red bad. */
export function Chip({ tone, children, solid = false }: { tone: Tone; children: ReactNode; solid?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-label font-semibold"
      style={solid ? { background: TONE[tone], color: '#fff' } : { background: `${TONE[tone]}1F`, color: TONE_TEXT[tone] }}
    >
      {children}
    </span>
  );
}

/** "What it means": a verdict chip with a mark and at most 6 plain words. */
export type MeaningKind = 'good' | 'bad' | 'same' | 'wait';
const MEANING: Record<MeaningKind, { tone: Tone; mark: string }> = {
  good: { tone: 'good', mark: '✅' },
  bad: { tone: 'bad', mark: '❌' },
  same: { tone: 'na', mark: '➖' },
  wait: { tone: 'na', mark: '⏳' },
};
export interface MeaningValue {
  v: MeaningKind;
  text: string;
}
export function Meaning({ v, text }: MeaningValue) {
  return (
    <Chip tone={MEANING[v].tone}>
      <span aria-hidden>{MEANING[v].mark}</span> {text}
    </Chip>
  );
}
/** The last column of every table. */
export function meaningCol<R>(fn: (r: R) => MeaningValue | null, info?: string): DCol<R> {
  return {
    key: 'meaning',
    header: 'What it means',
    info,
    cell: (r) => {
      const m = fn(r);
      return m ? <Meaning {...m} /> : <span className="text-grey">—</span>;
    },
  };
}

/** A number with a quieter second part, e.g. "45%" + "142 of 361". */
export function Num({ main, sub, color }: { main: ReactNode; sub?: ReactNode; color?: string }) {
  return (
    <span className="tnum inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <span className="font-bold" style={{ color: color ?? C.ink }}>
        {main}
      </span>
      {sub != null && <span className="text-label text-grey">{sub}</span>}
    </span>
  );
}

export interface DCol<R> {
  key: string;
  header: string;
  /** one plain line, shown when hovering the ⓘ next to the header */
  info?: string;
  align?: 'left' | 'right' | 'center';
  /** enables sorting on this column */
  sort?: (r: R) => number | string | null;
  cell: (r: R) => ReactNode;
  /** a small data bar behind the cell content */
  bar?: { value: (r: R) => number | null; max: number; color: string | ((r: R) => string) };
  total?: ReactNode;
  width?: number | string;
}

const alignCls = { left: 'text-left', right: 'text-right', center: 'text-center' } as const;

export function DataTable<R>({
  columns,
  rows,
  rowKey,
  maxRows = 12,
  initialSort,
  onRowClick,
  rowId,
  minHeight,
  empty = 'Nothing to show for these filters',
  ariaLabel,
}: {
  columns: DCol<R>[];
  rows: R[];
  rowKey: (r: R) => string;
  maxRows?: number;
  initialSort?: { key: string; dir: 1 | -1 };
  onRowClick?: (r: R) => void;
  /** optional element id per row, so an insight link can jump to it */
  rowId?: (r: R) => string;
  minHeight?: number;
  empty?: string;
  ariaLabel?: string;
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const [all, setAll] = useState(false);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sort) return rows;
    return [...rows].sort((a, b) => {
      const va = col.sort!(a);
      const vb = col.sort!(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return sort.dir * (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb)));
    });
  }, [rows, sort, columns]);
  const shown = all ? sorted : sorted.slice(0, maxRows);
  const hasTotals = columns.some((c) => c.total != null);
  // the header row sticks only while the table box itself scrolls ("Show all")
  const scrolls = all && sorted.length > maxRows;

  return (
    <div style={minHeight ? { minHeight } : undefined}>
      <div className="thin-scroll relative isolate z-0 overflow-auto rounded-xl border border-black/[0.06]" style={scrolls ? { maxHeight: 560 } : undefined}>
        <table className="w-full border-collapse text-body" aria-label={ariaLabel}>
          <thead className={`${scrolls ? 'sticky top-0 z-[2]' : ''} text-white`} style={{ background: C.deep }}>
            <tr>
              {columns.map((c, ci) => {
                const active = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    onClick={() => c.sort && setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === 1 ? -1 : 1 } : { key: c.key, dir: -1 }))}
                    className={`whitespace-nowrap px-3 py-2 text-label font-semibold uppercase tracking-wide ${alignCls[c.align ?? 'left']} ${c.sort ? 'cursor-pointer select-none hover:bg-white/10' : ''} ${ci === 0 ? 'sticky left-0 z-[3]' : ''}`}
                    style={{ width: c.width, background: ci === 0 ? C.deep : undefined }}
                  >
                    <span className={`inline-flex items-center gap-1 ${c.align === 'right' ? 'flex-row-reverse' : ''}`}>
                      <span className="max-w-[10rem] whitespace-normal leading-tight">{c.header}</span>
                      {c.info && (
                        <Hint text={c.info}>
                          <Info size={12} className="opacity-70" aria-label={c.info} />
                        </Hint>
                      )}
                      {c.sort && (active ? sort!.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} /> : <ArrowUpDown size={10} className="opacity-40" />)}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => {
              const bg = i % 2 ? '#F8FAFC' : '#FFFFFF';
              return (
                <tr key={rowKey(r)} id={rowId?.(r)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={`transition-colors ${onRowClick ? 'cursor-pointer hover:bg-brand/[0.06]' : ''}`} style={{ background: bg }}>
                  {columns.map((c, ci) => {
                    const v = c.bar?.value(r);
                    const w = v != null && c.bar!.max > 0 ? Math.max(0, Math.min(100, (Math.abs(v) / c.bar!.max) * 100)) : 0;
                    const color = c.bar ? (typeof c.bar.color === 'function' ? c.bar.color(r) : c.bar.color) : '';
                    return (
                      <td key={c.key} className={`relative px-3 py-1.5 align-middle ${alignCls[c.align ?? 'left']} ${ci === 0 ? 'sticky left-0 z-[1]' : ''}`} style={ci === 0 ? { background: bg } : undefined}>
                        {c.bar ? (
                          // a small bar in a fixed track, right next to the number
                          <span className={`inline-flex items-center gap-2 ${c.align === 'right' ? 'justify-end' : ''}`}>
                            <span aria-hidden className="relative h-2 w-12 shrink-0 overflow-hidden rounded-full bg-slate-100 sm:w-16">
                              {w > 0 && <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${w}%`, minWidth: 3, background: color, opacity: 0.8 }} />}
                            </span>
                            <span className="min-w-[3.25rem] text-right">{c.cell(r)}</span>
                          </span>
                        ) : (
                          c.cell(r)
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {!shown.length && (
              <tr>
                <td colSpan={columns.length} className="px-3 py-8 text-center text-grey">
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
          {hasTotals && shown.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-black/10 bg-slate-50 font-bold">
                {columns.map((c, ci) => (
                  <td key={c.key} className={`px-3 py-2 ${alignCls[c.align ?? 'left']} ${ci === 0 ? 'sticky left-0 z-[1] bg-slate-50' : ''}`}>
                    {c.total ?? ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {sorted.length > maxRows && (
        <button onClick={() => setAll((a) => !a)} className="mt-2 text-body font-semibold text-brand hover:underline">
          {all ? 'Show fewer' : `Show all ${sorted.length} rows`}
        </button>
      )}
    </div>
  );
}
