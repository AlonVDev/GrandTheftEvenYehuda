// The colour of a clear sky, worked out from the air itself: sunlight that is scattered by air and haze on its way through a round
// shell of atmosphere over a round earth. Blue above, pale at the horizon, red where the light has come a long way. No three.js here.

/** Kilometres: radius of the earth, top of the air, height of the eye. */
const EARTH = 6371, TOP = 6451, EYE = 0.1;
/** Share of the light that a kilometre of air scatters (red, green, blue; matched to the sky of a noon in early summer, filmed here), how high it reaches, and the same for haze; ozone takes light away. */
const AIR = [0.0072, 0.0138, 0.0365], AIR_HIGH = 8, HAZE = 0.0085, HAZE_TAKES = 0.0094, HAZE_HIGH = 1.2, OZONE = [0.00065, 0.00188, 0.000085];
/** How strongly haze throws light forward. */
const FORWARD = 0.74;
/** Light that is scattered more than once comes from all sides, and by shorter ways than straight from the sun: it stays bluer at dusk. */
const AGAIN = 0.9;
/** Size of the picture: round the horizon from the sun to its far side, and from the horizon up. */
export const SKY_WIDE = 64, SKY_HIGH = 48;
/** Rows are closer near the horizon: row share of the sine of the height, and back. The shader does the same. */
export const ROW = 0.5;

type RGB = [number, number, number];
const ozone = (h: number) => Math.max(0, 1 - Math.abs(h - 25) / 15);
/** Distance to the top of the air from a height, looking up at a sine of `mu`. */
const out = (r: number, mu: number) => -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + TOP * TOP));

// How much air, haze and ozone lies between a height and the sun: worked out once for all heights and directions.
const HEIGHTS = 40, TURNS = 96;
let table: Float32Array | null = null;
function depths(): Float32Array {
  if (table) return table;
  table = new Float32Array(HEIGHTS * TURNS * 3);
  for (let i = 0; i < HEIGHTS; i++) for (let j = 0; j < TURNS; j++) {
    const h = (TOP - EARTH) * (i / (HEIGHTS - 1)) ** 2, r = EARTH + h, mu = turnAt(j / (TURNS - 1)), long = out(r, mu), n = 48;
    let a = 0, b = 0, c = 0, last = 0;
    for (let k = 1; k <= n; k++) {
      const t = long * (k / n) ** 2, m = (t + last) / 2, dt = t - last, at = Math.max(0, Math.sqrt(r * r + m * m + 2 * r * m * mu) - EARTH); last = t;
      a += Math.exp(-at / AIR_HIGH) * dt; b += Math.exp(-at / HAZE_HIGH) * dt; c += ozone(at) * dt;
    }
    table.set([a, b, c], (i * TURNS + j) * 3);
  }
  return table;
}
/** More directions near the horizon, where the light changes fastest. */
const turnAt = (u: number) => { const s = u * 2 - 1; return Math.sign(s) * s * s; };
const passed = [0, 0, 0];
/** The light of the sun that arrives at a height, as shares; none in the shadow of the earth. */
function sunlight(h: number, mu: number): number[] {
  const r = EARTH + h, dip = -Math.sqrt(Math.max(0, 1 - (EARTH / r) ** 2));
  // The sun is a disc half a degree wide: it sets slowly.
  const seen = Math.min(1, Math.max(0, (mu - dip + 0.006) / 0.012));
  if (seen <= 0) { passed.fill(0); return passed; }
  const T = depths(), x = Math.sqrt(Math.max(0, h) / (TOP - EARTH)) * (HEIGHTS - 1), y = (Math.sign(mu) * Math.sqrt(Math.abs(mu)) * 0.5 + 0.5) * (TURNS - 1);
  const i = Math.min(HEIGHTS - 2, Math.floor(x)), j = Math.min(TURNS - 2, Math.floor(y)), a = x - i, b = y - j, k = (i * TURNS + j) * 3, l = k + TURNS * 3;
  const at = (o: number) => (T[k + o] * (1 - b) + T[k + 3 + o] * b) * (1 - a) + (T[l + o] * (1 - b) + T[l + 3 + o] * b) * a, air = at(0), haze = at(1), oz = at(2);
  for (let c = 0; c < 3; c++) passed[c] = seen * Math.exp(-AIR[c] * air - HAZE_TAKES * haze - OZONE[c] * oz);
  return passed;
}

