// Loads the generated JSON once. Stocks and themes load lazily when a view needs them (Phase 2/3).
import { useEffect, useState } from 'react';
import type { AppData } from './types';

const BASE = `${import.meta.env.BASE_URL}data/`;

async function getJson<T>(name: string): Promise<T> {
  const res = await fetch(`${BASE}${name}`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${name} could not be loaded (HTTP ${res.status})`);
  return (await res.json()) as T;
}

export type LoadState = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; data: AppData };

let cache: Promise<AppData> | null = null;
export function loadAppData(): Promise<AppData> {
  cache ??= Promise.all([
    getJson<AppData['meta']>('meta.json'),
    getJson<AppData['trades']>('trades.json'),
    getJson<AppData['market']>('market.json'),
    getJson<AppData['flows']>('flows.json'),
    getJson<AppData['baseRates']>('base-rates.json'),
  ]).then(([meta, trades, market, flows, baseRates]) => ({ meta, trades, market, flows, baseRates }));
  cache.catch(() => (cache = null));
  return cache;
}

export function useAppData(): LoadState {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    loadAppData()
      .then((data) => alive && setState({ status: 'ready', data }))
      .catch((e: Error) => alive && setState({ status: 'error', error: e.message }));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

/** Lazy loader for per-stock and theme files (used from Phase 2). */
const lazy = new Map<string, Promise<unknown>>();
export function loadFile<T>(name: string): Promise<T> {
  if (!lazy.has(name)) {
    const p = getJson<T>(name);
    p.catch(() => lazy.delete(name));
    lazy.set(name, p);
  }
  return lazy.get(name) as Promise<T>;
}
