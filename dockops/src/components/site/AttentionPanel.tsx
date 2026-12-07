import { useState } from 'react';
import type { Site } from '../../types';
import { attentionFor, type AttentionItem } from '../../domain/derive';
import { WF } from '../../domain/stages';
import { STATUS } from '../../domain/status';

export default function AttentionPanel({ site, onPick }: { site: Site; onPick: (it: AttentionItem) => void }) {
  const [open, setOpen] = useState(() => window.innerHeight >= 760); // stay out of the way on small screens
  const items = attentionFor(site);
  const red = items.filter((i) => i.severity === 2).length;

  return (
    <div data-no-pan className="hud absolute bottom-3 left-3 z-20 w-[min(340px,calc(100%-24px))] overflow-hidden">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between px-4 py-3 text-left">
        <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">
          <span className={`h-1.5 w-1.5 rounded-full ${red ? 'bg-rose-400 blink' : items.length ? 'bg-amber-300' : 'bg-emerald-400'}`} />
          Needs attention
          <span className="text-slate-500">{items.length}</span>
        </span>
        <span className="text-slate-500">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="max-h-[34vh] space-y-1.5 overflow-y-auto px-2 pb-2">
          {items.length === 0 && <div className="px-2 pb-2 text-xs text-slate-500">All clear on this dock.</div>}
          {items.map((it) => {
            const st = STATUS[it.activity.status];
            return (
              <button
                key={it.activity.id}
                data-attention-id={it.activity.id}
                onClick={() => onPick(it)}
                className="block w-full rounded-lg border border-transparent bg-deep/60 px-3 py-2 text-left transition hover:border-line"
                style={{ borderLeft: `2px solid ${st.color}` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] text-slate-200">
                    <span style={{ color: WF[it.wf].color }}>{WF[it.wf].code}</span> · {it.stageName}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] uppercase" style={{ color: st.color }}>{st.label}</span>
                </div>
                {it.waiting && <div className="mt-0.5 text-xs text-amber-200/80">Waiting: {it.waiting}</div>}
                <div className="mt-0.5 text-xs text-slate-400">→ {it.next}</div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
