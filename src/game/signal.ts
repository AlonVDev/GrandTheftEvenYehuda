// The indicators: whoever turns the wheel for a bend at a junction's speed shows it, and they go out a moment after the wheel is straight again.
const SIGNAL = { from: 0.4, to: 0.15, wait: 0.15, after: 0.7, fast: 12, slow: 0.6, beat: 0.36 };

export class Signal {
  private side = 0;
  private held = 0;
  private rest = 0;
  private clock = 0;
  /** `turn`: -1 left .. 1 right. Returns 1 while the left ones shine, -1 the right ones, 0 none. */
  step(dt: number, turn: number, speed: number): number {
    const v = Math.abs(speed), want = v < SIGNAL.fast && v > SIGNAL.slow && Math.abs(turn) > (this.side ? SIGNAL.to : SIGNAL.from) ? -Math.sign(turn) : 0;
    if (want && want === this.side) this.rest = SIGNAL.after;
    else if (want) { this.held += dt; if (this.held > SIGNAL.wait) { this.side = want; this.rest = SIGNAL.after; this.clock = 0; this.held = 0; } }
    else { this.held = 0; if ((this.rest -= dt) <= 0) this.side = 0; }
    this.clock += dt; return this.side && this.clock % (2 * SIGNAL.beat) < SIGNAL.beat ? this.side : 0;
  }
}
