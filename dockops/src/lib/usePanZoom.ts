import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface View {
  x: number; // screen translate
  y: number;
  k: number; // scale
}

interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const MIN_K = 0.25;
const MAX_K = 3;
const clampK = (k: number) => Math.min(MAX_K, Math.max(MIN_K, k));

/**
 * Wheel / trackpad zoom at cursor, drag to pan, two-finger pinch on touch,
 * horizontal trackpad swipe or shift+wheel to pan sideways.
 */
export function usePanZoom(bounds: Bounds, insets = { left: 0, right: 0, top: 0, bottom: 0 }) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [animating, setAnimating] = useState(false);
  const moved = useRef(false); // true if last pointer gesture was a drag (suppress click)
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const last = useRef<{ x: number; y: number; dist?: number } | null>(null);
  const animTimer = useRef<number>();

  const fitView = useCallback((): View => {
    const el = ref.current;
    if (!el) return { x: 0, y: 0, k: 1 };
    const w = el.clientWidth - insets.left - insets.right;
    const h = el.clientHeight - insets.top - insets.bottom;
    const bw = bounds.maxX - bounds.minX;
    const bh = bounds.maxY - bounds.minY;
    const k = clampK(Math.min(w / bw, h / bh) * 0.94);
    return {
      k,
      x: insets.left + (w - bw * k) / 2 - bounds.minX * k,
      y: insets.top + (h - bh * k) / 2 - bounds.minY * k,
    };
  }, [bounds, insets.left, insets.right, insets.top, insets.bottom]);

  const animateTo = useCallback((v: View) => {
    setAnimating(true);
    setView(v);
    window.clearTimeout(animTimer.current);
    animTimer.current = window.setTimeout(() => setAnimating(false), 520);
  }, []);

  const fit = useCallback(() => animateTo(fitView()), [animateTo, fitView]);

  // initial fit before first paint, so the dock landing spot is known
  useLayoutEffect(() => {
    setView(fitView());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const zoomAt = useCallback((sx: number, sy: number, factor: number, animate = false) => {
    const apply = (v: View): View => {
      const k = clampK(v.k * factor);
      const f = k / v.k;
      return { k, x: sx - (sx - v.x) * f, y: sy - (sy - v.y) * f };
    };
    if (animate) {
      setAnimating(true);
      window.clearTimeout(animTimer.current);
      animTimer.current = window.setTimeout(() => setAnimating(false), 520);
    }
    setView(apply);
  }, []);

  const zoomCenter = useCallback(
    (factor: number) => {
      const el = ref.current;
      if (!el) return;
      zoomAt(el.clientWidth / 2, el.clientHeight / 2, factor, true);
    },
    [zoomAt],
  );

  /** Center a world point on screen (optionally zoom). */
  const focus = useCallback(
    (wx: number, wy: number, k?: number) => {
      const el = ref.current;
      if (!el) return;
      setView((v) => {
        const nk = clampK(k ?? Math.max(v.k, 1));
        const cx = insets.left + (el.clientWidth - insets.left - insets.right) / 2;
        const cy = insets.top + (el.clientHeight - insets.top - insets.bottom) / 2;
        return { k: nk, x: cx - wx * nk, y: cy - wy * nk };
      });
      setAnimating(true);
      window.clearTimeout(animTimer.current);
      animTimer.current = window.setTimeout(() => setAnimating(false), 520);
    },
    [insets.left, insets.right, insets.top, insets.bottom],
  );

  // wheel needs a non-passive native listener to preventDefault
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setAnimating(false);
      const r = el.getBoundingClientRect();
      const sx = e.clientX - r.left;
      const sy = e.clientY - r.top;
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2;
      if (e.shiftKey || horizontal) {
        const dx = e.shiftKey && !horizontal ? e.deltaY : e.deltaX;
        setView((v) => ({ ...v, x: v.x - dx }));
        return;
      }
      // ctrlKey = trackpad pinch (finer deltas)
      const unit = e.deltaMode === 1 ? 16 : 1;
      const intensity = e.ctrlKey ? 0.01 : 0.0018;
      zoomAt(sx, sy, Math.exp(-e.deltaY * unit * intensity));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('[data-no-pan]')) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = false;
    setAnimating(false);
    const pts = [...pointers.current.values()];
    if (pts.length === 1) last.current = { x: e.clientX, y: e.clientY };
    if (pts.length === 2) {
      last.current = {
        x: (pts[0].x + pts[1].x) / 2,
        y: (pts[0].y + pts[1].y) / 2,
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
      };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId) || !last.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    if (pts.length === 1) {
      const dx = e.clientX - last.current.x;
      const dy = e.clientY - last.current.y;
      if (!moved.current && Math.hypot(dx, dy) < 4) return;
      if (!moved.current) el.setPointerCapture(e.pointerId);
      moved.current = true;
      last.current = { x: e.clientX, y: e.clientY };
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (pts.length === 2) {
      moved.current = true;
      const cx = (pts[0].x + pts[1].x) / 2;
      const cy = (pts[0].y + pts[1].y) / 2;
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const prev = last.current;
      setView((v) => {
        const k = clampK(v.k * (dist / (prev.dist || dist)));
        const f = k / v.k;
        const sx = cx - r.left;
        const sy = cy - r.top;
        return {
          k,
          x: sx - (sx - v.x) * f + (cx - prev.x),
          y: sy - (sy - v.y) * f + (cy - prev.y),
        };
      });
      last.current = { x: cx, y: cy, dist };
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const pts = [...pointers.current.values()];
    last.current = pts.length === 1 ? { x: pts[0].x, y: pts[0].y } : pts.length ? last.current : null;
  };

  return {
    ref,
    view,
    animating,
    moved,
    fit,
    fitView,
    focus,
    zoomCenter,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
  };
}
