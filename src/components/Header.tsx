import { useEffect, useState } from 'react';
import { BrainCircuit, CalendarCheck, RefreshCcw } from 'lucide-react';
import { GRADIENT, C } from '../lib/palette';
import { dateLabel, relativeTime } from '../lib/format';
import { Pill } from './ui/Card';
import type { Meta } from '../lib/types';

export function Header({ meta }: { meta?: Meta }) {
  // re-render the relative time every minute
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  return (
    <header className="border-b border-black/[0.06] bg-white/90 backdrop-blur-md">
      <div className="h-1.5 w-full" style={{ background: GRADIENT }} />
      <div className="mx-auto flex max-w-page items-center justify-between gap-4 px-4 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white shadow-sm" style={{ background: GRADIENT }}>
            <BrainCircuit size={20} strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-page font-extrabold text-ink">Trading Psychology</h1>
            <p className="truncate text-label text-grey sm:text-body">Beas Capital · were our buys and sells smart?</p>
          </div>
        </div>
        {meta && (
          <div className="hidden shrink-0 items-center gap-2 md:flex">
            <Pill icon={CalendarCheck} color={C.brand}>
              Trades till {dateLabel(meta.trades_till)}
            </Pill>
            <Pill icon={RefreshCcw} color={C.buy}>
              Prices updated {relativeTime(meta.generated_at)}
            </Pill>
          </div>
        )}
      </div>
    </header>
  );
}
