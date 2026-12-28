// What time it is in the game. The day goes round by itself, and the player can go on to the next part of it.
import { secondsPerHour } from '../render/daylight.ts';

/** Morning, noon, low sun, evening, first light. */
const PARTS = [9.5, 13, 17.35, 20.5, 6.25];
/** Hours that pass in a second on the way to the next part. */
const FAST = 2.2;

export class Clock {
  private left = 0;
  hour: number;
  private readonly runs: boolean;
  constructor(hour: number, runs = true) { this.hour = hour; this.runs = runs; }

  /** On to the next part of the day. */
  later() {
    const at = (this.hour + this.left) % 24, ways = PARTS.map((p) => (p - at + 24) % 24).filter((d) => d > 0.4);
    this.left += Math.min(...ways);
  }

  tick(dt: number) {
    let on = this.runs ? dt / secondsPerHour(this.hour) : 0;
    if (this.left > 0) { const step = Math.min(this.left, dt * FAST); this.left -= step; on = step; }
    this.hour = (this.hour + on) % 24;
  }
}
