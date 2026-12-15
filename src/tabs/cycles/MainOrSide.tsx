import { useCallback, useMemo, useState } from 'react';
import { Network, PieChart, ClipboardList, Check, X as XIcon, Hourglass, Loader2 } from 'lucide-react';
import type { AppData, Trade, ThemesFile } from '../../lib/types';
import { useFilteredTrades } from '../../lib/state';
import { C } from '../../lib/palette';
import { money, num, pct0, pct1 } from '../../lib/format';
import { Card, CardHeader, Badge } from '../../components/ui/Card';
import { AnswerBanner, Chip, ChipStrip } from '../../components/ui/Banner';
import { EChart } from '../../components/charts/EChart';
import { htmlTooltip } from '../../lib/echartsTheme';
import { Drawer } from '../../components/ui/Drawer';
import { DataTable, Num, Meaning, meaningCol, type MeaningValue } from '../../components/ui/DataTable';
import { ROLE } from '../../lib/dataKeys';
import { ROLE_HINT, ROLE_NAME, isDirect, vsMarketShort } from '../../lib/words';
import { CardViewToggle, ChartOrTable, useCardView } from '../../components/ui/ViewSwitch';
import { ThemeDetail } from './ThemeDetail';
import { STAGE_COLOR, STAGE_SHORT, useThemeStats, useThemesFile } from './useThemes';

