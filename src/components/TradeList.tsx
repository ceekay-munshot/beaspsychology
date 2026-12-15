import { Check, X as XIcon, Tag } from 'lucide-react';
import type { Trade } from '../lib/types';
import type { MarketKey } from '../lib/palette';
import { C } from '../lib/palette';
import { kindInk, labelKind, labelName, plainSign, plainTag } from '../lib/words';
import { dateLabel, money, type Ccy } from '../lib/format';

/** Trades as compact cards: date, stock, amount, ✓ signs that said go, ✗ signs that said wait, tags. Used in drawers. */
export function TradeList({ trades, market, ccy, max = 200, onOpen }: { trades: Trade[]; market: MarketKey; ccy: Ccy; max?: number; onOpen?: (t: Trade) => void }) {
  const list = [...trades].sort((a, b) => b.trade_date.localeCompare(a.trade_date)).slice(0, max);
  return (
    <ul className="space-y-2">
      {list.map((t) => {
        const lab = t.label[market];
        const color = kindInk(labelKind(lab));
        return (
          <li
            key={t.id}
            onClick={onOpen ? () => onOpen(t) : undefined}
            title={onOpen ? 'Open in the All trades list' : undefined}
            className={`rounded-xl border border-black/[0.06] bg-white px-3 py-2 shadow-sm ${onOpen ? 'cursor-pointer transition hover:border-brand/40 hover:shadow' : ''}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: t.side === 'Buy' ? C.buy : C.sell }} />
                <span className="truncate text-ctl font-bold text-ink">{t.name}</span>
              </div>
              <span className="tnum shrink-0 text-ctl font-bold text-ink">{money(ccy === 'usd' ? t.value_usd : t.value_inr, ccy)}</span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2 text-label text-grey">
              <span className="tnum">
                {t.side === 'Buy' ? 'Bought' : 'Sold'} {dateLabel(t.trade_date)}
              </span>
              <span className="rounded-full px-2 py-0.5 font-semibold" style={{ background: `${color}22`, color: labelKind(lab) === 'ipo' || labelKind(lab) === 'na' ? C.slate : color }}>
                {labelName(lab, t.side)}
              </span>
            </div>
            {(lab.met.length > 0 || lab.missed.length > 0 || t.tags.length > 0) && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {t.tags.map((g) => (
                  <span key={g.text} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-label font-semibold" style={{ background: `${C.pink}1A`, color: '#BE185D' }}>
                    <Tag size={11} /> {plainTag(g.kind, g.text)}
                  </span>
                ))}
                {lab.met.map((s) => (
                  <span key={s} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-label" style={{ background: `${C.smart}14`, color: '#15803D' }}>
                    <Check size={11} strokeWidth={3} /> {plainSign(s)}
                  </span>
                ))}
                {lab.missed.map((s) => (
                  <span key={s} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-label" style={{ background: `${C.risky}12`, color: '#B91C1C' }}>
                    <XIcon size={11} strokeWidth={3} /> {plainSign(s)}
                  </span>
                ))}
              </div>
            )}
          </li>
        );
      })}
      {trades.length > max && <li className="text-center text-label text-grey">Showing the latest {max} of {trades.length}</li>}
    </ul>
  );
}
