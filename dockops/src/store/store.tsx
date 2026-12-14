import { createContext, useContext, useEffect, useReducer, type ReactNode } from 'react';
import type { Activity, AppData, ScheduleTemplate, ScheduledActivity, Site, WorkflowKey } from '../types';
import { applyTemplate, defaultTemplate, effectiveDate } from '../domain/schedule';
import { localPersistence } from './persistence';
import { sampleData } from '../domain/sample';

type Action =
  | { type: 'addSite'; site: Site }
  | { type: 'updateSite'; siteId: string; patch: Partial<Omit<Site, 'id' | 'workflows'>> }
  | { type: 'updateActivity'; siteId: string; wf: WorkflowKey; activity: Activity }
  | { type: 'replace'; data: AppData }
  | { type: 'setTemplate'; template: ScheduleTemplate }
  | { type: 'addScheduled'; items: ScheduledActivity[] }
  /** Save execution fields. Original plan fields are never taken from the payload. */
  | { type: 'saveScheduled'; item: ScheduledActivity }
  | { type: 'reschedule'; id: string; to: string; reason: string }
  | { type: 'reset' };

function reducer(state: AppData, action: Action): AppData {
  switch (action.type) {
    case 'addSite': {
      if (state.sites.some((s) => s.id === action.site.id)) return state;
      const sites = [...state.sites, action.site];
      // give the new dock a slot in the fixed weekly plan (existing weeks are not changed)
      const template = state.template[action.site.id] ? state.template : { ...state.template, [action.site.id]: defaultTemplate(sites)[action.site.id] };
      return { ...state, sites, template };
    }
    case 'updateSite':
      return {
        ...state,
        sites: state.sites.map((s) =>
          s.id === action.siteId ? { ...s, ...action.patch, statusUpdatedAt: new Date().toISOString() } : s,
        ),
      };
    case 'updateActivity':
      return {
        ...state,
        sites: state.sites.map((s) =>
          s.id !== action.siteId
            ? s
            : {
                ...s,
                workflows: {
                  ...s.workflows,
                  [action.wf]: s.workflows[action.wf].map((a) =>
                    a.id === action.activity.id ? { ...action.activity, updatedAt: new Date().toISOString() } : a,
                  ),
                },
              },
        ),
      };
    case 'replace':
      return action.data;
    case 'setTemplate':
      return { ...state, template: action.template, schedule: applyTemplate(state.schedule, action.template) };
    case 'addScheduled': {
      const have = new Set(state.schedule.map((a) => a.id));
      return { ...state, schedule: [...state.schedule, ...action.items.filter((a) => !have.has(a.id))] };
    }
    case 'saveScheduled': {
      const old = state.schedule.find((a) => a.id === action.item.id);
      if (!old) return state;
      const now = new Date().toISOString();
      const next: ScheduledActivity = {
        ...old,
        status: action.item.status,
        actualFlightDate: action.item.actualFlightDate || undefined,
        actualCompletionDate: action.item.actualCompletionDate || undefined,
        remarks: action.item.remarks,
        updatedAt: now,
      };
      let sites = state.sites;
      // Flight done → mark ONLY the workflow's flight stage completed. Later stages keep their own status.
      const flightDone = next.status === 'completed' && next.actualFlightDate;
      const changed = old.status !== 'completed' || old.actualFlightDate !== next.actualFlightDate;
      if (flightDone && changed) {
        sites = state.sites.map((s) =>
          s.id !== next.siteId
            ? s
            : {
                ...s,
                workflows: {
                  ...s.workflows,
                  [next.wf]: s.workflows[next.wf].map((a) =>
                    a.id === next.flightActivityId ? { ...a, status: 'completed' as const, completedAt: next.actualFlightDate, updatedAt: now } : a,
                  ),
                },
              },
        );
      }
      return { ...state, sites, schedule: state.schedule.map((a) => (a.id === next.id ? next : a)) };
    }
    case 'reschedule':
      return {
        ...state,
        schedule: state.schedule.map((a) =>
          a.id !== action.id
            ? a
            : {
                ...a, // originalDate / originalDay untouched
                revisedDate: action.to,
                status: a.status === 'completed' ? a.status : 'rescheduled',
                history: [...a.history, { at: new Date().toISOString(), from: effectiveDate(a), to: action.to, reason: action.reason }],
                updatedAt: new Date().toISOString(),
              },
        ),
      };
    case 'reset':
      return sampleData();
  }
}

const Ctx = createContext<{ data: AppData; dispatch: React.Dispatch<Action> } | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, dispatch] = useReducer(reducer, undefined, () => localPersistence.load());
  useEffect(() => localPersistence.save(data), [data]);
  return <Ctx.Provider value={{ data, dispatch }}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore outside provider');
  return v;
}
