// Plain-language number, money and date formats.

const CR = 1e7;
const L = 1e5;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const ok = (n: number | null | undefined): n is number => n != null && isFinite(n);

/** ₹1.25 Cr · ₹45.2 L · ₹12.3K */
export function inr(n: number | null | undefined): string {
  if (!ok(n)) return '—';
  const a = Math.abs(n);
  const s = n < 0 ? '−' : '';
  if (a >= CR) return `${s}₹${(a / CR).toFixed(a >= 100 * CR ? 0 : 2)} Cr`;
  if (a >= L) return `${s}₹${(a / L).toFixed(1)} L`;
  if (a >= 1000) return `${s}₹${(a / 1000).toFixed(1)}K`;
  return `${s}₹${a.toFixed(0)}`;
}

/** $1.2M · $350K */
export function usd(n: number | null | undefined): string {
  if (!ok(n)) return '—';
  const a = Math.abs(n);
  const s = n < 0 ? '−' : '';
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${s}$${(a / 1e3).toFixed(0)}K`;
  return `${s}$${a.toFixed(0)}`;
}

export type Ccy = 'inr' | 'usd';
export const money = (n: number | null | undefined, ccy: Ccy) => (ccy === 'usd' ? usd(n) : inr(n));

export function num(n: number | null | undefined, dp = 0): string {
  if (!ok(n)) return '—';
  return n.toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp });
}

/** % with 0 decimals (charts) or 1 decimal (tooltips). */
export const pct0 = (n: number | null | undefined) => (ok(n) ? `${Math.round(n)}%` : '—');
export const pct1 = (n: number | null | undefined) => (ok(n) ? `${n.toFixed(1)}%` : '—');
/** signed: ▲ 4.2% / ▼ 3.1% */
export function move(n: number | null | undefined, dp = 1): string {
  if (!ok(n)) return '—';
  return `${n >= 0 ? '▲' : '▼'} ${Math.abs(n).toFixed(dp)}%`;
}

/** "2026-03-12" → "12 Mar 2026" */
export function dateLabel(d: string | null | undefined): string {
  if (!d) return '—';
  const [y, m, day] = d.slice(0, 10).split('-').map(Number);
  if (!y || !m || !day) return d;
  return `${day} ${MONTHS[m - 1]} ${y}`;
}
export const monthLabel = (y: number, m: number) => `${MONTHS[m - 1]} ${y}`;

/** "3 hours ago", "2 days ago" */
export function relativeTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '—';
  const t = Date.parse(iso);
  if (!isFinite(t)) return '—';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 90) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  if (d < 45) return `${d} day${d === 1 ? '' : 's'} ago`;
  const mo = Math.round(d / 30);
  return `${mo} month${mo === 1 ? '' : 's'} ago`;
}

/** Compact money for axis labels: ₹30 Cr, ₹4.5 Cr, ₹45 L, $1.2M, $350K */
export function moneyAxis(n: number, ccy: Ccy): string {
  const a = Math.abs(n);
  if (a === 0) return ccy === 'usd' ? '$0' : '₹0';
  if (ccy === 'usd') return a >= 1e6 ? `$${+(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `$${Math.round(a / 1e3)}K` : `$${Math.round(a)}`;
  if (a >= 1e7) return `₹${+(a / 1e7).toFixed(a >= 1e8 ? 0 : 1)} Cr`;
  if (a >= 1e5) return `₹${+(a / 1e5).toFixed(0)} L`;
  return `₹${Math.round(a / 1e3)}K`;
}
