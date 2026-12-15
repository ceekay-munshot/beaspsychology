import { useMemo, type ReactNode } from 'react';
import { Layers, X as XIcon, Flag, Gauge, FastForward } from 'lucide-react';
import type { ThemesFile } from '../../lib/types';
import type { MarketKey } from '../../lib/palette';
import { C, alpha } from '../../lib/palette';
import { dateLabel, money, num } from '../../lib/format';
import { yearWindow } from '../../lib/metrics';
import { Card, CardHeader } from '../../components/ui/Card';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip } from '../../lib/echartsTheme';
import type { TipRow } from '../../components/charts/ChartBase';
import { DataTable, Chip as TChip, LABEL_TONE, meaningCol, type MeaningValue, type Tone } from '../../components/ui/DataTable';
import { labelName, vsMarketShort } from '../../lib/words';
import { CardViewToggle, ChartOrTable, useCardView } from '../../components/ui/ViewSwitch';
import { STAGE_COLOR, STAGE_NAME, STAGE_OF, STAGE_SHORT, peakLine, type Stage, type ThemeStat } from './useThemes';

const GROUP = 'Group of similar companies';

const STAGES: Stage[] = ['Early', 'Middle', 'Near the top'];
const STAGE_TONE: Record<Stage, Tone> = { Early: 'good', Middle: 'mixed', 'Near the top': 'bad' };

