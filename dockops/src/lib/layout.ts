import { WORKFLOWS } from '../domain/stages';
import type { WorkflowKey } from '../types';

// World-space layout for the dock-centric network.
export const DOCK_R = 56;
export const NODE_R = 26;
export const FIRST_X = 330;
export const GAP_X = 210;
export const ROW_Y: Record<WorkflowKey, number> = { ac: -270, dc: 0, site: 270 };

export interface Pt {
  x: number;
  y: number;
}

export function nodePos(wf: WorkflowKey, i: number): Pt {
  // gentle wave keeps the branch organic, not a ruler line
  const wave = i === 0 ? 0 : Math.sin(i * 1.25 + (wf === 'dc' ? 0.6 : wf === 'ac' ? 0 : 1.4)) * 26;
  return { x: FIRST_X + i * GAP_X, y: ROW_Y[wf] + wave };
}

/** Horizontal cubic between two points. */
export function curve(a: Pt, b: Pt, bend = 0.5): string {
  const mx = a.x + (b.x - a.x) * bend;
  return `M ${a.x} ${a.y} C ${mx} ${a.y}, ${b.x - (b.x - a.x) * (1 - bend)} ${b.y}, ${b.x} ${b.y}`;
}

/** Midpoint + tangent angle of a curve() with bend 0.5 (for direction chevrons). */
export function curveMid(a: Pt, b: Pt): { x: number; y: number; deg: number } {
  const tx = 0.75 * (b.x - a.x);
  const ty = 1.5 * (b.y - a.y);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, deg: (Math.atan2(ty, tx) * 180) / Math.PI };
}

/** Trunk from dock edge out to a branch's first node. */
export function trunk(wf: WorkflowKey): string {
  const end = nodePos(wf, 0);
  const startY = ROW_Y[wf] === 0 ? 0 : Math.sign(ROW_Y[wf]) * 18;
  const sx = DOCK_R + 4;
  const ex = end.x - NODE_R - 4;
  return `M ${sx} ${startY} C ${sx + 130} ${startY}, ${ex - 170} ${end.y}, ${ex} ${end.y}`;
}

export function worldBounds() {
  const maxLen = Math.max(...WORKFLOWS.map((w) => w.stages.length));
  return {
    minX: -DOCK_R - 60,
    maxX: FIRST_X + (maxLen - 1) * GAP_X + 110,
    minY: ROW_Y.ac - 110,
    maxY: ROW_Y.site + 120,
  };
}
