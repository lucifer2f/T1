import { createContext, useContext, useEffect, useReducer, type ReactNode } from 'react';
import type { Activity, AppData, Site, WorkflowKey } from '../types';
import { localPersistence } from './persistence';
import { sampleData } from '../domain/sample';

type Action =
  | { type: 'updateSite'; siteId: string; patch: Partial<Omit<Site, 'id' | 'workflows'>> }
  | { type: 'updateActivity'; siteId: string; wf: WorkflowKey; activity: Activity }
  | { type: 'replace'; data: AppData }
  | { type: 'reset' };

function reducer(state: AppData, action: Action): AppData {
  switch (action.type) {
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