/** Detail card for one sector: its group of similar companies, the official index, our trades, the top; plus 3 mini cards. */
export function ThemeDetail({ stat, file, market, ccy, isCount, year, onClose }: { stat: ThemeStat; file: ThemesFile; market: MarketKey; ccy: 'inr' | 'usd'; isCount: boolean; year: 'all' | number; onClose?: () => void }) {
  const t = stat.theme;
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const [view, setView] = useCardView();
  const option = useMemo(() => {
    const b = t.basket;
    const first = b[0]?.[0] ?? '2021-01-01';
    const last = b[b.length - 1]?.[0] ?? first;
    const [zs, ze] = yearWindow(year, '2022-01-01' > first ? '2022-01-01' : first, last);
    const valueAt = (d: string) => {
      let v: number | null = null;
      for (const p of b) {
        if (p[0] > d) break;
        v = p[1];
      }
      return v;
    };
    const mk = (side: 'Buy' | 'Sell') =>
      stat.trades.filter((x) => x.side === side).map((x) => ({ value: [x.trade_date, valueAt(x.trade_date)], symbolSize: 11 }));
    const peak = t.cycle?.peak;
    const nameOf = (sym: string) => t.members.find((m) => m.symbol === sym)?.company ?? sym;
    return {
      grid: { left: narrow ? 40 : 52, right: 14, top: 40, bottom: 36 },
      legend: { data: [GROUP, ...(t.official ? [t.official.name] : []), 'Buys', 'Sells'], type: narrow ? 'scroll' : 'plain' },
      tooltip: htmlTooltip((p) => {
        const arr = p as { seriesName: string; value: [string, number] }[];
        const base = arr.find((x) => x.seriesName === GROUP);
        if (!base) return null;
        const d = base.value[0];
        const from = new Date(Date.parse(d) - 6 * 86400000).toISOString().slice(0, 10);
        const ts = stat.trades.filter((x) => x.trade_date > from && x.trade_date <= d);
        const off = arr.find((x) => t.official && x.seriesName === t.official.name);
        const rows: TipRow[] = [{ label: GROUP, value: num(base.value[1], 1), color: t.color }];
        if (off) rows.push({ label: t.official!.name, value: num(off.value[1], 1), color: C.slate });
        const big = [...ts].sort((a, c) => c.value_usd - a.value_usd)[0];
        if (big) rows.push({ label: `${big.side === 'Buy' ? '▲ Bought' : '▼ Sold'} ${nameOf(big.company)}`, value: money(ccy === 'usd' ? big.value_usd : big.value_inr, ccy), color: big.side === 'Buy' ? C.buy : C.sell });
        const nb = ts.filter((x) => x.side === 'Buy').length;
        const ns = ts.length - nb;
        const lead = ts.length ? `We made ${[nb ? `${nb} buy${nb === 1 ? '' : 's'}` : '', ns ? `${ns} sell${ns === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')} in this sector that week.` : undefined;
        return { title: dateLabel(d), color: ts[0] ? (ts[0].side === 'Buy' ? C.buy : C.sell) : t.color, lead, rows, note: peak && d === peak.date ? '★ The sector’s highest point' : undefined };
      }),
      xAxis: { type: 'time', min: first, max: last, splitNumber: narrow ? 4 : 7, axisLabel: { hideOverlap: true } },
      yAxis: { type: 'value', scale: true, splitNumber: 4 },
      dataZoom: [
        { type: 'inside', startValue: zs, endValue: ze },
        { type: 'slider', startValue: zs, endValue: ze, height: 14, bottom: 4, showDetail: false, brushSelect: false, borderColor: 'transparent', backgroundColor: '#F1F5F9', fillerColor: alpha(t.color, 0.15), handleStyle: { color: '#fff', borderColor: t.color } },
      ],
      series: [
        {
          name: GROUP,
          type: 'line',
          data: b,
          symbol: 'none',
          lineStyle: { width: 2, color: t.color },
          itemStyle: { color: t.color },
          areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: alpha(t.color, 0.28) }, { offset: 1, color: alpha(t.color, 0.02) }] } },
          markLine: peak
            ? { silent: true, symbol: 'none', lineStyle: { color: '#F59E0B', type: 'solid', width: 1.5 }, label: { formatter: '★ Top', color: '#B45309', fontSize: 11, fontWeight: 700, position: 'insideEndTop' }, data: [{ xAxis: peak.date }] }
            : undefined,
        },
        ...(t.official ? [{ name: t.official.name, type: 'line', data: t.official.points, symbol: 'none', lineStyle: { width: 1.4, type: 'dashed', color: C.slate }, itemStyle: { color: C.slate } }] : []),
        { name: 'Buys', type: 'line', data: mk('Buy'), symbol: 'triangle', showSymbol: true, lineStyle: { width: 0, opacity: 0 }, itemStyle: { color: C.buy, borderColor: '#fff', borderWidth: 1 }, z: 6 },
        { name: 'Sells', type: 'line', data: mk('Sell'), symbol: 'triangle', symbolRotate: 180, showSymbol: true, lineStyle: { width: 0, opacity: 0 }, itemStyle: { color: C.sell, borderColor: '#fff', borderWidth: 1 }, z: 6 },
      ],
    };
  }, [t, stat.trades, year, ccy, narrow]);

  const fmtW = (v: number) => (isCount ? num(v) : money(v, ccy));
  const pl = peakLine(t);
  const exited = t.members.filter((m) => file.stocks[m.symbol]?.holding && !file.stocks[m.symbol].holding!.still_holding);
  return (
    <Card className="mt-4">
      <CardHeader
        icon={Layers}
        accent={t.color}
        title={t.name}
        subtitle={`A group of ${t.basket_size} similar companies · moves by their average`}
        right={
          <div className="flex items-center gap-2">
            <CardViewToggle value={view} onChange={setView} />
            {onClose && (
              <button onClick={onClose} aria-label="Close sector detail" className="grid h-8 w-8 place-items-center rounded-lg border border-black/10 bg-white text-slate-600 hover:border-brand/40">
                <XIcon size={15} />
              </button>
            )}
          </div>
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="lg:col-span-3">
          <ChartOrTable
            view={view}
            minHeight={narrow ? 280 : 320}
            chart={<EChart option={option} height={narrow ? 280 : 320} ariaLabel={`${t.name}: group of similar companies with our trades`} />}
            table={<ThemeTrades stat={stat} file={file} market={market} />}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Mini icon={Gauge} title="Sector’s price when we bought" color={t.color}>
            <div className="grid grid-cols-3 gap-1">
              {STAGES.map((s) => (
                <div key={s} className="rounded-lg px-2 py-1 text-center" style={{ background: `${STAGE_COLOR[s]}14` }}>
                  <div className="tnum text-title font-extrabold" style={{ color: STAGE_COLOR[s] }}>
                    {fmtW(stat.stages[s])}
                  </div>
                  <div className="text-label text-slate-600">{STAGE_SHORT[s]}</div>
                </div>
              ))}
            </div>
          </Mini>
          <Mini icon={Flag} title="Sold before the top" color={t.color}>
            <div className="tnum text-title font-extrabold text-ink">
              {exited.length ? (
                <>
                  <span style={{ color: stat.soldBefore ? C.smart : C.risky }}>{stat.soldBefore}</span> of {stat.exited} stocks
                </>
              ) : (
                'Still holding all'
              )}
            </div>
            <div className="text-label font-semibold" style={{ color: pl.color }}>
              {pl.text}
            </div>
          </Mini>
          <Mini icon={FastForward} title="6 months after our buys" color={t.color}>
            <div className="tnum text-title font-extrabold" style={{ color: stat.medianBeat6m == null ? C.na : stat.medianBeat6m >= 0 ? C.smart : C.risky }}>
              {stat.medianBeat6m == null ? 'Too recent' : vsMarketShort(stat.medianBeat6m, 1)}
            </div>
            <div className="text-label text-grey">than {market === 'nifty50' ? 'Nifty 50' : market === 'midcap150' ? 'Midcap 150' : 'Smallcap 250'}, typically</div>
          </Mini>
        </div>
      </div>
    </Card>
  );
}

