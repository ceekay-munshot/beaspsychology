#!/usr/bin/env node
// Builds every JSON file the dashboard reads (public/data/) from the client Excel + free market data.
//   npm run data                → normal run (uses data/cache, only resolves new ISINs, only tags missing themes)
//   npm run data -- --force-themes   (or FORCE_THEMES=true) → re-tag every theme row not checked by a human
import fs from 'node:fs';
import path from 'node:path';
import { parseReport, assertValid, newestRawFile } from './lib/excel.mjs';
import { buildDecisions } from './lib/decisions.mjs';
import { updateMaster, companiesFromMaster } from './lib/master.mjs';
import { loadCompanySeries, loadIndex, calibrateSplits } from './lib/prices.mjs';
import { screenerValuation } from './lib/screener.mjs';
import { computeChecks, adjustFills, trafficLight, PRELISTING_TEXT, MIN_HISTORY_DAYS } from './lib/checks.mjs';
import { buildFlows, flagFlows } from './lib/flows.mjs';
import { marketBaseRates, companyBaseRates, meanOfCompanies } from './lib/baserates.mjs';
import { tagThemes, buildThemes } from './lib/themes.mjs';
import { MARKETS, VIX_SYMBOL, OUTPUT_START, HORIZONS, TRADE_TAGS } from './lib/config.mjs';
import { meanBetween } from './lib/series.mjs';
import { OUT_DIR, writeJson, round, log, warn, getWarnings, BuildError, addYears, daysBetween } from './lib/util.mjs';

const FORCE_THEMES = process.argv.includes('--force-themes') || /^(true|1|yes)$/i.test(process.env.FORCE_THEMES ?? '');

