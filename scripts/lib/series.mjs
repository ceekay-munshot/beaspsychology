// Daily-series helpers: lookups, moving averages, % changes, the 0–100 position meter.

/** Index of the last date ≤ d (binary search), or -1. */
export function idxOnOrBefore(dates, d) {
  let lo = 0,
    hi = dates.length - 1,
    ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] <= d) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

/** Simple moving average over n points; null until n points exist. */
export function sma(values, n) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

export const pctChange = (a, b) => (a == null || b == null || a === 0 ? null : (b / a - 1) * 100);

/**
 * Where close[i] sits between the lowest and highest close from i−w to i+w (0 = bottom, 100 = top).
 * partial = fewer than w points after i (or before).
 */
export function positionMeter(close, i, w = 63) {
  const lo = Math.max(0, i - w);
  const hi = Math.min(close.length - 1, i + w);
  let mn = Infinity,
    mx = -Infinity;
  for (let k = lo; k <= hi; k++) {
    if (close[k] < mn) mn = close[k];
    if (close[k] > mx) mx = close[k];
  }
  const pos = mx > mn ? ((close[i] - mn) / (mx - mn)) * 100 : 50;
  return { position: pos, partial: hi - i < w, partial_before: i - lo < w, low: mn, high: mx };
}

export function positionBand(p) {
  if (p == null) return null;
  const r = Math.round(p);
  return r <= 33 ? 'Near bottom' : r <= 66 ? 'Middle' : 'Near top';
}

/** Weekly [date, value] points: last value ≤ d, and the mean of values in (from, d]. */
export function weeklyAt(points, d) {
  let lo = 0,
    hi = points.length - 1,
    ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid][0] <= d) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}
export function meanBetween(points, fromExcl, toIncl) {
  let s = 0,
    n = 0;
  for (const [d, v] of points) {
    if (d > fromExcl && d <= toIncl) {
      s += v;
      n++;
    }
  }
  return n ? s / n : null;
}

/** Thin a daily series to one point per ISO week (the last trading day of each week). */
export function weeklyIndices(dates) {
  const keep = [];
  for (let i = 0; i < dates.length; i++) {
    const next = dates[i + 1];
    if (!next || weekKey(next) !== weekKey(dates[i])) keep.push(i);
  }
  return keep;
}
function weekKey(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  const day = (d.getUTCDay() + 6) % 7; // Mon=0
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}