/** Table view: our trades in this sector. */
function ThemeTrades({ stat, file, market }: { stat: ThemeStat; file: ThemesFile; market: MarketKey }) {
  const stageOf = useMemo(() => {
    const m = new Map<string, Stage>();
    for (const mem of stat.theme.members) for (const x of file.stocks[mem.symbol]?.trades ?? []) if (x.band) m.set(x.id, STAGE_OF[x.band]);
    return m;
  }, [stat.theme, file]);
  return (
    <DataTable
      ariaLabel={`Our trades in ${stat.theme.name}`}
      rows={stat.trades}
      rowKey={(x) => x.id}
      initialSort={{ key: 'date', dir: -1 }}
      columns={[
        { key: 'date', header: 'Date', sort: (x) => x.trade_date, cell: (x) => <span className="tnum whitespace-nowrap">{dateLabel(x.trade_date)}</span> },
        { key: 'stock', header: 'Stock', sort: (x) => x.name, cell: (x) => <span className="whitespace-nowrap font-semibold text-ink">{x.name}</span> },
        { key: 'side', header: 'Buy or sell', sort: (x) => x.side, cell: (x) => <TChip tone={x.side === 'Buy' ? 'buy' : 'sell'}>{x.side}</TChip> },
        {
          key: 'stage',
          header: 'Where was the sector’s price that day?',
          info: 'Compared with the sector’s own lowest and highest prices around then',
          cell: (x): ReactNode => {
            const st = stageOf.get(x.id);
            if (!st) return <span className="text-grey">—</span>;
            const tone: Tone = x.side === 'Buy' ? STAGE_TONE[st] : st === 'Near the top' ? 'good' : st === 'Early' ? 'bad' : 'mixed';
            return <TChip tone={tone}>{STAGE_NAME[st]}</TChip>;
          },
        },
        { key: 'label', header: 'Timing score', sort: (x) => x.label[market].score ?? -1, cell: (x) => <TChip tone={LABEL_TONE[x.label[market].label]}>{labelName(x.label[market], x.side)}</TChip> },
        meaningCol<ThemeStat['trades'][number]>((x) => stageMeaning(x.side, stageOf.get(x.id))),
      ]}
    />
  );
}

/** Did we buy the sector low / sell it high? */
function stageMeaning(side: 'Buy' | 'Sell', st: Stage | undefined): MeaningValue | null {
  if (!st) return null;
  if (st === 'Middle') return { v: 'same', text: 'Sector price was in between' };
  const low = st === 'Early';
  if (side === 'Buy') return low ? { v: 'good', text: 'Bought while the sector was low' } : { v: 'bad', text: 'Bought while the sector was high' };
  return low ? { v: 'bad', text: 'Sold while the sector was low' } : { v: 'good', text: 'Sold while the sector was high' };
}

function Mini({ icon: Icon, title, color, children }: { icon: typeof Gauge; title: string; color: string; children: React.ReactNode }) {
  return (
    <div className="flex-1 rounded-xl border border-black/[0.06] px-3 py-2" style={{ background: `linear-gradient(135deg, ${color}12, #FFFFFF 70%)` }}>
      <div className="mb-1 flex items-center gap-1.5 text-label font-semibold uppercase tracking-wide text-grey">
        <Icon size={12} style={{ color }} /> {title}
      </div>
      {children}
    </div>
  );
}
