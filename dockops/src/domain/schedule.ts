import type { ScheduleStatus, ScheduleTemplate, ScheduledActivity, Site, WorkflowKey } from '../types';
import type { Tone } from './status';
import { WF } from './stages';
import { addDays, dayShort, todayIST } from '../lib/date';

// Schedule statuses — separate from workflow stage statuses.
export const SCHED: Record<ScheduleStatus, Tone> = {
  scheduled: { label: 'Scheduled', color: '#7dd3fc', glow: 'rgba(125,211,252,0.45)' },
  completed: { label: 'Completed', color: '#34d399', glow: 'rgba(52,211,153,0.55)' },
  pending: { label: 'Pending', color: '#fbbf24', glow: 'rgba(251,191,36,0.5)' },
  delayed: { label: 'Delayed', color: '#f43f5e', glow: 'rgba(244,63,94,0.5)' },
  rescheduled: { label: 'Rescheduled', color: '#c084fc', glow: 'rgba(192,132,252,0.5)' },
  cancelled: { label: 'Cancelled', color: '#64748b', glow: 'rgba(100,116,139,0.25)' },
};
export const SCHED_ORDER: ScheduleStatus[] = ['scheduled', 'completed', 'pending', 'delayed', 'rescheduled', 'cancelled'];

export const WF_ORDER: WorkflowKey[] = ['dc', 'ac', 'site'];

/** Default fixed plan: 15 activities spread 3 per day, never two on one site on the same day. */
export function defaultTemplate(sites: Pick<Site, 'id'>[]): ScheduleTemplate {
  const t: ScheduleTemplate = {};
  sites.forEach((s, i) => {
    t[s.id] = { dc: i % 5, ac: (i + 2) % 5, site: (i + 4) % 5 };
  });
  return t;
}

/** Template entry for a site, falling back to the default slot if missing. */
export function templateFor(t: ScheduleTemplate, sites: Pick<Site, 'id'>[], siteId: string) {
  return t[siteId] ?? defaultTemplate(sites)[siteId] ?? { dc: 0, ac: 2, site: 4 };
}

export const scheduleId = (weekId: string, siteId: string, wf: WorkflowKey) => `${weekId}:${siteId}:${wf}`;

export function newScheduled(weekId: string, siteId: string, wf: WorkflowKey, date: string): ScheduledActivity {
  const now = new Date().toISOString();
  return {
    id: scheduleId(weekId, siteId, wf),
    weekId,
    siteId,
    wf,
    flightActivityId: `${siteId}:${wf}:${WF[wf].stages[0].key}`,
    originalDate: date,
    originalDay: dayShort(date),
    history: [],
    status: 'scheduled',
    remarks: '',
    createdAt: now,
    updatedAt: now,
  };
}

/** Planned items for a week from the fixed template. Skips any that already exist. */
export function weekFromTemplate(weekId: string, sites: Site[], t: ScheduleTemplate, existing: ScheduledActivity[]): ScheduledActivity[] {
  const have = new Set(existing.map((e) => e.id));
  const out: ScheduledActivity[] = [];
  for (const s of sites) {
    const slots = templateFor(t, sites, s.id);
    for (const wf of WF_ORDER) {
      const id = scheduleId(weekId, s.id, wf);
      if (!have.has(id)) out.push(newScheduled(weekId, s.id, wf, addDays(weekId, slots[wf])));
    }
  }
  return out;
}

/** New records for `weekId` copied from the ORIGINAL plan of the week before. History stays with the old records. */
export function weekFromPrevious(weekId: string, existing: ScheduledActivity[]): ScheduledActivity[] {
  const prev = addDays(weekId, -7);
  const have = new Set(existing.map((e) => e.id));
  return existing
    .filter((e) => e.weekId === prev)
    .map((e) => newScheduled(weekId, e.siteId, e.wf, addDays(e.originalDate, 7)))
    .filter((e) => !have.has(e.id));
}

/**
 * Fixed schedule edited → move plan items nobody has worked on yet (today or later, in this and later weeks).
 * Anything flown, rescheduled, re-statused or in the past is left alone.
 */
export function applyTemplate(existing: ScheduledActivity[], t: ScheduleTemplate, today = todayIST()): ScheduledActivity[] {
  return existing.map((a) => {
    const slot = t[a.siteId]?.[a.wf];
    const untouched = a.status === 'scheduled' && !a.history.length && !a.actualFlightDate && !a.actualCompletionDate;
    if (slot === undefined || !untouched || a.originalDate < today) return a;
    const date = addDays(a.weekId, slot);
    if (date === a.originalDate || date < today) return a;
    return { ...a, originalDate: date, originalDay: dayShort(date), updatedAt: new Date().toISOString() };
  });
}

/** The week's record for one site + workflow, i.e. what the calendar shows for that week. */
export const scheduledFor = (items: ScheduledActivity[], weekId: string, siteId: string, wf: WorkflowKey) =>
  items.find((a) => a.id === scheduleId(weekId, siteId, wf));

/** Latest planned date for the item (revised wins). */
export const effectiveDate = (a: ScheduledActivity) => a.revisedDate ?? a.originalDate;
export const isCarriedForward = (a: ScheduledActivity) => !!a.revisedDate && a.revisedDate > a.originalDate;
export const isMoved = (a: ScheduledActivity) => !!a.revisedDate && a.revisedDate !== a.originalDate;

export type Timing = 'early' | 'on_time' | 'late' | 'overdue' | null;
export const TIMING: Record<Exclude<Timing, null>, Tone> = {
  early: { label: 'Early', color: '#22d3ee', glow: 'rgba(34,211,238,0.5)' },
  on_time: { label: 'On schedule', color: '#34d399', glow: 'rgba(52,211,153,0.5)' },
  late: { label: 'Late', color: '#fb923c', glow: 'rgba(251,146,60,0.5)' },
  overdue: { label: 'Not done by plan', color: '#f43f5e', glow: 'rgba(244,63,94,0.5)' },
};

/**
 * Flight timing against the ORIGINAL fixed date.
 * Completed: early / on time / late by actual flight date.
 * Not completed (and not cancelled) after its planned date: overdue.
 */
export function timingOf(a: ScheduledActivity, today = todayIST()): Timing {
  if (a.status === 'cancelled') return null;
  if (a.status === 'completed') {
    const d = a.actualFlightDate ?? a.actualCompletionDate;
    if (!d) return null;
    return d < a.originalDate ? 'early' : d === a.originalDate ? 'on_time' : 'late';
  }
  return effectiveDate(a) < today ? 'overdue' : null;
}
