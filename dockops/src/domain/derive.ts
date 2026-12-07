import type { Activity, Site, WorkflowKey } from '../types';
import { WF, WORKFLOWS, stageDef } from './stages';

// Derived info only — never changes statuses on its own.

/** First stage not yet completed. That is the next eligible activity. */
export function currentIndex(acts: Activity[]): number {
  const i = acts.findIndex((a) => a.status !== 'completed');
  return i; // -1 = all done
}

export function nextActionFor(wf: WorkflowKey, a: Activity): string {
  if (a.nextAction.trim()) return a.nextAction;
  return stageDef(wf, a.stageKey).defaultNext;
}

export function waitingFor(wf: WorkflowKey, a: Activity): string {
  if (a.waitingFor.trim()) return a.waitingFor;
  if (a.status === 'pending' || a.status === 'blocked' || a.status === 'in_progress') {
    return stageDef(wf, a.stageKey).external ?? '';
  }
  return '';
}

export interface AttentionItem {
  site: Site;
  wf: WorkflowKey;
  activity: Activity;
  stageName: string;
  waiting: string;
  next: string;
  severity: 0 | 1 | 2; // 2 = red
}

export function attentionFor(site: Site): AttentionItem[] {
  const out: AttentionItem[] = [];
  for (const w of WORKFLOWS) {
    const acts = site.workflows[w.key];
    const ci = currentIndex(acts);
    acts.forEach((a, i) => {
      const flagged = a.status === 'blocked' || a.status === 'delayed' || a.status === 'pending';
      if (!flagged && i !== ci) return;
      if (i === ci && a.status === 'not_started' && i === 0) return; // workflow not begun: not stuck
      const severity: AttentionItem['severity'] =
        a.status === 'blocked' || a.status === 'delayed' ? 2 : a.status === 'pending' ? 1 : 0;
      out.push({
        site,
        wf: w.key,
        activity: a,
        stageName: WF[w.key].stages[i].name,
        waiting: waitingFor(w.key, a),
        next: nextActionFor(w.key, a),
        severity,
      });
    });
  }
  return out.sort((a, b) => b.severity - a.severity);
}
