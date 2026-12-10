import { lazy, Suspense, useRef } from 'react';
import type { Site } from '../types';
import { AIRCRAFT, DOCK, FLIGHT, type Tone } from '../domain/status';

const LiveFeed = lazy(() => import('./LiveFeed'));

// Exactly four fields: site+location, dock status, aircraft status, flight status.
export default function DockCard({
  site,
  index,
  onOpen,
  onEdit,
}: {
  site: Site;
  index: number;
  onOpen: (id: string, rect: DOMRect | null) => void;
  onEdit: () => void;
}) {
  const tagRef = useRef<HTMLDivElement>(null);
  const dock = DOCK[site.dockStatus];
  const offline = site.dockStatus === 'offline';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(site.id, tagRef.current?.getBoundingClientRect() ?? null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(site.id, tagRef.current?.getBoundingClientRect() ?? null);
        }
      }}
      className="group relative cursor-pointer overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-panel/90 to-deep/90 p-5 outline-none transition duration-300 hover:-translate-y-1 hover:border-sky-400/40 hover:shadow-[0_0_40px_-12px_rgba(56,189,248,0.45)] focus-visible:border-sky-400/60 fade-up"
      style={{ animationDelay: `${index * 70}ms` }}
    >
      {/* top accent line in dock status colour */}
      <div className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${dock.color}, transparent)`, opacity: 0.7 }} />

      <div className="flex items-start justify-between">
        <div
          ref={tagRef}
          className="rounded-full border px-3 py-1 font-mono text-xs font-medium tracking-[0.18em]"
          style={{ borderColor: 'rgba(56,189,248,0.35)', color: '#bae6fd', boxShadow: '0 0 18px -6px rgba(56,189,248,0.6)', background: 'rgba(8,20,40,0.8)' }}
        >
          {site.dockName}
        </div>
        <button
          aria-label="Edit dock status"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          className="rounded-lg p-1.5 text-slate-500 opacity-60 transition hover:bg-white/5 hover:text-slate-200 group-hover:opacity-100"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M4 20h4L19 9l-4-4L4 16v4z" />
            <path d="M14 6l4 4" />
          </svg>
        </button>
      </div>

      {/* 1. Site name + location */}
      <div className="mt-4">
        <div className="font-display text-xl font-semibold text-slate-100">{site.siteName}</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 21s-7-6.5-7-11a7 7 0 1114 0c0 4.5-7 11-7 11z" />
            <circle cx="12" cy="10" r="2.5" />
          </svg>
          {site.state}
        </div>
      </div>

      <div className="mt-5 space-y-2.5 border-t border-line/70 pt-4">
        <Row label="Dock" tone={dock} />
        <Row label="Aircraft" tone={AIRCRAFT[site.aircraftStatus]} dim={offline} />
        <Row label="Flight" tone={FLIGHT[site.flightStatus]} live={site.flightStatus === 'flying'} dim={offline} />
      </div>

      {site.flightStatus === 'flying' && !offline && (
        <Suspense fallback={<div className="mt-4 aspect-video animate-pulse rounded-lg bg-white/5" />}>
          <LiveFeed dockName={site.dockName} />
        </Suspense>
      )}

    </div>
  );
}

function Row({ label, tone, live, dim }: { label: string; tone: Tone; live?: boolean; dim?: boolean }) {
  return (
    <div className={`flex items-center justify-between text-sm ${dim ? 'opacity-60' : ''}`}>
      <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-slate-500">{label}</span>
      <span className="flex items-center gap-2 font-medium" style={{ color: tone.color }}>
        <span className="relative flex h-2 w-2">
          {live && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: tone.color }} />}
          <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: tone.color, boxShadow: `0 0 8px ${tone.glow}` }} />
        </span>
        {tone.label}
      </span>
    </div>
  );
}
