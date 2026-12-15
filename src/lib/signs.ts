// The six signs behind each timing score, judged for the trade's side, with the actual values.
import type { Check, Trade } from './types';
import type { MarketKey } from './palette';
import { inr } from './format';
import { plainReason, shortHistory } from './words';

export interface Sign {
  key: 'p100' | 'p200' | 'pe' | 'pb' | 'vix' | 'mkt';
  short: string;
  /** true = good sign for this side, false = bad, null = unknown */
  good: boolean | null;
  detail: string;
}

const MKT_NAME: Record<MarketKey, string> = { smallcap250: 'Smallcap 250', nifty50: 'Nifty 50', midcap150: 'Midcap 150' };
const pct = (n: number | null | undefined) => (n == null ? '—' : `${n > 0 ? '+' : ''}${n.toFixed(1)}%`);

function avgSign(c: Check | undefined, isBuy: boolean, label: string): Pick<Sign, 'good' | 'detail'> {
  if (!c || c.value == null) return { good: null, detail: plainReason(c?.reason) };
  const above = c.value;
  return { good: isBuy ? !above : above, detail: `Price ${inr(c.close)} vs its ${label} ${inr(c.avg)}: ${above ? 'above' : 'below'}` };
}

function valSign(c3: Check | undefined, c5: Check | undefined, isBuy: boolean, name: string): Pick<Sign, 'good' | 'detail'> {
  const c = c3?.value != null ? c3 : c5?.value != null ? c5 : null;
  const yrs = c === c3 ? '3-year' : '5-year';
  if (!c) return { good: null, detail: plainReason(c3?.reason ?? c5?.reason) };
  const above = c.value as boolean;
  const short = c.short_months != null ? ` · ${shortHistory(c.short_months)}` : '';
  return { good: isBuy ? !above : above, detail: `${name} ${c.now?.toFixed(1)} vs its ${c.short_months != null ? '' : `${yrs} `}average ${c.avg?.toFixed(1)}: ${above ? 'expensive vs its own past' : 'cheap vs its own past'}${short}` };
}

export function signsOf(t: Trade, m: MarketKey): Sign[] {
  const isBuy = t.side === 'Buy';
  const c = t.checks;
  const vix = c.vix_above_15?.value;
  const mk = c.markets?.[m];
  return [
    { key: 'p100', short: '100-day average', ...avgSign(c.above_100d, isBuy, '100-day average') },
    { key: 'p200', short: '200-day average', ...avgSign(c.above_200d, isBuy, '200-day average') },
    { key: 'pe', short: 'Expensive or cheap (P/E)', ...valSign(c.pe_vs_3y, c.pe_vs_5y, isBuy, 'P/E') },
    { key: 'pb', short: 'Expensive or cheap (price-to-book)', ...valSign(c.pb_vs_3y, c.pb_vs_5y, isBuy, 'P/B') },
    {
      key: 'vix',
      short: 'Market mood',
      good: vix == null ? null : isBuy ? vix : !vix,
      detail: vix == null ? plainReason(c.vix_above_15?.reason) : `VIX ${c.vix?.toFixed(1)}: market was ${vix ? 'nervous (above 15)' : 'calm (15 or below)'}`,
    },
    {
      key: 'mkt',
      short: 'Market in the last 3 months',
      good: mk?.up_3m == null ? null : isBuy ? !mk.up_3m : mk.up_3m,
      detail: mk?.up_3m == null ? plainReason(mk?.reason ?? c.reason) : `${MKT_NAME[m]} ${mk.up_3m ? 'went up' : 'went down'} ${pct(mk.change_3m).replace(/^[+−-]/, '')} in the 3 months before`,
    },
  ];
}
