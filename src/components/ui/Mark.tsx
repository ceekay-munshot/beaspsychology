// The good / bad / fact / wait marks, drawn as icons so they look the same on every computer
// (emoji like ✅ ❌ ➖ are drawn differently by each system, and ➖ can turn into a faint line).
import { Check, Hourglass, Minus, X, type LucideIcon } from 'lucide-react';
import { C } from '../../lib/palette';

export type MarkKind = 'good' | 'bad' | 'same' | 'wait';
const ICON: Record<MarkKind, LucideIcon> = { good: Check, bad: X, same: Minus, wait: Hourglass };
const FILL: Record<MarkKind, string> = { good: C.smart, bad: C.risky, same: C.na, wait: C.na };

/** Just the icon, in the colour of the text around it (for chips). */
export function MarkIcon({ kind, size = 12 }: { kind: MarkKind; size?: number }) {
  const I = ICON[kind];
  return <I size={size} strokeWidth={3} aria-hidden className="shrink-0" />;
}

/** A filled round badge with a white icon (for coloured backgrounds). */
export function MarkBadge({ kind, size = 20 }: { kind: MarkKind; size?: number }) {
  const I = ICON[kind];
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full text-white shadow-sm ring-1 ring-white/60"
      style={{ width: size, height: size, background: FILL[kind] }}
    >
      <I size={Math.round(size * 0.62)} strokeWidth={3.2} />
    </span>
  );
}
