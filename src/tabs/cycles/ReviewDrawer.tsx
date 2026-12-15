// "Review sectors": every company's sector, its type (direct or indirect play) and why, for a person to check.
import type { ThemesFile } from '../../lib/types';
import { C } from '../../lib/palette';
import { Badge } from '../../components/ui/Card';
import { Drawer } from '../../components/ui/Drawer';
import { ROLE_NAME, isDirect } from '../../lib/words';

const MAIN = '#475569';
const SIDE = '#CBD5E1';

export function ReviewDrawer({ open, onClose, file }: { open: boolean; onClose: () => void; file: ThemesFile }) {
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
