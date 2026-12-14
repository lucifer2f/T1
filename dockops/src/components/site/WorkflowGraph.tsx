import { memo } from 'react';
import type { Activity, Site, Status, WorkflowKey } from '../../types';
import { WORKFLOWS, WF } from '../../domain/stages';
import { STATUS } from '../../domain/status';
import { fmtDay } from '../../lib/date';
import { currentIndex, waitingFor } from '../../domain/derive';
import { DOCK_R, FIRST_X, NODE_R, ROW_Y, curve, curveMid, nodePos, trunk } from '../../lib/layout';
import { StageGlyph, StatusGlyph } from './Icons';

export interface NodeRef {
  wf: WorkflowKey;
  index: number;
  activity: Activity;
}

interface Props {
  site: Site;
  k: number; // current zoom, for readable labels
  ready: boolean; // dock has landed — play draw-in
  hoveredId: string | null;
  selectedId: string | null;
  flashId: string | null;
  plan: Record<WorkflowKey, string | undefined>; // fixed flight date in the calendar, per workflow
  onHover: (n: NodeRef | null, e?: React.PointerEvent) => void;
  onActivate: (n: NodeRef, e: React.MouseEvent) => void;
}

const ACTIVE: Status[] = ['in_progress', 'pending', 'blocked', 'delayed'];

export default function WorkflowGraph(p: Props) {
  // keep labels legible when zoomed out
  const ts = Math.min(1.6, Math.max(1, 0.8 / p.k));
  return (
    <g>
      <defs>
        <filter id="glow" x="-150%" y="-150%" width="400%" height="400%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id="softglow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <radialGradient id="dockCore" cx="50%" cy="45%" r="60%">
          <stop offset="0" stopColor="#0f2a44" />
          <stop offset="1" stopColor="#060b18" />
        </radialGradient>
        {WORKFLOWS.map((w) => (
          <linearGradient key={w.key} id={`trunk-${w.key}`} gradientUnits="userSpaceOnUse" x1={DOCK_R} y1={0} x2={FIRST_X} y2={0}>
            <stop offset="0" stopColor="#7dd3fc" stopOpacity="0.9" />
            <stop offset="1" stopColor={w.color} stopOpacity="0.9" />
          </linearGradient>
        ))}
      </defs>

      {p.ready && WORKFLOWS.map((w) => <Branch key={w.key} wf={w.key} acts={p.site.workflows[w.key]} {...p} ts={ts} planDate={p.plan[w.key]} />)}

      <DockNode name={p.site.dockName} visible={p.ready} ts={ts} />
    </g>
  );
}

function DockNode({ name, visible, ts }: { name: string; visible: boolean; ts: number }) {
  return (
    <g style={{ opacity: visible ? 1 : 0, transition: 'opacity .25s' }}>
      <circle r={DOCK_R + 26} fill="rgba(56,189,248,0.18)" filter="url(#glow)" />
      <circle r={DOCK_R + 14} fill="none" stroke="rgba(125,211,252,0.18)" strokeDasharray="2 6" />
      <circle r={DOCK_R} fill="url(#dockCore)" stroke="#7dd3fc" strokeWidth={1.6} />
      <circle r={DOCK_R - 8} fill="none" stroke="rgba(125,211,252,0.25)" />
      <text
        textAnchor="middle"
        dominantBaseline="central"
        fill="#e0f2fe"
        fontFamily="JetBrains Mono, monospace"
        fontWeight={500}
        fontSize={Math.min(15 * ts, 22)}
        letterSpacing="0.12em"
      >
        {name}
      </text>
    </g>
  );
}

type BranchProps = Props & { wf: WorkflowKey; acts: Activity[]; ts: number; planDate?: string };

