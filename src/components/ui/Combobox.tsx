import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, Check } from 'lucide-react';

export interface ComboItem {
  value: string;
  label: string;
  hint?: string; // right-hand count
  sub?: string;
}

/** Searchable dropdown (type to filter, arrow keys, Enter). Menu is portalled so it is never clipped. */
export function Combobox({ value, items, onChange, ariaLabel, className = '' }: { value: string; items: ComboItem[]; onChange: (v: string) => void; ariaLabel?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const current = items.find((i) => i.value === value);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? items.filter((i) => i.label.toLowerCase().includes(s) || i.value.toLowerCase().includes(s)) : items;
  }, [items, q]);

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const place = () => {
      const r = btn.current!.getBoundingClientRect();
      const w = Math.max(r.width, 260);
      setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)), top: r.bottom + 6, width: w });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQ('');
    setHi(Math.max(0, items.findIndex((i) => i.value === value)));
    setTimeout(() => input.current?.focus(), 0);
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !menu.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open, items, value]);

  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
  };

  return (
    <>
      <button
        ref={btn}
        onClick={() => setOpen((o) => !o)}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex h-9 items-center justify-between gap-2 rounded-xl border border-black/10 bg-white px-3 text-ctl font-semibold text-ink shadow-sm transition hover:border-brand/40 ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Search size={14} className="shrink-0 text-grey" />
          <span className="truncate">{current?.label ?? 'Pick a stock'}</span>
          {current?.hint && <span className="tnum shrink-0 rounded-md bg-canvas px-1.5 text-label font-semibold text-grey">{current.hint}</span>}
        </span>
        <ChevronDown size={16} className={`shrink-0 text-grey transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div ref={menu} className="anim-fade fixed z-[60] overflow-hidden rounded-xl border border-black/10 bg-white shadow-pop" style={{ left: pos.left, top: pos.top, width: pos.width }}>
            <div className="border-b border-black/[0.06] p-2">
              <input
                ref={input}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setHi(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') (e.preventDefault(), setHi((h) => Math.min(list.length - 1, h + 1)));
                  if (e.key === 'ArrowUp') (e.preventDefault(), setHi((h) => Math.max(0, h - 1)));
                  if (e.key === 'Enter' && list[hi]) pick(list[hi].value);
                  if (e.key === 'Escape') setOpen(false);
                }}
                placeholder="Type a company name…"
                className="h-8 w-full rounded-lg border border-black/10 px-2 text-ctl outline-none focus:border-brand/50"
              />
            </div>
            <div role="listbox" className="thin-scroll max-h-[320px] overflow-y-auto py-1">
              {list.map((i, k) => (
                <button
                  key={i.value}
                  role="option"
                  aria-selected={i.value === value}
                  onMouseEnter={() => setHi(k)}
                  onClick={() => pick(i.value)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-ctl ${k === hi ? 'bg-canvas' : ''} ${i.value === value ? 'font-bold text-brand' : 'text-slate-700'}`}
                >
                  <span className="min-w-0 truncate">
                    {i.label}
                    {i.sub && <span className="ml-1 text-label text-grey">{i.sub}</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    {i.hint && <span className="tnum text-label font-semibold text-grey">{i.hint}</span>}
                    {i.value === value && <Check size={14} className="text-brand" />}
                  </span>
                </button>
              ))}
              {!list.length && <div className="px-3 py-4 text-center text-body text-grey">No match</div>}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
