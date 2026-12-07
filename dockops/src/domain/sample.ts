import type { Activity, AppData, Site, Status, WorkflowKey } from '../types';
import { WF } from './stages';
import { addDays, localISO, mondayOf, todayIST } from '../lib/date';
import { defaultTemplate, effectiveDate, weekFromTemplate } from './schedule';

// Sample data only. Names are placeholders — rename sites from the dock card editor.

/** A past date: `n` days before today (sample completions never land in the future). */
function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return localISO(d);
}

type Override = Partial<Omit<Activity, 'id' | 'stageKey'>>;

function workflow(siteId: string, wf: WorkflowKey, statuses: Status[], overrides: Record<number, Override> = {}): Activity[] {
  const now = new Date().toISOString();
  return WF[wf].stages.map((s, i) => {
    const status = statuses[i] ?? 'not_started';
    return {
      id: `${siteId}:${wf}:${s.key}`,
      stageKey: s.key,
      status,
      completedAt: status === 'completed' ? daysAgo(Math.max(0, 4 - i)) : undefined,
      notes: '',
      waitingFor: '',
      responsible: s.owner,
      nextAction: '',
      links: [],
      updatedAt: now,
      ...overrides[i],
    };
  });
}

const C: Status = 'completed';
const P: Status = 'in_progress';
const N: Status = 'not_started';

function site(n: number, state: Site['state'], partial: Pick<Site, 'dockStatus' | 'aircraftStatus' | 'flightStatus'>, wfs: Site['workflows']): Site {
  const id = `site-${String(n).padStart(2, '0')}`;
  return {
    id,
    dockName: `DOCK-${String(n).padStart(2, '0')}`,
    siteName: `Site ${String(n).padStart(2, '0')}`,
    location: state === 'Karnataka' ? 'Karnataka (set district)' : 'Maharashtra (set district)',
    state,
    ...partial,
    statusUpdatedAt: new Date().toISOString(),
    workflows: wfs,
  };
}

export function sampleData(): AppData {
  const s1 = 'site-01', s2 = 'site-02', s3 = 'site-03', s4 = 'site-04', s5 = 'site-05';
  const sites: Site[] = [
      site(1, 'Karnataka', { dockStatus: 'online', aircraftStatus: 'idle', flightStatus: 'idle' }, {
        ac: workflow(s1, 'ac', [C, C, C, C, P], {
          4: { waitingFor: 'CAD team', nextAction: 'Check AC report completion with CAD team' },
        }),
        dc: workflow(s1, 'dc', [C, C, C, C, C, 'blocked'], {
          5: { waitingFor: 'CAD team', nextAction: 'Follow up with CAD team for table progress', notes: 'Ortho shared Tuesday. No table progress yet.' },
        }),
        site: workflow(s1, 'site', [C, C, C, C, C, 'pending'], {
          5: { nextAction: 'Upload PPE report to Spectra' },
        }),
      }),
      site(2, 'Karnataka', { dockStatus: 'online', aircraftStatus: 'flying', flightStatus: 'flying' }, {
        ac: workflow(s2, 'ac', [C, C, C, C, 'pending'], {
          4: { waitingFor: 'CAD team', nextAction: 'Check report completion' },
        }),
        dc: workflow(s2, 'dc', [P]),
        site: workflow(s2, 'site', [N]),
      }),
      site(3, 'Karnataka', { dockStatus: 'warning', aircraftStatus: 'charging', flightStatus: 'completed' }, {
        ac: workflow(s3, 'ac', [C, C, P]),
        dc: workflow(s3, 'dc', [C, C, C, P], {
          3: { waitingFor: 'Spectra processing', nextAction: 'Check ortho processing on Spectra' },
        }),
        site: workflow(s3, 'site', [C, C, C, C, C, 'pending'], {
          5: { nextAction: 'Upload final report' },
        }),
      }),
      site(4, 'Maharashtra', { dockStatus: 'online', aircraftStatus: 'available', flightStatus: 'idle' }, {
        ac: workflow(s4, 'ac', ['delayed'], {
          0: { notes: 'Rain on planned day. Carry forward.', nextAction: 'Re-fly AC routes when weather clears' },
        }),
        dc: workflow(s4, 'dc', [C, C, C, C, C, C, C, C]),
        site: workflow(s4, 'site', [C, C, P]),
      }),
      site(5, 'Maharashtra', { dockStatus: 'offline', aircraftStatus: 'maintenance', flightStatus: 'idle' }, {
        ac: workflow(s5, 'ac', [N]),
        dc: workflow(s5, 'dc', ['blocked'], {
          0: { waitingFor: 'Dock offline', nextAction: 'Restore dock connectivity before mapping flight' },
        }),
        site: workflow(s5, 'site', [N]),
      }),
  ];
  const { schedule, template } = sampleSchedule(sites);
  return { version: 2, sites, schedule, template };
}

/** Last week mostly flown (mixed timing, one moved), this week planned. */
function sampleSchedule(sites: Site[]): Pick<AppData, 'schedule' | 'template'> {
  const template = defaultTemplate(sites);
  const thisWeek = mondayOf(todayIST());
  const lastWeek = addDays(thisWeek, -7);
  const prev = weekFromTemplate(lastWeek, sites, template, []).map((a, i) => {
    if (a.id.endsWith('site-04:ac')) {
      const to = addDays(a.originalDate, 1);
      return { ...a, status: 'completed' as const, revisedDate: to, actualFlightDate: to, actualCompletionDate: to, remarks: 'Rain on planned day.', history: [{ at: a.createdAt, from: a.originalDate, to, reason: 'Rain' }] };
    }
    const shift = i === 2 ? -1 : i === 7 ? 1 : 0; // one early, one late
    const d = addDays(effectiveDate(a), shift);
    return i === 11 ? { ...a, status: 'pending' as const } : { ...a, status: 'completed' as const, actualFlightDate: d, actualCompletionDate: d };
  });
  const cur = weekFromTemplate(thisWeek, sites, template, []);
  return { template, schedule: [...prev, ...cur] };
}
