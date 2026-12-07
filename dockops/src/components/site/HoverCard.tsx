import type { Site } from '../../types';
import { WF } from '../../domain/stages';
import { STATUS } from '../../domain/status';
import { nextActionFor, waitingFor } from '../../domain/derive';
import type { NodeRef } from './WorkflowGraph';
import { fmtLong } from '../../lib/date';

interface Props {
  site: Site;
  node: NodeRef;
  x: number; // screen anchor (node centre)
  y: number;
  r: number; // node screen radius
  containerW: number;
  touch: boolean;
  onEnter: () => void;
  onLeave: () => void;
  onOpen: () => void;
}

export default function HoverCard({ node, x, y, r, containerW, touch, onEnter, onLeave, onOpen }: Props) {
  const a = node.activity;
  const stage = WF[node.wf].stages[node.index];
  const st = STATUS[a.status];
  const wait = waitingFor(node.wf, a);
  const W = 300;
  const right = x + r + 18 + W < containerW - 12;
  const left = right ? x + r + 18 : x - r - 18 - W;

  return (
    <div
      data-no-pan
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      className="hud pointer-events-auto absolute z-30 p-4 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)]"
      style={{
        left: Math.max(8, left),
        top: y,
        width: W,
        transform: 'translateY(-50%)',
        borderColor: `${st.color}55`,
        boxShadow: `0 0 30px -12px ${st.glow}`,
        animation: 'fadeUp .18s ease both',
      }}
    >
      <div className="font-mono text-[10px] uppercase tracking-[0.18em]" style={{ color: WF[node.wf].color }}>
        {WF[node.wf].name} · Stage {node.index + 1}
      </div>
      <div className="mt-1 font-display text-base font-semibold text-slate-100">{stage.name}</div>
      <div className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs" style={{ color: st.color, background: `${st.color}18`, border: `1px solid ${st.color}44` }}>
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: st.color }} />
        {st.label}
      </div>

      <dl className="mt-3 space-y-1.5 text-[13px]">
        {a.status === 'completed' && a.completedAt && <Item k="Completed" v={fmtLong(a.completedAt)} />}
        <Item k="Owner" v={a.responsible || stage.owner} />
        {wait && <Item k="Waiting for" v={wait} tone={st.color} />}
        {a.status !== 'completed' && <Item k="Next" v={nextActionFor(node.wf, a)} />}
      </dl>

      {a.notes && <p className="mt-2 line-clamp-3 border-l-2 border-line pl-2 text-xs text-slate-400">{a.notes}</p>}

      {a.links.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {a.links.map((l) => (
            <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="rounded-md border border-line bg-deep px-2 py-1 text-xs text-sky-300 hover:border-sky-500/50">
              ↗ {l.label}
            </a>
          ))}
        </div>
      )}

      <div className="mt-3 border-t border-line/70 pt-2 text-[11px] text-slate-500">
        {touch ? (
          <button onClick={onOpen} className="btn-primary w-full py-1.5 text-xs">Open details</button>
        ) : (
          'Click node to edit'
        )}
      </div>
    </div>
  );
}

function Item({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-[78px] shrink-0 font-mono text-[10px] uppercase tracking-wider text-slate-500 leading-5">{k}</dt>
      <dd className="text-slate-300" style={tone ? { color: tone } : undefined}>{v}</dd>
    </div>
  );
}
