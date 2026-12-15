import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { C } from '../../lib/palette';

/** Tinted icon chip (fdc style): soft square in the accent colour. */
export function IconChip({ icon: Icon, color = C.brand, size = 32 }: { icon: LucideIcon; color?: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-lg"
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${color}33 0%, ${color}0D 100%)`, color, boxShadow: `inset 0 0 0 1px ${color}1F` }}
    >
      <Icon size={Math.round(size * 0.53)} strokeWidth={2.2} />
    </span>
  );
}

/** One page/sub-tab opener: title + optional short line on the left, controls on the right. */
export function PageHeader({
  icon,
  title,
  subtitle,
  right,
  color = C.brand,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  color?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex min-w-0 items-center gap-2">
        {icon && <IconChip icon={icon} color={color} size={32} />}
        <div className="min-w-0">
          <h2 className="text-page font-bold text-ink">{title}</h2>
          {subtitle && <p className="text-body text-grey">{subtitle}</p>}
        </div>
      </div>
      {right && <div className="flex min-w-0 flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export function Card({
  children,
  className = '',
  pad = true,
  style,
  id,
}: {
  children: ReactNode;
  className?: string;
  pad?: boolean;
  style?: React.CSSProperties;
  /** lets an insight link jump here ("proof-…") */
  id?: string;
}) {
  return (
    <section
      id={id}
      className={`min-w-0 rounded-2xl border border-black/[0.06] bg-white shadow-card animate-fade-up ${pad ? 'p-4 sm:p-6' : ''} ${className}`}
      style={style}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  icon,
  title,
  subtitle,
  right,
  accent = C.brand,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  accent?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 items-start gap-2">
        {icon && <IconChip icon={icon} color={accent} />}
        <div className="min-w-0 pt-px">
          <h3 className="text-title font-bold text-ink">{title}</h3>
          {subtitle && <p className="text-body text-grey">{subtitle}</p>}
        </div>
      </div>
      {right && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export function Badge({ children, color = C.grey, solid = false, className = '' }: { children: ReactNode; color?: string; solid?: boolean; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-label font-semibold ${className}`}
      style={solid ? { background: color, color: '#fff' } : { background: `${color}1C`, color }}
    >
      {children}
    </span>
  );
}

export function Pill({ children, color = C.slate, icon: Icon, className = '' }: { children: ReactNode; color?: string; icon?: LucideIcon; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border bg-white/70 px-2 py-1 text-label font-semibold ${className}`}
      style={{ borderColor: `${color}33`, color }}
    >
      {Icon && <Icon size={12} strokeWidth={2.4} />}
      {children}
    </span>
  );
}

/** Small stat chip. At most 3 per tab — never a KPI wall. */
export function StatChip({ label, value, color = C.brand, icon: Icon, className = '' }: { label: string; value: ReactNode; color?: string; icon?: LucideIcon; className?: string }) {
  return (
    <div className={`flex min-w-0 items-center gap-2 rounded-xl border border-black/[0.06] bg-white px-3 py-2 shadow-card sm:px-4 ${className}`}>
      {Icon && <IconChip icon={Icon} color={color} size={28} />}
      <div className="min-w-0">
        <div className="truncate text-label font-semibold uppercase tracking-wide text-grey">{label}</div>
        <div className="tnum truncate text-title font-extrabold" style={{ color }}>
          {value}
        </div>
      </div>
    </div>
  );
}
