import { useEffect, useState } from 'react';
import type { Activity, RefLink, Status, Site } from '../../types';
import { WF } from '../../domain/stages';
import { STATUS, STATUS_ORDER } from '../../domain/status';
import { nextActionFor } from '../../domain/derive';
import { localISO } from '../../lib/date';
import { useStore } from '../../store/store';
import { Chips, Field } from '../SiteEditModal';
import type { NodeRef } from './WorkflowGraph';

const WAIT_SUGGEST = ['CAD team', 'Spectra processing', 'Site manager', 'Weather', 'Dock offline'];
const today = () => localISO();
const uid = () => Math.random().toString(36).slice(2, 10);

export default function DetailDrawer({
  site,
  node,
  onClose,
  onStep,
  dirtyRef,
}: {
  site: Site;
  node: NodeRef;
  onClose: () => void;
  onStep: (d: -1 | 1) => void;
  dirtyRef: React.MutableRefObject<boolean>;
}) {
  const { dispatch } = useStore();
  const stage = WF[node.wf].stages[node.index];
  const [f, setF] = useState<Activity>(node.activity);
  const [link, setLink] = useState({ label: '', url: '' });
  const [linkErr, setLinkErr] = useState('');
  // a half-typed link counts as an unsaved change
  const dirty = JSON.stringify(f) !== JSON.stringify(node.activity) || link.url.trim() !== '';
  dirtyRef.current = dirty;
  useEffect(() => () => void (dirtyRef.current = false), [dirtyRef]);

  const guard = (fn: () => void) => () => {
    if (dirty && !confirm('Discard unsaved changes to this stage?')) return;
    fn();
  };

  // switch form when another node is opened
  useEffect(() => {
    setF(node.activity);
    setLink({ label: '', url: '' });
    setLinkErr('');
  }, [node.activity]);

  const makeLink = (): RefLink | null => {
    const url = link.url.trim();
    let host = '';
    try {
      if (!/^https?:\/\//i.test(url)) throw new Error();
      host = new URL(url).hostname;
    } catch {
      setLinkErr('Link must be a full address starting with http:// or https://');
      return null;
    }
    return { id: uid(), label: link.label.trim() || host, url };
  };

  // completion date follows the status: newly completed = today, not completed = none
  const setStatus = (status: Status) => {
    const completedAt = status !== 'completed' ? undefined : node.activity.status === 'completed' ? node.activity.completedAt : today();
    setF({ ...f, status, completedAt });
  };

  const save = () => {
    const out = { ...f };
    // Save also keeps a link typed but not yet added
    if (link.url.trim()) {
      const l = makeLink();
      if (!l) return;
      out.links = [...out.links, l];
      setLink({ label: '', url: '' });
    }
    if (out.status === 'completed' && !out.completedAt) out.completedAt = today();
    dispatch({ type: 'updateActivity', siteId: site.id, wf: node.wf, activity: out });
  };

  const addLink = () => {
    const l = makeLink();
    if (!l) return;
    setF({ ...f, links: [...f.links, l] });
    setLink({ label: '', url: '' });
    setLinkErr('');
  };

  const st = STATUS[f.status];
  const total = WF[node.wf].stages.length;

  return (
    <aside
      data-no-pan
      data-testid="drawer"
      data-activity-id={node.activity.id}
      className="absolute bottom-3 right-3 top-3 z-40 flex w-[min(400px,calc(100%-24px))] flex-col rounded-2xl border border-line bg-panel/95 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl"
      style={{ animation: 'fadeUp .25s ease both', boxShadow: `0 0 50px -25px ${st.glow}` }}
    >
      <div className="border-b border-line/70 p-5">
        <div className="flex items-center justify-between">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em]" style={{ color: WF[node.wf].color }}>
            {site.dockName} · {WF[node.wf].name} · {node.index + 1}/{total}
          </div>
          <div className="flex items-center gap-1">
            <button className="rounded px-1.5 text-slate-500 hover:text-slate-200 disabled:opacity-30" disabled={node.index === 0} onClick={guard(() => onStep(-1))} title="Previous stage">‹</button>
            <button className="rounded px-1.5 text-slate-500 hover:text-slate-200 disabled:opacity-30" disabled={node.index === total - 1} onClick={guard(() => onStep(1))} title="Next stage">›</button>
            <button onClick={guard(onClose)} className="ml-1 rounded px-1.5 text-slate-500 hover:text-slate-200" title="Close (Esc)">✕</button>
          </div>
        </div>
        <h2 className="mt-1.5 font-display text-xl font-semibold text-slate-100">{stage.name}</h2>
        <div className="mt-0.5 text-xs text-slate-500">Last updated {new Date(node.activity.updatedAt).toLocaleString('en-IN')}</div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-5">
        <Chips<Status> label="Status" map={STATUS} options={STATUS_ORDER} value={f.status} onChange={setStatus} />

        <div className="grid grid-cols-2 gap-3">
          <Field label="Completion date">
            <input type="date" className="inp" value={f.completedAt ?? ''} onChange={(e) => setF({ ...f, completedAt: e.target.value || undefined })} />
          </Field>
          <Field label="Responsible">
            <input className="inp" value={f.responsible} placeholder={stage.owner} onChange={(e) => setF({ ...f, responsible: e.target.value })} />
          </Field>
        </div>

        <Field label="Waiting for">
          <input className="inp" value={f.waitingFor} placeholder={stage.external ?? 'Nobody'} onChange={(e) => setF({ ...f, waitingFor: e.target.value })} />
        </Field>
        <div className="-mt-2 flex flex-wrap gap-1">
          {WAIT_SUGGEST.map((w) => (
            <button key={w} onClick={() => setF({ ...f, waitingFor: w })} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-slate-400 hover:border-amber-400/50 hover:text-amber-200">
              {w}
            </button>
          ))}
          {f.waitingFor && (
            <button onClick={() => setF({ ...f, waitingFor: '' })} className="rounded-full px-2 py-0.5 text-[11px] text-slate-500 hover:text-slate-300">clear</button>
          )}
        </div>

        <Field label="Next action">
          <input className="inp" value={f.nextAction} placeholder={nextActionFor(node.wf, { ...f, nextAction: '' })} onChange={(e) => setF({ ...f, nextAction: e.target.value })} />
        </Field>

        <Field label="Notes / remarks">
          <textarea className="inp min-h-[90px] resize-y" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="What happened, what changed…" />
        </Field>

        <div>
          <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">Links</div>
          <div className="space-y-1.5">
            {f.links.map((l) => (
              <div key={l.id} className="flex items-center gap-2 rounded-lg border border-line bg-deep/70 px-3 py-2 text-sm">
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sky-300 hover:underline" title={l.url}>
                  ↗ {l.label}
                </a>
                <button onClick={() => setF({ ...f, links: f.links.filter((x) => x.id !== l.id) })} className="text-slate-600 hover:text-rose-300" title="Remove link">✕</button>
              </div>
            ))}
            {f.links.length === 0 && <div className="text-xs text-slate-600">No links yet. FlightHub mission, Spectra project, CAD share, report…</div>}
          </div>
          <div className="mt-2 flex gap-1.5">
            <input className="inp w-28 shrink-0" placeholder="Label" value={link.label} onChange={(e) => setLink({ ...link, label: e.target.value })} />
            <input className="inp min-w-0" placeholder="https://…" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && addLink()} />
            <button onClick={addLink} className="btn-ghost shrink-0 border border-line px-3">Add</button>
          </div>
          {linkErr && <div className="mt-1 text-xs text-rose-300">{linkErr}</div>}
          <div className="mt-1 text-[11px] text-slate-600">Links only. Never store passwords here.</div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-line/70 p-4">
        <span className="text-xs text-slate-500">{dirty ? 'Unsaved changes' : 'Saved'}</span>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={() => { setF(node.activity); setLink({ label: '', url: '' }); setLinkErr(''); }} disabled={!dirty}>Revert</button>
          <button className="btn-primary disabled:opacity-40" onClick={save} disabled={!dirty}>Save</button>
        </div>
      </div>
    </aside>
  );
}
