import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Site, WorkflowKey } from '../../types';
import { STATUS, STATUS_ORDER } from '../../domain/status';
import { WF } from '../../domain/stages';
import { scheduledFor } from '../../domain/schedule';
import { mondayOf, todayIST } from '../../lib/date';
import { useStore } from '../../store/store';
import type { AttentionItem } from '../../domain/derive';
import { DOCK_R, NODE_R, nodePos, worldBounds } from '../../lib/layout';
import { usePanZoom } from '../../lib/usePanZoom';
import WorkflowGraph, { type NodeRef } from './WorkflowGraph';
import HoverCard from './HoverCard';
import DetailDrawer from './DetailDrawer';
import AttentionPanel from './AttentionPanel';

type Phase = 'fly' | 'land' | 'ready';
type Key = { wf: NodeRef['wf']; index: number };

export default function SiteView({
  site,
  flyFrom,
  onBack,
  focusWf = null,
  backLabel = 'Docks',
  week = null,
}: {
  site: Site;
  flyFrom: DOMRect | null;
  onBack: () => void;
  /** Opened from the schedule: focus this workflow and open its flight stage. */
  focusWf?: WorkflowKey | null;
  backLabel?: string;
  /** Calendar week whose plan dates are shown; defaults to this week. */
  week?: string | null;
}) {
  const { data } = useStore();
  const planWeek = week ?? mondayOf(todayIST());
  const planFor = (wf: WorkflowKey) => scheduledFor(data.schedule, planWeek, site.id, wf)?.originalDate;
  const acDate = planFor('ac');
  const dcDate = planFor('dc');
  const siteDate = planFor('site');
  const plan = useMemo(() => ({ ac: acDate, dc: dcDate, site: siteDate }), [acDate, dcDate, siteDate]);
  const bounds = useMemo(worldBounds, []);
  const insets = useMemo(() => ({ left: 24, right: 24, top: 80, bottom: 40 }), []);
  const pz = usePanZoom(bounds, insets);
  const { view } = pz;

  const [phase, setPhase] = useState<Phase>(flyFrom ? 'fly' : 'ready');
  const [hover, setHover] = useState<Key | null>(null);
  const [selected, setSelected] = useState<Key | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const leaveTimer = useRef<number>();
  const lastPointer = useRef<string>('mouse');
  const drawerDirty = useRef(false);
  const okToLeave = () => !drawerDirty.current || confirm('Discard unsaved changes to this stage?');

  // live activity lookups (so edits show immediately)
  const resolve = useCallback(
    (k: Key | null): NodeRef | null => (k ? { ...k, activity: site.workflows[k.wf][k.index] } : null),
    [site],
  );
  const hoverNode = resolve(hover);
  const selNode = resolve(selected);

  // dock flight from card → far left
  useEffect(() => {
    if (phase !== 'fly') return;
    // timeout, not rAF: rAF can stall in background tabs and leave the dock stuck
    const t = window.setTimeout(() => setPhase('land'), 40);
    return () => clearTimeout(t);
  }, [phase]);
  useEffect(() => {
    if (phase !== 'land') return;
    const t = window.setTimeout(() => setPhase('ready'), 720);
    return () => clearTimeout(t);
  }, [phase]);

  // opened from the weekly schedule → go to that branch's flight stage
  useEffect(() => {
    if (!focusWf || phase !== 'ready') return;
    const t = window.setTimeout(() => {
      const p = nodePos(focusWf, 0);
      pz.focus(p.x + 120, p.y, Math.max(pz.view.k, 1.05));
      setFlash(site.workflows[focusWf][0].id);
      window.setTimeout(() => setFlash(null), 1800);
      setSelected({ wf: focusWf, index: 0 });
    }, 80);
    return () => clearTimeout(t);
    // run once per arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusWf, phase === 'ready']);

  // keyboard
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        if (selected) {
          if (okToLeave()) setSelected(null);
        }
        else if (hover) setHover(null);
        else if (okToLeave()) onBack();
      } else if (e.key === '0') pz.fit();
      else if (e.key === '+' || e.key === '=') pz.zoomCenter(1.25);
      else if (e.key === '-') pz.zoomCenter(0.8);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [selected, hover, onBack, pz]);

  const onHover = useCallback((n: NodeRef | null, e?: React.PointerEvent) => {
    window.clearTimeout(leaveTimer.current);
    if (n) {
      if (e && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return; // touch uses tap
      setHover({ wf: n.wf, index: n.index });
    } else {
      leaveTimer.current = window.setTimeout(() => setHover(null), 160);
    }
  }, []);

  const onActivate = useCallback(
    (n: NodeRef) => {
      if (pz.moved.current) return; // it was a drag
      const k = { wf: n.wf, index: n.index };
      if (lastPointer.current === 'touch') {
        // tap = preview first; preview has "Open details"
        setHover((h) => (h && h.wf === k.wf && h.index === k.index ? null : k));
      } else {
        setHover(null);
        if (!okToLeave()) return;
        setSelected(k);
      }
    },
    [pz.moved],
  );

  const pickAttention = (it: AttentionItem) => {
    if (!okToLeave()) return;
    const index = site.workflows[it.wf].findIndex((a) => a.id === it.activity.id);
    const p = nodePos(it.wf, index);
    pz.focus(p.x + 120, p.y, Math.max(view.k, 1.05)); // leave room for drawer
    setFlash(it.activity.id);
    window.setTimeout(() => setFlash(null), 1800);
    setSelected({ wf: it.wf, index });
  };

  const el = pz.ref.current;
  const W = el?.clientWidth ?? window.innerWidth;
  const H = el?.clientHeight ?? window.innerHeight;

  // fly element geometry
  const dockSize = DOCK_R * 2 * view.k;
  const flyStyle: React.CSSProperties | null =
    phase === 'ready' || !flyFrom
      ? null
      : phase === 'fly'
        ? { left: flyFrom.left, top: flyFrom.top, width: flyFrom.width, height: flyFrom.height, borderRadius: 999, fontSize: 12 }
        : { left: view.x - dockSize / 2, top: view.y - dockSize / 2, width: dockSize, height: dockSize, borderRadius: '50%', fontSize: Math.max(12, 15 * view.k) };

  let hoverAnchor: { x: number; y: number; r: number } | null = null;
  if (hoverNode && !selected) {
    const p = nodePos(hoverNode.wf, hoverNode.index);
    hoverAnchor = { x: p.x * view.k + view.x, y: p.y * view.k + view.y, r: NODE_R * 1.28 * view.k };
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-void">
      {/* ambient */}
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-70" />
      <div
        className="pointer-events-none absolute rounded-full"
        style={{
          left: view.x - 500 * view.k,
          top: view.y - 500 * view.k,
          width: 1000 * view.k,
          height: 1000 * view.k,
          background: 'radial-gradient(circle, rgba(56,189,248,0.10), transparent 60%)',
          opacity: phase === 'ready' ? 1 : 0,
          transition: 'opacity .8s',
        }}
      />

      {/* canvas */}
      <div
        ref={pz.ref}
        className="absolute inset-0 touch-none select-none"
        style={{ cursor: 'grab' }}
        onPointerDownCapture={(e) => (lastPointer.current = e.pointerType)}
        {...pz.handlers}
        onClick={(e) => {
          if (!(e.target as Element).closest('[data-node],[data-no-pan]') && !pz.moved.current) setHover(null);
        }}
      >
        <svg width="100%" height="100%" className="block">
          <g
            style={{
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
              transformOrigin: '0 0',
              transition: pz.animating ? 'transform .5s cubic-bezier(.3,.8,.3,1)' : 'none',
            }}
          >
            <WorkflowGraph
              site={site}
              k={view.k}
              ready={phase === 'ready'}
              hoveredId={hoverNode?.activity.id ?? null}
              selectedId={selNode?.activity.id ?? null}
              flashId={flash}
              plan={plan}
              onHover={onHover}
              onActivate={onActivate}
            />
          </g>
        </svg>

        {hoverNode && hoverAnchor && (
          <HoverCard
            site={site}
            node={hoverNode}
            x={hoverAnchor.x}
            y={Math.min(Math.max(hoverAnchor.y, 150), H - 150)}
            r={hoverAnchor.r}
            containerW={W}
            touch={lastPointer.current === 'touch'}
            onEnter={() => window.clearTimeout(leaveTimer.current)}
            onLeave={() => onHover(null)}
            onOpen={() => {
              if (!okToLeave()) return;
              setSelected(hover);
              setHover(null);
            }}
          />
        )}
      </div>

      {/* flying dock (card → canvas) */}
      {flyStyle && (
        <div
          className="pointer-events-none fixed z-50 flex items-center justify-center border font-mono font-medium tracking-[0.12em] text-sky-100"
          style={{
            ...flyStyle,
            borderColor: '#7dd3fc',
            background: 'radial-gradient(circle at 50% 45%, #0f2a44, #060b18)',
            boxShadow: '0 0 40px rgba(56,189,248,0.45)',
            transition: 'all .7s cubic-bezier(.65,0,.25,1)',
          }}
        >
          {site.dockName}
        </div>
      )}

      {/* top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between p-4" style={{ opacity: phase === 'ready' ? 1 : 0, transition: 'opacity .5s' }}>
        <div className="pointer-events-auto flex items-center gap-3" data-no-pan>
          <button onClick={() => okToLeave() && onBack()} className="hud flex items-center gap-2 px-3 py-2 text-sm text-slate-300 transition hover:border-sky-500/40 hover:text-white">
            <span>←</span> {backLabel}
          </button>
          <div className="hidden font-mono text-[11px] uppercase tracking-[0.2em] text-slate-500 sm:block">
            {site.siteName} <span className="text-slate-700">/</span> workflow map
          </div>
        </div>
        <div className="hud pointer-events-auto hidden items-center gap-3 px-3 py-2 lg:flex" data-no-pan>
          {STATUS_ORDER.map((s) => (
            <span key={s} className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <span className="h-2 w-2 rounded-full" style={{ background: STATUS[s].color, boxShadow: `0 0 6px ${STATUS[s].glow}` }} />
              {STATUS[s].label}
            </span>
          ))}
          <span className="ml-1 border-l border-line pl-3 text-[11px] text-slate-500">
            {(['ac', 'dc', 'site'] as const).map((k) => (
              <span key={k} className="mr-2" style={{ color: WF[k].color }}>{WF[k].code}</span>
            ))}
          </span>
        </div>
      </div>

      {phase === 'ready' && <AttentionPanel site={site} onPick={pickAttention} />}

      {/* zoom controls */}
      <div
        data-no-pan
        className="hud absolute bottom-3 z-20 flex items-center gap-0.5 p-1 transition-[right]"
        style={{ right: selected ? 424 : 12, display: selected && W < 1000 ? 'none' : undefined }}
      >
        <ZBtn onClick={() => pz.zoomCenter(0.8)} title="Zoom out (-)">−</ZBtn>
        <span className="w-12 text-center font-mono text-[11px] text-slate-400">{Math.round(view.k * 100)}%</span>
        <ZBtn onClick={() => pz.zoomCenter(1.25)} title="Zoom in (+)">+</ZBtn>
        <ZBtn onClick={pz.fit} title="Fit all (0)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg>
        </ZBtn>
      </div>

      {selNode && (
        <DetailDrawer
          site={site}
          node={selNode}
          dirtyRef={drawerDirty}
          onClose={() => setSelected(null)}
          onStep={(d) => setSelected((s) => (s ? { ...s, index: s.index + d } : s))}
        />
      )}
    </div>
  );
}

function ZBtn({ children, onClick, title }: { children: React.ReactNode; onClick: () => void; title: string }) {
  return (
    <button onClick={onClick} title={title} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/5 hover:text-white">
      {children}
    </button>
  );
}
