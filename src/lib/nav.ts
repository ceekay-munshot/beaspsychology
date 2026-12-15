// The tab map: one level of tabs, no sub-tabs. The tab lives in the URL hash, e.g. #/market.
import { ClipboardCheck, Waves, RefreshCw, Table2, FastForward, type LucideIcon } from 'lucide-react';
import { C } from './palette';

export interface SubDef {
  key: string;
  label: string;
  icon: LucideIcon;
}
export interface TabNav {
  key: string;
  label: string;
  icon: LucideIcon;
  color: string;
  subs: SubDef[];
  /** sub-tab opened when the tab is clicked */
  defaultSub: string | null;
}

export const NAV: TabNav[] = [
  { key: 'habits', label: 'Our habits', icon: ClipboardCheck, color: C.brand, subs: [], defaultSub: null },
  { key: 'after', label: 'What happened after', icon: FastForward, color: C.pink, subs: [], defaultSub: null },
  { key: 'market', label: 'Market & money', icon: Waves, color: C.midcap150, subs: [], defaultSub: null },
  { key: 'sectors', label: 'Sectors', icon: RefreshCw, color: '#14B8A6', subs: [], defaultSub: null },
  { key: 'stocks', label: 'Stocks & trades', icon: Table2, color: C.violet, subs: [], defaultSub: null },
];

/** Older links (tab/sub-tab) still open the page that now holds that content. */
const OLD_ROUTES: Record<string, string> = {
  checklist: 'habits',
  'timing/dip': 'habits',
  'timing/next': 'after',
  timing: 'stocks',
  mood: 'market',
  cycles: 'sectors',
  book: 'stocks',
};

export interface Route {
  tab: string;
  sub: string | null;
}
export const DEFAULT_ROUTE: Route = { tab: 'habits', sub: null };

export function normaliseRoute(tab: string | undefined, sub: string | undefined | null): Route {
  if (tab === 'health') return { tab: 'health', sub: null };
  const mapped = tab ? OLD_ROUTES[`${tab}/${sub}`] ?? OLD_ROUTES[tab] : undefined;
  const t = NAV.find((n) => n.key === (mapped ?? tab));
  if (!t) return DEFAULT_ROUTE;
  if (!t.subs.length) return { tab: t.key, sub: null };
  const s = t.subs.find((x) => x.key === sub);
  return { tab: t.key, sub: s ? s.key : t.defaultSub ?? t.subs[0].key };
}
