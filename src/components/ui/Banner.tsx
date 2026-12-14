import type { ReactNode } from 'react';
import { Lightbulb, type LucideIcon } from 'lucide-react';
import { TAB_GRADIENT } from '../../lib/palette';

/**
 * Compact gradient "answer banner" (~64 px) at the top of every sub-tab: ONE short finding,
 * computed live from the filtered data. Soft decorative circles, like the fdc hero.
 */
export function AnswerBanner({ tab, text, icon: Icon = Lightbulb, label = 'The answer' }: { tab: string; text: ReactNode; icon?: LucideIcon; label?: string }) {
  const g = TAB_GRADIENT[tab] ?? TAB_GRADIENT.checklist;
  return (
    <div
      className="relative mb-4 flex min-h-[64px] items-center gap-4 overflow-hidden rounded-2xl px-4 py-2 text-white shadow-card animate-fade-up sm:px-6"
      style={{ background: `linear-gradient(120deg, ${g.from} 0%, ${g.to} 100%)` }}
      role="status"
    >
      <span aria-hidden className="pointer-events-none absolute -right-8 -top-12 h-36 w-36 rounded-full bg-white/10" />
      <span aria-hidden className="pointer-events-none absolute right-24 -bottom-16 h-28 w-28 rounded-full bg-white/10" />
      <span aria-hidden className="pointer-events-none absolute right-48 top-2 h-6 w-6 rounded-full bg-white/15" />
      <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/20 backdrop-blur-sm">
        <Icon size={20} strokeWidth={2.3} />
      </span>
      <div className="relative min-w-0">
        <div className="text-label font-semibold uppercase tracking-wide text-white/80">{label}</div>
        <div className="text-title font-extrabold leading-snug sm:text-page">{text}</div>
      </div>
    </div>
  );
}

/** One slim, colourful stat chip (soft gradient, icon, number). Max 3 per sub-tab. */
export function Chip({ icon: Icon, value, label, color }: { icon: LucideIcon; value: ReactNode; label: ReactNode; color: string }) {
  return (
    <span
      className="inline-flex h-9 min-w-0 shrink-0 items-center gap-2 rounded-xl border px-3 text-body"
      style={{ background: `linear-gradient(135deg, ${color}1F 0%, ${color}0A 100%)`, borderColor: `${color}2E` }}
    >
      <Icon size={15} strokeWidth={2.4} style={{ color }} className="shrink-0" />
      <span className="tnum text-ctl font-extrabold" style={{ color }}>
        {value}
      </span>
      <span className="truncate font-semibold text-slate-600">{label}</span>
    </span>
  );
}

/** The slim strip under the banner: up to 3 chips on the left, local controls on the right. */
export function ChipStrip({ children, right }: { children?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
      {right && <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}
