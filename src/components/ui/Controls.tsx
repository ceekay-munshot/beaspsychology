import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, type LucideIcon } from 'lucide-react';
import { C } from '../../lib/palette';

export interface Option<T extends string = string> {
  value: T;
  label: string;
  /** shorter label for the closed button on phones */
  short?: string;
  color?: string;
  hint?: string;
}

/** Styled dropdown. The menu is portalled with fixed positioning so scroll containers never clip it. */
export function Dropdown<T extends string>({
  value,
  options,
  onChange,
  width,
  ariaLabel,
  icon,
  className = '',
}: {
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  width?: number;
  ariaLabel?: string;
  icon?: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const current = options.find((o) => o.value === value);

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const place = () => {
      const r = btn.current!.getBoundingClientRect();
      const w = Math.max(r.width, width ?? 0, 180);
      setPos({ left: Math.min(r.left, window.innerWidth - w - 8), top: r.bottom + 6, width: w });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, width]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !menu.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btn}
        onClick={() => setOpen((o) => !o)}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex h-9 shrink-0 items-center justify-between gap-2 rounded-xl border border-black/10 bg-white px-3 text-ctl font-semibold text-ink shadow-sm transition hover:border-brand/40 hover:shadow ${className}`}
        style={width ? { width } : undefined}
      >
        <span className="flex min-w-0 items-center gap-2">
          {icon}
          {current?.color && <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: current.color }} />}
          {current?.short ? (
            <>
              <span className="truncate sm:hidden">{current.short}</span>
              <span className="hidden truncate sm:inline">{current.label}</span>
            </>
          ) : (
            <span className="truncate">{current?.label ?? 'Select'}</span>
          )}
        </span>
        <ChevronDown size={16} className={`shrink-0 text-grey transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menu}
            role="listbox"
            className="anim-fade fixed z-[60] overflow-hidden rounded-xl border border-black/10 bg-white py-1 shadow-pop"
            style={{ left: pos.left, top: pos.top, width: pos.width }}
          >
            {options.map((o) => (
              <button
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-ctl transition hover:bg-canvas ${
                  o.value === value ? 'font-bold text-brand' : 'font-normal text-slate-700'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {o.color && <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: o.color }} />}
                  <span className="truncate">{o.label}</span>
                  {o.hint && <span className="text-label text-grey">· {o.hint}</span>}
                </span>
                {o.value === value && <Check size={15} className="shrink-0 text-brand" />}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}

/** Segmented toggle. `hint` shows a small hover card; options may carry an icon and a shorter phone label. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  hint,
  iconOnly = false,
  ariaLabel,
  size = 'md',
}: {
  value: T;
  options: (Option<T> & { icon?: LucideIcon })[];
  onChange: (v: T) => void;
  hint?: string;
  ariaLabel?: string;
  size?: 'md' | 'sm';
  /** icons only at every width (the label stays as the button's name and hover title) */
  iconOnly?: boolean;
}) {
  const h = size === 'sm' ? 'h-8' : 'h-9';
  const control = (
    <div role="radiogroup" aria-label={ariaLabel} className={`inline-flex ${h} shrink-0 items-center rounded-xl border border-black/10 bg-canvas p-0.5`}>
      {options.map((o) => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            aria-label={o.label}
            title={o.label}
            onClick={() => onChange(o.value)}
            className={`inline-flex h-full items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 font-semibold transition sm:px-3 ${size === 'sm' ? 'text-body' : 'text-ctl'} ${active ? 'bg-white shadow-sm' : 'text-grey hover:text-ink'}`}
            style={active ? { color: o.color ?? C.brand } : undefined}
          >
            {Icon && <Icon size={size === 'sm' ? 13 : 14} strokeWidth={2.3} />}
            {iconOnly && Icon ? null : o.short != null ? (
              <>
                {o.short && <span className="sm:hidden">{o.short}</span>}
                <span className="hidden sm:inline">{o.label}</span>
              </>
            ) : (
              <span>{o.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
  return hint ? <Hint text={hint}>{control}</Hint> : control;
}

/** Hover / focus hint card (portalled so it never gets clipped). */
export function Hint({ text, children }: { text: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const w = 240;
    setPos({ left: Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8)), top: r.bottom + 8 });
  };
  return (
    <span ref={ref} className="inline-flex shrink-0" onMouseEnter={show} onMouseLeave={() => setPos(null)} onFocus={show} onBlur={() => setPos(null)}>
      {children}
      {pos &&
        createPortal(
          <div className="anim-fade pointer-events-none fixed z-[70] w-[240px] rounded-xl bg-ink px-3 py-2 text-body text-white shadow-pop" style={{ left: pos.left, top: pos.top }}>
            {text}
          </div>,
          document.body
        )}
    </span>
  );
}

/** On/off switch. */
export function Toggle({ checked, onChange, label, color = C.brand }: { checked: boolean; onChange: (v: boolean) => void; label?: string; color?: string }) {
  return (
    <button role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2">
      <span className="relative h-5 w-9 rounded-full transition" style={{ background: checked ? color : '#CBD5E1' }}>
        <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all" style={{ left: checked ? 18 : 2 }} />
      </span>
      {label && <span className="text-ctl font-semibold text-slate-700">{label}</span>}
    </button>
  );
}
