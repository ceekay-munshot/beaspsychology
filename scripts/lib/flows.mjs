// Money in / out (§11) and the "own choice" flags on decisions.
import { daysBetween, round } from './util.mjs';
import { FLOW_RULES } from './config.mjs';

/** SpotFX rows → flows. Investment ID "INR" = USD converted to INR (money IN); "USD" = money OUT. */
export function buildFlows(transactions) {
  return transactions
    .filter((t) => t.type === 'SpotFX')
    .map((t) => {
      const dir = t.investment_id === 'INR' ? 'in' : t.investment_id === 'USD' ? 'out' : null;
      const usd = Math.abs(t.book_amount ?? 0);
      // INR leg: for money IN the rupees received = quantity; for money OUT the rupees sold = |amount|
      const inr = dir === 'in' ? Math.abs(t.quantity ?? 0) : Math.abs(t.amount ?? 0);
      return { date: t.trade_date, settle_date: t.settle_date, direction: dir, usd: round(usd, 2), inr: round(inr, 2), fx_rate: inr && usd ? round(inr / usd, 4) : null, tran_id: t.tran_id };
    })
    .filter((f) => f.direction)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Flag new-money buys and withdrawal-driven sells; sets own_choice on each decision. */
export function flagFlows(decisions, flows) {
  const nm = FLOW_RULES.newMoney;
  const wd = FLOW_RULES.withdrawal;
  const companiesOn = (side, date) => new Set(decisions.filter((d) => d.side === side && d.trade_date === date).map((d) => d.company)).size;
  const memo = new Map();
  const count = (side, date) => {
    const k = side + date;
    if (!memo.has(k)) memo.set(k, companiesOn(side, date));
    return memo.get(k);
  };
  for (const d of decisions) {
    d.new_money = false;
    d.withdrawal = false;
    d.flow_link = null;
    if (d.side === 'Buy' && count('Buy', d.trade_date) >= nm.minCompanies) {
      const f = flows.find((f) => f.direction === 'in' && f.usd >= nm.minUsd && daysBetween(f.date, d.trade_date) >= 0 && daysBetween(f.date, d.trade_date) <= nm.daysBefore);
      if (f) {
        d.new_money = true;
        d.flow_link = { date: f.date, usd: f.usd, direction: 'in' };
      }
    }
    if (d.side === 'Sell' && count('Sell', d.trade_date) >= wd.minCompanies) {
      const f = flows.find((f) => f.direction === 'out' && f.usd >= wd.minUsd && Math.abs(daysBetween(f.date, d.trade_date)) <= wd.daysAround);
      if (f) {
        d.withdrawal = true;
        d.flow_link = { date: f.date, usd: f.usd, direction: 'out' };
      }
    }
    d.own_choice = !(d.new_money || d.withdrawal);
    d.companies_same_day = count(d.side, d.trade_date);
  }
}
