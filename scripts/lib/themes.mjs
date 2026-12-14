// Sector themes (§12): Claude tags each company (sector, theme, role, peers) into data/themes.csv,
// then we build an equal-weight "theme basket" per theme and the cycle stats per stock.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, log, warn, round, addMonths, todayIso, daysBetween } from './util.mjs';
import { SECTOR_INDICES, THEME_COLORS, OUTPUT_START } from './config.mjs';
import { callClaude, modelChain, bedrockConfigured } from './bedrock.mjs';
import { yahooChart } from './yahoo.mjs';
import { idxOnOrBefore, positionMeter, positionBand, weeklyIndices } from './series.mjs';

export const THEMES_CSV = path.join(ROOT, 'data', 'themes.csv');
export const CSV_COLUMNS = ['symbol', 'company', 'sector', 'theme', 'role', 'why', 'official_index', 'peers', 'checked_by_human'];
const ROLES = ['Main player', 'Side player'];

/* ----------------------------- CSV ----------------------------- */

export function parseCsv(text) {
  const rows = [];
  let row = [],
    field = '',
    q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') q = false;
      else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function readThemesCsv(file = THEMES_CSV) {
  if (!fs.existsSync(file)) return [];
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((r) => Object.fromEntries(CSV_COLUMNS.map((c) => [c, (r[head.indexOf(c)] ?? '').trim()])));
}

export function writeThemesCsv(rows, file = THEMES_CSV) {
  const lines = [CSV_COLUMNS.join(',')];
  for (const r of rows) lines.push(CSV_COLUMNS.map((c) => csvCell(r[c])).join(','));
  fs.writeFileSync(file, lines.join('\n') + '\n');
}

export const isHumanChecked = (r) => /^(yes|y|true|1)$/i.test(String(r?.checked_by_human ?? '').trim());
export const isFilled = (r) => Boolean(r && r.sector && r.theme && r.role);

/* ----------------------- Claude answer parsing ----------------------- */

/** Strip code fences and pull out the first JSON array. */
export function extractJsonArray(text) {
  if (!text) return null;
  let s = String(text).replace(/```(?:json)?/gi, '').trim();
  const a = s.indexOf('[');
  const b = s.lastIndexOf(']');
  if (a < 0 || b <= a) return null;
  try {
    const v = JSON.parse(s.slice(a, b + 1));
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const cleanSym = (s) => String(s || '').trim().toUpperCase().replace(/^NSE:/, '').replace(/\.(NS|BO)$/, '');

/**
 * Validate Claude's items against the batch. Returns { items, problems }.
 * Small slips are coerced (case, ".NS" suffixes, unknown index → null); real gaps are problems.
 */
export function validateThemeItems(arr, batch) {
  const problems = [];
  const items = [];
  if (!Array.isArray(arr)) return { items, problems: ['Answer was not a JSON array'] };
  const want = new Set(batch.map((b) => b.symbol));
  for (const raw of arr) {
    const sym = cleanSym(raw?.symbol);
    if (!want.has(sym)) {
      problems.push(`Unexpected symbol ${raw?.symbol}`);
      continue;
    }
    const it = {
      symbol: sym,
      sector: String(raw.sector ?? '').trim(),
      theme: String(raw.theme ?? '').trim(),
      role: ROLES.find((r) => r.toLowerCase() === String(raw.role ?? '').trim().toLowerCase()) ?? null,
      why: String(raw.why ?? '').trim(),
      official_index: raw.official_index == null || raw.official_index === '' ? null : String(raw.official_index).trim().toLowerCase(),
      peers: Array.isArray(raw.peers) ? [...new Set(raw.peers.map(cleanSym).filter((p) => p && p !== sym))] : [],
    };
    if (it.official_index && !SECTOR_INDICES[it.official_index]) it.official_index = null;
    if (!it.sector || words(it.sector) > 4) problems.push(`${sym}: sector must be 1–3 words`);
    if (!it.theme || words(it.theme) > 6) problems.push(`${sym}: theme must be 1–4 words`);
    if (!it.role) problems.push(`${sym}: role must be "Main player" or "Side player"`);
    if (!it.why || words(it.why) > 22) problems.push(`${sym}: why must be ≤15 words`);
    if (it.peers.length < 4) problems.push(`${sym}: needs 5–8 peers`);
    items.push(it);
  }
  for (const s of want) if (!items.some((i) => i.symbol === s)) problems.push(`Missing ${s}`);
  return { items, problems };
}

/* ----------------------------- Tagging ----------------------------- */

const SYSTEM = `You are an Indian equity analyst who explains things in very simple English.
You classify listed Indian companies into investment themes, the way a fund manager thinks about sector cycles
(for example, in a data-center boom the main players rise first, then side players such as wires, cables and power).
Answer with ONLY a JSON array. No prose, no code fences.`;

function userPrompt(batch, themesSoFar) {
  const idxKeys = Object.keys(SECTOR_INDICES).join(', ');
  return `For each company below, return one JSON object with exactly these keys:
- "symbol": the NSE symbol exactly as given
- "sector": at most 3 plain words, e.g. "Private Banks"
- "theme": the investment story in at most 4 plain words, e.g. "Data centers & AI cloud", "Travel & luggage", "Staffing & outsourcing"
- "role": "Main player" or "Side player" within that theme
- "why": at most 15 simple words explaining the role
- "official_index": one of [${idxKeys}] if an official NSE sector index clearly fits, else null
- "peers": 5 to 8 NSE symbols of listed Indian companies in the same theme, mixing main and side players, NOT including the company itself. Use real, currently listed NSE symbols.

Reuse an existing theme name whenever a company fits it, so similar companies share one theme.
Themes used so far: ${themesSoFar.length ? themesSoFar.map((t) => `"${t}"`).join(', ') : '(none yet)'}

Companies:
${batch.map((b) => `- ${b.name} | NSE: ${b.symbol} | ISIN: ${b.isin}`).join('\n')}

Return ONLY the JSON array with ${batch.length} objects.`;
}

/** Validate that a peer exists on NSE (Yahoo .NS) with ≥250 trading days. */
async function peerOk(sym, cache) {
  if (cache.has(sym)) return cache.get(sym);
  let ok = false;
  try {
    const s = await yahooChart(`${sym}.NS`, { maxAgeHours: 24 * 6 });
    ok = Boolean(s && s.dates.length >= 250);
  } catch {
    ok = false;
  }
  cache.set(sym, ok);
  return ok;
}

/**
 * Fill missing rows of data/themes.csv with Claude. Never touches rows with checked_by_human = yes.
 * Errors never fail the build: they become warnings. Returns { status, model, tagged, rows }.
 */
export async function tagThemes(companies, { force = false, env = process.env } = {}) {
  const existing = readThemesCsv();
  const bySym = new Map(existing.map((r) => [r.symbol, r]));
  // keep every company in the CSV (blank row = waiting for tagging)
  for (const c of companies) {
    if (!bySym.has(c.symbol)) bySym.set(c.symbol, Object.fromEntries(CSV_COLUMNS.map((k) => [k, ''])));
    const r = bySym.get(c.symbol);
    r.symbol = c.symbol;
    if (!r.company) r.company = c.name;
    if (!r.checked_by_human) r.checked_by_human = 'no';
  }
  const todo = companies.filter((c) => {
    const r = bySym.get(c.symbol);
    return !isHumanChecked(r) && (force || !isFilled(r));
  });
  const result = { status: 'ok', model: null, tagged: 0, wanted: todo.length };
  const save = () => {
    const ordered = [...bySym.values()].sort((a, b) => a.symbol.localeCompare(b.symbol));
    writeThemesCsv(ordered);
    result.rows = ordered;
  };

  if (!todo.length) {
    save();
    result.status = existing.length ? 'ok' : 'empty';
    return result;
  }
  if (!bedrockConfigured(env)) {
    warn(`Theme tagging skipped: BEDROCK_API_KEY is not set (${todo.length} companies waiting). The dashboard shows "Being prepared".`);
    save();
    result.status = 'skipped_no_key';
    return result;
  }

  const themesSoFar = new Set([...bySym.values()].filter(isFilled).map((r) => r.theme));
  const peerCache = new Map();
  const chain = modelChain(env);
  for (let i = 0; i < todo.length; i += 12) {
    const batch = todo.slice(i, i + 12);
    let items = null;
    outer: for (const model of chain) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const ans = await callClaude({ system: SYSTEM, user: userPrompt(batch, [...themesSoFar]), models: [model] }, env);
          const v = validateThemeItems(extractJsonArray(ans.text), batch);
          if (!v.problems.length) {
            items = v.items;
            result.model = ans.model;
            break outer;
          }
          warn(`Theme answer from ${model} had problems (attempt ${attempt + 1}): ${v.problems.slice(0, 5).join('; ')}`);
        } catch (e) {
          warn(`Theme tagging call failed on ${model}: ${e.message}`);
          break; // this model is unusable → next model
        }
      }
    }
    if (!items) {
      warn(`Theme tagging gave up on batch ${batch.map((b) => b.symbol).join(', ')}`);
      result.status = 'partial';
      continue;
    }
    for (const it of items) {
      const valid = [];
      for (const p of it.peers.slice(0, 10)) if (await peerOk(p, peerCache)) valid.push(p);
      const dropped = it.peers.filter((p) => !valid.includes(p));
      if (dropped.length) log(`    ${it.symbol}: dropped peers not on NSE with a year of prices: ${dropped.join(', ')}`);
      const r = bySym.get(it.symbol);
      Object.assign(r, {
        sector: it.sector,
        theme: it.theme,
        role: it.role,
        why: it.why,
        official_index: it.official_index ?? '',
        peers: valid.join(';'),
        checked_by_human: 'no',
      });
      themesSoFar.add(it.theme);
      result.tagged++;
    }
    save(); // save after every batch so progress survives a later failure
  }
  save();
  return result;
}

/* --------------------------- Theme baskets --------------------------- */

/**
 * Equal-weight basket that resets daily (§12, revised): starts at 100 on the first trading day on/after `start`;
 * each later day it moves by the simple average % move of the members trading that day (each member vs its own
 * previous close). A member joins the day after its first close (its listing date, or `start`).
 * Single-day moves beyond ±maxMove are ignored as bad data.
 * @param members [{ sym, s: { dates[], close[] } }]
 */
export function dailyResetBasket(members, start = OUTPUT_START, maxMove = 0.25) {
  const series = members.filter((m) => m.s?.dates?.length);
  const cal = [...new Set(series.flatMap((m) => m.s.dates.filter((d) => d >= start)))].sort();
  if (cal.length < 2) return null;
  const pos = series.map((m) => new Map(m.s.dates.map((d, i) => [d, i])));
  const close = [100];
  const ignored = [];
  const joinedAt = new Map();
  for (let t = 1; t < cal.length; t++) {
    const d = cal[t];
    let sum = 0;
    let n = 0;
    series.forEach((m, k) => {
      const i = pos[k].get(d);
      if (i == null || i === 0) return; // not trading today, or its listing day
      const prevDate = m.s.dates[i - 1];
      if (prevDate < cal[0]) return; // no earlier close inside the basket's life yet
      const mv = m.s.close[i] / m.s.close[i - 1] - 1;
      if (!isFinite(mv)) return;
      if (Math.abs(mv) > maxMove) {
        ignored.push({ symbol: m.sym, date: d, move: round(mv * 100, 1) });
        return;
      }
      if (!joinedAt.has(m.sym)) joinedAt.set(m.sym, prevDate);
      sum += mv;
      n++;
    });
    close.push(n ? close[t - 1] * (1 + sum / n) : close[t - 1]);
  }
  return {
    dates: cal,
    close,
    base: cal[0],
    joined: series.map((m) => ({ symbol: m.sym, own: Boolean(m.own), from: joinedAt.get(m.sym) ?? null })),
    ignored,
  };
}

/**
 * Build themes.json from the CSV rows.
 * @param rows CSV rows; @param stocks Map symbol → series; @param decisionsBy Map symbol → decisions
 */
export async function buildThemes(rows, stocks, decisionsBy, companies, tagResult) {
  const filled = rows.filter(isFilled);
  const nCompanies = companies.size ?? companies.length;
  const out = {
    status: filled.length ? (filled.length < nCompanies ? 'partial' : 'ready') : 'pending',
    // which model tagged the rows this run; otherwise the rows came straight from data/themes.csv
    model: tagResult?.model ?? (filled.length ? 'data/themes.csv (filled by Claude in a session)' : null),
    rows_total: rows.length,
    rows_checked_by_human: rows.filter(isHumanChecked).length,
    themes: [],
    stocks: {},
  };
  if (!filled.length) return out;

  const names = [...new Set(filled.map((r) => r.theme))].sort((a, b) => a.localeCompare(b));
  const peerCache = new Map();
  for (const [ti, name] of names.entries()) {
    const memRows = filled.filter((r) => r.theme === name);
    const members = memRows.map((r) => r.symbol);
    const peers = [...new Set(memRows.flatMap((r) => (r.peers || '').split(';').map((s) => s.trim()).filter(Boolean)))].filter((p) => !members.includes(p));
    const official = memRows.map((r) => r.official_index).find((k) => k && SECTOR_INDICES[k]) ?? null;
    const peersLow = memRows.filter((r) => (r.peers || '').split(';').filter(Boolean).length < 4).map((r) => r.symbol);

    // constituents: our stocks + peers with daily closes (members join from their own listing date).
    // A peer must exist on NSE (Yahoo .NS) with at least a year (250 days) of prices.
    const cons = [];
    const rejected = [];
    for (const m of members) if (stocks.get(m)) cons.push({ sym: m, own: true, s: stocks.get(m) });
    for (const p of peers) {
      let s = peerCache.get(p);
      if (s === undefined) {
        s = await yahooChart(`${p}.NS`, { maxAgeHours: 24 * 6 }).catch(() => null);
        peerCache.set(p, s);
      }
      if (s && s.dates.length >= 250) cons.push({ sym: p, own: false, s });
      else rejected.push({ symbol: p, reason: s ? `only ${s.dates.length} days of prices` : 'not found on NSE' });
    }
    if (rejected.length) warn(`Theme "${name}": peers rejected (${rejected.map((r) => `${r.symbol}: ${r.reason}`).join('; ')}) — replace them in data/themes.csv`);
    if (cons.length < 4) warn(`Theme "${name}": only ${cons.length} valid basket members (need at least 4)`);
    const basket = dailyResetBasket(cons, OUTPUT_START);

    // official sector index, rebased to 100 on the basket's base date
    let officialSeries = null;
    if (official && basket) {
      const s = await yahooChart(SECTOR_INDICES[official].yahoo).catch(() => null);
      if (s) {
        const b0 = idxOnOrBefore(s.dates, basket.base);
        const k0 = b0 >= 0 ? b0 : 0;
        const wk = weeklyIndices(s.dates).filter((i) => s.dates[i] >= basket.base);
        officialSeries = { key: official, name: SECTOR_INDICES[official].name, points: wk.map((i) => [s.dates[i], round((s.close[i] / s.close[k0]) * 100, 1)]) };
      }
    }

    const theme = {
      name,
      color: THEME_COLORS[ti % THEME_COLORS.length],
      sectors: [...new Set(memRows.map((r) => r.sector))],
      members: memRows.map((r) => ({ symbol: r.symbol, company: r.company, role: r.role, why: r.why, checked_by_human: isHumanChecked(r) })),
      peers: peers.map((p) => ({ symbol: p, in_basket: cons.some((c) => c.sym === p) })),
      peers_rejected: rejected,
      basket_size: cons.length,
      peers_low: peersLow,
      basket_method: 'Equal weight, reset daily: each day the basket moves by the average % move of the members trading that day. Members join from their listing date; single-day moves beyond ±25% are ignored as bad data.',
      basket_base: basket?.base ?? null,
      basket_members: basket?.joined ?? [],
      ignored_moves: basket ? { count: basket.ignored.length, examples: basket.ignored.slice(0, 10) } : { count: 0, examples: [] },
      basket: basket ? weeklyIndices(basket.dates).map((i) => [basket.dates[i], round(basket.close[i], 1)]) : [],
      official: officialSeries,
    };
    out.themes.push(theme);

    // cycle stats per our stock
    for (const r of memRows) {
      const ds = (decisionsBy.get(r.symbol) ?? []).slice().sort((a, b) => a.trade_date.localeCompare(b.trade_date));
      const buys = ds.filter((d) => d.side === 'Buy');
      const sells = ds.filter((d) => d.side === 'Sell');
      const firstB = buys[0]?.trade_date ?? null;
      const lastS = sells.at(-1)?.trade_date ?? null;
      // still holding = more than 1% of the (split-adjusted) shares bought are not yet sold
      const qb = buys.reduce((a, d) => a + (d.qty_adj ?? d.qty ?? 0), 0);
      const qs = sells.reduce((a, d) => a + (d.qty_adj ?? d.qty ?? 0), 0);
      const stillHolding = !lastS || qb - qs > qb * 0.01;
      const holdEnd = stillHolding ? todayIso() : lastS;
      const stat = {
        theme: name,
        role: r.role,
        sector: r.sector,
        why: r.why,
        official_index: official,
        peers: (r.peers || '').split(';').map((s) => s.trim()).filter(Boolean),
        peers_rejected: rejected.filter((x) => (r.peers || '').split(';').includes(x.symbol)).map((x) => x.symbol),
        checked_by_human: isHumanChecked(r),
        peers_low: peersLow.includes(r.symbol),
        holding: firstB ? { from: firstB, to: holdEnd, still_holding: stillHolding } : null,
        peak: null,
        sell_vs_peak_days: null,
        trades: [],
      };
      if (basket && firstB) {
        const from = addMonths(firstB, -6);
        const to = stillHolding ? todayIso() : addMonths(lastS, 12);
        let best = -1;
        for (let i = 0; i < basket.dates.length; i++) {
          const d = basket.dates[i];
          if (d < from || d > to || basket.close[i] == null) continue;
          if (best < 0 || basket.close[i] > basket.close[best]) best = i;
        }
        if (best >= 0) {
          stat.peak = { date: basket.dates[best], value: round(basket.close[best], 1), window: [from, to], window_complete: to <= basket.dates.at(-1) };
          if (!stillHolding) stat.sell_vs_peak_days = daysBetween(basket.dates[best], lastS); // negative = sold before the peak
        }
        for (const d of ds) {
          const i = idxOnOrBefore(basket.dates, d.trade_date);
          if (i < 0) {
            stat.trades.push({ id: d.id, position: null });
            continue;
          }
          const pm = positionMeter(basket.close, i, 63);
          stat.trades.push({ id: d.id, side: d.side, date: d.trade_date, position: round(pm.position, 1), band: positionBand(pm.position), partial: pm.partial });
        }
      }
      out.stocks[r.symbol] = stat;
    }

    // theme-level cycle: first buy, peak, did we sell before it (all trades in the theme)
    const st = memRows.map((r) => out.stocks[r.symbol]).filter((x) => x?.holding);
    if (basket && st.length) {
      const firstBuy = st.map((x) => x.holding.from).sort()[0];
      const stillHeld = st.some((x) => x.holding.still_holding);
      const lastSell = stillHeld ? null : st.map((x) => x.holding.to).sort().at(-1);
      const from = addMonths(firstBuy, -6);
      const to = stillHeld ? todayIso() : addMonths(lastSell, 12);
      let best = -1;
      for (let i = 0; i < basket.dates.length; i++) {
        if (basket.dates[i] < from || basket.dates[i] > to) continue;
        if (best < 0 || basket.close[i] > basket.close[best]) best = i;
      }
      const fi = idxOnOrBefore(basket.dates, firstBuy);
      const pm = fi >= 0 ? positionMeter(basket.close, fi, 63) : null;
      const lastV = basket.close[basket.close.length - 1];
      theme.cycle = {
        first_buy: firstBuy,
        still_held: stillHeld,
        last_sell: lastSell,
        peak: best >= 0 ? { date: basket.dates[best], value: round(basket.close[best], 1), window_complete: to <= basket.dates.at(-1) } : null,
        // positive = we sold this many days BEFORE the peak; negative = after
        days_sold_before_peak: best >= 0 && lastSell ? daysBetween(lastSell, basket.dates[best]) : null,
        pct_below_peak: best >= 0 && stillHeld ? round((lastV / basket.close[best] - 1) * 100, 1) : null,
        position_at_first_buy: pm ? round(pm.position, 1) : null,
        band_at_first_buy: pm ? positionBand(pm.position) : null,
      };
    }
  }
  return out;
}
