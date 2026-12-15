import { lazy, Suspense, useMemo } from 'react';
import { CalendarCheck, RefreshCcw } from 'lucide-react';
import { useAppData } from './lib/data';
import { useAppState } from './lib/state';
import { NAV } from './lib/nav';
import { C } from './lib/palette';
import { dateLabel, relativeTime } from './lib/format';
import { Header } from './components/Header';
import { ControlBar } from './components/ControlBar';
import { Tabs } from './components/ui/Tabs';
import { Pill } from './components/ui/Card';
import { PageSkeleton, ErrorState } from './components/ui/States';
import { ProofScroller } from './components/Insights';
const BuysVsSells = lazy(() => import('./tabs/checklist/BuysVsSells'));
const WhatNext = lazy(() => import('./tabs/timing/WhatNext'));
const MarketMoney = lazy(() => import('./tabs/market/MarketMoney'));
const ThemeTimeline = lazy(() => import('./tabs/cycles/ThemeTimeline'));
const StocksTrades = lazy(() => import('./tabs/stocks/StocksTrades'));
const Health = lazy(() => import('./tabs/Health'));
import type { AppData } from './lib/types';

export default function App() {
  const state = useAppData();
  const { route, navigate } = useAppState();
  const data = state.status === 'ready' ? state.data : null;
  const years = useMemo(() => (data ? [...new Set(data.trades.map((t) => t.year))].sort((a, b) => a - b) : []), [data]);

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

        {state.status === 'loading' && <PageSkeleton />}
        {state.status === 'error' && <ErrorState message={state.error} />}
        {data && <View data={data} />}
        <ProofScroller />
      </main>
    </div>
  );
}

function View({ data }: { data: AppData }) {
  const { route } = useAppState();
  const key = route.tab === 'health' ? 'health' : `${route.tab}/${route.sub}`;
  const views: Record<string, JSX.Element> = {
    health: <Health data={data} />,
    'habits/null': <BuysVsSells data={data} />,
    'after/null': <WhatNext data={data} />,
    'market/null': <MarketMoney data={data} />,
    'sectors/null': <ThemeTimeline data={data} />,
    'stocks/null': <StocksTrades data={data} />,
  };
  return (
    <Suspense fallback={<PageSkeleton />}>
      <div key={key}>{views[key] ?? views['habits/null']}</div>
    </Suspense>
  );
}
