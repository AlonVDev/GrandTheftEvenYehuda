// Drag, pinch, wheel and keys on the map. A press that hardly moves is a tap.
import type { View } from './view.ts';

const TAP = 7, KEY_STEP = 80, KEY_ZOOM = 1.4;
/** Zoom per pixel of a wheel or a two-finger swipe, and of a pinch on a trackpad, whose steps are about ten times smaller. MOST: one event never does more than this. */
const WHEEL = 0.004, PINCH = 0.02, LINE = 30, MOST = 0.5;

/** How much one wheel event zooms. Browsers report a trackpad pinch as a wheel with Ctrl. */
export function wheelZoom({ deltaY, deltaMode, ctrlKey }: Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>): number {
  const by = -deltaY * (deltaMode ? LINE : 1) * (ctrlKey ? PINCH : WHEEL);
  return Math.exp(Math.max(-MOST, Math.min(MOST, by)));
}

export function listen(view: View, tap: (x: number, y: number) => void) {
  const at = new Map<number, [number, number]>(), el = view.canvas;
  let moved = 0;
  const middle = () => { const p = [...at.values()]; return [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]; };
  const spread = () => { const [a, b] = [...at.values()]; return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; };
  el.addEventListener('pointerdown', (e) => { if (!at.size) moved = 0; else moved = TAP; el.setPointerCapture(e.pointerId); at.set(e.pointerId, [e.clientX, e.clientY]); });
  el.addEventListener('pointermove', (e) => {
    if (!at.has(e.pointerId)) return;
    const [x0, y0] = middle(), d0 = spread();
    at.set(e.pointerId, [e.clientX, e.clientY]);
    const [x1, y1] = middle(), d1 = spread();
    moved += Math.hypot(x1 - x0, y1 - y0);
    if (moved < TAP) return;
    view.move(x1 - x0, y1 - y0);
    if (d0 && d1) view.zoom(d1 / d0, x1, y1);
  });
  const up = (e: PointerEvent) => {
    if (!at.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && !at.size && moved < TAP) tap(e.clientX, e.clientY);
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => { e.preventDefault(); view.zoom(wheelZoom(e), e.clientX, e.clientY); }, { passive: false });
  // Safari on a Mac has its own events for a pinch. On an iPhone or iPad the fingers above already do it.
  let pinched = 1;
  type Pinch = Event & { scale: number; clientX: number; clientY: number };
  el.addEventListener('gesturestart', (e) => { e.preventDefault(); pinched = 1; });
  el.addEventListener('gesturechange', (e) => { e.preventDefault(); if (at.size) return; const { scale, clientX, clientY } = e as Pinch; view.zoom(scale / pinched, clientX, clientY); pinched = scale; });
  el.addEventListener('keydown', (e) => {
    const go: Record<string, () => void> = {
      ArrowLeft: () => view.move(KEY_STEP, 0), ArrowRight: () => view.move(-KEY_STEP, 0), ArrowUp: () => view.move(0, KEY_STEP), ArrowDown: () => view.move(0, -KEY_STEP),
      '+': () => view.zoom(KEY_ZOOM), '=': () => view.zoom(KEY_ZOOM), '-': () => view.zoom(1 / KEY_ZOOM),
    };
    if (go[e.key]) { e.preventDefault(); go[e.key](); }
  });
}
