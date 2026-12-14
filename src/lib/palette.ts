// THE palette. Every colour in the app comes from here.

export const C = {
  // sides — always
  buy: '#10B981',
  sell: '#F43F5E',
  // verdicts
  smart: '#22C55E',
  mixed: '#F59E0B',
  risky: '#EF4444',
  na: '#94A3B8',
  // markets
  smallcap250: '#8B5CF6',
  nifty50: '#6366F1',
  midcap150: '#0EA5E9',
  vix: '#F97316',
  // chrome
  brand: '#6366F1',
  violet: '#8B5CF6',
  pink: '#EC4899',
  deep: '#312E81',
  ink: '#0F172A',
  slate: '#334155',
  grey: '#64748B',
  axis: '#94A3B8',
  line: '#E2E8F0',
  canvas: '#F5F6FB',
  white: '#FFFFFF',
} as const;

export const THEME_COLORS = [
  '#6366F1', '#EC4899', '#14B8A6', '#F59E0B', '#8B5CF6', '#06B6D4',
  '#84CC16', '#F43F5E', '#0EA5E9', '#A855F7', '#10B981', '#FB923C',
];

export const GRADIENT = 'linear-gradient(90deg, #6366F1 0%, #8B5CF6 50%, #EC4899 100%)';

export type MarketKey = 'smallcap250' | 'nifty50' | 'midcap150';
export const MARKET_COLOR: Record<MarketKey, string> = {
  smallcap250: C.smallcap250,
  nifty50: C.nifty50,
  midcap150: C.midcap150,
};

export const LABEL_COLOR = {
  green: C.smart,
  amber: C.mixed,
  red: C.risky,
  not_enough_data: C.na,
} as const;

/** hex → rgba string */
export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

/** Single-hue ramp: t in 0..1 → tint of `hex` blended over white (solid colour, so text contrast is predictable). */
export function ramp(hex: string, t: number): string {
  const c = Math.max(0, Math.min(1, t));
  const k = 0.08 + 0.84 * Math.pow(c, 0.85);
  const h = hex.replace('#', '');
  const mix = (i: number) => Math.round(255 + (parseInt(h.slice(i, i + 2), 16) - 255) * k);
  return `rgb(${mix(0)},${mix(2)},${mix(4)})`;
}

/** Text colour that stays readable on a ramp cell. */
export const rampText = (t: number) => (t > 0.55 ? '#FFFFFF' : C.ink);

// ---- Phase 2 additions ----

/** Extra hues used for "Cheap" / "Calm" tints and soft verdict shades. */
export const X = {
  teal: '#14B8A6',
  greenSoft: '#86EFAC',
  redSoft: '#FCA5A5',
  slateSoft: '#CBD5E1',
  moneyIn: '#6366F1',
  moneyOut: '#F97316',
  pricey: '#F97316',
  cheap: '#14B8A6',
  scared: '#F97316',
  calm: '#14B8A6',
} as const;

/** Answer-banner gradient per tab. */
export const TAB_GRADIENT: Record<string, { from: string; to: string }> = {
  checklist: { from: '#6366F1', to: '#8B5CF6' },
  timing: { from: '#10B981', to: '#14B8A6' },
  mood: { from: '#F97316', to: '#EC4899' },
  cycles: { from: '#14B8A6', to: '#06B6D4' },
  book: { from: '#8B5CF6', to: '#EC4899' },
};

/** Colours for the traffic-light labels (Smallcap/Nifty/Midcap independent). */
export const VERDICT_COLOR = {
  'Well-timed buy': C.smart,
  'Well-timed sell': C.smart,
  Mixed: C.mixed,
  'Poorly timed buy': C.risky,
  'Poorly timed sell': C.risky,
  'Not enough data': C.na,
  'Bought before listing (IPO)': X.slateSoft,
} as const;
