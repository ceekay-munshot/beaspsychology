// Loads the sector file once and derives per-sector stats from the trades in view (global controls apply).
import { useEffect, useMemo, useState } from 'react';
import { loadFile } from '../../lib/data';
import type { Theme, ThemesFile, Trade } from '../../lib/types';
import type { MarketKey } from '../../lib/palette';
import { C } from '../../lib/palette';
import { weightedMedian } from '../../lib/metrics';
import { BAND, DATA_FILE, ROLE } from '../../lib/dataKeys';

export type Stage = 'Early' | 'Middle' | 'Near the top';
/** Where the sector's price was in its own range (lowest third, middle third, highest third). */
export const STAGE_OF: Record<string, Stage> = { [BAND.low]: 'Early', [BAND.mid]: 'Middle', [BAND.high]: 'Near the top' };
/** plain names for the stages */
export const STAGE_NAME: Record<Stage, string> = { Early: 'Close to lowest price', Middle: 'In between', 'Near the top': 'Close to highest price' };
export const STAGE_SHORT: Record<Stage, string> = { Early: 'Close to low', Middle: 'In between', 'Near the top': 'Close to high' };
export const STAGE_COLOR: Record<Stage, string> = { Early: C.smart, Middle: C.mixed, 'Near the top': C.risky };

export function useThemesFile() {
  const [file, setFile] = useState<ThemesFile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadFile<ThemesFile>(DATA_FILE.sectors)
      .then((f) => alive && setFile(f))
      .catch((e: Error) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, []);
  return { file, err };
}

export interface ThemeStat {
  theme: Theme;
  trades: Trade[];
  buys: Trade[];
  sells: Trade[];
  firstBuy: string | null;
  stageAtFirstBuy: Stage | null;
  stages: Record<Stage, number>; // weight of buys by theme stage
  exited: number; // stocks fully sold
  soldBefore: number; // of those, sold before that stock's theme peak
  medianBeat6m: number | null;
  mainW: number;
  sideW: number;
}

export function useThemeStats(file: ThemesFile | null, trades: Trade[], market: MarketKey, w: (t: Trade) => number) {
  return useMemo(() => {
    if (!file) return [] as ThemeStat[];
    const stage = new Map<string, Stage>();
    for (const s of Object.values(file.stocks)) for (const t of s.trades) if (t.band) stage.set(t.id, STAGE_OF[t.band]);
    const out: ThemeStat[] = [];
    for (const theme of file.themes) {
      const syms = new Set(theme.members.map((m) => m.symbol));
      const list = trades.filter((t) => syms.has(t.company));
      if (!list.length) continue;
      const buys = list.filter((t) => t.side === 'Buy');
      const sells = list.filter((t) => t.side === 'Sell');
      const firstBuy = buys.map((t) => t.trade_date).sort()[0] ?? null;
      const first = buys.find((t) => t.trade_date === firstBuy);
      const stages: Record<Stage, number> = { Early: 0, Middle: 0, 'Near the top': 0 };
      for (const b of buys) {
        const st = stage.get(b.id);
        if (st) stages[st] += w(b);
      }
      let exited = 0;
      let soldBefore = 0;
      for (const m of theme.members) {
        const s = file.stocks[m.symbol];
        if (!s?.holding || s.holding.still_holding || !list.some((t) => t.company === m.symbol)) continue;
        exited++;
        if (s.sell_vs_peak_days != null && s.sell_vs_peak_days < 0) soldBefore++;
      }
      const roleOf = (sym: string) => file.stocks[sym]?.role;
      out.push({
        theme,
        trades: list,
        buys,
        sells,
        firstBuy,
        stageAtFirstBuy: first ? stage.get(first.id) ?? null : null,
        stages,
        exited,
        soldBefore,
        medianBeat6m: weightedMedian(buys.filter((t) => t.checks.after['6m']?.markets[market]?.beat_market != null).map((t) => ({ v: t.checks.after['6m']!.markets[market].beat_market as number, w: w(t) }))),
        mainW: buys.filter((t) => roleOf(t.company) === ROLE.direct).reduce((a, t) => a + w(t), 0),
        sideW: buys.filter((t) => roleOf(t.company) === ROLE.indirect).reduce((a, t) => a + w(t), 0),
      });
    }
    return out.sort((a, b) => (a.firstBuy ?? '9').localeCompare(b.firstBuy ?? '9') || a.theme.name.localeCompare(b.theme.name));
  }, [file, trades, market, w]);
}

/** Sector-level "sold before its highest point" in plain words. */
export function peakLine(t: Theme): { text: string; color: string } {
  const c = t.cycle;
  if (!c?.peak) return { text: 'No highest point found yet', color: C.na };
  if (c.still_held) return { text: c.pct_below_peak != null && c.pct_below_peak < -0.5 ? `Still held: the sector is ${Math.abs(c.pct_below_peak).toFixed(0)}% below its highest point` : 'Still held: the sector is at its highest point', color: C.brand };
  const d = c.days_sold_before_peak ?? 0;
  return d > 0 ? { text: `Sold ${d} days before the sector’s highest point`, color: C.smart } : { text: `Sold ${Math.abs(d)} days after the sector’s highest point`, color: C.risky };
}
