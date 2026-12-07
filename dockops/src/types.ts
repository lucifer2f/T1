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

export interface AppData {
  version: 1;
  sites: Site[];
}