const Branch = memo(function Branch({ wf, acts, ts, hoveredId, selectedId, flashId, onHover, onActivate, planDate }: BranchProps) {
  const def = WF[wf];
  const ci = currentIndex(acts);
  const done = acts.filter((a) => a.status === 'completed').length;
  const first = nodePos(wf, 0);
  const firstActive = acts[0].status !== 'not_started';
  const order = wf === 'ac' ? 0 : wf === 'dc' ? 1 : 2;
  const delay = (i: number) => `${0.35 + order * 0.08 + i * 0.07}s`;

  return (
    <g>
      {/* trunk from dock */}
      <path d={trunk(wf)} fill="none" stroke={def.color} strokeOpacity={0.18} strokeWidth={8} filter="url(#softglow)" />
      <path
        d={trunk(wf)}
        pathLength={1}
        className="edge-draw"
        style={{ ['--len' as string]: 1, animationDelay: `${order * 0.08}s` }}
        fill="none"
        stroke={`url(#trunk-${wf})`}
        strokeWidth={2}
      />
      {firstActive && <path d={trunk(wf)} fill="none" stroke="#e0f2fe" strokeOpacity={0.55} strokeWidth={1.6} className="edge-flow" />}

      {/* branch label */}
      <g transform={`translate(${first.x - NODE_R} ${ROW_Y[wf] - 74 - (ts - 1) * 18})`}>
       <g className="fade-up" style={{ animationDelay: delay(0) }}>
        <text
          fill={def.color}
          fontFamily="Space Grotesk, sans-serif"
          fontWeight={600}
          fontSize={13 * ts}
          letterSpacing="0.2em"
        >
          {def.name.toUpperCase()}
          <tspan fill="#64748b" fontFamily="JetBrains Mono, monospace" fontWeight={400} fontSize={11 * ts} dx={10 * ts}>
            {done}/{acts.length}
          </tspan>
          <tspan data-role="plan-date" data-for={wf} fill="#94a3b8" fontFamily="JetBrains Mono, monospace" fontWeight={400} fontSize={11 * ts} letterSpacing="0.08em" dx={10 * ts}>
            {planDate ? `FLIGHT ${fmtDay(planDate).toUpperCase()}` : 'NOT PLANNED'}
          </tspan>
        </text>
        <line x1={0} x2={120 * ts} y1={9 * ts} y2={9 * ts} stroke={def.color} strokeOpacity={0.3} />
       </g>
      </g>

      {/* edges between stages */}
      {acts.slice(0, -1).map((a, i) => {
        const b = acts[i + 1];
        const pa = nodePos(wf, i);
        const pb = nodePos(wf, i + 1);
        const A = { x: pa.x + NODE_R + 3, y: pa.y };
        const B = { x: pb.x - NODE_R - 3, y: pb.y };
        const d = curve(A, B);
        const mid = curveMid(A, B);
        const lit = a.status === 'completed';
        const into = lit && ACTIVE.includes(b.status);
        const both = lit && b.status === 'completed';
        const gid = `g-${a.id}`.replace(/[^\w-]/g, '_');
        const toColor = both ? STATUS.completed.color : into ? STATUS[b.status].color : '#334155';
        return (
          <g key={a.id}>
            <defs>
              <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={A.x} y1={0} x2={B.x} y2={0}>
                <stop offset="0" stopColor={lit ? STATUS.completed.color : '#334155'} />
                <stop offset="1" stopColor={toColor} />
              </linearGradient>
            </defs>
            {(both || into) && <path d={d} fill="none" stroke={toColor} strokeOpacity={0.22} strokeWidth={7} filter="url(#softglow)" />}
            <path
              d={d}
              pathLength={1}
              className="edge-draw"
              style={{ ['--len' as string]: 1, animationDelay: delay(i) }}
              fill="none"
              stroke={`url(#${gid})`}
              strokeWidth={both || into ? 2 : 1.3}
              strokeOpacity={both || into ? 0.95 : 0.55}
              strokeDasharray={both || into ? undefined : '1 0'}
            />
            {into && <path d={d} fill="none" stroke="#f8fafc" strokeOpacity={0.7} strokeWidth={1.6} className="edge-flow" />}
            {into && (
              <circle r={3} fill={toColor} filter="url(#softglow)">
                <animateMotion dur="2.4s" repeatCount="indefinite" path={d} />
              </circle>
            )}
            {/* direction chevron */}
            <path
              d="M-3.5 -4 L1.5 0 L-3.5 4"
              transform={`translate(${mid.x} ${mid.y}) rotate(${mid.deg})`}
              fill="none"
              stroke={both || into ? toColor : '#475569'}
              strokeWidth={1.5}
              strokeLinecap="round"
              opacity={0.9}
            />
          </g>
        );
      })}

      {/* nodes */}
      {acts.map((a, i) => (
        <ActivityNode
          key={a.id}
          wf={wf}
          index={i}
          activity={a}
          isCurrent={i === ci}
          isFinal={i === acts.length - 1}
          hovered={hoveredId === a.id}
          selected={selectedId === a.id}
          flash={flashId === a.id}
          ts={ts}
          delay={delay(i + 1)}
          branchColor={def.color}
          onHover={onHover}
          onActivate={onActivate}
        />
      ))}
    </g>
  );
});

interface NodeProps {
  wf: WorkflowKey;
  index: number;
  activity: Activity;
  isCurrent: boolean;
  isFinal: boolean;
  hovered: boolean;
  selected: boolean;
  flash: boolean;
  ts: number;
  delay: string;
  branchColor: string;
  onHover: Props['onHover'];
  onActivate: Props['onActivate'];
}

