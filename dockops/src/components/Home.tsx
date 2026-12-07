import { useState } from 'react';
import { useStore } from '../store/store';
import DockCard from './DockCard';
import SiteEditModal from './SiteEditModal';
import DataMenu from './DataMenu';
import { newSite } from '../domain/sites';
import { isoWeek, todayIST, TZ } from '../lib/date';
import type { DockStatus, Site } from '../types';
import { DOCK } from '../domain/status';

function weekLabel() {
  return `WK ${String(isoWeek(todayIST())).padStart(2, '0')}`;
}

export { Logo };

export default function Home({ onOpen }: { onOpen: (id: string, rect: DOMRect | null) => void }) {
  const { data } = useStore();
  const [editing, setEditing] = useState<Site | null>(null);
  const [adding, setAdding] = useState<Site | null>(null);
  const [stateF, setStateF] = useState<'all' | Site['state']>('all');
  const [dockF, setDockF] = useState<'all' | DockStatus>('all');
  const shown = data.sites.filter((s) => (stateF === 'all' || s.state === stateF) && (dockF === 'all' || s.dockStatus === dockF));

  const today = new Date().toLocaleDateString('en-IN', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="min-h-full bg-grid fade-up">
      <header className="mx-auto flex max-w-[1500px] items-center justify-between px-6 pt-7 sm:px-10">
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <div className="font-display text-lg font-semibold tracking-wide text-slate-100">
              DOCKOPS <span className="text-sky-400/80">//</span> COMMAND
            </div>
            <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-slate-500">Personal operations memory</div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden text-right sm:block">
            <div className="font-mono text-xs tracking-widest text-sky-300/80">{weekLabel()}</div>
            <div className="text-xs text-slate-500">{today}</div>
          </div>
          <a
            href="#/schedule"
            data-testid="nav-schedule"
            className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 font-mono text-[11px] uppercase tracking-widest text-sky-200 transition hover:border-sky-400/60 hover:bg-sky-500/20"
          >
            Weekly schedule
          </a>
          <DataMenu />
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-6 pb-16 pt-12 sm:px-10">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="font-display text-3xl font-semibold text-slate-100">Dock Network</h1>
            <p className="mt-1 text-sm text-slate-500">Select a dock to open its workflow map.</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden font-mono text-[11px] uppercase tracking-[0.2em] text-slate-600 md:block">
              {data.sites.length} docks · Karnataka · Maharashtra
            </div>
            <button onClick={() => setAdding(newSite(data.sites))} className="btn-primary" data-testid="add-dock">
              + Add dock
            </button>
          </div>
        </div>

        <div className="mb-6 flex flex-wrap items-center gap-2">
          <FilterGroup
            value={stateF}
            onChange={setStateF}
            options={[
              { v: 'all', label: 'All states', n: data.sites.length },
              ...(['Karnataka', 'Maharashtra'] as const).map((v) => ({ v, label: v, n: data.sites.filter((s) => s.state === v).length })),
            ]}
          />
          <span className="mx-1 h-5 w-px bg-line" />
          <FilterGroup
            value={dockF}
            onChange={setDockF}
            options={[
              { v: 'all', label: 'Any dock', n: data.sites.length },
              ...(Object.keys(DOCK) as DockStatus[]).map((v) => ({ v, label: DOCK[v].label, color: DOCK[v].color, n: data.sites.filter((s) => s.dockStatus === v).length })),
            ]}
          />
        </div>

        {shown.length === 0 && <div className="py-16 text-center text-sm text-slate-500">No docks match this filter.</div>}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {shown.map((s, i) => (
            <DockCard key={s.id} site={s} index={i} onOpen={onOpen} onEdit={() => setEditing(s)} />
          ))}
          {stateF === 'all' && dockF === 'all' && (
            <button
              onClick={() => setAdding(newSite(data.sites))}
              className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-slate-500 transition hover:border-sky-400/50 hover:text-sky-200 fade-up"
              style={{ animationDelay: `${shown.length * 70}ms` }}
            >
              <span className="text-3xl leading-none">+</span>
              <span className="font-mono text-[11px] uppercase tracking-[0.2em]">Add dock</span>
            </button>
          )}
        </div>
      </main>

      {editing && <SiteEditModal site={editing} onClose={() => setEditing(null)} />}
      {adding && <SiteEditModal key={adding.id} site={adding} isNew onClose={() => setAdding(null)} />}
    </div>
  );
}

function FilterGroup<V extends string>({ value, onChange, options }: { value: V; onChange: (v: V) => void; options: { v: V; label: string; n: number; color?: string }[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = o.v === value;
        return (
          <button
            key={o.v}
            onClick={() => onChange(o.v)}
            disabled={o.n === 0 && !on}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition disabled:opacity-30 ${on ? 'border-sky-400/60 bg-sky-400/10 text-sky-100' : 'border-line text-slate-400 hover:text-slate-200'}`}
          >
            {o.color && <span className="h-1.5 w-1.5 rounded-full" style={{ background: o.color }} />}
            {o.label}
            <span className="font-mono text-[10px] text-slate-500">{o.n}</span>
          </button>
        );
      })}
    </div>
  );
}

function Logo() {
  return (
    <svg width="38" height="38" viewBox="0 0 38 38" className="drop-shadow-[0_0_10px_rgba(56,189,248,0.5)]">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#a78bfa" />
        </linearGradient>
      </defs>
      <circle cx="9" cy="19" r="4" fill="url(#lg)" />
      <path d="M13 19 C 20 19, 20 8, 29 8 M13 19 L 29 19 M13 19 C 20 19, 20 30, 29 30" stroke="url(#lg)" strokeWidth="1.6" fill="none" />
      <circle cx="30" cy="8" r="2.6" fill="#22d3ee" />
      <circle cx="30" cy="19" r="2.6" fill="#a78bfa" />
      <circle cx="30" cy="30" r="2.6" fill="#f0abfc" />
    </svg>
  );
}
