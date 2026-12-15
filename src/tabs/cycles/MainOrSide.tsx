import { useCallback, useMemo, useState } from 'react';
import { Network, PieChart, ClipboardList, Check, X as XIcon, Hourglass, Loader2 } from 'lucide-react';
import type { AppData, Trade, ThemesFile } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C } from '../../lib/palette';
import { money, num, pct0, pct1 } from '../../lib/format';
import { signed } from '../../lib/metrics';
import { Card, CardHeader, Badge } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip } from '../../lib/echartsTheme';
import { Drawer } from '../../components/ui/Drawer';
import { DataTable, Num } from '../../components/ui/DataTable';
import { CardViewToggle, ChartOrTable, useCardView } from '../../components/ui/ViewSwitch';
import { ThemeDetail } from './ThemeDetail';
import { STAGE_COLOR, useThemeStats, useThemesFile } from './useThemes';

const MAIN = '#475569';
const SIDE = '#CBD5E1';

export default function MainOrSide({ data }: { data: AppData }) {
  const { trades, filters, amountOf } = useFilteredTrades(data.trades);
  const isCount = filters.measure === 'count';
  const w = useCallback((t: Trade) => (isCount ? 1 : amountOf(t)), [isCount, amountOf]);
  const { file, err } = useThemesFile();
  const stats = useThemeStats(file, trades, filters.market, w);
  const [picked, setPicked] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const selected = stats.find((s) => s.theme.name === picked) ?? null;
  const [view, setView] = useCardView();

  const mainW = stats.reduce((a, s) => a + s.mainW, 0);
  const sideW = stats.reduce((a, s) => a + s.sideW, 0);
  const mainPct = mainW + sideW ? (mainW / (mainW + sideW)) * 100 : null;
  const sideOnly = stats.filter((s) => s.buys.length && s.mainW === 0).length;

  const roleRows = useMemo(
    () =>
      [true, false].map((main) => {
        const list = stats.flatMap((s) => s.buys).filter((t) => (file?.stocks[t.company]?.role === 'Main player') === main);
        const by = new Map<string, number>();
        for (const t of list) by.set(t.name, (by.get(t.name) ?? 0) + amountOf(t));
        return { main, n: list.length, amt: list.reduce((a, t) => a + amountOf(t), 0), wv: list.reduce((a, t) => a + w(t), 0), top: [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null };
      }),
    [stats, file, amountOf, w]
  );
  const allBuys = roleRows.reduce((a, r) => a + r.n, 0);
  const donut = useMemo(
    () => ({
      legend: { data: ['Main players', 'Side players'], top: 0 },
      tooltip: htmlTooltip((p) => {
        const q = p as { name: string; value: number; percent: number };
        const main = q.name === 'Main players';
        const r = roleRows.find((x) => x.main === main)!;
        return {
          title: q.name,
          color: main ? MAIN : '#94A3B8',
          lead: `${r.n} of ${allBuys} buys went to ${main ? 'main players, the leaders of each theme' : 'side players, the suppliers and smaller names'}.`,
          rows: [
            { label: isCount ? 'Share of buys' : 'Share of money', value: pct1(q.percent), color: main ? MAIN : SIDE },
            { label: 'Amount', value: money(r.amt, filters.ccy) },
            ...(r.top ? [{ label: 'Biggest', value: r.top }] : []),
          ],
        };
      }, 'item'),
      series: [
        {
          name: 'Buying',
          type: 'pie',
          radius: ['54%', '78%'],
          center: ['50%', '56%'],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: '#fff', borderWidth: 3, borderRadius: 6 },
          label: { show: true, position: 'center', formatter: () => `{a|${pct0(mainPct)}}\n{b|main players}`, rich: { a: { fontSize: 24, fontWeight: 800, color: C.ink, fontFamily: 'Rubik' }, b: { fontSize: 11, color: C.grey, fontFamily: 'Rubik' } } },
          emphasis: { scale: true, scaleSize: 4, label: { show: true } },
          data: [
            { name: 'Main players', value: mainW, itemStyle: { color: MAIN } },
            { name: 'Side players', value: sideW, itemStyle: { color: SIDE } },
          ],
        },
      ],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mainW, sideW, mainPct, roleRows, allBuys, isCount, filters.ccy]
  );

  if (err) return <p className="py-16 text-center text-body text-grey">Couldn’t load themes ({err}).</p>;
  if (!file)
    return (
      <div className="grid h-[480px] place-items-center text-grey">
        <Loader2 className="animate-spin" />
      </div>
    );

  const checked = Object.values(file.stocks).filter((s) => s.checked_by_human).length;
  const total = Object.keys(file.stocks).length;

  return (
    <div>
      <AnswerBanner tab="cycles" text={mainPct == null ? 'No buys in this view' : `${pct0(mainPct)} of our buying went to main players`} />
      <ChipStrip
        right={
          <button onClick={() => setReview(true)} className="inline-flex h-9 items-center gap-2 rounded-xl border border-black/10 bg-white px-3 text-ctl font-semibold text-ink shadow-sm hover:border-brand/40">
            <ClipboardList size={15} className="text-brand" /> Review themes
            <span className="tnum rounded-md bg-canvas px-1.5 text-label text-grey">
              {checked}/{total} checked
            </span>
          </button>
        }
      >
        <Chip icon={Network} value={num(sideOnly)} label="themes where we bought only side players" color={C.violet} />
      </ChipStrip>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="flex flex-col">
          <CardHeader icon={PieChart} title="Main or side players?" subtitle={isCount ? 'Share of our buys' : 'Share of money we bought'} accent={MAIN} right={<CardViewToggle value={view} onChange={setView} />} />
          <ChartOrTable
            view={view}
            minHeight={260}
            chart={<EChart option={donut} height={260} ariaLabel="Buying split between main and side players" />}
            table={
              <DataTable
                ariaLabel="Main or side players"
                rows={roleRows}
                rowKey={(r) => (r.main ? 'main' : 'side')}
                columns={[
                  { key: 'role', header: 'Role', info: 'Main = the theme is its core business; Side = it gains from the theme', cell: (r) => <span className="inline-flex items-center gap-2 whitespace-nowrap font-semibold text-ink"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: r.main ? MAIN : SIDE }} />{r.main ? 'Main players' : 'Side players'}</span>, total: <span className="font-bold">All buys</span> },
                  { key: 'n', header: 'Buy trades', align: 'right', cell: (r) => <span className="tnum">{num(r.n)}</span>, total: <span className="tnum font-bold">{num(allBuys)}</span> },
                  { key: 'amt', header: 'Amount', align: 'right', cell: (r) => <span className="tnum">{money(r.amt, filters.ccy)}</span>, total: <span className="tnum font-bold">{money(roleRows.reduce((a, r) => a + r.amt, 0), filters.ccy)}</span> },
                  { key: 'share', header: 'Share', info: isCount ? 'Share of our buy trades' : 'Share of money we bought', align: 'right', bar: { value: (r) => (mainW + sideW ? (r.wv / (mainW + sideW)) * 100 : null), max: 100, color: (r) => (r.main ? MAIN : '#94A3B8') }, cell: (r) => <Num main={pct1(mainW + sideW ? (r.wv / (mainW + sideW)) * 100 : null)} />, total: <span className="tnum font-bold">100%</span> },
                ]}
              />
            }
          />
          <div className="mt-2 border-t border-black/[0.06] pt-4">
            <div className="mb-2 text-label font-semibold uppercase tracking-wide text-grey">By theme · main vs side</div>
            <div className="space-y-2">
              {stats.map((s) => {
                const tot = s.mainW + s.sideW;
                return (
                  <div key={s.theme.name} className="grid grid-cols-[112px_1fr_36px] items-center gap-2 text-label" title={`${s.theme.name}: main ${pct0(tot ? (s.mainW / tot) * 100 : null)}, side ${pct0(tot ? (s.sideW / tot) * 100 : null)}`}>
                    <span className="truncate text-slate-600">{s.theme.name}</span>
                    <span className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                      {tot > 0 && (
                        <>
                          <span style={{ width: `${(s.mainW / tot) * 100}%`, background: MAIN }} />
                          <span style={{ width: `${(s.sideW / tot) * 100}%`, background: SIDE }} />
                        </>
                      )}
                    </span>
                    <span className="tnum text-right font-semibold text-ink">{tot ? pct0((s.mainW / tot) * 100) : '—'}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader icon={Network} title="Theme by theme" subtitle="Click a theme to see its cycle" accent="#14B8A6" />
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[640px] text-body">
              <thead>
                <tr className="text-left text-label uppercase tracking-wide text-grey">
                  <th className="pb-2 font-semibold">Theme</th>
                  <th className="pb-2 font-semibold">Main players</th>
                  <th className="pb-2 font-semibold">Side players</th>
                  <th className="pb-2 font-semibold">First buy</th>
                  <th className="pb-2 text-center font-semibold">Sold before peak?</th>
                  <th className="pb-2 text-right font-semibold">6 m vs market</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((s) => {
                  const c = s.theme.cycle;
                  const mine = (role: string) => s.theme.members.filter((m) => m.role === role && s.trades.some((t) => t.company === m.symbol));
                  const isSel = selected?.theme.name === s.theme.name;
                  return (
                    <tr
                      key={s.theme.name}
                      onClick={() => setPicked(isSel ? null : s.theme.name)}
                      className="cursor-pointer border-t border-black/[0.05] transition-colors hover:bg-canvas"
                      style={isSel ? { background: `${s.theme.color}12` } : undefined}
                    >
                      <td className="py-2 pr-2">
                        <span className="inline-flex items-center gap-2 font-semibold text-ink">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.theme.color }} />
                          {s.theme.name}
                        </span>
                      </td>
                      <td className="py-2 pr-2">
                        <Players list={mine('Main player').map((m) => m.company)} color={s.theme.color} solid />
                      </td>
                      <td className="py-2 pr-2">
                        <Players list={mine('Side player').map((m) => m.company)} color={s.theme.color} />
                      </td>
                      <td className="py-2 pr-2">{s.stageAtFirstBuy ? <Badge color={STAGE_COLOR[s.stageAtFirstBuy]}>{s.stageAtFirstBuy}</Badge> : <span className="text-grey">—</span>}</td>
                      <td className="py-2 pr-2 text-center">
                        {!c || c.still_held ? (
                          <Badge color={C.midcap150}>
                            <Hourglass size={11} /> Still held
                          </Badge>
                        ) : (c.days_sold_before_peak ?? 0) > 0 ? (
                          <Badge color={C.smart}>
                            <Check size={12} strokeWidth={3} /> Yes
                          </Badge>
                        ) : (
                          <Badge color={C.risky}>
                            <XIcon size={12} strokeWidth={3} /> No
                          </Badge>
                        )}
                      </td>
                      <td className="tnum py-2 text-right font-bold" style={{ color: s.medianBeat6m == null ? C.na : s.medianBeat6m >= 0 ? C.smart : C.risky }}>
                        {s.medianBeat6m == null ? 'Too recent' : signed(s.medianBeat6m, 0)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      {selected && <ThemeDetail stat={selected} file={file} market={filters.market} ccy={filters.ccy} isCount={isCount} year={filters.year} onClose={() => setPicked(null)} />}
      <ReviewDrawer open={review} onClose={() => setReview(false)} file={file} />
    </div>
  );
}

function Players({ list, color, solid = false }: { list: string[]; color: string; solid?: boolean }) {
  if (!list.length) return <span className="text-grey">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {list.map((n) => (
        <span key={n} className="rounded-md px-1.5 py-0.5 text-label font-semibold" style={solid ? { background: color, color: '#fff' } : { background: `${color}1F`, color: C.slate }}>
          {n}
        </span>
      ))}
    </div>
  );
}

function ReviewDrawer({ open, onClose, file }: { open: boolean; onClose: () => void; file: ThemesFile }) {
  const rows = Object.entries(file.stocks)
    .map(([sym, s]) => ({ sym, s, name: file.themes.flatMap((t) => t.members).find((m) => m.symbol === sym)?.company ?? sym, color: file.themes.find((t) => t.name === s.theme)?.color ?? C.na }))
    .sort((a, b) => a.s.theme.localeCompare(b.s.theme) || (a.s.role === b.s.role ? a.name.localeCompare(b.name) : a.s.role === 'Main player' ? -1 : 1));
  const checked = rows.filter((r) => r.s.checked_by_human).length;
  return (
    <Drawer open={open} onClose={onClose} color="#14B8A6" title={`Review themes · ${checked} of ${rows.length} checked`} subtitle="Edit data/themes.csv and set checked_by_human to yes">
      <ul className="space-y-2">
        {rows.map(({ sym, s, name, color }) => (
          <li key={sym} className="rounded-xl border border-black/[0.06] bg-white px-3 py-2 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
                <span className="truncate text-ctl font-bold text-ink">{name}</span>
                <span className="text-label text-grey">{sym}</span>
              </span>
              {s.checked_by_human ? <Badge color={C.smart}>Checked</Badge> : <Badge color={C.na}>Not checked</Badge>}
            </div>
            <div className="mt-1 flex flex-wrap gap-1 text-label">
              <span className="rounded-md px-1.5 py-0.5 font-semibold" style={{ background: `${color}1F`, color: C.slate }}>
                {s.theme}
              </span>
              <span className="rounded-md bg-canvas px-1.5 py-0.5 text-slate-600">{s.sector}</span>
              <span className="rounded-md px-1.5 py-0.5 font-semibold" style={s.role === 'Main player' ? { background: MAIN, color: '#fff' } : { background: SIDE, color: C.slate }}>
                {s.role}
              </span>
            </div>
            <p className="mt-1 text-body text-slate-600">{s.why}</p>
            <div className="mt-1 text-label text-grey">
              Peers: {s.peers.join(', ') || '—'}
              {s.peers_rejected.length > 0 && <span style={{ color: C.risky }}> · rejected: {s.peers_rejected.join(', ')}</span>}
            </div>
          </li>
        ))}
      </ul>
    </Drawer>
  );
}
