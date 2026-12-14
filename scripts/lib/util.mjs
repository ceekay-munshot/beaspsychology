// Small shared helpers for the data pipeline: logging, dates, HTTP with retry + cache.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
export const CACHE_DIR = path.join(ROOT, 'data', 'cache');
export const OUT_DIR = path.join(ROOT, 'public', 'data');

export const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const warnings = [];
export function log(...a) {
  console.log(...a);
}
export function warn(msg) {
  warnings.push(msg);
  console.warn('WARN:', msg);
}
export function getWarnings() {
  return [...warnings];
}

export class BuildError extends Error {}

/** Date → 'YYYY-MM-DD' from UTC parts (Excel dates arrive as UTC midnight). */
export function isoFromUTC(d) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export const unixToIso = (s) => isoFromUTC(new Date(s * 1000));
export const isoToUnix = (iso) => Math.floor(Date.parse(iso + 'T00:00:00Z') / 1000);
export function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return isoFromUTC(d);
}
export function addYears(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCFullYear(d.getUTCFullYear() + n);
  return isoFromUTC(d);
}
export function addMonths(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + n);
  return isoFromUTC(d);
}
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export const todayIso = () => isoFromUTC(new Date());

export const round = (x, dp = 2) => (x == null || !isFinite(x) ? null : Math.round(x * 10 ** dp) / 10 ** dp);

export function ensureDir(d) {
  fs.mkdirSync(d, { recursive: true });
}
export function readJson(p, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return fallback;
  }
}
export function writeJson(p, obj, pretty = false) {
  ensureDir(path.dirname(p));
  fs.writeFileSync(p, pretty ? JSON.stringify(obj, null, 2) + '\n' : JSON.stringify(obj));
}

/** Cache path for a key (safe filename). */
export function cachePath(kind, key, ext = 'json') {
  const safe = key.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 80);
  const h = crypto.createHash('md5').update(key).digest('hex').slice(0, 8);
  return path.join(CACHE_DIR, kind, `${safe}-${h}.${ext}`);
}

/** Age of a cache file in hours (Infinity if missing). */
export function cacheAgeHours(p) {
  try {
    return (Date.now() - fs.statSync(p).mtimeMs) / 3600000;
  } catch {
    return Infinity;
  }
}

let lastCall = {};
/**
 * GET with throttle (per host), browser-like UA, 3 retries with backoff.
 * Returns { status, text } — never throws on HTTP status, only on network failure after retries.
 */
export async function httpGet(url, { gapMs = 250, headers = {}, retries = 3, timeoutMs = 30000 } = {}) {
  const host = new URL(url).host;
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const wait = (lastCall[host] ?? 0) + gapMs - Date.now();
    if (wait > 0) await sleep(wait);
    if (attempt > 0) await sleep(800 * 2 ** (attempt - 1));
    lastCall[host] = Date.now();
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json,text/html,*/*', 'Accept-Language': 'en-US,en;q=0.9', ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const text = await res.text();
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      return { status: res.status, text };
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(`GET failed after ${retries + 1} attempts: ${url.replace(/\?.*/, '')} (${lastErr?.message})`);
}
