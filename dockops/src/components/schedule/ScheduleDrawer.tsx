import { useEffect, useState } from 'react';
import type { ScheduleStatus, ScheduledActivity } from '../../types';
import { useStore } from '../../store/store';
import { WF } from '../../domain/stages';
import { STATUS } from '../../domain/status';
import { SCHED, SCHED_ORDER, TIMING, effectiveDate, isCarriedForward, isMoved, timingOf } from '../../domain/schedule';
import { fmtDay, fmtLong, isoWeek, todayIST } from '../../lib/date';
import { Chips, Field } from '../SiteEditModal';

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export default function ScheduleDrawer({ item, onClose }: { item: ScheduledActivity; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const site = data.sites.find((s) => s.id === item.siteId)!;
  const wf = WF[item.wf];
  const flight = site.workflows[item.wf].find((a) => a.id === item.flightActivityId);

  const [f, setF] = useState(item);
  const [re, setRe] = useState<{ open: boolean; date: string; reason: string; err: string }>({ open: false, date: '', reason: '', err: '' });
  const dirty = f.status !== item.status || (f.actualFlightDate ?? '') !== (item.actualFlightDate ?? '') || (f.actualCompletionDate ?? '') !== (item.actualCompletionDate ?? '') || f.remarks !== item.remarks;

  // keep form in step if the record changes underneath (e.g. after reschedule)
  useEffect(() => {
    setF((cur) => ({ ...cur, revisedDate: item.revisedDate, history: item.history }));
  }, [item]);

  const close = () => {
    if (dirty && !confirm('Discard unsaved changes to this activity?')) return;
    onClose();
  };

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (e.key === 'Escape' && tag !== 'INPUT' && tag !== 'TEXTAREA') close();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  const setStatus = (status: ScheduleStatus) => setF({ ...f, status });

  const save = () => {
    const out = { ...f };
    if (out.status === 'completed') {
      out.actualFlightDate ||= todayIST();
      out.actualCompletionDate ||= out.actualFlightDate;
    }
    dispatch({ type: 'saveScheduled', item: out });
    setF(out);
  };

  const applyReschedule = () => {
    if (!re.date) return setRe({ ...re, err: 'Pick the revised date.' });
    if (re.date === effectiveDate(item)) return setRe({ ...re, err: 'That is already the planned date.' });
    if (!re.reason.trim()) return setRe({ ...re, err: 'Give a reason for the change.' });
    dispatch({ type: 'reschedule', id: item.id, to: re.date, reason: re.reason.trim() });
    if (f.status !== 'completed') setF((cur) => ({ ...cur, status: 'rescheduled' }));
    setRe({ open: false, date: '', reason: '', err: '' });
  };

  const openWorkflow = () => {
    if (dirty && !confirm('Discard unsaved changes to this activity?')) return;
    window.location.hash = `#/site/${site.id}/${item.wf}?from=${encodeURIComponent(`schedule/${item.weekId}`)}`;
  };

  const timing = timingOf({ ...item, ...f, revisedDate: item.revisedDate });
  const st = SCHED[f.status];

  return (
    <aside
      data-testid="sched-drawer"
      data-sched-id={item.id}
      className="fixed bottom-3 right-3 top-3 z-40 flex w-[min(420px,calc(100%-24px))] flex-col rounded-2xl border border-line bg-panel/95 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl"
      style={{ animation: 'fadeUp .25s ease both', boxShadow: `0 0 50px -25px ${st.glow}` }}
    >
      <div className="border-b border-line/70 p-5">
        <div className="flex items-center justify-between">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em]" style={{ color: wf.color }}>
            {site.dockName} · {wf.name} · WK {String(isoWeek(item.weekId)).padStart(2, '0')}
          </div>
          <button onClick={close} className="rounded px-1.5 text-slate-500 hover:text-slate-200" title="Close (Esc)">✕</button>
        </div>
        <h2 className="mt-1.5 font-display text-xl font-semibold text-slate-100">{site.siteName} · {wf.code}</h2>
        <div className="mt-0.5 text-xs text-slate-500">Record {item.id}</div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {/* PLAN */}
        <section>
          <SectionTitle>Plan</SectionTitle>
          <div className="grid grid-cols-2 gap-2">
            <Box label="Original (fixed)" testid="orig-date">
              <span className={isMoved(item) ? 'text-slate-400 line-through decoration-violet-400/60' : 'text-slate-100'}>{fmtDay(item.originalDate)}</span>
              <span className="ml-1 text-[10px] text-slate-600">🔒</span>
            </Box>
            <Box label="Revised" testid="revised-date">
              {item.revisedDate ? (
                <span className="text-violet-200">
                  {fmtDay(item.revisedDate)}
                  <span className="ml-1 text-[11px] text-slate-500">
                    ({days(item.originalDate, item.revisedDate) > 0 ? '+' : ''}{days(item.originalDate, item.revisedDate)}d{isCarriedForward(item) ? ', carried forward' : ''})
                  </span>
                </span>
              ) : (
                <span className="text-slate-600">—</span>
              )}
            </Box>
          </div>

          {!re.open ? (
            <button className="mt-2 text-xs text-violet-300 hover:text-violet-200" onClick={() => setRe({ ...re, open: true, date: effectiveDate(item) })} data-testid="reschedule-open">
              ↷ Reschedule…
            </button>
          ) : (
            <div className="mt-2 space-y-2 rounded-xl border border-violet-400/30 bg-violet-500/5 p-3">
              <Field label="Revised date">
                <input type="date" className="inp" value={re.date} onChange={(e) => setRe({ ...re, date: e.target.value, err: '' })} />
              </Field>
              <Field label="Reason">
                <input className="inp" value={re.reason} placeholder="Rain, dock offline, site access…" onChange={(e) => setRe({ ...re, reason: e.target.value, err: '' })} />
              </Field>
              {re.err && <div className="text-xs text-rose-300">{re.err}</div>}
              <div className="flex justify-end gap-2">
                <button className="btn-ghost" onClick={() => setRe({ open: false, date: '', reason: '', err: '' })}>Cancel</button>
                <button className="btn-primary" onClick={applyReschedule} data-testid="reschedule-apply">Move activity</button>
              </div>
              <div className="text-[11px] text-slate-500">The original date is kept. The change is added to history.</div>
            </div>
          )}
        </section>

        {/* ACTUAL */}
        <section>
          <SectionTitle>Actual</SectionTitle>
          <Chips<ScheduleStatus> label="Status" map={SCHED} options={SCHED_ORDER} value={f.status} onChange={setStatus} />
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Field label="Actual flight date">
              <input type="date" className="inp" value={f.actualFlightDate ?? ''} onChange={(e) => setF({ ...f, actualFlightDate: e.target.value || undefined })} />
            </Field>
            <Field label="Completion date">
              <input type="date" className="inp" value={f.actualCompletionDate ?? ''} onChange={(e) => setF({ ...f, actualCompletionDate: e.target.value || undefined })} />
            </Field>
          </div>
          {timing && (
            <div className="mt-2 text-xs" data-testid="timing">
              <span className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider" style={{ color: TIMING[timing].color, background: `${TIMING[timing].color}18` }}>
                {TIMING[timing].label}
              </span>
              <span className="ml-2 text-slate-500">vs original {fmtDay(item.originalDate)}</span>
            </div>
          )}
          <div className="mt-3">
            <Field label="Remarks">
              <textarea className="inp min-h-[70px] resize-y" value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} placeholder="Weather, issues, what changed…" />
            </Field>
          </div>
          {f.status === 'completed' && item.status !== 'completed' && (
            <div className="mt-2 text-[11px] text-emerald-300/80">On save, only the workflow's “{wf.stages[0].name}” stage is marked completed. Later stages keep their own status.</div>
          )}
        </section>

        {/* WORKFLOW LINK */}
        <section>
          <SectionTitle>Workflow</SectionTitle>
          <button onClick={openWorkflow} data-testid="open-workflow" className="flex w-full items-center justify-between rounded-xl border border-line bg-deep/70 px-3 py-2.5 text-left transition hover:border-sky-500/40">
            <span>
              <span className="block text-sm text-slate-200">Open {wf.name} workflow →</span>
              {flight && (
                <span className="text-xs text-slate-500">
                  {wf.stages[0].name}: <span style={{ color: STATUS[flight.status].color }}>{STATUS[flight.status].label}</span>
                  {flight.completedAt && ` · ${fmtLong(flight.completedAt)}`}
                </span>
              )}
            </span>
          </button>
        </section>

        {/* HISTORY */}
        <section>
          <SectionTitle>Schedule history</SectionTitle>
          <ol className="space-y-1.5 text-xs" data-testid="history">
            <li className="text-slate-500">Created · planned {fmtDay(item.originalDate)}</li>
            {item.history.map((h, i) => (
              <li key={i} className="rounded-lg border border-line/60 bg-deep/50 px-2.5 py-1.5 text-slate-300">
                <span className="text-slate-500">{fmtDay(h.from)}</span> → <span className="text-violet-200">{fmtDay(h.to)}</span>
                <span className="text-slate-400"> · {h.reason}</span>
                <div className="text-[10px] text-slate-600">{new Date(h.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-line/70 p-4">
        <span className="text-xs text-slate-500">{dirty ? 'Unsaved changes' : 'Saved'}</span>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={() => setF(item)} disabled={!dirty}>Revert</button>
          <button className="btn-primary disabled:opacity-40" onClick={save} disabled={!dirty} data-testid="sched-save">Save</button>
        </div>
      </div>
    </aside>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">{children}</div>;
}

function Box({ label, children, testid }: { label: string; children: React.ReactNode; testid: string }) {
  return (
    <div className="rounded-xl border border-line bg-deep/60 px-3 py-2" data-testid={testid}>
      <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-slate-600">{label}</div>
      <div className="text-sm">{children}</div>
    </div>
  );
}
