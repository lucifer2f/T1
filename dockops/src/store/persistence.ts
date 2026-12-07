import type { AppData, AppDataV1, ScheduledActivity } from '../types';
import { sampleData } from '../domain/sample';
import { defaultTemplate } from '../domain/schedule';
import { isISODate, localISO } from '../lib/date';

// Storage adapter. Today: browser localStorage (one JSON document, no server database).
// Later: swap for a FastAPI client with the same methods — UI code does not change.
export interface Persistence {
  load(): AppData;
  save(data: AppData): void;
}

// Key name kept from v1 so existing browser data is found. The document inside is now version 2.
const KEY = 'dockops.data.v1';
/** Last copy of data taken before a migration, import or reset. Restorable from the Data menu. */
export const RECOVERY_KEY = 'dockops.recovery';

export interface RecoverySnapshot {
  takenAt: string;
  reason: string;
  data: unknown;
}

export function snapshot(reason: string, data: unknown) {
  try {
    localStorage.setItem(RECOVERY_KEY, JSON.stringify({ takenAt: new Date().toISOString(), reason, data } satisfies RecoverySnapshot));
  } catch {
    /* ignore — storage full */
  }
}

export function readSnapshot(): RecoverySnapshot | null {
  try {
    const raw = localStorage.getItem(RECOVERY_KEY);
    return raw ? (JSON.parse(raw) as RecoverySnapshot) : null;
  } catch {
    return null;
  }
}

/** v1 → v2: keeps every site and workflow record as is; adds an empty schedule and a default fixed template. */
export function migrate(raw: unknown): AppData {
  const d = raw as Partial<Omit<AppData, 'version'>> & { version?: number };
  if (!d || typeof d !== 'object' || !Array.isArray(d.sites)) throw new Error('Not a DockOps data file (no sites list)');
  for (const s of d.sites) {
    if (!s || typeof s.id !== 'string' || !s.workflows || !Array.isArray(s.workflows.ac) || !Array.isArray(s.workflows.dc) || !Array.isArray(s.workflows.site))
      throw new Error('Not a DockOps data file (a site is missing its workflows)');
  }
  if (d.version === 1) {
    const v1 = d as unknown as AppDataV1;
    return { version: 2, sites: v1.sites, schedule: [], template: defaultTemplate(v1.sites) };
  }
  if (d.version !== 2) throw new Error(`Unsupported data version: ${String(d.version)}`);
  if (!Array.isArray(d.schedule)) throw new Error('Not a DockOps data file (no schedule list)');
  const siteIds = new Set(d.sites.map((s) => s.id));
  d.schedule.forEach((a: ScheduledActivity, i: number) => {
    if (!a || typeof a.id !== 'string' || !siteIds.has(a.siteId) || !['ac', 'dc', 'site'].includes(a.wf) || !isISODate(a.originalDate) || !isISODate(a.weekId))
      throw new Error(`Schedule record ${i + 1} is invalid or points to an unknown site`);
    if (!Array.isArray(a.history)) a.history = [];
  });
  return { version: 2, sites: d.sites, schedule: d.schedule, template: d.template && typeof d.template === 'object' ? d.template : defaultTemplate(d.sites) };
}

export const localPersistence: Persistence = {
  load() {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch {
      /* storage blocked */
    }
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.version === 1) {
          // keep an untouched copy of the old data before upgrading
          snapshot('Before upgrade to v2 (weekly schedule)', parsed);
          const up = migrate(parsed);
          localStorage.setItem(KEY, JSON.stringify(up));
          return up;
        }
        return migrate(parsed);
      } catch (e) {
        // Unreadable data: keep it in the recovery slot instead of silently losing it.
        console.error('DockOps: stored data could not be read', e);
        snapshot('Unreadable stored data (kept as raw text)', raw);
      }
    }
    return sampleData();
  },
  save(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* storage full or blocked — export backup instead */
    }
  },
};

export function downloadBackup(data: AppData) {
  const doc = { ...data, exportedAt: new Date().toISOString(), app: 'dockops' };
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `dockops-backup-${localISO()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Validates and upgrades a backup file. Throws with a readable message. */
export function parseBackup(text: string): AppData & { exportedAt?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  const out = migrate(parsed);
  return { ...out, exportedAt: (parsed as { exportedAt?: string }).exportedAt };
}

/** One-line description for confirm dialogs. */
export function describe(d: AppData): string {
  const weeks = new Set(d.schedule.map((s) => s.weekId)).size;
  return `${d.sites.length} sites, ${d.schedule.length} schedule records across ${weeks} week(s)`;
}
