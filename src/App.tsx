import { lazy, Suspense, useMemo } from 'react';
import { CalendarCheck, RefreshCcw } from 'lucide-react';
import { useAppData } from './lib/data';
import { useAppState } from './lib/state';
import { NAV } from './lib/nav';
import { C } from './lib/palette';
import { dateLabel, relativeTime } from './lib/format';
import { Header } from './components/Header';
import { ControlBar } from './components/ControlBar';
import { Tabs, SubTabs } from './components/ui/Tabs';
import { Pill } from './components/ui/Card';
import { PageSkeleton, ErrorState } from './components/ui/States';
const ByMonth = lazy(() => import('./tabs/checklist/ByMonth'));
const BuysVsSells = lazy(() => import('./tabs/checklist/BuysVsSells'));
const StockByStock = lazy(() => import('./tabs/timing/StockByStock'));
const BuyTheDip = lazy(() => import('./tabs/timing/BuyTheDip'));
const WhatNext = lazy(() => import('./tabs/timing/WhatNext'));
const MarketTrend = lazy(() => import('./tabs/mood/MarketTrend'));
const FearMeter = lazy(() => import('./tabs/mood/FearMeter'));
const MoneyInOut = lazy(() => import('./tabs/mood/MoneyInOut'));
const ThemeTimeline = lazy(() => import('./tabs/cycles/ThemeTimeline'));
const MainOrSide = lazy(() => import('./tabs/cycles/MainOrSide'));
const TradeBook = lazy(() => import('./tabs/book/TradeBook'));
const Health = lazy(() => import('./tabs/Health'));
import type { AppData } from './lib/types';

export default function App() {
  const state = useAppData();
  const { route, navigate } = useAppState();
  const data = state.status === 'ready' ? state.data : null;
  const years = useMemo(() => (data ? [...new Set(data.trades.map((t) => t.year))].sort((a, b) => a - b) : []), [data]);
  const tab = NAV.find((n) => n.key === route.tab);

  return (
    <div className="min-h-screen bg-canvas">
      <div className="sticky top-0 z-50 isolate [transform:translateZ(0)]" data-sticky-header>
        <Header meta={data?.meta} />
        {route.tab !== 'health' && (
          <div className="border-b border-black/[0.06] bg-canvas">
            <div className="mx-auto max-w-page px-4 sm:px-6">
              <ControlBar years={years} />
              <Tabs tabs={NAV.map((n) => ({ key: n.key, label: n.label, icon: n.icon, color: n.color }))} active={route.tab} onChange={(k) => navigate(k)} />
            </div>
          </div>
        )}
      </div>

      <main className="mx-auto max-w-page px-4 pb-16 pt-4 sm:px-6">
        {data && route.tab !== 'health' && (
          <div className="mb-4 flex flex-wrap gap-2 md:hidden">
            <Pill icon={CalendarCheck} color={C.brand}>
              Trades till {dateLabel(data.meta.trades_till)}
            </Pill>
            <Pill icon={RefreshCcw} color={C.buy}>
              Prices updated {relativeTime(data.meta.generated_at)}
            </Pill>
          </div>
        )}

        {route.tab !== 'health' && tab && tab.subs.length > 0 && (
          <div className="mb-4">
            <SubTabs tabs={tab.subs.map((s) => ({ ...s, color: tab.color }))} active={route.sub ?? ''} onChange={(s) => navigate(tab.key, s)} />
          </div>
        )}

        {state.status === 'loading' && <PageSkeleton />}
        {state.status === 'error' && <ErrorState message={state.error} />}
        {data && <View data={data} />}
      </main>
    </div>
  );
}

function View({ data }: { data: AppData }) {
  const { route } = useAppState();
  const key = route.tab === 'health' ? 'health' : `${route.tab}/${route.sub}`;
  const views: Record<string, JSX.Element> = {
    health: <Health data={data} />,
    'checklist/buys-sells': <BuysVsSells data={data} />,
    'checklist/month': <ByMonth data={data} />,
    'timing/stock': <StockByStock data={data} />,
    'timing/dip': <BuyTheDip data={data} />,
    'timing/next': <WhatNext data={data} />,
    'mood/trend': <MarketTrend data={data} />,
    'mood/fear': <FearMeter data={data} />,
    'mood/money': <MoneyInOut data={data} />,
    'cycles/timeline': <ThemeTimeline data={data} />,
    'cycles/role': <MainOrSide data={data} />,
    'book/null': <TradeBook data={data} />,
  };
  return (
    <Suspense fallback={<PageSkeleton />}>
      <div key={key}>{views[key] ?? views['checklist/buys-sells']}</div>
    </Suspense>
  );
}
