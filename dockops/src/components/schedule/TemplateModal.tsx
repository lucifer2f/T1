import { useState } from 'react';
import type { ScheduleTemplate, WorkflowKey } from '../../types';
import { useStore } from '../../store/store';
import { WF } from '../../domain/stages';
import { WF_ORDER, templateFor } from '../../domain/schedule';
import { DAY_SHORT } from '../../lib/date';

/** Fixed Mon–Fri plan. Fills new weeks, and moves not-yet-worked items from today onward. */
export default function TemplateModal({ onClose }: { onClose: () => void }) {
  const { data, dispatch } = useStore();
  const [t, setT] = useState<ScheduleTemplate>(() =>
    Object.fromEntries(data.sites.map((s) => [s.id, { ...templateFor(data.template, data.sites, s.id) }])),
  );
  const set = (siteId: string, wf: WorkflowKey, day: number) => setT({ ...t, [siteId]: { ...t[siteId], [wf]: day } });
  const perDay = [0, 1, 2, 3, 4].map((d) => data.sites.reduce((n, s) => n + WF_ORDER.filter((w) => t[s.id][w] === d).length, 0));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" data-testid="template-modal">
      <div className="fade-up max-h-full w-full max-w-3xl overflow-y-auto rounded-2xl border border-line bg-panel p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-100">Fixed weekly schedule</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-200" aria-label="Close">✕</button>
        </div>
        <p className="mb-5 text-xs text-slate-500">Pick the planned day for each operation. Updates upcoming items not yet worked on, and fills new weeks. Past, flown and rescheduled items stay.</p>

        <div className="space-y-2">
          {data.sites.map((s) => (
            <div key={s.id} className="grid grid-cols-[130px_1fr] items-center gap-3 rounded-xl border border-line/60 bg-deep/50 px-3 py-2">
              <div>
                <div className="font-mono text-[11px] tracking-[0.14em] text-sky-200">{s.dockName}</div>
                <div className="truncate text-xs text-slate-400">{s.siteName}</div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {WF_ORDER.map((wf) => (
                  <div key={wf}>
                    <div className="mb-1 font-mono text-[10px] tracking-[0.14em]" style={{ color: WF[wf].color }}>{WF[wf].code}</div>
                    <div className="flex gap-0.5">
                      {[0, 1, 2, 3, 4].map((d) => {
                        const on = t[s.id][wf] === d;
                        return (
                          <button
                            key={d}
                            data-tpl={`${s.id}:${wf}:${d}`}
                            onClick={() => set(s.id, wf, d)}
                            className="flex-1 rounded-md border py-1 font-mono text-[10px] transition"
                            style={{ borderColor: on ? WF[wf].color : 'rgba(51,65,85,0.6)', color: on ? WF[wf].color : '#64748b', background: on ? `${WF[wf].color}18` : 'transparent' }}
                          >
                            {DAY_SHORT[d][0]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-3 font-mono text-[11px] text-slate-500">
          {perDay.map((n, d) => (
            <span key={d}>{DAY_SHORT[d]} <span className="text-slate-300">{n}</span></span>
          ))}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="btn-ghost">Cancel</button>
          <button
            className="btn-primary"
            data-testid="template-save"
            onClick={() => {
              dispatch({ type: 'setTemplate', template: t });
              onClose();
            }}
          >
            Save fixed schedule
          </button>
        </div>
      </div>
    </div>
  );
}
