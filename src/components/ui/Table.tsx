import { useMemo, useState, type ReactNode } from 'react';
import { ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { C } from '../../lib/palette';

export interface Column<Row> {
  key: string;
  header: ReactNode;
  align?: 'left' | 'right' | 'center';
  width?: number | string;
  sortValue?: (r: Row) => number | string | null;
  render: (r: Row, index: number) => ReactNode;
  /** single-hue heat background: return 0..1 (null = none) */
  heat?: (r: Row) => number | null;
  heatColor?: string;
  headerHint?: string;
  sticky?: boolean;
}

const alignCls = { left: 'text-left', right: 'text-right', center: 'text-center' } as const;

/** Sortable table in the fdc style (deep header, zebra rows, optional heat cells). */
export function Table<Row>({
  columns,
  rows,
  getKey,
  initialSort,
  maxHeight,
  dense = false,
  empty = 'No rows to show.',
}: {
  columns: Column<Row>[];
  rows: Row[];
  getKey: (r: Row) => string;
  initialSort?: { key: string; dir: 'asc' | 'desc' };
  maxHeight?: number;
  dense?: boolean;
  empty?: string;
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    return [...rows].sort((a, b) => {
      const va = col.sortValue!(a);
      const vb = col.sortValue!(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return sort.dir === 'asc' ? cmp : -cmp;
    });
  }, [rows, sort, columns]);

  const pad = dense ? 'px-2 py-1.5' : 'px-3 py-2';
  return (
    <div className="thin-scroll relative isolate z-0 overflow-auto rounded-xl border border-black/[0.06]" style={maxHeight ? { maxHeight } : undefined}>
      <table className="w-full border-collapse text-body">
        <thead className={maxHeight ? 'sticky top-0 z-10' : undefined}>
          <tr style={{ background: C.deep }} className="text-white">
            {columns.map((c) => {
              const active = sort?.key === c.key;
              return (
                <th
                  key={c.key}
                  onClick={() => c.sortValue && setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: 'desc' }))}
                  className={`${pad} ${alignCls[c.align ?? 'left']} whitespace-nowrap text-label font-semibold uppercase tracking-wide ${c.sortValue ? 'cursor-pointer select-none hover:bg-white/10' : ''} ${c.sticky ? 'sticky left-0 z-10' : ''}`}
                  style={{ width: c.width, background: c.sticky ? C.deep : undefined }}
                  title={c.headerHint}
                >
                  <span className={`inline-flex items-center gap-1 ${c.align === 'right' ? 'flex-row-reverse' : ''}`}>
                    {c.header}
                    {c.sortValue && (active ? sort!.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} /> : <ArrowUpDown size={11} className="opacity-50" />)}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr key={getKey(r)} className="transition-colors hover:bg-brand/[0.05]" style={{ background: i % 2 ? '#F8FAFC' : '#FFFFFF' }}>
              {columns.map((c) => {
                const t = c.heat?.(r);
                const bg = t != null ? `${c.heatColor ?? C.brand}${Math.round((0.1 + 0.45 * Math.max(0, Math.min(1, t))) * 255).toString(16).padStart(2, '0')}` : undefined;
                return (
                  <td
                    key={c.key}
                    className={`${pad} ${alignCls[c.align ?? 'left']} align-middle ${c.sticky ? 'sticky left-0 z-[1]' : ''}`}
                    style={{ background: bg ?? (c.sticky ? (i % 2 ? '#F8FAFC' : '#FFFFFF') : undefined) }}
                  >
                    {c.render(r, i)}
                  </td>
                );
              })}
            </tr>
          ))}
          {sorted.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-3 py-8 text-center text-grey">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
