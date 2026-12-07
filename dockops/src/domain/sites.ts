import type { Activity, Site, WorkflowKey } from '../types';
import { WF } from './stages';

const pad = (n: number) => String(n).padStart(2, '0');

/** Next free site-NN id (never reuses an id, so old schedule records can't point at a new dock). */
export function nextSiteNumber(sites: Pick<Site, 'id'>[]): number {
  const nums = sites.map((s) => Number(s.id.match(/^site-(\d+)$/)?.[1] ?? 0));
  return Math.max(0, ...nums) + 1;
}

function blankWorkflow(siteId: string, wf: WorkflowKey, now: string): Activity[] {
  return WF[wf].stages.map((s) => ({
    id: `${siteId}:${wf}:${s.key}`,
    stageKey: s.key,
    status: 'not_started',
    notes: '',
    waitingFor: '',
    responsible: s.owner,
    nextAction: '',
    links: [],
    updatedAt: now,
  }));
}

/** A new dock with all three workflows, every stage Not Started. */
export function newSite(sites: Pick<Site, 'id'>[]): Site {
  const n = nextSiteNumber(sites);
  const id = `site-${pad(n)}`;
  const now = new Date().toISOString();
  return {
    id,
    dockName: `DOCK-${pad(n)}`,
    siteName: `Site ${pad(n)}`,
    location: '',
    state: 'Karnataka',
    dockStatus: 'offline',
    aircraftStatus: 'idle',
    flightStatus: 'idle',
    statusUpdatedAt: now,
    workflows: { ac: blankWorkflow(id, 'ac', now), dc: blankWorkflow(id, 'dc', now), site: blankWorkflow(id, 'site', now) },
  };
}
