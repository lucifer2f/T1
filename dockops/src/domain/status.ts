import type { AircraftStatus, DockStatus, FlightStatus, Status } from '../types';

export interface Tone {
  label: string;
  color: string; // main neon colour
  glow: string; // rgba for glows
}

// Status colour system — same across all branches.
export const STATUS: Record<Status, Tone> = {
  completed: { label: 'Completed', color: '#34d399', glow: 'rgba(52,211,153,0.55)' },
  in_progress: { label: 'In Progress', color: '#38bdf8', glow: 'rgba(56,189,248,0.55)' },
  pending: { label: 'Pending', color: '#fbbf24', glow: 'rgba(251,191,36,0.5)' },
  blocked: { label: 'Blocked', color: '#fb7185', glow: 'rgba(251,113,133,0.55)' },
  delayed: { label: 'Delayed', color: '#f43f5e', glow: 'rgba(244,63,94,0.5)' },
  not_started: { label: 'Not Started', color: '#64748b', glow: 'rgba(100,116,139,0.25)' },
};

export const STATUS_ORDER: Status[] = ['not_started', 'in_progress', 'completed', 'pending', 'blocked', 'delayed'];

export const DOCK: Record<DockStatus, Tone> = {
  online: { label: 'Online', color: '#34d399', glow: 'rgba(52,211,153,0.5)' },
  offline: { label: 'Offline', color: '#64748b', glow: 'rgba(100,116,139,0.3)' },
  warning: { label: 'Warning', color: '#fbbf24', glow: 'rgba(251,191,36,0.5)' },
  error: { label: 'Error', color: '#f43f5e', glow: 'rgba(244,63,94,0.5)' },
};

export const AIRCRAFT: Record<AircraftStatus, Tone> = {
  available: { label: 'Available', color: '#34d399', glow: 'rgba(52,211,153,0.5)' },
  idle: { label: 'Idle', color: '#94a3b8', glow: 'rgba(148,163,184,0.35)' },
  preparing: { label: 'Preparing', color: '#fbbf24', glow: 'rgba(251,191,36,0.5)' },
  flying: { label: 'Flying', color: '#38bdf8', glow: 'rgba(56,189,248,0.55)' },
  charging: { label: 'Charging / Docked', color: '#a78bfa', glow: 'rgba(167,139,250,0.5)' },
  maintenance: { label: 'Maintenance', color: '#f43f5e', glow: 'rgba(244,63,94,0.5)' },
};

export const FLIGHT: Record<FlightStatus, Tone> = {
  idle: { label: 'No Active Flight', color: '#64748b', glow: 'rgba(100,116,139,0.3)' },
  preparing: { label: 'Preparing Flight', color: '#fbbf24', glow: 'rgba(251,191,36,0.5)' },
  flying: { label: 'In Flight', color: '#38bdf8', glow: 'rgba(56,189,248,0.55)' },
  completed: { label: 'Flight Completed', color: '#34d399', glow: 'rgba(52,211,153,0.5)' },
};
