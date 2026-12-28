// Touch: a stick that appears under the thumb on the start side (right in Hebrew), looking around on the other side,
// and buttons. The buttons and the stick are drawn by src/ui/hud.ts.
const RADIUS = 58;

export interface TouchParts { root: HTMLElement; stick: HTMLElement; knob: HTMLElement; jump: HTMLElement; use: HTMLElement; fly: HTMLElement; sink: HTMLElement; view: HTMLElement; open: HTMLElement }

export class Touch {
  readonly move: [number, number] = [0, 0];
  private look = [0, 0];
  private jump = false;
  private held = false;
  private use = false;
  private fly = false;
  private view = false;
  private open = false;
  private sink = false;
  private stickId = -1;
  private lookId = -1;
  private origin = [0, 0];
  private last = [0, 0];

  constructor(private readonly parts: TouchParts, onUse: () => void) {
    const { root, jump, use, fly, sink, view, open } = parts;
    jump.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.jump = this.held = true; });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) jump.addEventListener(t, () => (this.held = false));
    use.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.use = true; });
    fly.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.fly = true; });
    view.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.view = true; });
    open.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.open = true; });
    sink.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.sink = true; });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) sink.addEventListener(t, () => (this.sink = false));
    root.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      onUse();
      const right = e.clientX > innerWidth / 2, onStick = document.documentElement.dir === 'rtl' ? right : !right;
      if (onStick && this.stickId < 0) {
        this.stickId = e.pointerId; this.origin = [e.clientX, e.clientY];
        parts.stick.style.translate = `${e.clientX - RADIUS}px ${e.clientY - RADIUS}px`;
        parts.stick.hidden = false; this.knob(0, 0);
      } else if (!onStick && this.lookId < 0) { this.lookId = e.pointerId; this.last = [e.clientX, e.clientY]; }
    });
    root.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) {
        const dx = (e.clientX - this.origin[0]) / RADIUS, dy = (e.clientY - this.origin[1]) / RADIUS, l = Math.max(1, Math.hypot(dx, dy));
        this.knob(dx / l, dy / l);
      } else if (e.pointerId === this.lookId) {
        this.look[0] += e.clientX - this.last[0]; this.look[1] += e.clientY - this.last[1];
        this.last = [e.clientX, e.clientY];
      }
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId === this.stickId) { this.stickId = -1; this.knob(0, 0); parts.stick.hidden = true; }
      if (e.pointerId === this.lookId) this.lookId = -1;
    };
    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', end);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private knob(x: number, y: number) { this.move[0] = x; this.move[1] = -y; this.parts.knob.style.translate = `${x * RADIUS}px ${y * RADIUS}px`; }

  /** Look in pixels and presses since the last read. */
  read() {
    const r = { lookX: this.look[0], lookY: this.look[1], jump: this.jump, held: this.held, use: this.use, fly: this.fly, view: this.view, open: this.open, sink: this.sink, run: Math.hypot(...this.move) > 0.92 };
    this.look[0] = this.look[1] = 0; this.jump = this.use = this.fly = this.view = this.open = false;
    return r;
  }
}
