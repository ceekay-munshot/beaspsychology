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
      { key: 'buys-sells', label: 'Our habits', icon: Scale },
      { key: 'month', label: 'By Month', icon: CalendarDays },
    ],
    defaultSub: 'buys-sells',
  },
  {
    key: 'timing',
    label: 'Timing',
    icon: Crosshair,
    color: C.pink,
    subs: [
      { key: 'stock', label: 'One stock at a time', icon: LineChart },
      { key: 'dip', label: 'Did we buy low?', icon: Gauge },
      { key: 'next', label: 'What happened after', icon: FastForward },
    ],
    defaultSub: 'stock',
  },
  {
    key: 'mood',
    label: 'Market Mood',
    icon: Waves,
    color: C.midcap150,
    subs: [
      { key: 'trend', label: 'Was the market going up or down?', icon: TrendingUp },
      { key: 'fear', label: 'Nervous or calm market?', icon: Activity },
      { key: 'money', label: 'Investor money in and out', icon: ArrowLeftRight },
    ],
    defaultSub: 'trend',
  },
  {
    key: 'cycles',
    label: 'Sector Timing',
    icon: RefreshCw,
    color: '#14B8A6',
    subs: [
      { key: 'timeline', label: 'How long we held each sector', icon: GanttChart },
      { key: 'role', label: 'Direct or indirect plays', icon: Network },
    ],
    defaultSub: 'timeline',
  },
  {
    key: 'book',
    label: 'All trades list',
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
export const DEFAULT_ROUTE: Route = { tab: 'checklist', sub: 'buys-sells' };

export function normaliseRoute(tab: string | undefined, sub: string | undefined | null): Route {
  if (tab === 'health') return { tab: 'health', sub: null };
  const t = NAV.find((n) => n.key === tab);
  if (!t) return DEFAULT_ROUTE;
  if (!t.subs.length) return { tab: t.key, sub: null };
  const s = t.subs.find((x) => x.key === sub);
  return { tab: t.key, sub: s ? s.key : t.defaultSub ?? t.subs[0].key };
}
