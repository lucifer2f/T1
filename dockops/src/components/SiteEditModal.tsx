import { useCallback, useMemo, useState } from 'react';
import type { AircraftStatus, DockStatus, FlightStatus, Site } from '../types';
import { AIRCRAFT, DOCK, FLIGHT, type Tone } from '../domain/status';
import { useStore } from '../store/store';

type EditForm = Pick<
  Site,
  | 'siteName'
  | 'state'
  | 'dockName'
  | 'dockStatus'
  | 'aircraftStatus'
  | 'flightStatus'
>;

// Only these are selectable in the edit form.
const DOCK_OPTIONS: DockStatus[] = ['online', 'offline'];
const AIRCRAFT_OPTIONS: AircraftStatus[] = ['idle', 'charging'];
const FLIGHT_OPTIONS: FlightStatus[] = ['idle', 'preparing', 'flying'];

const STATES: Site['state'][] = ['Karnataka', 'Maharashtra'];

/** Edit a dock, or create one when `isNew` (site is then a blank from newSite()). */
export default function SiteEditModal({ site, onClose, isNew = false }: { site: Site; onClose: () => void; isNew?: boolean }) {
  const { data, dispatch } = useStore();
  const [err, setErr] = useState('');
  const [form, setForm] = useState<EditForm>(() => mapSiteToForm(site));

  const setField = useCallback((key: keyof EditForm, value: EditForm[keyof EditForm]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const bindInput = useCallback(
    (key: keyof EditForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setField(key, e.target.value as EditForm[keyof EditForm]);
      setErr('');
    },
    [setField],
  );

  const dirty = useMemo(() => {
    const current = mapSiteToForm(site);
    for (const key of Object.keys(form) as (keyof EditForm)[]) {
      if (form[key] !== current[key]) return true;
    }
    return false;
  }, [form, site]);

  const save = useCallback(() => {
    const dockName = form.dockName.trim() || site.dockName;
    if (!form.siteName.trim()) return setErr('Site name is required.');
    if (data.sites.some((s) => s.id !== site.id && s.dockName === dockName)) return setErr(`${dockName} already exists. Pick another dock name.`);
    if (isNew) {
      dispatch({ type: 'addSite', site: { ...site, ...form, siteName: form.siteName.trim(), dockName } });
      onClose();
      return;
    }
    const patch: Partial<Omit<Site, 'id' | 'workflows'>> = {
      ...form,
      dockName: form.dockName.trim() || site.dockName,
    };
    dispatch({ type: 'updateSite', siteId: site.id, patch });
    onClose();
  }, [dispatch, form, site, onClose, isNew, data.sites]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    },
    [onClose],
  );

  const dockOptions = DOCK_OPTIONS;
  const aircraftOptions = AIRCRAFT_OPTIONS;
  const flightOptions = FLIGHT_OPTIONS;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-labelledby="site-edit-modal-title"
    >
      <div
        className="fade-up w-full max-w-lg rounded-2xl border border-line bg-panel p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 id="site-edit-modal-title" className="font-display text-lg font-semibold text-slate-100">
            {isNew ? 'Add new dock' : `Edit ${site.dockName}`}
          </h2>
          <button type="button" onClick={onClose} className="text-slate-500 hover:text-slate-200" aria-label="Close">
            ✕
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Site name">
            <input type="text" className="inp" value={form.siteName} onChange={bindInput('siteName')} required />
          </Field>
          <Field label="Dock name">
            <input
              type="text"
              className="inp font-mono"
              value={form.dockName}
              onChange={(e) => { setField('dockName', e.target.value.toUpperCase().trim()); setErr(''); }}
            />
          </Field>
          <Field label="State">
            <select className="inp" value={form.state} onChange={bindInput('state')}>
              {STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Chips<DockStatus> label="Dock status" map={DOCK} value={form.dockStatus} options={dockOptions} onChange={(v) => setField('dockStatus', v)} />
        <Chips<AircraftStatus> label="Aircraft status" map={AIRCRAFT} value={form.aircraftStatus} options={aircraftOptions} onChange={(v) => setField('aircraftStatus', v)} />
        <Chips<FlightStatus> label="Current flight" map={FLIGHT} value={form.flightStatus} options={flightOptions} onChange={(v) => setField('flightStatus', v)} />

        <p className="mt-4 text-xs text-slate-500">
          {isNew ? 'Creates AC, DC and Site Monitoring workflows (all Not Started) and a slot in the fixed weekly schedule.' : 'Manual entry. Check FlightHub 2, then set here.'}
        </p>
        {err && <p className="mt-2 text-xs text-rose-300" data-testid="site-err">{err}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button type="button" onClick={save} className="btn-primary disabled:opacity-40" disabled={!isNew && !dirty} data-testid="site-save">
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

function mapSiteToForm(site: Site): EditForm {
  return {
    siteName: site.siteName,
    state: site.state,
    dockName: site.dockName,
    dockStatus: DOCK_OPTIONS.includes(site.dockStatus) ? site.dockStatus : 'online',
    aircraftStatus: AIRCRAFT_OPTIONS.includes(site.aircraftStatus) ? site.aircraftStatus : 'idle',
    flightStatus: FLIGHT_OPTIONS.includes(site.flightStatus) ? site.flightStatus : 'idle',
  };
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">{label}</span>
      {children}
    </label>
  );
}

export function Chips<K extends string>({
  label,
  map,
  value,
  options,
  onChange,
}: {
  label: string;
  map: Record<K, Tone>;
  value: K;
  options: K[];
  onChange: (v: K) => void;
}) {
  return (
    <div className="mt-4">
      <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">{label}</div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((k) => {
          const t = map[k];
          const on = k === value;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(k)}
              className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition"
              style={{
                borderColor: on ? t.color : 'rgba(51,65,85,0.7)',
                color: on ? t.color : '#94a3b8',
                background: on ? `${t.color}14` : 'transparent',
                boxShadow: on ? `0 0 14px -4px ${t.glow}` : 'none',
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: t.color }} />
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
