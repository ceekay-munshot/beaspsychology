import { AlertTriangle, RotateCcw, Sparkles, type LucideIcon } from 'lucide-react';
import { Card } from './Card';
import { C } from '../../lib/palette';

export function Skeleton({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={`skeleton ${className}`} style={style} aria-hidden />;
}

/** Shimmer placeholder in the shape of a sub-tab: chips row + one big card. */
export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="mb-4 flex items-center gap-2">
        <Skeleton className="h-8 w-8" />
        <Skeleton className="h-5 w-48" />
      </div>
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-14" />
        ))}
      </div>
      <div className="rounded-2xl border border-black/[0.06] bg-white p-6 shadow-card">
        <Skeleton className="mb-4 h-5 w-56" />
        <div className="grid grid-cols-12 gap-2">
          {Array.from({ length: 60 }).map((_, i) => (
            <Skeleton key={i} className="h-8" style={{ animationDelay: `${(i % 12) * 40}ms` }} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-card">
      <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl" style={{ background: `${C.sell}1A`, color: C.sell }}>
        <AlertTriangle size={24} />
      </span>
      <h3 className="text-title font-bold text-ink">We couldn’t load the dashboard</h3>
      <p className="mt-1 text-body text-grey">{message}</p>
      <button
        onClick={onRetry ?? (() => location.reload())}
        className="mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-ctl font-semibold text-white shadow-sm"
        style={{ background: C.brand }}
      >
        <RotateCcw size={14} /> Try again
      </button>
    </div>
  );
}

/** Polished placeholder for a sub-tab that arrives in a later update. */
export function ComingSoon({ icon: Icon, title, color = C.brand, note = 'Coming in the next update' }: { icon: LucideIcon; title: string; color?: string; note?: string }) {
  return (
    <Card className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-40 items-end gap-2 px-6 pb-6 opacity-[0.35]" aria-hidden>
        {[38, 62, 46, 80, 54, 92, 66, 74, 50, 86, 58, 70, 44, 78, 60, 88].map((h, i) => (
          <div key={i} className="flex-1 rounded-t-md" style={{ height: `${h}%`, background: `linear-gradient(180deg, ${color}40, ${color}0D)` }} />
        ))}
      </div>
      <div className="relative flex min-h-[320px] flex-col items-center justify-center gap-2 py-8 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-2xl shadow-sm" style={{ background: `${color}1A`, color }}>
          <Icon size={28} strokeWidth={2.2} />
        </span>
        <h3 className="mt-2 text-page font-bold text-ink">{title}</h3>
        <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-body font-semibold" style={{ background: `${color}14`, color }}>
          <Sparkles size={13} /> {note}
        </span>
      </div>
    </Card>
  );
}
