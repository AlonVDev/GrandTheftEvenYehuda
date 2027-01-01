// The sound of rain and thunder, made by the browser itself: nothing is downloaded. Starts with the first press of Play, as browsers ask for.

/** Metres per second. */
const SOUND = 340;

export class Sounds {
  private ctx: AudioContext | null = null;
  private rain: GainNode | null = null;
  private dull: BiquadFilterNode | null = null;
  private noise: AudioBuffer | null = null;

  /** Only from a click or a key. */
  start() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const c = (this.ctx = new AudioContext()), n = (this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = n; s.loop = true;
    const low = (this.dull = c.createBiquadFilter()); low.type = 'lowpass'; low.frequency.value = 5200; const high = c.createBiquadFilter(); high.type = 'highpass'; high.frequency.value = 500;
    this.rain = c.createGain(); this.rain.gain.value = 0; s.connect(high).connect(low).connect(this.rain).connect(c.destination); s.start();
  }

  /** Silence, as chosen or while the game stands still. */
  quiet(on: boolean) { void (on ? this.ctx?.suspend() : this.ctx?.resume()); }

  /** Every frame: how hard it rains, and whether there is a roof overhead. */
  update(rain: number, covered: boolean) {
    if (!this.ctx || !this.rain || !this.dull) return;
    const t = this.ctx.currentTime; this.rain.gain.setTargetAtTime(rain * (covered ? 0.05 : 0.1), t, 0.4); this.dull.frequency.setTargetAtTime(covered ? 1100 : 5200, t, 0.3);
  }

  /** A thunderclap, as late, as dull and as long as its distance makes it. */
  thunder(metres: number) {
    const c = this.ctx; if (!c || !this.noise) return;
    const at = c.currentTime + metres / SOUND, near = 1 - Math.min(1, metres / 3200), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), long = 3 + (1 - near) * 3;
    s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.35; f.type = 'lowpass'; f.frequency.setValueAtTime(160 + near * 900, at); f.frequency.exponentialRampToValueAtTime(60, at + long);
    g.gain.setValueAtTime(0, at); let t = at; for (let i = 0; i < 6; i++) { const top = (0.16 + near * 0.3) * (i === 0 ? 1 : Math.random() * 0.8) * (1 - i / 7); g.gain.linearRampToValueAtTime(top, t + 0.05 + Math.random() * 0.08); t += 0.25 + Math.random() * (long / 8); g.gain.linearRampToValueAtTime(top * 0.35, t); }
    g.gain.linearRampToValueAtTime(0, at + long); s.connect(f).connect(g).connect(c.destination); s.start(at); s.stop(at + long + 0.1);
  }
}
