import type { LucideIcon } from 'lucide-react';
import { C } from '../../lib/palette';
import { ScrollFade } from './ScrollFade';

export interface TabDef<T extends string = string> {
  key: T;
  label: string;
  icon?: LucideIcon;
  color?: string;
}

/** Primary navigation tabs (icon + label, underline on the active one). */
export function Tabs<T extends string>({ tabs, active, onChange }: { tabs: TabDef<T>[]; active: T; onChange: (t: T) => void }) {
  return (
    <ScrollFade>
    <nav className="flex w-max min-w-full gap-1" aria-label="Sections">
      {tabs.map((t) => {
        const isActive = t.key === active;
        const Icon = t.icon;
        const color = t.color ?? C.brand;
        return (
          <button
            key={t.key}
            onClick={() => onChange(t.key)}
            aria-current={isActive ? 'page' : undefined}
            className={`group relative flex shrink-0 items-center gap-2 rounded-t-xl px-4 py-2 text-ctl font-semibold transition ${
              isActive ? '' : 'text-grey hover:text-ink'
            }`}
            style={isActive ? { color } : undefined}
          >
            {Icon && <Icon size={16} strokeWidth={2.3} className={isActive ? '' : 'opacity-70'} />}
            <span className="whitespace-nowrap">{t.label}</span>
            <span
              className={`absolute inset-x-2 bottom-0 h-[3px] rounded-full transition-all ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
              style={{ background: isActive ? color : '#E2E8F0' }}
            />
          </button>
        );
      })}
    </nav>
    </ScrollFade>
  );
}

/** Pill sub-tabs. */
export function SubTabs<T extends string>({ tabs, active, onChange }: { tabs: TabDef<T>[]; active: T; onChange: (t: T) => void }) {
  return (
    <ScrollFade>
    <div className="flex w-max min-w-full gap-2 py-0.5">
      {tabs.map((t) => {
        const isActive = t.key === active;
        const Icon = t.icon;
        const color = t.color ?? C.brand;
        return (
          <button
            key={t.key}
            onClick={() => onChange(t.key)}
            aria-current={isActive ? 'true' : undefined}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-1.5 text-ctl font-semibold transition ${
              isActive ? 'border-transparent text-white shadow-sm' : 'border-black/10 bg-white text-slate-600 hover:border-brand/40 hover:text-ink'
            }`}
            style={isActive ? { background: color } : undefined}
          >
            {Icon && <Icon size={14} strokeWidth={2.4} style={isActive ? undefined : { color }} />}
            {t.label}
          </button>
        );
      })}
    </div>
    </ScrollFade>
  );
}
