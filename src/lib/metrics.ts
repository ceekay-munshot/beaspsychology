// Shared maths for the views: value-weighted shares, medians, monthly buckets and plain-English phrasing.
import type { Trade, Check } from './types';

export type Weight = (t: Trade) => number;

export interface ShareResult {
  /** weighted share of answerable trades where the condition is true (0–100), null when none answerable */
  pct: number | null;
  yes: number; // weight where true
  total: number; // weight answerable
  yesCount: number;
  totalCount: number;
  /** unanswerable: too new vs other reasons (losses, before listing, no data) */
  tooNew: number;
  noData: number;
}

const isTooNew = (reason?: string) => !!reason && /too new/i.test(reason);

/** Share of trades where pred() is true, weighted by `weight` (1 for Count, value for Amount). */
export function shareOf(trades: Trade[], pred: (t: Trade) => boolean | null | undefined, weight: Weight, reason?: (t: Trade) => string | undefined): ShareResult {
  const r: ShareResult = { pct: null, yes: 0, total: 0, yesCount: 0, totalCount: 0, tooNew: 0, noData: 0 };
  for (const t of trades) {
    const v = pred(t);
    if (v == null) {
      if (isTooNew(reason?.(t))) r.tooNew++;
      else r.noData++;
      continue;
    }
    const w = weight(t);
    r.total += w;
    r.totalCount++;
    if (v) {
      r.yes += w;
      r.yesCount++;
    }
  }
  r.pct = r.total > 0 ? (r.yes / r.total) * 100 : null;
  return r;
}

export const checkVal = (c: Check | undefined) => (c ? c.value : null);
export const checkReason = (c: Check | undefined) => c?.reason;

/** Weighted median (weights all 1 in Count mode). */
export function weightedMedian(items: { v: number; w: number }[]): number | null {
  const xs = items.filter((x) => isFinite(x.v) && x.w > 0).sort((a, b) => a.v - b.v);
  if (!xs.length) return null;
  const total = xs.reduce((s, x) => s + x.w, 0);
  let acc = 0;
  for (const x of xs) {
    acc += x.w;
    if (acc >= total / 2) return x.v;
  }
  return xs[xs.length - 1].v;
}

/** "8 in 10" style phrasing for a percentage. */
export function inTen(pct: number | null): string {
  if (pct == null) return '—';
  const n = Math.round(pct / 10);
  if (n <= 0) return 'Under 1 in 10';
  if (n >= 10) return 'Almost all';
  return `${n} in 10`;
}

export const monthKey = (iso: string) => iso.slice(0, 7);
export function monthsBetween(fromIso: string, toIso: string): string[] {
  const out: string[] = [];
  let [y, m] = fromIso.slice(0, 7).split('-').map(Number);
  const [ty, tm] = toIso.slice(0, 7).split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

/** Contiguous runs where flag(i) is true → [[startDate, endDate], …] for markArea tints. */
export function runs(dates: string[], flag: (i: number) => boolean | null): [string, string][] {
  const out: [string, string][] = [];
  let start: number | null = null;
  for (let i = 0; i < dates.length; i++) {
    const f = flag(i) === true;
    if (f && start == null) start = i;
    if (!f && start != null) {
      out.push([dates[start], dates[i - 1]]);
      start = null;
    }
  }
  if (start != null) out.push([dates[start], dates[dates.length - 1]]);
  return out;
}

/** Year window for zoomable timelines: the selected year, or everything. */
export function yearWindow(year: 'all' | number, first: string, last: string): [string, string] {
  if (year === 'all') return [first, last];
  const a = `${year}-01-01`;
  const b = `${year}-12-31`;
  return [a < first ? first : a, b > last ? last : b];
}

export const signed = (n: number | null | undefined, dp = 1) => (n == null || !isFinite(n) ? '—' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(dp)}%`);

/** Clean runs for display: merge runs separated by ≤ gapDays, then drop runs shorter than minDays. */
export function smoothRuns(rs: [string, string][], gapDays = 7, minDays = 7): [string, string][] {
  const day = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000;
  const merged: [string, string][] = [];
  for (const r of rs) {
    const last = merged[merged.length - 1];
    if (last && day(last[1], r[0]) <= gapDays) last[1] = r[1];
    else merged.push([r[0], r[1]]);
  }
  return merged.filter(([a, b]) => day(a, b) >= minDays);
}
