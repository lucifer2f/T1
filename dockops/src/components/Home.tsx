import { useRef, useState } from 'react';
import { useStore } from '../store/store';
import DockCard from './DockCard';
import SiteEditModal from './SiteEditModal';
import { downloadBackup, parseBackup } from '../store/persistence';
import type { DockStatus, Site } from '../types';
import { DOCK } from '../domain/status';

function weekLabel() {
  const d = new Date();
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const wk = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `WK ${String(wk).padStart(2, '0')}`;
}

export default function Home({ onOpen }: { onOpen: (id: string, rect: DOMRect | null) => void }) {
  const { data, dispatch } = useStore();
  const [editing, setEditing] = useState<Site | null>(null);
  const [menu, setMenu] = useState(false);
  const [stateF, setStateF] = useState<'all' | Site['state']>('all');
  const [dockF, setDockF] = useState<'all' | DockStatus>('all');
  const shown = data.sites.filter((s) => (stateF === 'all' || s.state === stateF) && (dockF === 'all' || s.dockStatus === dockF));
  const fileRef = useRef<HTMLInputElement>(null);

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const onImport = async (f: File) => {
    try {
      const d = parseBackup(await f.text());
      if (confirm('Replace all current data with this backup?')) dispatch({ type: 'replace', data: d });
    } catch (e) {
      alert((e as Error).message);
    }
  };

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
          <div className="relative">
            <button
              onClick={() => setMenu((m) => !m)}
              className="rounded-lg border border-line bg-panel/70 px-3 py-2 font-mono text-[11px] uppercase tracking-widest text-slate-400 transition hover:border-sky-500/40 hover:text-slate-200"
            >
              Data ▾
            </button>
            {menu && (
              <div className="absolute right-0 z-20 mt-2 w-52 overflow-hidden rounded-xl border border-line bg-panel/95 text-sm shadow-2xl backdrop-blur" onMouseLeave={() => setMenu(false)}>
                <MenuItem onClick={() => { downloadBackup(data); setMenu(false); }}>Export backup (.json)</MenuItem>
                <MenuItem onClick={() => { fileRef.current?.click(); setMenu(false); }}>Import backup…</MenuItem>
                <MenuItem
                  danger
                  onClick={() => {
                    setMenu(false);
                    if (confirm('Reset everything to sample data? Export a backup first if you need it.')) dispatch({ type: 'reset' });
                  }}
                >
                  Reset to sample data
                </MenuItem>
              </div>
            )}
            <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-6 pb-16 pt-12 sm:px-10">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="font-display text-3xl font-semibold text-slate-100">Dock Network</h1>
            <p className="mt-1 text-sm text-slate-500">Select a dock to open its workflow map.</p>
          </div>
          <div className="hidden font-mono text-[11px] uppercase tracking-[0.2em] text-slate-600 md:block">
            {data.sites.length} docks · Karnataka · Maharashtra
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
        </div>
      </main>

      {editing && <SiteEditModal site={editing} onClose={() => setEditing(null)} />}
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

function MenuItem({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`block w-full px-4 py-2.5 text-left transition hover:bg-white/5 ${danger ? 'text-rose-300' : 'text-slate-300'}`}>
      {children}
    </button>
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
