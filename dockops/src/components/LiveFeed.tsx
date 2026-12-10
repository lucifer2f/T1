import { useEffect, useRef, useState } from 'react';

// Demo source. Swap for the FlightHub stream URL once API key exists.
export const LIVE_FEED_SRC = '/demo-feed.mp4';

const STORAGE_KEY = 'livefeed:minimised';

export default function LiveFeed({ dockName }: { dockName: string }) {
  const [open, setOpen] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  //persist minimised
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(open));
    } catch {
      //localStorage unavailable for private mode
    }
  }, [open]);

  // Pause when minimised, play when open.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (open) v.play().catch(() => {});
    else v.pause();
  }, [open]);

  return (
    <div
      className="mt-4 border-t border-line/70 pt-3"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-rose-300">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
          Live feed
        </span>
        <button
          aria-label={open ? 'Minimise live feed' : 'Show live feed'}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="rounded-md p-1 text-slate-400 transition hover:bg-white/5 hover:text-slate-100"
        >
          <svg
            width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            className={`transition-transform duration-300 ${open ? '' : 'rotate-180'}`}
          >
            <path d="M6 15l6-6 6 6" />
          </svg>
        </button>
      </div>

      {/* grid-rows 1fr -> 0fr = smooth collapse, no layout JS */}
      <div
        className="grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out"
        style={{ gridTemplateRows: open ? '1fr' : '0fr', opacity: open ? 1 : 0, marginTop: open ? 8 : 0 }}
      >
        <div className="overflow-hidden">
          <div className="relative aspect-video overflow-hidden rounded-lg border border-line bg-black">
            {failed ? (
              <div className="flex h-full items-center justify-center font-mono text-[11px] uppercase tracking-widest text-slate-500">
                No signal
              </div>
            ) : (
              <video
                ref={videoRef}
                src={LIVE_FEED_SRC}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                onError={() => setFailed(true)}
                className="h-full w-full object-cover"
              />
            )}
            <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
              {dockName}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
