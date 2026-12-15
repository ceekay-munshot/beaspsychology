// The fdc ChartTooltip, reproduced as an HTML string so ECharts and plain-HTML visuals share one look:
// white rounded card, a header strip in the series colour with the title, label/value rows with
// coloured squares, and an optional dashed-line note.
import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { C } from '../../lib/palette';

export interface TipRow {
  label: string;
  value?: string;
  color?: string;
  /** a small section heading row (no value) */
  heading?: boolean;
  /** de-emphasised row */
  muted?: boolean;
}
export interface TipContent {
  title: string;
  color?: string;
  /** ONE plain sentence that answers the question (shown first) */
  lead?: string;
  /** at most 3 label / value rows (extra rows are dropped) */
  rows: TipRow[];
  note?: string;
}

const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const TIP_WIDTH = 284;

export function tooltipHtml(t: TipContent): string {
  const color = t.color ?? C.brand;
  const lead = t.lead ? `<p style="margin:0 0 4px;font-size:12px;line-height:16px;font-weight:600;color:${C.ink};white-space:normal">${esc(t.lead)}</p>` : '';
  const rows = t.rows
    .filter((r) => !r.heading)
    .slice(0, 3)
    .map((r) =>
      r.heading
        ? `<div style="margin:6px 0 2px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${C.axis}">${esc(r.label)}</div>`
        : `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:2px 0;font-size:12px;line-height:16px">
            <span style="display:flex;align-items:center;gap:6px;min-width:0;color:${r.muted ? C.axis : C.grey}">
              ${r.color ? `<span style="width:8px;height:8px;border-radius:2px;flex-shrink:0;background:${r.color}"></span>` : ''}
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.label)}</span>
            </span>
            ${r.value != null ? `<span style="font-variant-numeric:tabular-nums;font-weight:600;color:${r.muted ? C.grey : C.ink};white-space:nowrap">${esc(r.value)}</span>` : ''}
          </div>`
    )
    .join('');
  const note = t.note
    ? `<p style="margin:6px 0 0;padding-top:6px;border-top:1px dashed rgba(15,23,42,.12);font-size:11px;line-height:14px;font-style:italic;white-space:normal;color:${C.grey}">${esc(t.note)}</p>`
    : '';
  return `<div style="width:${TIP_WIDTH}px;font-family:Rubik,system-ui,sans-serif;border-radius:12px;overflow:hidden;background:#FFFFFF;border:1px solid rgba(15,23,42,.06);box-shadow:0 8px 28px rgba(15,23,42,.16)">
    <div style="display:flex;align-items:center;gap:8px;padding:8px 12px;background:${color}">
      <span style="width:8px;height:8px;border-radius:999px;background:rgba(255,255,255,.9);flex-shrink:0"></span>
      <span style="font-size:12px;font-weight:600;line-height:16px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.title)}</span>
    </div>
    <div style="padding:8px 12px">${lead}${rows}${note}</div>
  </div>`;
}

/**
 * Floating tooltip for HTML visuals (tables, heatmaps). Portalled and positioned against the viewport,
 * flipped and clamped so it is never clipped (same idea as ECharts `confine`). x/y are client coordinates.
 */
export function FloatingTooltip({ tip, bounds }: { tip: { x: number; y: number; content: TipContent } | null; bounds?: React.RefObject<HTMLElement> }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !tip) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // never rise above the visual's own box (keeps card-header controls uncovered)
    const header = document.querySelector('[data-sticky-header]')?.getBoundingClientRect().bottom ?? 0;
    const minTop = Math.max(8, header + 8, bounds?.current ? bounds.current.getBoundingClientRect().top : 0);
    const w = el.offsetWidth || TIP_WIDTH;
    const h = el.offsetHeight;
    let left = tip.x + 16;
    if (left + w > vw - 8) left = tip.x - w - 16;
    if (left < 8) left = Math.max(8, Math.min(tip.x - w / 2, vw - w - 8));
    let top = tip.y + 16;
    if (top + h > vh - 8) top = tip.y - h - 16;
    if (top < minTop) top = Math.max(minTop, Math.min(tip.y + 16, vh - h - 8));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.visibility = 'visible';
  });
  if (!tip) return null;
  return createPortal(
    <div
      ref={ref}
      className="anim-fade pointer-events-none fixed z-[80]"
      style={{ left: 0, top: 0, visibility: 'hidden' }}
      dangerouslySetInnerHTML={{ __html: tooltipHtml(tip.content) }}
    />,
    document.body
  );
}

export interface LegendItem {
  label: string;
  color: string;
  value?: string;
}
/** HTML legend (same look as the ECharts legend: roundRect swatches). */
export function Legend({ items, className = '' }: { items: LegendItem[]; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${className}`}>
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5 text-body text-slate-600">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: it.color }} />
          <span>{it.label}</span>
          {it.value && <span className="tnum font-semibold text-ink">{it.value}</span>}
        </span>
      ))}
    </div>
  );
}
