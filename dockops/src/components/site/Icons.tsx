import type { StageIcon } from '../../domain/stages';
import type { Status } from '../../types';

// 24x24 line icons, drawn centered at 0,0 (translate -12,-12).
const PATHS: Record<StageIcon, string> = {
  flight:
    'M5 7h4M15 7h4M7 7v2M17 7v2M9 11h6l1 3H8l1-3zM12 14v3M4 5.5a1.5 1.5 0 103 0 1.5 1.5 0 00-3 0M17 5.5a1.5 1.5 0 103 0 1.5 1.5 0 00-3 0',
  download: 'M12 4v11M7 10l5 5 5-5M5 19h14',
  upload: 'M12 16V5M7 10l5-5 5 5M5 19h14',
  share: 'M6 12a2 2 0 104 0 2 2 0 00-4 0M15 6a2 2 0 104 0 2 2 0 00-4 0M15 18a2 2 0 104 0 2 2 0 00-4 0M9.8 11l5.4-3M9.8 13l5.4 3',
  hourglass: 'M7 4h10M7 20h10M8 4c0 4 8 5 8 8s-8 4-8 8M16 4c0 4-8 5-8 8s8 4 8 8',
  inbox: 'M4 13l2.5-7h11L20 13v5H4v-5zM4 13h4.5l1 2h5l1-2H20',
  report: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 15h5M10 18h3',
  cpu: 'M8 8h8v8H8zM10 4v4M14 4v4M10 16v4M14 16v4M4 10h4M4 14h4M16 10h4M16 14h4',
  video: 'M4 7h11v10H4zM15 10l5-3v10l-5-3',
  layers: 'M12 4l8 4-8 4-8-4 8-4zM4 12l8 4 8-4M4 16l8 4 8-4',
};

export function StageGlyph({ icon, color, size = 20 }: { icon: StageIcon; color: string; size?: number }) {
  const s = size / 24;
  return (
    <g transform={`scale(${s}) translate(-12 -12)`} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[icon]} />
    </g>
  );
}

/** Small status badge glyph drawn inside an r=8 circle at 0,0. */
export function StatusGlyph({ status }: { status: Status }) {
  const p = { fill: 'none', stroke: '#04060d', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (status) {
    case 'completed':
      return <path d="M-3.5 0.2l2.2 2.3 4.5-4.6" {...p} />;
    case 'blocked':
      return <path d="M-3 -3l6 6M3 -3l-6 6" {...p} />;
    case 'delayed':
      return <path d="M0 -3.8v4.2M0 3.2v.3" {...p} />;
    case 'pending':
      return <path d="M0 -3.5V0l2.5 1.8" {...p} />;
    case 'in_progress':
      return <path d="M-1.5 -3.2l4 3.2-4 3.2z" fill="#04060d" />;
    default:
      return null;
  }
}
