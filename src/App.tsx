import { useMemo } from 'react';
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
import { PageSkeleton, ErrorState, ComingSoon } from './components/ui/States';
import ByMonth from './tabs/checklist/ByMonth';
import BuysVsSells from './tabs/checklist/BuysVsSells';
import StockByStock from './tabs/timing/StockByStock';
import BuyTheDip from './tabs/timing/BuyTheDip';
import WhatNext from './tabs/timing/WhatNext';
import MarketTrend from './tabs/mood/MarketTrend';
import FearMeter from './tabs/mood/FearMeter';
import MoneyInOut from './tabs/mood/MoneyInOut';
import Health from './tabs/Health';
import type { AppData } from './lib/types';

export default function App() {
  const state = useAppData();
  const { route, navigate } = useAppState();
  const data = state.status === 'ready' ? state.data : null;
  const years = useMemo(() => (data ? [...new Set(data.trades.map((t) => t.year))].sort((a, b) => a - b) : []), [data]);
  const tab = NAV.find((n) => n.key === route.tab);

  return (
    <div className="min-h-screen bg-canvas">
      <div className="sticky top-0 z-40" data-sticky-header>
        <Header meta={data?.meta} />
        {route.tab !== 'health' && (
          <div className="border-b border-black/[0.06] bg-canvas/95 backdrop-blur">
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
  if (route.tab === 'health') return <Health data={data} />;
  const key = `${route.tab}/${route.sub}`;
  const views: Record<string, JSX.Element> = {
    'checklist/buys-sells': <BuysVsSells data={data} />,
    'checklist/month': <ByMonth data={data} />,
    'timing/stock': <StockByStock data={data} />,
    'timing/dip': <BuyTheDip data={data} />,
    'timing/next': <WhatNext data={data} />,
    'mood/trend': <MarketTrend data={data} />,
    'mood/fear': <FearMeter data={data} />,
    'mood/money': <MoneyInOut data={data} />,
  };
  if (views[key]) return <div key={key}>{views[key]}</div>;
  const tab = NAV.find((n) => n.key === route.tab)!;
  const sub = tab.subs.find((s) => s.key === route.sub);
  return <ComingSoon key={`${route.tab}/${route.sub}`} icon={sub?.icon ?? tab.icon} title={sub?.label ?? tab.label} color={tab.color} />;
}