async function main() {
  const t0 = Date.now();
  log('1/8 Reading the client Excel file');
  const file = newestRawFile();
  const rep = await parseReport(file);
  assertValid(rep);
  const fills = rep.transactions.filter((t) => t.type === 'Buy' || t.type === 'Sell');

  log('2/8 Stock master (ISIN → ticker)');
  const isinItems = [];
  const seen = new Set();
  for (const t of fills) if (!seen.has(t.investment_id)) (seen.add(t.investment_id), isinItems.push({ isin: t.investment_id, description: t.description }));
  const master = await updateMaster(isinItems);
  const unresolved = isinItems.filter((x) => !master.isins[x.isin]);
  if (unresolved.length) throw new BuildError(`These ISINs have no ticker yet: ${unresolved.map((x) => `${x.isin} (${x.description})`).join(', ')}. Add them to data/stock-master.json.`);
  const companies = companiesFromMaster(master, [...seen]);
  const symOf = (isin) => master.isins[isin].symbol;

  const decisions = buildDecisions(fills, symOf);
  for (const d of decisions) d.name = companies.get(d.company)?.name ?? d.company;
  log(`   ${fills.length} fills → ${decisions.length} decisions (${decisions.filter((d) => d.side === 'Buy').length} buys, ${decisions.filter((d) => d.side === 'Sell').length} sells) across ${companies.size} companies`);

  log('3/8 Market indices (Yahoo)');
  const vix = await loadIndex(VIX_SYMBOL);
  if (!vix) throw new BuildError('India VIX history could not be downloaded from Yahoo.');
  const markets = {};
  for (const [k, m] of Object.entries(MARKETS)) {
    markets[k] = await loadIndex(m.yahoo);
    if (!markets[k]) throw new BuildError(`${m.name} (${m.yahoo}) history could not be downloaded from Yahoo.`);
    log(`   ${m.name}: ${markets[k].first} → ${markets[k].last}`);
  }
  const idx = { vix, markets };

  log('4/8 Company prices (Yahoo, NSE first, BSE before NSE history)');
  const firstTradeOf = new Map();
  for (const d of decisions) if (!firstTradeOf.has(d.company) || d.trade_date < firstTradeOf.get(d.company)) firstTradeOf.set(d.company, d.trade_date);
  const stocks = new Map();
  for (const c of companies.values()) {
    try {
      const s = await loadCompanySeries(c, firstTradeOf.get(c.symbol));
      if (!s) warn(`${c.symbol}: no price history found on Yahoo`);
      stocks.set(c.symbol, s);
    } catch (e) {
      warn(`${c.symbol}: price download failed (${e.message})`);
      stocks.set(c.symbol, null);
    }
  }

  log('5/8 Valuation history (Screener P/E and P/B)');
  const vals = new Map();
  for (const c of companies.values()) {
    if (!c.screener_id) {
      warn(`${c.symbol}: no Screener id in data/stock-master.json`);
      vals.set(c.symbol, null);
      continue;
    }
    try {
      const v = await screenerValuation(c.screener_id);
      vals.set(c.symbol, v);
      if (v.pe.length < 10) warn(`${c.symbol}: only ${v.pe.length} P/E points on Screener`);
    } catch (e) {
      warn(`${c.symbol}: Screener download failed (${e.message})`);
      vals.set(c.symbol, null);
    }
  }

  // safety: never replace good committed data with a half-empty build (e.g. a source blocked us)
  const noPrice = [...stocks].filter(([, s]) => !s).map(([k]) => k);
  const noVal = [...vals].filter(([, v]) => !v).map(([k]) => k);
  if (noPrice.length > 3) throw new BuildError(`Prices missing for ${noPrice.length} companies (${noPrice.join(', ')}). Yahoo may be blocking; existing data left untouched.`);
  if (noVal.length > Math.ceil(companies.size * 0.25)) throw new BuildError(`P/E and P/B missing for ${noVal.length} companies (${noVal.join(', ')}). Screener may be blocking; existing data left untouched.`);

  log('6/8 Checks, labels and money flows');
  const priceMismatch = [];
  const decisionsByCo = new Map();
  for (const d of decisions) (decisionsByCo.get(d.company) ?? decisionsByCo.set(d.company, []).get(d.company)).push(d);
  const calibrations = [];
  for (const [sym, ds] of decisionsByCo) calibrations.push(...calibrateSplits(sym, ds, stocks.get(sym)));
  for (const d of decisions) {
    const s = stocks.get(d.company);
    adjustFills(d, s?.splits ?? []);
    d.checks = computeChecks(d, s, vals.get(d.company), idx);
    d.label = Object.fromEntries(Object.keys(MARKETS).map((m) => [m, trafficLight(d, d.checks, m)]));
    // sanity: the split-adjusted trade price should sit near Yahoo's close that day
    if (s && !d.checks.prelisting && d.avg_price_adj) {
      const ratio = d.avg_price_adj / d.checks.close;
      d.price_vs_close = round((ratio - 1) * 100, 1);
      d.off_market = Math.abs(ratio - 1) > 0.15;
      if (d.off_market && !TRADE_TAGS[d.id]) priceMismatch.push(`${d.id} (${d.price_vs_close > 0 ? '+' : ''}${d.price_vs_close}%)`);
    }
    // tags explain unusual trades; they never change checks or the Own-choices filter
    d.tags = [];
    if (d.checks.prelisting) d.tags.push({ kind: 'ipo', text: PRELISTING_TEXT });
    if (TRADE_TAGS[d.id]) d.tags.push({ ...TRADE_TAGS[d.id] });
    else if (d.off_market) d.tags.push({ kind: 'special_deal', text: 'Special deal (price far from market)' });
  }
  if (priceMismatch.length) warn(`${priceMismatch.length} trade(s) priced >15% away from the market close that day and not yet tagged in scripts/lib/config.mjs (TRADE_TAGS) — check whether they were special deals: ${priceMismatch.slice(0, 8).join(', ')}`);
  const unknownTags = Object.keys(TRADE_TAGS).filter((id) => !decisions.some((d) => d.id === id));
  if (unknownTags.length) warn(`TRADE_TAGS lists decisions that are not in the file: ${unknownTags.join(', ')}`);

  // every price factor applied to the file's trade prices (Yahoo splits, our corrections, BSE rescales)
  const priceFactors = [];
  for (const [sym, ds] of decisionsByCo) {
    const s = stocks.get(sym);
    if (!s) continue;
    for (const sp of s.splits) {
      const affected = ds.filter((d) => d.trade_date < sp.date).length;
      if (!affected) continue;
      const cal = calibrations.find((c) => c.symbol === sym && c.date === sp.date);
      priceFactors.push({
        symbol: sym,
        name: companies.get(sym)?.name ?? sym,
        date: sp.date,
        factor: +sp.ratio.toFixed(4),
        yahoo_factor: +(sp.yahoo_ratio ?? sp.ratio).toFixed(4),
        kind: cal ? 'corrected' : 'yahoo',
        reason: cal ? cal.reason : `Split or bonus (${sp.text ?? sp.ratio}) listed by Yahoo; earlier trade prices divided by ${+sp.ratio.toFixed(4)}`,
        trades_adjusted: affected,
      });
    }
    for (const c of s.corrections ?? []) priceFactors.push({ ...c, name: companies.get(sym)?.name ?? sym, yahoo_factor: null, trades_adjusted: ds.filter((d) => d.trade_date < c.date).length });
  }
  priceFactors.sort((a, b) => (a.kind === 'yahoo') - (b.kind === 'yahoo') || a.symbol.localeCompare(b.symbol) || a.date.localeCompare(b.date));

  const flows = buildFlows(rep.transactions);
  flagFlows(decisions, flows);

  log('7/8 Normal-day markers');
  const lifeFrom = decisions[0].trade_date;
  const lifeTo = decisions[decisions.length - 1].trade_date;
  const perCompany = {};
  for (const c of companies.values()) perCompany[c.symbol] = companyBaseRates(stocks.get(c.symbol), vals.get(c.symbol), lifeFrom, lifeTo);
  const baseRates = { period: { from: lifeFrom, to: lifeTo }, ...marketBaseRates(idx, lifeFrom, lifeTo), stock: meanOfCompanies(perCompany), per_company: perCompany };

  log('8/8 Sector themes');
  const decisionsBy = new Map();
  for (const d of decisions) (decisionsBy.get(d.company) ?? decisionsBy.set(d.company, []).get(d.company)).push(d);
  let themes = { status: 'pending', model: null, themes: [], stocks: {} };
  let tagResult = null;
  try {
    tagResult = await tagThemes([...companies.values()], { force: FORCE_THEMES });
    themes = await buildThemes(tagResult.rows ?? [], stocks, decisionsBy, companies, tagResult);
  } catch (e) {
    warn(`Theme step failed (${e.message}); the dashboard will show "Being prepared"`);
  }

  // -------------------------- write outputs --------------------------
  fs.rmSync(path.join(OUT_DIR, 'stocks'), { recursive: true, force: true });
  const coverage = [];
  for (const c of [...companies.values()].sort((a, b) => a.symbol.localeCompare(b.symbol))) {
    const s = stocks.get(c.symbol);
    const v = vals.get(c.symbol);
    const ds = decisionsBy.get(c.symbol) ?? [];
    const stockKeys = ['above_100d', 'above_200d', 'pe_vs_3y', 'pe_vs_5y', 'pb_vs_3y', 'pb_vs_5y'];
    const answered = ds.reduce((n, d) => n + stockKeys.filter((k) => d.checks[k]?.value != null).length, 0);
    const mism = ds.map((d) => d.price_vs_close).filter((x) => x != null).map(Math.abs).sort((a, b) => a - b);
    coverage.push({
      symbol: c.symbol,
      name: c.name,
      isins: c.isins,
      exchange: s?.exchange ?? 'none',
      price_from: s?.first ?? null,
      nse_from: s?.ns_first ?? null,
      bse_days_added: s?.backfill_days ?? 0,
      splits: (s?.splits ?? []).map((x) => `${x.date} ${x.text ?? x.ratio}`),
      pe_points: v?.pe?.length ?? 0,
      pb_points: v?.pb?.length ?? 0,
      pe_from: v?.pe?.[0]?.[0] ?? null,
      valuation_basis: v ? `${v.pe_basis}/${v.pb_basis}` : null,
      decisions: ds.length,
      buys: ds.filter((d) => d.side === 'Buy').length,
      sells: ds.filter((d) => d.side === 'Sell').length,
      first_trade: ds[0]?.trade_date ?? null,
      checks_answered_pct: ds.length ? round((answered / (ds.length * stockKeys.length)) * 100, 1) : null,
      prelisting_trades: ds.filter((d) => d.checks.prelisting).length,
      median_price_gap_pct: mism.length ? mism[Math.floor(mism.length / 2)] : null,
      screener_url: c.screener_url,
    });

    // per-company file
    if (s) {
      const startAt = s.dates.findIndex((d) => d >= OUTPUT_START);
      const st = startAt < 0 ? 0 : startAt;
      // weekly [date, value, avg over up to 3 yrs, avg over up to 5 yrs]; same rule as the checks:
      // an average needs at least 52 weeks of positive history, then uses whatever exists up to the period
      const weeklyVal = (pts) => {
        if (!pts?.length) return [];
        const first = pts[0][0];
        const avgFor = (d, yrs) => (daysBetween(first, d) >= MIN_HISTORY_DAYS ? round(meanBetween(pts, addYears(d, -yrs), d), 2) : null);
        return pts.filter(([d]) => d >= addYears(OUTPUT_START, -1)).map(([d, val]) => [d, round(val, 2), avgFor(d, 3), avgFor(d, 5)]);
      };
      writeJson(path.join(OUT_DIR, 'stocks', `${c.symbol}.json`), {
        symbol: c.symbol,
        name: c.name,
        isins: c.isins,
        exchange: s.exchange,
        splits: s.splits,
        daily: {
          dates: s.dates.slice(st),
          close: s.close.slice(st).map((x) => round(x, 2)),
          avg100: s.sma100.slice(st).map((x) => round(x, 2)),
          avg200: s.sma200.slice(st).map((x) => round(x, 2)),
        },
        valuation: v
          ? {
              basis: { pe: v.pe_basis, pb: v.pb_basis },
              columns: ['date', 'value', 'avg_3y', 'avg_5y'],
              pe: weeklyVal(v.pe),
              pb: weeklyVal(v.pb),
              history_from: { pe: v.pe[0]?.[0] ?? null, pb: v.pb[0]?.[0] ?? null },
            }
          : null,
        decision_ids: ds.map((d) => d.id),
        normal_day: perCompany[c.symbol],
        theme: themes.stocks?.[c.symbol] ?? null,
      });
    }
  }

  const tradesOut = decisions.map((d) => ({
    id: d.id,
    company: d.company,
    name: d.name,
    side: d.side,
    trade_date: d.trade_date,
    year: Number(d.trade_date.slice(0, 4)),
    month: Number(d.trade_date.slice(5, 7)),
    qty: d.qty,
    qty_adj: d.qty_adj,
    value_inr: round(d.value_inr, 2),
    value_usd: round(d.value_usd, 2),
    avg_price: round(d.avg_price, 4),
    avg_price_adj: d.avg_price_adj,
    price_vs_close: d.price_vs_close ?? null,
    off_market: d.off_market ?? false,
    tags: d.tags,
    isins: d.isins,
    new_money: d.new_money,
    withdrawal: d.withdrawal,
    own_choice: d.own_choice,
    flow_link: d.flow_link,
    companies_same_day: d.companies_same_day,
    checks: d.checks,
    label: d.label,
    fills: d.fills.map((f) => ({ ...f, value_inr: round(f.value_inr, 2), value_usd: round(f.value_usd, 2) })),
  }));

  // market.json: daily from 2021
  const allDates = [...new Set([vix, ...Object.values(markets)].flatMap((s) => s.dates.filter((d) => d >= OUTPUT_START)))].sort();
  const col = (s, arr) => allDates.map((d) => {
    const i = s.dates.indexOf(d);
    return i < 0 ? null : round(arr[i], 2);
  });
  const marketOut = {
    dates: allDates,
    vix: { name: 'India VIX', symbol: VIX_SYMBOL, close: col(vix, vix.close) },
    markets: Object.fromEntries(
      Object.entries(markets).map(([k, s]) => [k, { name: MARKETS[k].name, symbol: MARKETS[k].yahoo, color: MARKETS[k].color, close: col(s, s.close), avg200: col(s, s.sma200) }])
    ),
  };

  const flowSummary = {
    in_count: flows.filter((f) => f.direction === 'in').length,
    out_count: flows.filter((f) => f.direction === 'out').length,
    in_usd: round(flows.filter((f) => f.direction === 'in').reduce((s, f) => s + f.usd, 0), 2),
    out_usd: round(flows.filter((f) => f.direction === 'out').reduce((s, f) => s + f.usd, 0), 2),
    new_money_buys: decisions.filter((d) => d.new_money).length,
    withdrawal_sells: decisions.filter((d) => d.withdrawal).length,
    own_choice_decisions: decisions.filter((d) => d.own_choice).length,
  };

  // the headline numbers we compare with the earlier trial
  const share = (side, fn) => {
    const v = decisions.filter((d) => d.side === side).map(fn).filter((x) => x != null);
    return v.length ? round((v.filter(Boolean).length / v.length) * 100, 1) : null;
  };
  const trial = {
    buys_above_100d: share('Buy', (d) => d.checks.above_100d?.value),
    sells_above_200d: share('Sell', (d) => d.checks.above_200d?.value),
    sells_pe_above_3y: share('Sell', (d) => d.checks.pe_vs_3y?.value),
    buys_vix_above_15: share('Buy', (d) => d.checks.vix_above_15?.value),
    sells_vix_above_15: share('Sell', (d) => d.checks.vix_above_15?.value),
    normal_day_vix_above_15: baseRates.vix_above_15.pct,
    new_money_buys: flowSummary.new_money_buys,
  };

  const lastPriceDate = [vix, ...Object.values(markets)].map((s) => s.last).sort().at(-1);
  const meta = {
    generated_at: new Date().toISOString(),
    source_file: rep.file,
    fund: rep.fund,
    report_updated_through: rep.updatedThrough,
    period: rep.period,
    trades_till: lifeTo,
    first_trade: lifeFrom,
    prices_as_of: lastPriceDate,
    counts: {
      sheet_rows: rep.sheetRows,
      transactions: rep.transactions.length,
      buy_fills: rep.counts.Buy,
      sell_fills: rep.counts.Sell,
      spotfx: rep.counts.SpotFX,
      isins: seen.size,
      companies: companies.size,
      decisions: decisions.length,
      buy_decisions: decisions.filter((d) => d.side === 'Buy').length,
      sell_decisions: decisions.filter((d) => d.side === 'Sell').length,
      book_amount_total: round(rep.total, 2),
    },
    validation: rep.validation,
    excel_exceptions: rep.exceptions,
    markets: Object.fromEntries(Object.entries(MARKETS).map(([k, m]) => [k, { name: m.name, color: m.color, from: markets[k].first }])),
    horizons: HORIZONS,
    coverage,
    price_factors: priceFactors,
    tagged_trades: decisions.filter((d) => d.tags.length).map((d) => ({ id: d.id, name: d.name, side: d.side, date: d.trade_date, tags: d.tags, own_choice: d.own_choice, price_vs_close: d.price_vs_close ?? null })),
    flows: flowSummary,
    trial,
    themes: {
      status: themes.status,
      model: themes.model,
      tagging: tagResult ? { status: tagResult.status, tagged: tagResult.tagged, waiting: tagResult.wanted - tagResult.tagged } : null,
      rows_total: themes.rows_total ?? 0,
      rows_checked_by_human: themes.rows_checked_by_human ?? 0,
      theme_count: themes.themes.length,
    },
    bedrock_model: themes.model,
    warnings: getWarnings(),
    build_seconds: Math.round((Date.now() - t0) / 1000),
  };

  writeJson(path.join(OUT_DIR, 'trades.json'), tradesOut);
  writeJson(path.join(OUT_DIR, 'flows.json'), { flows, summary: flowSummary, rules: { new_money: '≥5 companies bought that day and ≥$200K came in within the 7 days before', withdrawal: '≥3 companies sold that day and ≥$50K went out within 10 days either side' } });
  writeJson(path.join(OUT_DIR, 'market.json'), marketOut);
  writeJson(path.join(OUT_DIR, 'base-rates.json'), baseRates);
  writeJson(path.join(OUT_DIR, 'themes.json'), themes);
  meta.warnings = getWarnings();
  writeJson(path.join(OUT_DIR, 'meta.json'), meta, true);

  // size report
  let bytes = 0;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : (bytes += fs.statSync(path.join(d, e.name)).size)));
  walk(OUT_DIR);
  log(`\nDone in ${meta.build_seconds}s · public/data = ${(bytes / 1e6).toFixed(2)} MB · ${getWarnings().length} warnings`);
  log('Trial comparison:', JSON.stringify(trial));
  log('Flows:', JSON.stringify(flowSummary));
}

main().catch((e) => {
  console.error('\nBUILD FAILED');
  console.error(e instanceof BuildError ? e.message : e.stack || e.message);
  process.exit(1);
});
