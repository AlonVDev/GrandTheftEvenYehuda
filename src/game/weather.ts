// The weather of the game: what the sky does now, how wet the street is, and what time of the year it is. It follows the climate of the town
// (climate.ts), or the real weather there at this moment when the device is online (Open-Meteo, CC BY 4.0), or what the player picked.
import { ROAD } from './drive.ts';
import { DAY, type Season, type Sky, dayOf, growthAt, pickSky, seasonOf, skyOfCode, warmth } from './climate.ts';

/** The middle of the town, rounded: nothing about the player is sent. */
const SERVICE = 'https://api.open-meteo.com/v1/forecast?latitude=32.27&longitude=34.89&current=temperature_2m,precipitation,cloud_cover,weather_code,wind_speed_10m';
/** Milliseconds between two looks at the real weather. */
const AGAIN = 15 * 60e3;
export type WeatherChoice = 'real' | 'climate' | Sky;
export type SeasonChoice = 'date' | Season;

/** What each sky is made of: rain falling, clouds that close the sky, how many clouds stand in it, dust, haze, wind. */
const MAKES: Record<Sky, { rain: number; gloom: number; clouds: number; dust: number; haze: number; wind: number }> = {
  clear: { rain: 0, gloom: 0, clouds: 0.42, dust: 0, haze: 0, wind: 1 }, cloudy: { rain: 0, gloom: 0.3, clouds: 0.8, dust: 0, haze: 0, wind: 1.3 },
  rain: { rain: 0.55, gloom: 0.85, clouds: 1, dust: 0, haze: 0.3, wind: 1.7 }, storm: { rain: 1, gloom: 1, clouds: 1, dust: 0, haze: 0.5, wind: 2.9 },
  dust: { rain: 0, gloom: 0, clouds: 0.35, dust: 1, haze: 0.5, wind: 2 }, haze: { rain: 0, gloom: 0.08, clouds: 0.4, dust: 0, haze: 1, wind: 0.5 },
};
const KEYS = ['rain', 'gloom', 'clouds', 'dust', 'haze', 'wind'] as const;
/** Seconds: a change of the sky, a street getting wet in hard rain, drying in the sun, puddles filling and drying. */
const TAKES = { sky: 14, wets: 14, dries: 110, fills: 45, empties: 200 };

export class Weather {
  /** What falls and blows at this moment, gliding from one sky to the next. */
  readonly now = { ...MAKES.clear };
  sky: Sky = 'clear';
  wet = 0;
  puddles = 0;
  /** 0 to 1, only while lightning lights the sky. */
  flash = 0;
  /** Told about a thunderclap: how far away the lightning was, in metres. */
  onThunder: (metres: number) => void = () => {};
  choice: WeatherChoice = 'climate';
  season: SeasonChoice = 'date';
  private real: { sky: Sky; rain: number; warm: number; clouds: number } | null = null;
  private asked = -Infinity;
  /** Hours of the game until the climate brings something else. */
  private spell = 0;
  private bolt = 9;
  private burst = 0;
  private hour = -1;
  private readonly random: () => number;
  private readonly today: () => Date;
  constructor(random: () => number = Math.random, today: () => Date = () => new Date()) { this.random = random; this.today = today; }

  /** Day of the year in the game. */
  get day() { return this.season === 'date' ? dayOf(this.today()) : DAY[this.season]; }
  get seasonNow(): Season { return seasonOf(this.day); }
  get growth() { return growthAt(this.day); }
  /** The real weather is known and shown. */
  get live() { return this.choice === 'real' && !!this.real && this.season === 'date'; }
  warm(hour: number) { return this.live ? this.real!.warm : warmth(this.day, hour, this.sky); }
  /** How well the roads hold, as a share of dry asphalt. */
  get road() { return 1 - (1 - ROAD.wet) * Math.min(1, this.wet * 1.1); }

  /** The player picked something: the climate starts anew, too. `at once`: without the slow change of the sky. */
  pick(choice: WeatherChoice, season: SeasonChoice, hour: number) { this.choice = choice; this.season = season; this.spell = 0; this.turn(hour); }

  /** As it is after a while: for the start, and for pictures. */
  settle() { Object.assign(this.now, this.goal()); this.wet = this.now.rain > 0 ? 1 : 0; this.puddles = this.now.rain; }

  private turn(hour: number) {
    if (this.live) this.sky = this.real!.sky;
    else if (this.choice !== 'real' && this.choice !== 'climate') this.sky = this.choice;
    else if (this.spell <= 0) { this.sky = pickSky(this.day, hour, this.random()); this.spell = this.sky === 'haze' ? 1.5 + this.random() * 1.5 : 2 + this.random() * 5; }
  }

  private goal() {
    const g = MAKES[this.sky];
    return this.live ? { ...g, rain: this.real!.rain, clouds: Math.max(0.3, this.real!.clouds) } : g;
  }

  /** Ask for the real weather of the town, at most every quarter of an hour. Without an answer the climate goes on. */
  async look(get: (url: string) => Promise<unknown> = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json(); }, at = Date.now()) {
    if (this.choice !== 'real' || at - this.asked < AGAIN) return;
    this.asked = at;
    try {
      const c = ((await get(SERVICE)) as { current?: Record<string, number> }).current;
      if (!c || !Number.isFinite(c.weather_code) || !Number.isFinite(c.temperature_2m) || !Number.isFinite(c.cloud_cover)) return;
      this.real = { ...skyOfCode(c.weather_code, c.cloud_cover), warm: c.temperature_2m, clouds: c.cloud_cover / 100 };
    } catch { /* Offline, or the service is down: the climate of the town will do. */ }
  }

  update(dt: number, hour: number) {
    if (this.hour >= 0) this.spell -= (hour - this.hour + 24) % 24;
    this.hour = hour; this.turn(hour);
    const g = this.goal(), n = this.now, k = 1 - Math.exp(-dt / (TAKES.sky / 3)), sun = hour > 7 && hour < 17 ? 1 - n.gloom : 0.25;
    for (const i of KEYS) n[i] += (g[i] - n[i]) * k;
    if (n.rain < 0.01 && !g.rain) n.rain = 0;
    this.wet = n.rain > 0.03 ? Math.min(1, this.wet + (dt / TAKES.wets) * (0.35 + n.rain)) : Math.max(0, this.wet - (dt / TAKES.dries) * (0.3 + sun));
    this.puddles = n.rain > 0.03 ? Math.min(0.35 + 0.65 * n.rain, this.puddles + (dt / TAKES.fills) * n.rain) : Math.max(0, this.puddles - (dt / TAKES.empties) * (0.3 + sun));
    // Lightning: two or three quick flashes, and the thunder after the time sound needs.
    this.flash = 0;
    if (this.sky === 'storm' && n.gloom > 0.7) { if ((this.bolt -= dt) < 0) { this.bolt = 7 + this.random() * 16; this.burst = 0.42; this.onThunder(350 + this.random() * 2600); } }
    if (this.burst > 0) { this.burst -= dt; this.flash = Math.max(0, Math.sin(this.burst * 31)) * Math.min(1, this.burst * 4); }
  }
}
