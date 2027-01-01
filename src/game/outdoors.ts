// Season and weather as the town shows them: hands the numbers of weather.ts to light, sky, ground, trees, people and roads.
import * as THREE from 'three';
import type { Air } from '../render/air.ts';
import { dressFor } from '../render/clothes.ts';
import { LIGHT } from '../render/light.ts';
import { LIT } from '../render/lit.ts';
import { Rain } from '../render/rain.ts';
import type { Sky } from '../render/sky.ts';
import type { Town } from '../render/town.ts';
import type { World } from '../world/query.ts';
import { crownAt } from './climate.ts';
import { Sounds } from './sound.ts';
import type { SeasonChoice, Weather, WeatherChoice } from './weather.ts';

export interface Around { sky: Sky; air: Air; town: Town; world: World; rain: Rain }
const UP = { x: 0, y: 1, z: 0 };

export class Outdoors {
  readonly sounds = new Sounds();
  private looked = 0;
  /** Something is over the eye: a roof, or that of a car. */
  private covered = false;
  private dayWas: number;
  constructor(private readonly p: Around, readonly weather: Weather) {
    this.dayWas = weather.day; weather.onThunder = (m) => this.sounds.thunder(m); weather.settle(); this.land();
  }

  /** The player picked a season or a weather. */
  pick(weather: WeatherChoice, season: SeasonChoice, hour: number) {
    const w = this.weather; w.pick(weather, season, hour);
    if (w.day !== this.dayWas) {
      this.dayWas = w.day; this.land();
      // The trees have their pictures taken in the clear light of the morning.
      const { sky } = this.p, a = sky.air1, was = { ...a }; Object.assign(a, { gloom: 0, dust: 0, haze: 0, flash: 0 }); sky.set(LIGHT.start); this.p.town.onDay(w.day); Object.assign(a, was); sky.set(hour);
    }
  }

  private land() { const g = this.weather.growth; LIT.uYear.value.set(g.grass, g.flowers, g.dust, 0); this.p.air.falls = 0.35 + 1.6 * crownAt('autumn', this.weather.day).turned * crownAt('autumn', this.weather.day).leaves; }

  /** Once a frame, before the sky is set to its hour. `riding`: inside a car, looking out of it. */
  update(dt: number, hour: number, camera: THREE.PerspectiveCamera, riding: boolean, home: boolean, ray: (from: THREE.Vector3, dir: typeof UP, far: number) => number | null) {
    const w = this.weather, n = w.now, { sky, air, world, rain } = this.p; w.update(dt, hour);
    const a = sky.air1; a.gloom = n.gloom; a.dust = n.dust; a.haze = n.haze; a.flash = w.flash;
    sky.clouds.amount = n.clouds; air.blows = n.wind; world.road = w.road;
    const warm = w.warm(hour); dressFor(warm);
    LIT.uYear.value.w = THREE.MathUtils.smoothstep(warm, 27, 33) * (1 - w.wet) * (1 - n.gloom) * THREE.MathUtils.smoothstep(sky.height, 12, 40);
    LIT.uWet.value.set(w.wet, w.puddles, n.rain, LIT.uWet.value.w + dt);
    if ((this.looked -= dt) < 0) { this.looked = 0.4; this.covered = home || (n.rain > 0 && ray(camera.position, UP, 25) !== null); void w.look(); }
    rain.update(camera, sky.edge, home ? 99 : riding ? 1.7 : this.covered ? 4 : 0.35);
    this.sounds.update(n.rain, this.covered || riding);
  }
}