const MAIN = '#475569';
const DIRECT = ROLE_NAME[ROLE.direct];
const INDIRECT = ROLE_NAME[ROLE.indirect];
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
        const list = stats.flatMap((s) => s.buys).filter((t) => isDirect(file?.stocks[t.company]?.role) === main);
        const by = new Map<string, number>();
        for (const t of list) by.set(t.name, (by.get(t.name) ?? 0) + amountOf(t));
        return { main, n: list.length, amt: list.reduce((a, t) => a + amountOf(t), 0), wv: list.reduce((a, t) => a + w(t), 0), top: [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null };
      }),
    [stats, file, amountOf, w]
  );
  const allBuys = roleRows.reduce((a, r) => a + r.n, 0);
  const donut = useMemo(
    () => ({
      legend: { data: [DIRECT, INDIRECT], top: 0 },
      tooltip: htmlTooltip((p) => {
        const q = p as { name: string; value: number; percent: number };
        const main = q.name === DIRECT;
        const r = roleRows.find((x) => x.main === main)!;
        return {
          title: q.name,
          color: main ? MAIN : '#94A3B8',
          lead: `${r.n} of ${allBuys} buys went to ${main ? 'direct plays: companies that are the sector itself' : 'indirect plays: companies that supply or gain from the sector'}.`,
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
          label: { show: true, position: 'center', formatter: () => `{a|${pct0(mainPct)}}\n{b|direct plays}`, rich: { a: { fontSize: 24, fontWeight: 800, color: C.ink, fontFamily: 'Rubik' }, b: { fontSize: 11, color: C.grey, fontFamily: 'Rubik' } } },
          emphasis: { scale: true, scaleSize: 4, label: { show: true } },
          data: [
            { name: DIRECT, value: mainW, itemStyle: { color: MAIN } },
            { name: INDIRECT, value: sideW, itemStyle: { color: SIDE } },
          ],
        },
      ],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mainW, sideW, mainPct, roleRows, allBuys, isCount, filters.ccy]
  );

  if (err) return <p className="py-16 text-center text-body text-grey">Couldn’t load the sectors ({err}).</p>;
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
      <AnswerBanner tab="cycles" text={mainPct == null ? 'No buys in this view' : `${pct0(mainPct)} of our buying went to direct plays`} />
      <ChipStrip
        right={
          <button onClick={() => setReview(true)} className="inline-flex h-9 items-center gap-2 rounded-xl border border-black/10 bg-white px-3 text-ctl font-semibold text-ink shadow-sm hover:border-brand/40">
            <ClipboardList size={15} className="text-brand" /> Review sectors
            <span className="tnum rounded-md bg-canvas px-1.5 text-label text-grey">
              {checked}/{total} checked
            </span>
          </button>
        }
      >
        <Chip icon={Network} value={num(sideOnly)} label="sectors where we bought only indirect plays" color={C.violet} />
      </ChipStrip>

      {/* full-width cards: the donut and the sector bars sit side by side inside the first one */}
      <div className="grid grid-cols-1 gap-4">
        <Card className="flex flex-col">
          <CardHeader icon={PieChart} title="Direct or indirect plays?" subtitle={isCount ? 'Share of our buys' : 'Share of money we bought'} accent={MAIN} right={<CardViewToggle value={view} onChange={setView} />} />
          <div className={`grid grid-cols-1 gap-6 ${view === 'chart' ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : ''}`}>
          <ChartOrTable
            view={view}
            minHeight={view === 'chart' ? 260 : 0}
            chart={<EChart option={donut} height={260} ariaLabel="Buying split between direct and indirect plays" />}
            table={
              <DataTable
                ariaLabel="Direct or indirect plays"
                rows={roleRows}
                rowKey={(r) => (r.main ? 'main' : 'side')}
                columns={[
                  { key: 'role', header: 'Type of company', info: ROLE_HINT, cell: (r) => <span className="inline-flex items-center gap-2 whitespace-nowrap font-semibold text-ink"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: r.main ? MAIN : SIDE }} />{r.main ? DIRECT : INDIRECT}</span>, total: <span className="font-bold">All buys</span> },
                  { key: 'n', header: 'Buy trades', align: 'right', cell: (r) => <span className="tnum">{num(r.n)}</span>, total: <span className="tnum font-bold">{num(allBuys)}</span> },
                  { key: 'amt', header: 'Amount', align: 'right', cell: (r) => <span className="tnum whitespace-nowrap">{money(r.amt, filters.ccy)}</span>, total: <span className="tnum font-bold">{money(roleRows.reduce((a, r) => a + r.amt, 0), filters.ccy)}</span> },
                  { key: 'share', header: 'Share', info: isCount ? 'Share of our buy trades' : 'Share of money we bought', align: 'right', bar: { value: (r) => (mainW + sideW ? (r.wv / (mainW + sideW)) * 100 : null), max: 100, color: (r) => (r.main ? MAIN : '#94A3B8') }, cell: (r) => <Num main={pct1(mainW + sideW ? (r.wv / (mainW + sideW)) * 100 : null)} />, total: <span className="tnum font-bold">100%</span> },
                  meaningCol<(typeof roleRows)[number]>((r) => {
                    const sh = mainW + sideW ? (r.wv / (mainW + sideW)) * 100 : null;
                    if (sh == null) return null;
                    return { v: 'same', text: sh >= 60 ? 'Most of our buying went here' : sh >= 40 ? 'About half our buying' : 'A smaller part of our buying' };
                  }),
                ]}
              />
            }
          />
          <div className={view === 'chart' ? 'lg:border-l lg:border-black/[0.06] lg:pl-6' : 'border-t border-black/[0.06] pt-4'}>
            <div className="mb-2 text-label font-semibold uppercase tracking-wide text-grey">By sector · direct vs indirect</div>
            <div className="space-y-2">
              {stats.map((s) => {
                const tot = s.mainW + s.sideW;
                return (
                  <div key={s.theme.name} className="grid grid-cols-[150px_1fr_36px] items-center gap-2 text-label" title={`${s.theme.name}: direct ${pct0(tot ? (s.mainW / tot) * 100 : null)}, indirect ${pct0(tot ? (s.sideW / tot) * 100 : null)}`}>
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
          </div>
        </Card>
        <Card>
          <CardHeader icon={Network} title="Sector by sector" subtitle="Click a sector to see its timing" accent="#14B8A6" />
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[640px] text-body">
              <thead>
                <tr className="text-left text-label uppercase tracking-wide text-grey">
                  <th className="pb-2 font-semibold">Sector</th>
                  <th className="pb-2 font-semibold" title={ROLE_HINT}>Direct plays</th>
                  <th className="pb-2 font-semibold" title={ROLE_HINT}>Indirect plays</th>
                  <th className="pb-2 font-semibold">Sector’s price at first buy</th>
                  <th className="pb-2 text-center font-semibold">Sold before the top?</th>
                  <th className="pb-2 text-right font-semibold" title="Our buys in this sector compared with the market, 6 months later">After 6 months</th>
                  <th className="pb-2 pl-3 font-semibold">What it means</th>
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
                        <Players list={mine(ROLE.direct).map((m) => m.company)} color={s.theme.color} solid />
                      </td>
                      <td className="py-2 pr-2">
                        <Players list={mine(ROLE.indirect).map((m) => m.company)} color={s.theme.color} />
                      </td>
                      <td className="py-2 pr-2">{s.stageAtFirstBuy ? <Badge color={STAGE_COLOR[s.stageAtFirstBuy]}>{STAGE_SHORT[s.stageAtFirstBuy]}</Badge> : <span className="text-grey">—</span>}</td>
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
                      <td className="tnum whitespace-nowrap py-2 text-right font-bold" style={{ color: s.medianBeat6m == null ? C.na : s.medianBeat6m >= 0 ? C.smart : C.risky }}>
                        {s.medianBeat6m == null ? 'Too recent' : `${vsMarketShort(s.medianBeat6m)} than market`}
                      </td>
                      <td className="py-2 pl-3">{(() => { const mv = sectorMeaning(s.medianBeat6m); return mv ? <Meaning {...mv} /> : <span className="text-grey">—</span>; })()}</td>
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
    .sort((a, b) => a.s.theme.localeCompare(b.s.theme) || (a.s.role === b.s.role ? a.name.localeCompare(b.name) : isDirect(a.s.role) ? -1 : 1));
  const checked = rows.filter((r) => r.s.checked_by_human).length;
  return (
    <Drawer open={open} onClose={onClose} color="#14B8A6" title={`Review sectors · ${checked} of ${rows.length} checked`} subtitle="To confirm one, mark it checked in the sector list file">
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
              <span className="rounded-md px-1.5 py-0.5 font-semibold" style={isDirect(s.role) ? { background: MAIN, color: '#fff' } : { background: SIDE, color: C.slate }}>
                {ROLE_NAME[s.role]}
              </span>
            </div>
            <p className="mt-1 text-body text-slate-600">{s.why}</p>
            <div className="mt-1 text-label text-grey">
              Similar companies: {s.peers.join(', ') || '—'}
              {s.peers_rejected.length > 0 && <span style={{ color: C.risky }}> · left out: {s.peers_rejected.join(', ')}</span>}
            </div>
          </li>
        ))}
      </ul>
    </Drawer>
  );
}

/** A sector's buys, 6 months on, in plain words. */
function sectorMeaning(beat: number | null): MeaningValue | null {
  if (beat == null) return { v: 'wait', text: 'Too recent to tell' };
  return beat > 5 ? { v: 'good', text: 'Our buys did better than market' } : beat < -5 ? { v: 'bad', text: 'Our buys did worse than market' } : { v: 'same', text: 'Same as the market' };
}
