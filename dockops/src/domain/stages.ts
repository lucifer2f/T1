import type { WorkflowKey } from '../types';

export type StageIcon =
  | 'flight'
  | 'download'
  | 'upload'
  | 'share'
  | 'hourglass'
  | 'inbox'
  | 'report'
  | 'cpu'
  | 'video'
  | 'layers';

export interface StageDef {
  key: string;
  name: string; // full name
  short: string; // label on canvas
  icon: StageIcon;
  owner: string; // default responsible
  external?: string; // external dependency, if the stage waits on someone
  defaultNext: string; // suggested next action when this stage is current
}

export interface WorkflowDef {
  key: WorkflowKey;
  name: string;
  code: string;
  color: string; // branch identity colour (subtle)
  stages: StageDef[];
}

// Order matters: AC top, DC middle, Site bottom.
export const WORKFLOWS: WorkflowDef[] = [
  {
    key: 'ac',
    name: 'AC Monitoring',
    code: 'AC',
    color: '#22d3ee',
    stages: [
      { key: 'flight', name: 'AC Flight', short: 'AC Flight', icon: 'flight', owner: 'Me', defaultNext: 'Fly the AC monitoring routes' },
      { key: 'download', name: 'Download Images', short: 'Download Images', icon: 'download', owner: 'Me', defaultNext: 'Download flight images' },
      { key: 'upload', name: 'Upload Images to Spectra', short: 'Upload to Spectra', icon: 'upload', owner: 'Me', defaultNext: 'Upload images to Spectra' },
      { key: 'share_cad', name: 'Share with CAD Team', short: 'Share with CAD', icon: 'share', owner: 'Me', defaultNext: 'Share Spectra link with CAD team' },
      { key: 'cad_report', name: 'CAD Report Processing', short: 'CAD Report', icon: 'hourglass', owner: 'CAD team', external: 'CAD team', defaultNext: 'Check report status with CAD team' },
      { key: 'receive', name: 'Receive AC Report', short: 'Receive AC Report', icon: 'inbox', owner: 'CAD team', external: 'CAD team', defaultNext: 'Collect AC report from CAD team' },
      { key: 'final', name: 'Final Report Upload', short: 'Final Upload', icon: 'report', owner: 'Me', defaultNext: 'Upload AC report to Spectra' },
    ],
  },
  {
    key: 'dc',
    name: 'DC Mapping',
    code: 'DC',
    color: '#a78bfa',
    stages: [
      { key: 'flight', name: 'Drone Flight', short: 'Drone Flight', icon: 'flight', owner: 'Me', defaultNext: 'Run DC mapping mission in FlightHub 2' },
      { key: 'download', name: 'Download Mapping Data', short: 'Download Data', icon: 'download', owner: 'Me', defaultNext: 'Download mapping data' },
      { key: 'upload', name: 'Upload Mapping Data to Spectra', short: 'Upload to Spectra', icon: 'upload', owner: 'Me', defaultNext: 'Upload mapping data to Spectra' },
      { key: 'ortho', name: 'Ortho Processing', short: 'Ortho Processing', icon: 'layers', owner: 'Spectra', external: 'Spectra processing', defaultNext: 'Check ortho processing on Spectra' },
      { key: 'share_cad', name: 'Share Ortho with CAD Team', short: 'Share with CAD', icon: 'share', owner: 'Me', defaultNext: 'Share ortho link with CAD team' },
      { key: 'table', name: 'Receive Table Progress', short: 'Table Progress', icon: 'inbox', owner: 'CAD team', external: 'CAD team', defaultNext: 'Follow up with CAD team for table progress' },
      { key: 'generate', name: 'Generate DC Report', short: 'Generate DC Report', icon: 'cpu', owner: 'Me', defaultNext: 'Run DC report script (prev Excel, current Excel, table progress, ortho)' },
      { key: 'final', name: 'Upload Final Report', short: 'Final Upload', icon: 'report', owner: 'Me', defaultNext: 'Upload DC report to Spectra' },
    ],
  },
  {
    key: 'site',
    name: 'Site Monitoring',
    code: 'SM',
    color: '#f0abfc',
    stages: [
      { key: 'flight', name: 'Site Flight', short: 'Site Flight', icon: 'flight', owner: 'Me', defaultNext: 'Fly designated site areas' },
      { key: 'capture', name: 'Capture Videos', short: 'Capture Videos', icon: 'video', owner: 'Me', defaultNext: 'Capture site activity videos' },
      { key: 'download', name: 'Download Videos', short: 'Download Videos', icon: 'download', owner: 'Me', defaultNext: 'Download recorded videos' },
      { key: 'analysis', name: 'Run Python Analysis', short: 'Run Analysis', icon: 'cpu', owner: 'Me', defaultNext: 'Run PPE video-analysis script' },
      { key: 'ppe', name: 'Generate PPE Report', short: 'PPE Report', icon: 'report', owner: 'Me', defaultNext: 'Generate PPE monitoring report' },
      { key: 'final', name: 'Upload Final Report', short: 'Final Upload', icon: 'upload', owner: 'Me', defaultNext: 'Upload PPE report to Spectra' },
    ],
  },
];

export const WF = Object.fromEntries(WORKFLOWS.map((w) => [w.key, w])) as Record<WorkflowKey, WorkflowDef>;

export function stageDef(wf: WorkflowKey, stageKey: string): StageDef {
  const s = WF[wf].stages.find((x) => x.key === stageKey);
  if (!s) throw new Error(`Unknown stage ${wf}:${stageKey}`);
  return s;
}
