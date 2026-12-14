// Screener.in public chart API (no login): company id lookup and weekly P/E and P/B history.
import { httpGet, cachePath, cacheAgeHours, readJson, writeJson, warn } from './util.mjs';
import fs from 'node:fs';

const GAP = 700;
const BASE = 'https://www.screener.in';

/** Find Screener's company url + numeric id for an NSE code (cached forever). */
export async function screenerLookup(code) {
  const p = cachePath('screener-id', code);
  const hit = readJson(p);
  if (hit && hit.id) return hit;
  const s = await httpGet(`${BASE}/api/company/search/?q=${encodeURIComponent(code)}&v=3&fts=1`, { gapMs: GAP });
  if (s.status !== 200) throw new Error(`Screener search ${code}: HTTP ${s.status}`);
  const results = JSON.parse(s.text).filter((r) => r.url && r.url.startsWith('/company/'));
  if (!results.length) return null;
  const url = results[0].url;
  const page = await httpGet(`${BASE}${url}`, { gapMs: GAP });
  const m = page.text.match(/data-company-id="(\d+)"/);
  if (!m) throw new Error(`Screener page ${url}: no company id`);
  const slug = url.split('/')[2];
  const out = { id: Number(m[1]), url, slug, name: results[0].name };
  writeJson(p, out);
  return out;
}

const QUERIES = {
  pe: { q: 'Price+to+Earning-Median+PE-EPS', metric: 'Price to Earning' },
  pb: { q: 'Price+to+book+value-Median+PBV-Book+value', metric: 'Price to book value' },
};

async function fetchMetric(id, kind, consolidated) {
  const { q, metric } = QUERIES[kind];
  const url = `${BASE}/api/company/${id}/chart/?q=${q}&days=3650${consolidated ? '&consolidated=true' : ''}`;
  const res = await httpGet(url, { gapMs: GAP });
  if (res.status !== 200) throw new Error(`Screener chart ${id} ${kind}: HTTP ${res.status}`);
  const ds = (JSON.parse(res.text).datasets ?? []).find((d) => d.metric === metric);
  const values = Array.isArray(ds?.values) ? ds.values : [];
  // keep only real, positive values (loss years make P/E meaningless)
  return values
    .map(([d, v]) => [d, v == null ? null : Number(v)])
    .filter(([d, v]) => typeof d === 'string' && v != null && isFinite(v) && v > 0);
}

/**
 * Weekly P/E and P/B for a Screener company id.
 * Consolidated first. Standalone is used instead when consolidated has fewer than 10 values (e.g. banks),
 * or when consolidated reporting began more than a year after standalone history starts
 * (some small companies only started consolidating recently — e.g. Permanent Magnets, E2E Networks),
 * because the 3-yr and 5-yr checks need the long history.
 * Returns { pe:[[date,v]], pb:[[date,v]], pe_basis, pb_basis }.
 */
export async function screenerValuation(id, { maxAgeHours = 72 } = {}) {
  const p = cachePath('screener', `${id}-v2`);
  if (cacheAgeHours(p) < maxAgeHours) return readJson(p);
  try {
    const out = {};
    for (const kind of ['pe', 'pb']) {
      const cons = await fetchMetric(id, kind, true);
      let vals = cons;
      let basis = 'consolidated';
      if (cons.length < 10) {
        vals = await fetchMetric(id, kind, false);
        basis = 'standalone';
      } else {
        const sa = await fetchMetric(id, kind, false);
        const startGap = sa.length ? (Date.parse(cons[0][0]) - Date.parse(sa[0][0])) / 86400000 : 0;
        if (sa.length > cons.length && startGap > 365) {
          vals = sa;
          basis = 'standalone (consolidated history too short)';
        }
      }
      out[kind] = vals;
      out[`${kind}_basis`] = basis;
    }
    writeJson(p, out);
    return out;
  } catch (e) {
    if (fs.existsSync(p)) {
      warn(`Screener refresh failed for id ${id} (${e.message}); using cached values`);
      return readJson(p);
    }
    throw e;
  }
}
