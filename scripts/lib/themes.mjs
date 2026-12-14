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
 * Build themes.json from the CSV rows.
 * @param rows CSV rows; @param stocks Map symbol → series; @param decisionsBy Map symbol → decisions
 */
export async function buildThemes(rows, stocks, decisionsBy, companies, tagResult) {
  const filled = rows.filter(isFilled);
  const nCompanies = companies.size ?? companies.length;
  const out = {
    status: filled.length ? (filled.length < nCompanies ? 'partial' : 'ready') : 'pending',
    model: tagResult?.model ?? null,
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

    // constituents: our stocks + peers with daily closes
    const cons = [];
    for (const m of members) if (stocks.get(m)) cons.push({ sym: m, own: true, s: stocks.get(m) });
    for (const p of peers) {
      let s = peerCache.get(p);
      if (s === undefined) {
        s = await yahooChart(`${p}.NS`, { maxAgeHours: 24 * 6 }).catch(() => null);
        peerCache.set(p, s);
      }
      if (s && s.dates.length >= 250) cons.push({ sym: p, own: false, s });
    }

    // the window we need covered: from 6 months before the theme's first buy
    const firstBuy = members.flatMap((m) => (decisionsBy.get(m) ?? []).filter((d) => d.side === 'Buy').map((d) => d.trade_date)).sort()[0] ?? OUTPUT_START;
    const needFrom = addMonths(firstBuy, -6);
    let use = cons.filter((c) => c.s.dates[0] <= (needFrom > OUTPUT_START ? needFrom : OUTPUT_START));
    const leftOut = cons.filter((c) => !use.includes(c)).map((c) => ({ symbol: c.sym, reason: 'Listed too recently for this theme window' }));
    if (use.length < 3) {
      use = cons;
      leftOut.length = 0;
    }
    let basket = null;
    if (use.length) {
      const base = use.reduce((mx, c) => (c.s.dates[0] > mx ? c.s.dates[0] : mx), OUTPUT_START);
      // trading calendar: union of constituent dates from base
      const cal = [...new Set(use.flatMap((c) => c.s.dates.filter((d) => d >= base)))].sort();
      const baseVals = use.map((c) => c.s.close[idxOnOrBefore(c.s.dates, cal[0])]);
      const vals = cal.map((d) => {
        let sum = 0,
          n = 0;
        use.forEach((c, k) => {
          const j = idxOnOrBefore(c.s.dates, d);
          if (j >= 0) {
            sum += (c.s.close[j] / baseVals[k]) * 100;
            n++;
          }
        });
        return n ? sum / n : null;
      });
      basket = { dates: cal, close: vals, base };
    }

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
      peers: peers.map((p) => ({ symbol: p, in_basket: use.some((c) => c.sym === p) })),
      left_out: leftOut,
      peers_low: peersLow,
      basket_base: basket?.base ?? null,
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
      const lastB = buys.at(-1)?.trade_date ?? null;
      const lastS = sells.at(-1)?.trade_date ?? null;
      const stillHolding = !lastS || (lastB && lastB > lastS);
      const holdEnd = stillHolding ? todayIso() : lastS;
      const stat = {
        theme: name,
        role: r.role,
        sector: r.sector,
        why: r.why,
        official_index: official,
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
  }
  return out;
}
