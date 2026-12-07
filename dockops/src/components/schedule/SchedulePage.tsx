import { useMemo, useState } from 'react';
import type { ScheduledActivity, Site } from '../../types';
import { useStore } from '../../store/store';
import { WF } from '../../domain/stages';
import { SCHED, SCHED_ORDER, TIMING, effectiveDate, isMoved, timingOf, weekFromPrevious, weekFromTemplate } from '../../domain/schedule';
import { DAY_SHORT, addDays, fmtDay, isISODate, isoWeek, mondayOf, todayIST } from '../../lib/date';
import { Logo } from '../Home';
import DataMenu from '../DataMenu';
import ScheduleDrawer from './ScheduleDrawer';
import TemplateModal from './TemplateModal';

const go = (week: string) => (window.location.hash = `#/schedule/${week}`);

export default function SchedulePage({ week: weekParam }: { week: string | null }) {
  const { data, dispatch } = useStore();
  const today = todayIST();
  const thisWeek = mondayOf(today);
  const week = weekParam && isISODate(weekParam) ? mondayOf(weekParam) : thisWeek;
  const weekEnd = addDays(week, 6);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editTemplate, setEditTemplate] = useState(false);

  // items placed by where they sit NOW (revised date wins), plus ghosts in their original slot
  const { placed, ghosts, weekCount } = useMemo(() => {
    const inWeek = (d: string) => d >= week && d <= weekEnd;
    return {
      placed: data.schedule.filter((a) => inWeek(effectiveDate(a))),
      ghosts: data.schedule.filter((a) => isMoved(a) && inWeek(a.originalDate)),
      weekCount: data.schedule.filter((a) => a.weekId === week).length,
    };
  }, [data.schedule, week, weekEnd]);

  // Mon–Fri always; Sat/Sun only if something lands there
  const days = [0, 1, 2, 3, 4, 5, 6]
    .map((i) => addDays(week, i))
    .filter((d, i) => i < 5 || placed.some((a) => effectiveDate(a) === d) || ghosts.some((a) => a.originalDate === d));

  const expected = data.sites.length * 3;
  const prevCount = data.schedule.filter((a) => a.weekId === addDays(week, -7)).length;
  const open = openId ? data.schedule.find((a) => a.id === openId) ?? null : null;

  const create = (from: 'template' | 'previous') => {
    const items = from === 'template' ? weekFromTemplate(week, data.sites, data.template, data.schedule) : weekFromPrevious(week, data.schedule);
    if (items.length) dispatch({ type: 'addScheduled', items });
  };

  return (
    <div className="min-h-full bg-grid fade-up" data-testid="schedule-page" data-week={week}>
      <header className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4 px-6 pt-7 sm:px-10">
        <div className="flex items-center gap-3">
          <a href="#/" title="Back to docks">
            <Logo />
          </a>
          <div>
            <div className="font-display text-lg font-semibold tracking-wide text-slate-100">
              DOCKOPS <span className="text-sky-400/80">//</span> SCHEDULE
            </div>
            <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-slate-500">Fixed plan vs actual flights · IST</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <a href="#/" className="btn-ghost border border-line">← Docks</a>
          <button onClick={() => setEditTemplate(true)} className="btn-ghost border border-line" data-testid="edit-template">Fixed schedule</button>
          <DataMenu />
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-6 pb-16 pt-10 sm:px-10">
        {/* week navigation */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <NavBtn onClick={() => go(addDays(week, -7))} title="Previous week" testid="week-prev">‹</NavBtn>
            <div className="min-w-[230px] text-center">
              <div className="font-display text-2xl font-semibold text-slate-100" data-testid="week-label">
                WK {String(isoWeek(week)).padStart(2, '0')}
                {week === thisWeek && <span className="ml-2 align-middle font-mono text-[10px] uppercase tracking-[0.2em] text-sky-300">this week</span>}
              </div>
              <div className="font-mono text-xs text-slate-500">
                {fmtDay(week)} – {fmtDay(addDays(week, 4))} {week.slice(0, 4)}
              </div>
            </div>
            <NavBtn onClick={() => go(addDays(week, 7))} title="Next week" testid="week-next">›</NavBtn>
            <button onClick={() => go(thisWeek)} disabled={week === thisWeek} className="btn-ghost border border-line disabled:opacity-30" data-testid="week-today">
              This week
            </button>
            <label className="flex items-center gap-2 text-xs text-slate-500">
              Go to
              <input type="date" className="inp w-auto py-1.5" value={week} data-testid="week-pick" onChange={(e) => isISODate(e.target.value) && go(mondayOf(e.target.value))} />
            </label>
          </div>
          <Legend />
        </div>

        {weekCount < expected && (
          <div className="hud mb-5 flex flex-wrap items-center justify-between gap-3 px-5 py-4" data-testid="week-empty">
            <div className="text-sm text-slate-300">
              {weekCount === 0 ? 'No plan for this week yet.' : `${expected - weekCount} of ${expected} activities not planned for this week.`}
              <span className="ml-2 text-slate-500">Creates new records for this week only. Other weeks are not touched.</span>
            </div>
            <div className="flex gap-2">
              <button className="btn-primary" onClick={() => create('template')} data-testid="create-template">Create from fixed schedule</button>
              <button className="btn-ghost border border-line disabled:opacity-30" disabled={prevCount === 0} onClick={() => create('previous')} data-testid="create-previous" title={prevCount ? '' : 'Previous week has no plan'}>
                Copy previous week
              </button>
            </div>
          </div>
        )}

        {/* board: one lane per site, one column per day */}
        <div className="overflow-x-auto">
          <div className="grid min-w-[980px] gap-2" style={{ gridTemplateColumns: `190px repeat(${days.length}, minmax(0, 1fr))` }}>
            <div />
            {days.map((d) => (
              <div
                key={d}
                className={`rounded-xl px-3 py-2 text-center ${d === today ? 'border border-sky-400/40 bg-sky-500/10 shadow-[0_0_30px_-12px_rgba(56,189,248,0.7)]' : ''}`}
              >
                <div className={`font-mono text-[11px] uppercase tracking-[0.2em] ${d === today ? 'text-sky-200' : 'text-slate-400'}`}>{DAY_SHORT[dayIdx(d, week)]}</div>
                <div className="text-xs text-slate-500">{fmtDay(d).slice(4)}{d === today && ' · today'}</div>
              </div>
            ))}

            {data.sites.map((s) => (
              <Lane key={s.id} site={s} days={days} today={today} placed={placed} ghosts={ghosts} onOpen={setOpenId} />
            ))}
          </div>
        </div>
      </main>

      {open && <ScheduleDrawer key={open.id} item={open} onClose={() => setOpenId(null)} />}
      {editTemplate && <TemplateModal onClose={() => setEditTemplate(false)} />}
    </div>
  );
}

