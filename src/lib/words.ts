// Plain words for everything the data stores in insider terms. Every label, chip and hover uses these.
import type { Label, Side } from './types';
import { BAND, IPO_TEXT, ROLE } from './dataKeys.ts';
import { C, X } from './palette.ts';

/* ---------- timing score (the per-trade label) ---------- */
export type Kind = 'good' | 'mixed' | 'bad' | 'na' | 'ipo';
export const KINDS: Kind[] = ['good', 'mixed', 'bad', 'na', 'ipo'];

export function labelKind(l: Label): Kind {
  if (l.label === 'green') return 'good';
  if (l.label === 'amber') return 'mixed';
  if (l.label === 'red') return 'bad';
  return l.text === IPO_TEXT ? 'ipo' : 'na';
}
export function kindName(kind: Kind, side: Side): string {
  const verb = side === 'Buy' ? 'buy' : 'sell';
  return { good: `Good time to ${verb}`, mixed: 'Mixed', bad: `Bad time to ${verb}`, na: 'Not enough data', ipo: 'Bought before it was listed (IPO)' }[kind];
}
export const labelName = (l: Label, side: Side) => kindName(labelKind(l), side);
export const KIND_COLOR: Record<Kind, string> = { good: C.smart, mixed: C.mixed, bad: C.risky, na: C.na, ipo: X.slateSoft };
/** colour for text and chips (the IPO grey is too pale for text) */
export const kindInk = (k: Kind) => (k === 'ipo' ? C.na : KIND_COLOR[k]);

/* ---------- where the price was in its 6-month range ---------- */
export type BandKey = (typeof BAND)[keyof typeof BAND];
export const BAND_NAME: Record<BandKey, string> = {
  [BAND.low]: 'Close to lowest price',
  [BAND.mid]: 'In between',
  [BAND.high]: 'Close to highest price',
};

/* ---------- direct or indirect plays ---------- */
export type RoleKey = (typeof ROLE)[keyof typeof ROLE];
export const ROLE_NAME: Record<RoleKey, string> = { [ROLE.direct]: 'Direct play', [ROLE.indirect]: 'Indirect play' };
export const ROLE_SHORT: Record<RoleKey, string> = { [ROLE.direct]: 'Direct', [ROLE.indirect]: 'Indirect' };
export const isDirect = (role: string | undefined) => role === ROLE.direct;
export const ROLE_HINT = 'Direct = the company itself is the sector (E2E runs data centers). Indirect = it supplies or gains from it (Polycab makes the cables).';

/* ---------- comparisons ---------- */
/** how often a condition happens on any day: what we'd get if we picked trading days at random */
export const RANDOM_DAY = 'By pure luck';

/** "Did better than the market by 12%" / "Did worse than the market by 8%" */
export function vsMarket(x: number | null | undefined, dp = 0): string {
  if (x == null || !isFinite(x)) return '—';
  const a = Math.abs(x).toFixed(dp);
  if (Number(a) === 0) return 'Did the same as the market';
  return x > 0 ? `Did better than the market by ${a}%` : `Did worse than the market by ${a}%`;
}
/** short form for table cells: "12% better" / "8% worse" */
export function vsMarketShort(x: number | null | undefined, dp = 0): string {
  if (x == null || !isFinite(x)) return '—';
  const a = Math.abs(x).toFixed(dp);
  if (Number(a) === 0) return 'Same';
  return x > 0 ? `${a}% better` : `${a}% worse`;
}

/** Plain reason a trade couldn't be checked (the data stores technical wording). */
export function plainReason(reason: string | undefined | null): string {
  if (!reason) return 'No data for this check';
  if (/before the stock was listed/i.test(reason)) return 'Bought before the stock was listed';
  if (/losses|losing/i.test(reason)) return 'Company was losing money, so this can’t be compared';
  if (/less than 1 year/i.test(reason)) return 'Company too new: less than 1 year of history';
  if (/too new/i.test(reason)) return 'Company too new to compare';
  return 'No data for this check';
}

/** The data names each sign in older wording; show it in plain words. */
export function plainSign(s: string): string {
  let m: RegExpExecArray | null;
  if ((m = /^(Above|Below) its (\d+)-day average price$/.exec(s))) return `Price was ${m[1].toLowerCase()} its ${m[2]}-day average`;
  if (/\(VIX\) above 15/.test(s)) return 'Market was nervous';
  if (/\(VIX\) at 15 or below/.test(s)) return 'Market was calm';
  if (/^Market fell/.test(s)) return 'Market had fallen in the last 3 months';
  if (/^Market rose/.test(s)) return 'Market had gone up in the last 3 months';
  if ((m = /\((P\/[EB])\) (above|below)/.exec(s))) return `Stock was ${m[2] === 'above' ? 'expensive' : 'cheap'} vs its own past (${m[1] === 'P/E' ? 'P/E' : 'price-to-book'})`;
  return s;
}

/** Trade tags in plain words. */
export function plainTag(kind: string, text: string): string {
  if (kind === 'ipo') return 'Bought before it was listed (IPO)';
  if (kind === 'special_deal') return 'Bought in a special deal (preferential allotment)';
  return text;
}
export const NEW_MONEY = 'Bought with new investor money';
/** mid-length form for hover rows: "12% better than the market" */
export function vsMarketMid(x: number | null | undefined, dp = 0): string {
  const s = vsMarketShort(x, dp);
  return s === '—' ? s : s === 'Same' ? 'Same as the market' : `${s} than the market`;
}

/** "short history (18 months)" when a P/E or P/B check used less than its full 3 or 5 years */
export const shortHistory = (months: number | null | undefined) => (months == null ? '' : `short history (${months} months)`);
