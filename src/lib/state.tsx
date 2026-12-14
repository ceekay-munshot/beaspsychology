// Global controls (year, all/own choices, count/amount, ₹/$, market) + the current route.
// State lives in one React context and is mirrored to the URL hash and localStorage.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { MarketKey } from './palette';
import type { Trade } from './types';
import { normaliseRoute, type Route } from './nav';

export type Scope = 'all' | 'own';
export type Measure = 'count' | 'amount';
export type Ccy = 'inr' | 'usd';
export interface Filters {
  year: 'all' | number;
  scope: Scope;
  measure: Measure;
  ccy: Ccy;
  market: MarketKey;
}
export const DEFAULT_FILTERS: Filters = { year: 'all', scope: 'all', measure: 'count', ccy: 'inr', market: 'smallcap250' };

const LS_KEY = 'beas-tp-filters-v1';
const MARKETS: MarketKey[] = ['smallcap250', 'nifty50', 'midcap150'];

function sanitize(raw: Record<string, unknown>, base: Filters): Filters {
  const f = { ...base };
  const y = raw.year;
  if (y === 'all') f.year = 'all';
  else if (y != null && /^\d{4}$/.test(String(y))) f.year = Number(y);
  if (raw.scope === 'all' || raw.scope === 'own') f.scope = raw.scope;
  if (raw.measure === 'count' || raw.measure === 'amount') f.measure = raw.measure;
  if (raw.ccy === 'inr' || raw.ccy === 'usd') f.ccy = raw.ccy;
  if (MARKETS.includes(raw.market as MarketKey)) f.market = raw.market as MarketKey;
  return f;
}

function parseHash(hash: string): { route: Route; params: Record<string, string> } {
  const h = hash.replace(/^#\/?/, '');
  const [path, query = ''] = h.split('?');
  const [tab, sub] = path.split('/').filter(Boolean);
  const params = Object.fromEntries(new URLSearchParams(query));
  return { route: normaliseRoute(tab, sub), params };
}

function buildHash(route: Route, f: Filters): string {
  const path = route.sub ? `/${route.tab}/${route.sub}` : `/${route.tab}`;
  if (route.tab === 'health') return `#${path}`;
  const q = new URLSearchParams();
  // only non-default values, so links stay short
  (Object.keys(DEFAULT_FILTERS) as (keyof Filters)[]).forEach((k) => {
    if (f[k] !== DEFAULT_FILTERS[k]) q.set(k, String(f[k]));
  });
  const qs = q.toString();
  return `#${path}${qs ? `?${qs}` : ''}`;
}

function readStored(): Filters {
  try {
    return sanitize(JSON.parse(localStorage.getItem(LS_KEY) ?? '{}'), DEFAULT_FILTERS);
  } catch {
    return DEFAULT_FILTERS;
  }
}

interface Ctx {
  filters: Filters;
  setFilter: <K extends keyof Filters>(k: K, v: Filters[K]) => void;
  route: Route;
  navigate: (tab: string, sub?: string | null) => void;
}
const StateCtx = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(() => {
    const { route, params } = parseHash(location.hash);
    return { route, filters: sanitize(params, readStored()) };
  }, []);
  const [route, setRoute] = useState<Route>(initial.route);
  const [filters, setFilters] = useState<Filters>(initial.filters);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  // state → URL + localStorage
  useEffect(() => {
    const next = buildHash(route, filters);
    if (location.hash !== next) history.replaceState(null, '', next);
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(filters));
    } catch {
      /* private mode */
    }
  }, [route, filters]);

  // URL → state (back/forward, pasted links)
  useEffect(() => {
    const onHash = () => {
      const { route: r, params } = parseHash(location.hash);
      setRoute((cur) => (cur.tab === r.tab && cur.sub === r.sub ? cur : r));
      if (Object.keys(params).length) setFilters((cur) => sanitize(params, cur));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const setFilter = useCallback(<K extends keyof Filters>(k: K, v: Filters[K]) => setFilters((f) => ({ ...f, [k]: v })), []);
  const navigate = useCallback((tab: string, sub?: string | null) => {
    const r = normaliseRoute(tab, sub ?? undefined);
    // push a history entry for tab changes so Back works
    const next = buildHash(r, filtersRef.current);
    if (location.hash !== next) history.pushState(null, '', next);
    setRoute(r);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const value = useMemo(() => ({ filters, setFilter, route, navigate }), [filters, setFilter, route, navigate]);
  return <StateCtx.Provider value={value}>{children}</StateCtx.Provider>;
}

export function useAppState(): Ctx {
  const c = useContext(StateCtx);
  if (!c) throw new Error('useAppState must be used inside AppStateProvider');
  return c;
}

/** Trades after the global Year and All/Own controls. Every chart uses this. */
export function useFilteredTrades(trades: Trade[]) {
  const { filters } = useAppState();
  return useMemo(() => {
    const list = trades.filter((t) => (filters.year === 'all' || t.year === filters.year) && (filters.scope === 'all' || t.own_choice));
    const amountOf = (t: Trade) => (filters.ccy === 'usd' ? t.value_usd : t.value_inr);
    const valueOf = (t: Trade) => (filters.measure === 'count' ? 1 : amountOf(t));
    return { trades: list, filters, amountOf, valueOf };
  }, [trades, filters]);
}
