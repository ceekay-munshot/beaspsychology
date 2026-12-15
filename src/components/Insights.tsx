// "What the dashboard tells us": the main conclusions, each a link to the card that proves it.
import { useCallback, useEffect, useMemo } from 'react';
import { Lightbulb, ArrowRight } from 'lucide-react';
import type { AppData, Trade } from '../lib/types';
import { useAppState, useFilteredTrades } from '../lib/state';
import { TAB_GRADIENT } from '../lib/palette';
import { buildInsights, type InsightTone } from '../lib/insights';
import { useThemeStats, useThemesFile } from '../tabs/cycles/useThemes';

const MARK: Record<InsightTone, string> = { good: '✅', bad: '❌', same: '➖' };

export function InsightsPanel({ data }: { data: AppData }) {
  const { trades, filters } = useFilteredTrades(data.trades);
  const { route, navigate } = useAppState();
  const one = useCallback((_t: Trade) => 1, []);
  const { file } = useThemesFile();
  const stats = useThemeStats(file, trades, filters.market, one);
  const sectors = useMemo(() => {
    if (!file) return null;
    const exited = stats.filter((s) => s.theme.cycle && !s.theme.cycle.still_held);
    return { exited: exited.length, soldBefore: exited.filter((s) => (s.theme.cycle!.days_sold_before_peak ?? 0) > 0).length };
  }, [file, stats]);
  const insights = useMemo(
    () => buildInsights({ trades, allTrades: data.trades, baseRates: data.baseRates, flows: data.flows.flows, market: filters.market, year: filters.year, sectors }),
    [trades, data, filters.market, filters.year, sectors]
  );
  const go = (tab: string, proof: string) => (tab === route.tab ? scrollToProof(proof) : navigate(tab, null, { proof }));
  const g = TAB_GRADIENT.checklist;
  return (
    <section
      className="relative mb-4 overflow-hidden rounded-2xl px-4 py-4 text-white shadow-card animate-fade-up sm:px-6"
      style={{ background: `linear-gradient(120deg, ${g.from} 0%, ${g.to} 100%)` }}
      aria-label="What the dashboard tells us"
    >
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-white/10" />
      <span aria-hidden className="pointer-events-none absolute right-40 -bottom-20 h-32 w-32 rounded-full bg-white/10" />
      <div className="relative mb-3 flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/20">
          <Lightbulb size={20} strokeWidth={2.3} />
        </span>
        <div>
          <div className="text-title font-extrabold sm:text-page">What the dashboard tells us</div>
          <div className="text-body text-white/80">✅ good · ❌ worth fixing · ➖ fact · click any line to see the proof</div>
        </div>
      </div>
      <ul className="relative grid grid-cols-1 gap-1.5 lg:grid-cols-2">
        {insights.map((it) => (
          <li key={it.key}>
            <button
              onClick={() => go(it.tab, it.proof)}
              className="group flex w-full items-start gap-2 rounded-xl bg-white/10 px-3 py-2 text-left transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span aria-hidden className="shrink-0 pt-px">{MARK[it.tone]}</span>
              <span className="min-w-0 flex-1 text-ctl font-semibold leading-snug">{it.text}</span>
              <span className="flex shrink-0 items-center gap-1 pt-px text-label font-semibold text-white/80 group-hover:text-white">
                Proof <ArrowRight size={13} />
              </span>
            </button>
          </li>
        ))}
        {!insights.length && <li className="text-body text-white/80">Not enough trades in this view</li>}
      </ul>
    </section>
  );
}

/** Scroll to an element with id "proof-<id>" and flash it so the eye lands on it. */
export function scrollToProof(id: string): boolean {
  const el = document.getElementById(`proof-${id}`);
  if (!el) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('proof-flash');
  void el.offsetWidth; // restart the animation
  el.classList.add('proof-flash');
  window.setTimeout(() => el.classList.remove('proof-flash'), 2400);
  return true;
}

/** When a link carries ?proof=<id>, wait for that page to draw, then show the proof. */
export function ProofScroller() {
  const { extra, setExtra } = useAppState();
  const id = extra.proof;
  useEffect(() => {
    if (!id) return;
    let tries = 0;
    let timer = 0;
    const tick = () => {
      if (scrollToProof(id)) {
        const next = { ...extra };
        delete next.proof;
        setExtra(next);
      } else if (tries++ < 50) timer = window.setTimeout(tick, 120);
    };
    timer = window.setTimeout(tick, 80);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return null;
}
