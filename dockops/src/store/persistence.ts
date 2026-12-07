import type { AppData } from '../types';
import { sampleData } from '../domain/sample';
import { localISO } from '../lib/date';

// Storage adapter. Today: browser localStorage. Later: swap for a FastAPI client
// with the same two methods — UI code does not change.
export interface Persistence {
  load(): AppData;
  save(data: AppData): void;
}

const KEY = 'dockops.data.v1';

export const localPersistence: Persistence = {
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppData;
        if (parsed?.version === 1 && Array.isArray(parsed.sites)) return parsed;
      }
    } catch {
      /* fall through to sample */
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
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `dockops-backup-${localISO()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function parseBackup(text: string): AppData {
  const parsed = JSON.parse(text) as AppData;
  if (parsed?.version !== 1 || !Array.isArray(parsed.sites)) throw new Error('Not a DockOps backup file');
  return parsed;
}