/** Light of the clear sky in one direction: `up` is the sine of its height, `round` the cosine of the angle to the sun along the horizon, `sunUp` the sine of the sun's height. */
export function skyLight(up: number, round: number, sunUp: number, into: RGB = [0, 0, 0]): RGB {
  const level = Math.sqrt(Math.max(0, 1 - up * up)), low = Math.sqrt(Math.max(0, 1 - sunUp * sunUp)), to = up * sunUp + level * low * round;
  const air = (3 / (16 * Math.PI)) * (1 + to * to), g = FORWARD, haze = ((1 - g * g) / (4 * Math.PI)) / (1 + g * g - 2 * g * to) ** 1.5, even = AGAIN / (4 * Math.PI);
  const r0 = EARTH + EYE, long = out(r0, up), n = 20, gone = [0, 0, 0];
  into[0] = into[1] = into[2] = 0;
  let last = 0;
  for (let k = 1; k <= n; k++) {
    const t = long * (k / n) ** 2, m = (t + last) / 2, dt = t - last; last = t;
    const r = Math.sqrt(r0 * r0 + m * m + 2 * r0 * m * up), h = r - EARTH, a = Math.exp(-h / AIR_HIGH), b = Math.exp(-h / HAZE_HIGH), o = ozone(h);
    const sun = sunlight(h, (r0 * sunUp + m * to) / r);
    for (let c = 0; c < 3; c++) {
      const take = AIR[c] * a + HAZE_TAKES * b + OZONE[c] * o, here = Math.exp(-gone[c] - take * dt * 0.5);
      into[c] += here * dt * (sun[c] * (AIR[c] * a * air + HAZE * b * haze) + Math.sqrt(sun[c]) * even * (AIR[c] * a + HAZE * b)); gone[c] += take * dt;
    }
  }
  return into;
}

export const luminance = (c: ArrayLike<number>) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

/** The whole sky for a height of the sun, as rows from the horizon up, each from the sun to its far side; and its colour above and all round the horizon. */
export class ClearSky {
  readonly light = new Float32Array(SKY_WIDE * SKY_HIGH * 3);
  readonly top: RGB = [0, 0, 0];
  readonly horizon: RGB = [0, 0, 0];

  private row = SKY_HIGH;
  private sunUp = 0;
  private readonly sum: RGB = [0, 0, 0];

  /** Begin again for this height of the sun; `step` does the work, in pieces a frame can bear. */
  begin(sunUp: number) { this.sunUp = sunUp; this.row = 0; this.sum.fill(0); }
  get busy() { return this.row < SKY_HIGH; }

  /** Work out some more rows. True when that made the sky complete. */
  step(rows: number): boolean {
    if (!this.busy) return false;
    const c: RGB = [0, 0, 0];
    for (const end = Math.min(SKY_HIGH, this.row + rows); this.row < end; this.row++) for (let i = 0, j = this.row; i < SKY_WIDE; i++) {
      skyLight((j / (SKY_HIGH - 1)) ** (1 / ROW), Math.cos((i / (SKY_WIDE - 1)) * Math.PI), this.sunUp, c);
      this.light.set(c, (j * SKY_WIDE + i) * 3);
      if (j === 5) for (let k = 0; k < 3; k++) this.sum[k] += c[k] / SKY_WIDE;
    }
    if (this.busy) return false;
    for (let k = 0; k < 3; k++) this.horizon[k] = this.sum[k];
    skyLight(1, 0, this.sunUp, this.top);
    return true;
  }
}