const dayIdx = (d: string, week: string) => Math.round((Date.parse(d) - Date.parse(week)) / 86400000);

function Lane({ site, days, today, placed, ghosts, onOpen }: { site: Site; days: string[]; today: string; placed: ScheduledActivity[]; ghosts: ScheduledActivity[]; onOpen: (id: string) => void }) {
  return (
    <>
      <div className="flex flex-col justify-center rounded-xl border border-line/70 bg-panel/60 px-4 py-3">
        <div className="font-mono text-[11px] tracking-[0.14em] text-sky-200">{site.dockName}</div>
        <div className="truncate text-sm text-slate-200">{site.siteName}</div>
        <div className="text-[11px] text-slate-500">{site.state}</div>
      </div>
      {days.map((d) => {
        const here = placed.filter((a) => a.siteId === site.id && effectiveDate(a) === d);
        const gone = ghosts.filter((a) => a.siteId === site.id && a.originalDate === d);
        return (
          <div key={d} data-cell={`${site.id}:${d}`} className={`min-h-[92px] space-y-1.5 rounded-xl border p-1.5 ${d === today ? 'border-sky-500/20 bg-sky-500/[0.04]' : 'border-line/40 bg-deep/40'}`}>
            {here.map((a) => <Card key={a.id} a={a} today={today} onOpen={onOpen} />)}
            {gone.map((a) => <Ghost key={a.id} a={a} onOpen={onOpen} />)}
          </div>
        );
      })}
    </>
  );
}

