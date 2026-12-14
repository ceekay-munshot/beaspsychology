// A "decision" = all fills of the same company, same side, same trade date, merged into one.
import { companyKeyForIsin } from './config.mjs';

/**
 * @param fills Buy/Sell transactions from the Excel report
 * @param companyOf (isin) → company symbol (falls back to the merged-ISIN key)
 */
export function buildDecisions(fills, companyOf = companyKeyForIsin) {
  const groups = new Map();
  for (const f of fills) {
    if (f.type !== 'Buy' && f.type !== 'Sell') continue;
    const company = companyOf(f.investment_id);
    const key = `${company}|${f.type}|${f.trade_date}`;
    if (!groups.has(key)) groups.set(key, { company, side: f.type, trade_date: f.trade_date, fills: [] });
    groups.get(key).fills.push(f);
  }
  const out = [...groups.values()].map((g) => {
    const qty = g.fills.reduce((s, f) => s + (f.quantity ?? 0), 0);
    const value_inr = g.fills.reduce((s, f) => s + Math.abs(f.amount ?? 0), 0);
    const value_usd = g.fills.reduce((s, f) => s + Math.abs(f.book_amount ?? 0), 0);
    return {
      company: g.company,
      side: g.side,
      trade_date: g.trade_date,
      qty,
      value_inr,
      value_usd,
      avg_price: qty ? value_inr / qty : null,
      isins: [...new Set(g.fills.map((f) => f.investment_id))],
      fills: g.fills.map((f) => ({
        tran_id: f.tran_id,
        isin: f.investment_id,
        qty: f.quantity,
        price: f.price,
        settle_date: f.settle_date,
        value_inr: Math.abs(f.amount ?? 0),
        value_usd: Math.abs(f.book_amount ?? 0),
      })),
    };
  });
  out.sort((a, b) => a.trade_date.localeCompare(b.trade_date) || a.company.localeCompare(b.company) || a.side.localeCompare(b.side));
  out.forEach((d, i) => (d.id = `${d.trade_date}-${d.company}-${d.side === 'Buy' ? 'B' : 'S'}`));
  return out;
}
