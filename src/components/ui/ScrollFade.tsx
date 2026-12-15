import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Horizontal scroll area that shows a soft fade on whichever edge still has hidden content,
 * so people on small screens can tell there is more to swipe to.
 */
export function ScrollFade({ children, className = '', fadeFrom = '#F5F6FB', onScroll }: { children: ReactNode; className?: string; fadeFrom?: string; onScroll?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, []);
  return (
    <div className="relative min-w-0">
      <div ref={ref} className={`no-scrollbar relative isolate z-0 overflow-x-auto ${className}`} onScroll={onScroll}>
        {children}
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 w-8 transition-opacity"
        style={{ opacity: edges.left ? 1 : 0, background: `linear-gradient(90deg, ${fadeFrom}, transparent)` }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 w-10 transition-opacity"
        style={{ opacity: edges.right ? 1 : 0, background: `linear-gradient(270deg, ${fadeFrom}, transparent)` }}
      />
    </div>
  );
}
