// Fingers and mouse on the big map: drag, turn, pinch, twist, wheel and tap.
export interface GestureActions {
  /** Pixels moved; `turning` with the right button or Shift. */
  drag(dx: number, dy: number, turning: boolean): void;
  /** Two fingers: how much wider they are, how far they turned (radians) and moved, and their middle. */
  pinch(by: number, twist: number, dx: number, dy: number, px: number, py: number): void;
  wheel(by: number, px: number, py: number): void;
  tap(px: number, py: number): void;
}
/** A tap moves less than this many pixels and lasts less than this many milliseconds. */
const TAP = { px: 9, ms: 600 };

export function gestures(on: HTMLElement, does: GestureActions) {
  const fingers = new Map<number, [number, number]>();
  let tap: { x: number; y: number; at: number } | null = null, turning = false;
  on.addEventListener('contextmenu', (e) => e.preventDefault());
  on.addEventListener('wheel', (e) => { e.preventDefault(); does.wheel(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX, e.clientY); }, { passive: false });
  on.addEventListener('pointerdown', (e) => {
    on.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    turning = e.button === 2 || e.shiftKey;
    tap = fingers.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, at: performance.now() } : null;
  });
  on.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1], x = e.clientX, y = e.clientY;
    fingers.set(e.pointerId, [x, y]);
    if (tap && Math.hypot(x - tap.x, y - tap.y) > TAP.px) tap = null;
    if (!other) { if (!tap) does.drag(x - was[0], y - was[1], turning); return; }
    const a = Math.atan2(y - other[1], x - other[0]) - Math.atan2(was[1] - other[1], was[0] - other[0]);
    does.pinch(Math.hypot(x - other[0], y - other[1]) / Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])), Math.atan2(Math.sin(a), Math.cos(a)), (x - was[0]) / 2, (y - was[1]) / 2, (x + other[0]) / 2, (y + other[1]) / 2);
  });
  const end = (e: PointerEvent) => {
    const t = tap; tap = null; fingers.delete(e.pointerId);
    if (t && e.type === 'pointerup' && performance.now() - t.at < TAP.ms) does.tap(e.clientX, e.clientY);
  };
  on.addEventListener('pointerup', end); on.addEventListener('pointercancel', end);
  return { clear: () => { fingers.clear(); tap = null; } };
}
