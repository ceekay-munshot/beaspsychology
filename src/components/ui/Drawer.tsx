import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/** Right-side slide-over panel. Escape or the backdrop closes it. */
export function Drawer({ open, onClose, title, subtitle, color, children }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; color: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true">
      <div className="anim-fade absolute inset-0 bg-ink/30 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="drawer-in absolute inset-y-0 right-0 flex w-full max-w-[480px] flex-col bg-white shadow-pop">
        <header className="flex items-start justify-between gap-2 px-4 py-4 text-white sm:px-6" style={{ background: `linear-gradient(120deg, ${color} 0%, ${color}D9 100%)` }}>
          <div className="min-w-0">
            <h3 className="text-title font-extrabold">{title}</h3>
            {subtitle && <p className="text-body text-white/85">{subtitle}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/20 hover:bg-white/30">
            <X size={16} />
          </button>
        </header>
        <div className="thin-scroll flex-1 overflow-y-auto px-4 py-4 sm:px-6">{children}</div>
      </aside>
    </div>,
    document.body
  );
}
