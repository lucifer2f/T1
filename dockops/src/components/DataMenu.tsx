import { useRef, useState } from 'react';
import { useStore } from '../store/store';
import { describe, downloadBackup, migrate, parseBackup, readSnapshot, snapshot } from '../store/persistence';

/** Export / import / restore / reset. Every destructive action keeps a recovery copy first. */
export default function DataMenu() {
  const { data, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const onImport = async (f: File) => {
    try {
      const { exportedAt, ...d } = parseBackup(await f.text());
      const when = exportedAt ? new Date(exportedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'unknown date';
      const ok = confirm(
        `Import backup "${f.name}" (exported ${when})?\n\nBackup: ${describe(d)}\nCurrent: ${describe(data)}\n\nThis REPLACES all current data. A recovery copy of the current data is kept (Data ▾ → Restore previous data).`,
      );
      if (!ok) return;
      snapshot(`Before importing ${f.name}`, data);
      dispatch({ type: 'replace', data: d });
    } catch (e) {
      alert(`Import failed. Nothing was changed.\n\n${(e as Error).message}`);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const onRestore = () => {
    const snap = readSnapshot();
    if (!snap) return alert('No recovery copy saved yet.');
    try {
      const d = typeof snap.data === 'string' ? migrate(JSON.parse(snap.data)) : migrate(snap.data);
      const when = new Date(snap.takenAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
      if (!confirm(`Restore recovery copy?\n\nTaken: ${when}\nReason: ${snap.reason}\nContains: ${describe(d)}\n\nCurrent data will be swapped into the recovery slot.`)) return;
      snapshot('Before restoring recovery copy', data);
      dispatch({ type: 'replace', data: d });
    } catch (e) {
      alert(`Recovery copy could not be read: ${(e as Error).message}`);
    }
  };

  return (
    <div className="relative" data-no-pan>
      <button
        onClick={() => setOpen((m) => !m)}
        className="rounded-lg border border-line bg-panel/70 px-3 py-2 font-mono text-[11px] uppercase tracking-widest text-slate-400 transition hover:border-sky-500/40 hover:text-slate-200"
      >
        Data ▾
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-60 overflow-hidden rounded-xl border border-line bg-panel/95 text-sm shadow-2xl backdrop-blur" onMouseLeave={() => setOpen(false)}>
          <MenuItem onClick={() => { downloadBackup(data); setOpen(false); }}>Export backup (.json)</MenuItem>
          <MenuItem onClick={() => { fileRef.current?.click(); setOpen(false); }}>Import backup…</MenuItem>
          <MenuItem onClick={() => { setOpen(false); onRestore(); }}>Restore previous data…</MenuItem>
          <MenuItem
            danger
            onClick={() => {
              setOpen(false);
              if (confirm('Reset everything to sample data?\n\nA recovery copy of the current data is kept (Restore previous data).')) {
                snapshot('Before reset to sample data', data);
                dispatch({ type: 'reset' });
              }
            }}
          >
            Reset to sample data
          </MenuItem>
        </div>
      )}
      <input ref={fileRef} type="file" accept="application/json,.json" hidden data-testid="import-file" onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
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
