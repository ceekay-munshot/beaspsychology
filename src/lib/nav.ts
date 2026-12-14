// The tab / sub-tab map. Tab + sub-tab live in the URL hash, e.g. #/timing/stock.
import {
  ClipboardCheck,
  Crosshair,
  Waves,
  RefreshCw,
  Table2,
  Scale,
  CalendarDays,
  LineChart,
  Gauge,
  FastForward,
  TrendingUp,
  Activity,
  ArrowLeftRight,
  GanttChart,
  Network,
  type LucideIcon,
} from 'lucide-react';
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
  {
    key: 'checklist',
    label: 'The Checklist',
    icon: ClipboardCheck,
    color: C.brand,
    subs: [
      { key: 'buys-sells', label: 'Buys vs Sells', icon: Scale },
      { key: 'month', label: 'By Month', icon: CalendarDays },
    ],
    defaultSub: 'month', // Phase 1: the live view. Switch to 'buys-sells' once it is built.
  },
  {
    key: 'timing',
    label: 'Timing',
    icon: Crosshair,
    color: C.pink,
    subs: [
      { key: 'stock', label: 'Stock by Stock', icon: LineChart },
      { key: 'dip', label: 'Buy-the-Dip Meter', icon: Gauge },
      { key: 'next', label: 'What Happened Next', icon: FastForward },
    ],
    defaultSub: 'stock',
  },
  {
    key: 'mood',
    label: 'Market Mood',
    icon: Waves,
    color: C.midcap150,
    subs: [
      { key: 'trend', label: 'Market Trend', icon: TrendingUp },
      { key: 'fear', label: 'Fear Meter', icon: Activity },
      { key: 'money', label: 'Money In & Out', icon: ArrowLeftRight },
    ],
    defaultSub: 'trend',
  },
  {
    key: 'cycles',
    label: 'Sector Cycles',
    icon: RefreshCw,
    color: '#14B8A6',
    subs: [
      { key: 'timeline', label: 'Theme Timeline', icon: GanttChart },
      { key: 'role', label: 'Main or Side Player', icon: Network },
    ],
    defaultSub: 'timeline',
  },
  {
    key: 'book',
    label: 'Trade Book',
    icon: Table2,
    color: C.violet,
    subs: [],
    defaultSub: null,
  },
];

export interface Route {
  tab: string;
  sub: string | null;
}
export const DEFAULT_ROUTE: Route = { tab: 'checklist', sub: 'month' };

export function normaliseRoute(tab: string | undefined, sub: string | undefined | null): Route {
  if (tab === 'health') return { tab: 'health', sub: null };
  const t = NAV.find((n) => n.key === tab);
  if (!t) return DEFAULT_ROUTE;
  if (!t.subs.length) return { tab: t.key, sub: null };
  const s = t.subs.find((x) => x.key === sub);
  return { tab: t.key, sub: s ? s.key : t.defaultSub ?? t.subs[0].key };
}
