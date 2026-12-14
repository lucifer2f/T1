// Core data model. Kept plain JSON so it can move to FastAPI/SQLite later.

export type Status =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'pending'
  | 'blocked'
  | 'delayed';

export type WorkflowKey = 'ac' | 'dc' | 'site';

export type DockStatus = 'online' | 'offline' | 'warning' | 'error';
export type AircraftStatus =
  | 'available'
  | 'idle'
  | 'preparing'
  | 'flying'
  | 'charging'
  | 'maintenance';
export type FlightStatus = 'idle' | 'preparing' | 'flying' | 'completed';

export interface RefLink {
  id: string;
  label: string;
  url: string;
}

export interface Activity {
  id: string; // `${siteId}:${workflow}:${stageKey}`
  stageKey: string;
  status: Status;
  completedAt?: string; // YYYY-MM-DD
  notes: string;
  waitingFor: string; // person / team blocking this
  responsible: string;
  nextAction: string;
  links: RefLink[];
  updatedAt: string; // ISO timestamp
}

export interface Site {
  id: string;
  dockName: string; // e.g. DOCK-01
  siteName: string;
  location: string;
  state: 'Karnataka' | 'Maharashtra';
  dockStatus: DockStatus;
  aircraftStatus: AircraftStatus;
  flightStatus: FlightStatus;
  statusUpdatedAt: string;
  workflows: Record<WorkflowKey, Activity[]>;
}

// ---- Weekly schedule (Phase 4). Separate from workflow stage statuses. ----

export type ScheduleStatus = 'scheduled' | 'completed' | 'delayed' | 'rescheduled' | 'cancelled' | 'pending';

/** One change of planned date. Appended, never edited. */
export interface ScheduleChange {
  at: string; // ISO timestamp of the change
  from: string; // planned date before (YYYY-MM-DD)
  to: string; // planned date after
  reason: string;
}

/** One weekly operation for one site. id = `${weekId}:${siteId}:${wf}` */
export interface ScheduledActivity {
  id: string;
  weekId: string; // Monday of the week, YYYY-MM-DD (IST)
  siteId: string; // -> Site.id
  wf: WorkflowKey;
  flightActivityId: string; // -> Activity.id of the workflow's flight stage
  // original fixed plan — only changes if the fixed schedule is edited before the item is worked on
  originalDate: string;
  originalDay: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  // revised plan (only after a reschedule)
  revisedDate?: string;
  history: ScheduleChange[];
  // actual execution
  status: ScheduleStatus;
  actualFlightDate?: string;
  actualCompletionDate?: string;
  remarks: string;
  createdAt: string;
  updatedAt: string;
}

/** Fixed Mon–Fri plan: weekday index (0 = Mon … 4 = Fri) per site per workflow. */
export type ScheduleTemplate = Record<string, Record<WorkflowKey, number>>;

export interface AppData {
  version: 2;
  sites: Site[];
  schedule: ScheduledActivity[];
  template: ScheduleTemplate;
}

/** Old shape, read only for migration. */
export interface AppDataV1 {
  version: 1;
  sites: Site[];
}