function Card({ a, today, onOpen }: { a: ScheduledActivity; today: string; onOpen: (id: string) => void }) {
  const wf = WF[a.wf];
  const st = SCHED[a.status];
  const timing = timingOf(a, today);
  const cancelled = a.status === 'cancelled';
  return (
    <button
      data-sched-id={a.id}
      data-status={a.status}
      data-timing={timing ?? undefined}
      onClick={() => onOpen(a.id)}
      className={`group relative block w-full overflow-hidden rounded-lg border bg-panel/80 px-2.5 py-2 text-left transition hover:-translate-y-px ${cancelled ? 'opacity-50' : ''}`}
      style={{ borderColor: `${st.color}55`, boxShadow: a.status === 'completed' || a.status === 'delayed' ? `0 0 18px -10px ${st.glow}` : undefined }}
    >
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: wf.color, boxShadow: `0 0 8px ${wf.color}` }} />
      <div className="flex items-center justify-between gap-1.5 pl-1">
        <span className="font-mono text-[10px] tracking-[0.14em]" style={{ color: wf.color }}>{wf.code}</span>
        <span className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider" style={{ color: st.color }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: st.color }} />
          {st.label}
        </span>
      </div>
      <div className={`pl-1 text-[13px] leading-tight text-slate-200 ${cancelled ? 'line-through' : ''}`}>{wf.name}</div>
      {isMoved(a) && (
        <div className="pl-1 pt-0.5 text-[11px] text-violet-300" data-role="moved-from">
          ↷ planned {fmtDay(a.originalDate)}
        </div>
      )}
      {a.actualFlightDate && (
        <div className="pl-1 text-[11px] text-emerald-300/90" data-role="flown">✓ flown {fmtDay(a.actualFlightDate)}</div>
      )}
      {timing && (
        <div className="mt-1 pl-1">
          <span className="rounded px-1.5 py-px font-mono text-[9px] uppercase tracking-wider" style={{ color: TIMING[timing].color, background: `${TIMING[timing].color}18` }} data-role="timing">
            {TIMING[timing].label}
          </span>
        </div>
      )}
    </button>
  );
}

/** Original slot of a moved activity: stays visible, dashed, points to the new date. */
function Ghost({ a, onOpen }: { a: ScheduledActivity; onOpen: (id: string) => void }) {
  const wf = WF[a.wf];
  return (
    <button
      data-ghost-for={a.id}
      onClick={() => onOpen(a.id)}
      className="block w-full rounded-lg border border-dashed border-slate-600/60 px-2.5 py-1.5 text-left text-[11px] text-slate-500 transition hover:border-violet-400/50 hover:text-slate-300"
      title="Originally planned here"
    >
      <span className="font-mono" style={{ color: wf.color, opacity: 0.6 }}>{wf.code}</span> planned · moved → {fmtDay(effectiveDate(a))}
    </button>
  );
}

function Legend() {
  return (
    <div className="hud flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
      {SCHED_ORDER.map((s) => (
        <span key={s} className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <span className="h-2 w-2 rounded-full" style={{ background: SCHED[s].color, boxShadow: `0 0 6px ${SCHED[s].glow}` }} />
          {SCHED[s].label}
        </span>
      ))}
      <span className="h-4 w-px bg-line" />
      <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
        <span className="h-3 w-5 rounded border border-dashed border-slate-500" /> original slot
      </span>
    </div>
  );
}

function NavBtn({ children, onClick, title, testid }: { children: React.ReactNode; onClick: () => void; title: string; testid: string }) {
  return (
    <button onClick={onClick} title={title} data-testid={testid} className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-panel/70 text-lg text-slate-300 transition hover:border-sky-400/50 hover:text-white">
      {children}
    </button>
  );
}
