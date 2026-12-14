import { useRef, useState, type ReactNode } from 'react';
import { FloatingTooltip, type TipContent } from '../charts/ChartBase';
import { C } from '../../lib/palette';
import { pct0 } from '../../lib/format';

const share = (v: number, total: number) => {
  const p = (v / total) * 100;
  return p > 0 && p < 0.5 ? '<1%' : pct0(p);
};

export interface Segment {
  key: string;
  label: string;
  value: number; // weight (count or amount)
  color: string;
}

/**
 * Horizontal 100% stacked bar (HTML so segments are easy to click), with its own legend line and an
 * optional thin dark "normal day" marker. Tooltip uses the shared fdc-style card.
 */
export function HundredBar({
  title,
  titleColor,
  segments,
  marker,
  tip,
  onSegmentClick,
  height = 28,
  right,
}: {
  title: ReactNode;
  titleColor?: string;
  segments: Segment[];
  marker?: { pct: number | null; label: string };
  tip: (s: Segment, share: number) => TipContent;
  onSegmentClick?: (s: Segment) => void;
  height?: number;
  right?: ReactNode;
}) {
  const total = segments.reduce((a, s) => a + s.value, 0);
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ x: number; y: number; content: TipContent; key: string } | null>(null);
  return (
    <div ref={box}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-ctl font-bold" style={{ color: titleColor ?? C.ink }}>
          {title}
        </span>
        {right}
      </div>
      <div className="relative">
        <div className="flex w-full overflow-hidden rounded-lg bg-slate-100" style={{ height }} onMouseLeave={() => setHover(null)}>
          {total > 0 &&
            segments.map((s) => {
              const share = (s.value / total) * 100;
              if (share <= 0) return null;
              return (
                <button
                  key={s.key}
                  type="button"
                  onMouseMove={(e) => setHover({ x: e.clientX, y: e.clientY, content: tip(s, share), key: s.key })}
                  onClick={(e) => {
                    setHover({ x: e.clientX, y: e.clientY, content: tip(s, share), key: s.key });
                    onSegmentClick?.(s);
                  }}
                  className={`tnum relative flex h-full items-center justify-center overflow-hidden border-r border-white/70 text-label font-bold text-white transition-[filter] last:border-r-0 ${
                    onSegmentClick ? 'cursor-pointer' : 'cursor-default'
                  } ${hover && hover.key !== s.key ? 'brightness-[1.08] saturate-[0.7]' : ''}`}
                  style={{ width: `${share}%`, background: s.color, color: s.color === C.na || s.color.toUpperCase() === '#CBD5E1' ? C.slate : '#fff' }}
                  aria-label={`${s.label}: ${pct0(share)}`}
                >
                  {share >= 7 ? pct0(share) : ''}
                </button>
              );
            })}
        </div>
        {marker?.pct != null && (
          <div className="pointer-events-none absolute -bottom-1 -top-1 w-[3px] rounded-full bg-ink" style={{ left: `calc(${marker.pct}% - 1.5px)` }} title={marker.label} />
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
        {segments.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5 text-label text-slate-600">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
            <span className="tnum font-semibold text-ink">{total ? share(s.value, total) : '—'}</span>
          </span>
        ))}
        {marker?.pct != null && (
          <span className="inline-flex items-center gap-1.5 text-label text-slate-600">
            <span className="h-3 w-[3px] rounded-full bg-ink" />
            {marker.label}
          </span>
        )}
      </div>
      <FloatingTooltip tip={hover} bounds={box} />
    </div>
  );
}