function ActivityNode({ wf, index, activity: a, isCurrent, isFinal, hovered, selected, flash, ts, delay, branchColor, onHover, onActivate }: NodeProps) {
  const st = STATUS[a.status];
  const pos = nodePos(wf, index);
  const stage = WF[wf].stages[index];
  const notStarted = a.status === 'not_started';
  const wait =
    a.status === 'completed' || a.status === 'not_started'
      ? ''
      : a.waitingFor.trim() || (a.status !== 'in_progress' ? waitingFor(wf, a) : '');
  const big = hovered || selected;
  const ref: NodeRef = { wf, index, activity: a };

  return (
    <g transform={`translate(${pos.x} ${pos.y})`}>
      <g className="node-in" style={{ animationDelay: delay }}>
        <g
          className="node-scale cursor-pointer"
          style={{ transform: big ? 'scale(1.28)' : 'scale(1)' }}
          data-node
          data-activity-id={a.id}
          data-status={a.status}
          data-current={isCurrent ? 'true' : undefined}
          data-wait={wait || undefined}
          onPointerEnter={(e) => onHover(ref, e)}
          onPointerLeave={() => onHover(null)}
          onClick={(e) => onActivate(ref, e)}
        >
          {/* hit area */}
          <circle r={NODE_R + 10} fill="transparent" />
          {/* glow */}
          <circle
            r={NODE_R + 8}
            fill={st.glow}
            filter="url(#glow)"
            opacity={notStarted ? (big ? 0.5 : 0.15) : big ? 1 : 0.6}
            style={{ transition: 'opacity .25s' }}
          />
          {isCurrent && !notStarted && <circle r={NODE_R + 4} fill="none" stroke={st.color} strokeWidth={1.5} className="ring-pulse" />}
          {isCurrent && notStarted && <circle r={NODE_R + 4} fill="none" stroke="#94a3b8" strokeWidth={1} strokeDasharray="3 4" className="ring-pulse" />}
          {flash && <circle r={NODE_R + 10} fill="none" stroke="#f8fafc" strokeWidth={2} className="ring-pulse" />}
          {/* branch identity ring */}
          <circle r={NODE_R + 5} fill="none" stroke={branchColor} strokeOpacity={0.22} strokeDasharray={isFinal ? undefined : '1.5 4'} />
          {/* body */}
          <circle r={NODE_R} fill="#070c1a" stroke={st.color} strokeWidth={big ? 2.4 : 1.8} strokeOpacity={notStarted ? 0.55 : 1} />
          <circle r={NODE_R - 5} fill={st.color} fillOpacity={notStarted ? 0.03 : 0.1} />
          <StageGlyph icon={stage.icon} color={notStarted ? '#64748b' : st.color} />
          {/* status badge */}
          {!notStarted && (
            <g transform={`translate(${NODE_R * 0.72} ${-NODE_R * 0.72})`}>
              <circle r={8} fill={st.color} stroke="#04060d" strokeWidth={2} />
              <StatusGlyph status={a.status} />
            </g>
          )}
          {isFinal && (
            <text y={-NODE_R - 12} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize={8.5 * ts} letterSpacing="0.18em" fill="#64748b">
              SPECTRA
            </text>
          )}
        </g>

        {/* waiting tag — makes stuck point obvious */}
        {wait && (
          <g transform={`translate(0 ${-NODE_R - (isFinal ? 40 : 26) - (ts - 1) * 14})`} pointerEvents="none">
            <rect
              x={-(wait.length * 3.4 + 30) * ts}
              y={-10 * ts}
              width={(wait.length * 6.8 + 60) * ts}
              height={20 * ts}
              rx={10 * ts}
              fill="rgba(8,10,20,0.85)"
              stroke={st.color}
              strokeOpacity={0.6}
            />
            <text textAnchor="middle" dominantBaseline="central" fontFamily="JetBrains Mono, monospace" fontSize={10 * ts} fill={st.color} className="blink">
              WAIT · {wait}
            </text>
          </g>
        )}

        {/* labels */}
        <g pointerEvents="none" style={{ opacity: big ? 1 : 0.92, transition: 'opacity .2s' }}>
          <text
            y={NODE_R + 20 + (big ? 8 : 0) + (ts - 1) * 6}
            textAnchor="middle"
            fill={notStarted ? '#94a3b8' : '#e2e8f0'}
            fontFamily="Inter, sans-serif"
            fontWeight={500}
            fontSize={12.5 * ts}
            style={{ transition: 'all .25s' }}
          >
            {stage.short}
          </text>
          <text
            y={NODE_R + 36 + (big ? 8 : 0) + (ts - 1) * 18}
            textAnchor="middle"
            fill={st.color}
            fillOpacity={notStarted ? 0.7 : 0.9}
            fontFamily="JetBrains Mono, monospace"
            fontSize={9.5 * ts}
            letterSpacing="0.08em"
            data-role="status-label"
            data-for={a.id}
            style={{ transition: 'all .25s' }}
          >
            {/* zoomed out: keep only the status word so labels never collide */}
            {isCurrent && ts < 1.3 ? 'NEXT · ' : ''}
            {st.label.toUpperCase()}
            {a.status === 'completed' && a.completedAt && ts < 1.3 ? ` · ${fmtShort(a.completedAt)}` : ''}
          </text>
        </g>
      </g>
    </g>
  );
}

function fmtShort(iso: string) {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }).toUpperCase();
}
