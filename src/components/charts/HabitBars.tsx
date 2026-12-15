// One horizontal bar per good habit (higher = better), with a thin marker for "pure luck":
// how often it would have happened if we had picked days at random.
// Bar colour: green = a real habit, grey = just luck, red = we tend to do the opposite.
import { useRef, useState } from 'react';
import { C } from '../../lib/palette';
import { pct0, pct1 } from '../../lib/format';
import type { Verdict } from '../../lib/checklist';
import { FloatingTooltip, type TipContent } from './ChartBase';

export interface HabitBar {
  key: string;
  label: string;
  value: number | null;
  marker: number | null;
  verdict: Verdict | null;
}

export const VERDICT_BAR: Record<Verdict, string> = { better: C.smart, same: '#94A3B8', worse: C.risky };

export function HabitBars({ rows, tip, ariaLabel }: { rows: HabitBar[]; tip: (key: string) => TipContent; ariaLabel: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ x: number; y: number; content: TipContent } | null>(null);
  return (
    <div ref={box} role="list" aria-label={ariaLabel} className="flex flex-col gap-3" onMouseLeave={() => setHover(null)}>
      {rows.map((r) => {
        const color = r.verdict ? VERDICT_BAR[r.verdict] : C.na;
        return (
          <div
            key={r.key}
            id={`proof-habit-${r.key}`}
            role="listitem"
            aria-label={`${r.label}: ${pct1(r.value)}, by pure luck ${pct1(r.marker)}`}
            className="cursor-default rounded-lg px-1 py-1 transition-colors hover:bg-canvas"
            onMouseMove={(e) => setHover({ x: e.clientX, y: e.clientY, content: tip(r.key) })}
          >
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="text-body text-ink">{r.label}</span>
              <span className="tnum shrink-0 text-ctl font-bold" style={{ color: r.verdict === 'same' ? C.slate : color }}>
                {pct1(r.value)}
              </span>
            </div>
            <div className="relative h-3 rounded-full bg-slate-100">
              {r.value != null && <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${r.value}%`, background: color }} />}
              {r.marker != null && <span aria-hidden className="absolute -top-1 h-5 w-[2px] rounded bg-ink" style={{ left: `calc(${r.marker}% - 1px)` }} />}
            </div>
            {r.marker != null && (
              <div className="relative h-4">
                <span className="tnum absolute top-0.5 whitespace-nowrap text-label text-grey" style={markerLabelPos(r.marker)}>
                  luck {pct0(r.marker)}
                </span>
              </div>
            )}
          </div>
        );
      })}
      <FloatingTooltip tip={hover} bounds={box} />
    </div>
  );
}

/** Keep the "luck" label under its marker without running off either edge. */
function markerLabelPos(p: number): React.CSSProperties {
  if (p < 15) return { left: 0 };
  if (p > 85) return { right: 0 };
  return { left: `${p}%`, transform: 'translateX(-50%)' };
}
