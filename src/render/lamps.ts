// The lights of the night: street lamps where they really stand, and the headlamps of cars. All of them are drawn from above into
// one small picture round the player, from which every surface reads what shines on it (lit.ts); so any number of lamps costs the same.
import * as THREE from 'three';
import { Flares, PANE, TONE, lampOn, paneOn, paneTone } from './glow.ts';
import { LIT } from './lit.ts';
import type { PropField } from './propfield.ts';
import type { Quality } from './quality.ts';

/** Where the bulbs are in a lamp's own frame: across, up, forward; metres. */
const BULBS: Record<string, readonly (readonly [number, number, number])[]> = { lamp_green: [[0, 5.75, 1.2]], lamp_modern: [[0, 5.85, 1.35]], lamp_slim: [[0, 7.36, 1.53]], lamp_teal: [[0, 4.42, 0.62]], lamp_median: [[-1.8, 8.9, 0], [1.8, 8.9, 0]] };
/** Metres to which a street lamp and a headlamp shine; the headlamps stand this much too high in the sums, or the road would only be grazed. */
const REACH = 24, BEAM = 34, LIFT = 1.9;
/** Metres to which a window and the back of a car shine. */
const PANES = 11, BACK = 10;
/** Low lights count as this much higher: a place has one light from the middle of all its lamps, and a low one would pull it down and leave the wall above in the dark. */
const RAISE = 2.6;
/** Metres the player walks before the lamps are looked for again; most pools of light, of them street lamps, boards and windows; most bulbs. */
const STEP = 10, MOST = 520, LAMPS = 260, BOARDS = 40, WINDOWS = 130, DOTS = 900;
const BULB = new THREE.Color('#ffc277');

/** A car; its headlamps are on while somebody drives it. */
export interface Beam { readonly position: THREE.Vector3; readonly heading: number; readonly shape: { readonly bb: readonly number[] }; readonly braking: boolean; readonly backing: boolean; /** 1 while its left indicators shine, -1 the right ones. */ readonly turning: number; readonly driven: boolean; readonly pilot: unknown }

export class Lamps {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly wide: number;
  private readonly scene = new THREE.Scene();
  private readonly eye = new THREE.Camera();
  private readonly pools: THREE.InstancedBufferGeometry;
  private readonly lamp: THREE.InstancedBufferAttribute;
  private readonly cone: THREE.InstancedBufferAttribute;
  private readonly hue: THREE.InstancedBufferAttribute;
  private readonly dots: THREE.Points;
  private readonly spot: THREE.BufferAttribute;
  private readonly tone: THREE.BufferAttribute;
  /** Street lamps near the player: x, y, z of each bulb. */
  readonly bulbs: number[] = [];
  /** Lit boards of shops near the player: x, y, z, the share of a street lamp each one shines with, its colour. */
  private readonly shops: number[] = [];
  /** Lit windows near the player, PANE numbers each. */
  private readonly panes: number[] = [];
  private readonly mix = new THREE.Color();
  private time = 0;
  private dark = 0;
  private near = 0;
  private readonly from = new THREE.Vector3(Infinity, 0, 0);
  private wait = 0;
  private readonly size = new THREE.Vector2();

  constructor(private readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene, private readonly q: Quality, private readonly field: PropField, private readonly boards: () => Iterable<readonly number[]> = () => [], private readonly windows: () => Iterable<Float32Array> = () => [], /** Sparks and fire. */ private readonly flares = new Flares()) {
    this.wide = q.night.wide;
    this.target = new THREE.WebGLRenderTarget(q.night.points, q.night.points * 2, { type: THREE.HalfFloatType, depthBuffer: false });
    const g = (this.pools = new THREE.InstancedBufferGeometry()), one = (n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('lamp', (this.lamp = one(4))); g.setAttribute('cone', (this.cone = one(4))); g.setAttribute('hue', (this.hue = one(4)));
    // The lower half of the picture takes the light and the way to it, the upper half its colour.
    for (const part of [0, 1]) {
      const pool = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { uLampAt: LIT.uLampAt, uLampY: LIT.uLampY, part: { value: part } }, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
        vertexShader: `attribute vec4 lamp, cone, hue; uniform vec4 uLampAt; uniform float part; varying vec2 vTo; varying float vAt; varying vec4 vLamp, vCone, vHue;
          void main(){ vec2 off = position.xy*lamp.w, p = (lamp.xz+off-uLampAt.xy)*uLampAt.z*2.; vTo = -off; vLamp = lamp; vCone = cone; vHue = hue; vAt = p.y; gl_Position = vec4(p.x,p.y*.5-.5+part,0.,1.); }`,
        // The share of a lamp falls with the square of the way to it, and to nothing at its reach. hue.w: 0 a narrow beam, 1 to all of one side.
        fragmentShader: `varying vec2 vTo; varying float vAt; varying vec4 vLamp, vCone, vHue; uniform float uLampY, part;
          void main(){ if(abs(vAt) > 1.) discard; float r = length(vTo), h = vCone.w, k = max(0.,1.-r*r/(vLamp.w*vLamp.w)), i = vCone.z*k*k/(h*h+r*r);
            if(vCone.x != 0. || vCone.y != 0.){ float c = dot(-vTo/max(r,.01),vCone.xy); i *= smoothstep(mix(.80,.05,vHue.w),mix(.97,.75,vHue.w),c)*smoothstep(.2*(1.-vHue.w),mix(2.5,.6,vHue.w),r); }
            gl_FragColor = part > .5 ? vec4(vHue.rgb*i,1.) : vec4(i, vTo.x*i, vTo.y*i, (vLamp.y-uLampY)*i); }`,
      }));
      pool.frustumCulled = false; this.scene.add(pool);
    }
    const d = new THREE.BufferGeometry(); this.spot = new THREE.BufferAttribute(new Float32Array(DOTS * 4), 4); this.tone = new THREE.BufferAttribute(new Float32Array(DOTS * 3), 3);
    this.spot.setUsage(THREE.DynamicDrawUsage); this.tone.setUsage(THREE.DynamicDrawUsage);
    d.setAttribute('spot', this.spot); d.setAttribute('color', this.tone); d.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DOTS * 3), 3));
    this.dots = new THREE.Points(d, new THREE.ShaderMaterial({
      uniforms: { high: { value: 1 }, on: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      // A bulb with its glow in the air. It comes a little toward the eye, out of its lamp.
      vertexShader: `uniform float high; attribute vec4 spot; attribute vec3 color; varying vec3 vTone;
        void main(){ vec4 p = viewMatrix*vec4(spot.xyz,1.); float far = max(-p.z,.5); p.xyz *= 1.-min(.35/far,.4); vTone = color*exp(-far*.0035);
          gl_Position = projectionMatrix*p; gl_PointSize = clamp(spot.w*high*projectionMatrix[1][1]/far,2.,high*.35); }`,
      fragmentShader: `uniform float on; varying vec3 vTone;
        void main(){ float r = length(gl_PointCoord-.5)*2.; if(r > 1.) discard; float core = smoothstep(.17,.06,r), glow = pow(1.-r,3.)*.16;
          gl_FragColor = vec4(vTone*on*(core*3.+glow),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dots.frustumCulled = false; this.dots.visible = false; this.dots.renderOrder = 4; this.dots.name = 'lamps'; scene.add(this.dots);
    LIT.tLamp.value = this.target.texture;
  }

  /** The nearest bulbs come first, because only so many fit. */
  private look(at: THREE.Vector3) {
    const found: [number, number, number, number][] = [], lit: [Float32Array, number, number][] = [], share = LIT.uHomes.value.x;
    this.shops.length = this.panes.length = 0;
    for (const l of this.boards()) for (let i = 0; i < l.length && this.shops.length < BOARDS * 7; i += 7) if (Math.hypot(l[i] - at.x, l[i + 2] - at.z) < this.wide * 0.72 + REACH) this.shops.push(...l.slice(i, i + 7));
    for (const l of this.windows()) for (let i = 0; i < l.length; i += PANE) { if (!paneOn(l[i + 5], share)) continue; const d = Math.hypot(l[i] - at.x, l[i + 2] - at.z); if (d < this.wide * 0.72 + PANES) lit.push([l, i, d]); }
    lit.sort((a, b) => a[2] - b[2]); for (const [l, i] of lit.slice(0, WINDOWS)) for (let k = 0; k < PANE; k++) this.panes.push(l[i + k]);
    this.field.near(BULBS, at.x, at.z, this.q.night.seen, (name, l, i) => {
      if (l[i + 1] < -1000) return; // knocked over
      const c = Math.cos(l[i + 3]), s = Math.sin(l[i + 3]);
      for (const [x, y, z] of BULBS[name]) { const px = l[i] + c * x * l[i + 4] + s * z * l[i + 6], pz = l[i + 2] - s * x * l[i + 4] + c * z * l[i + 6]; found.push([px, l[i + 1] + y * l[i + 5], pz, Math.hypot(px - at.x, pz - at.z)]); }
    });
    found.sort((a, b) => a[3] - b[3]); this.bulbs.length = 0; this.near = 0;
    for (const [x, y, z, d] of found) { if (this.bulbs.length / 3 >= DOTS - 200) break; this.bulbs.push(x, y, z); if (d < this.wide * 0.72 + REACH && this.near < LAMPS) this.near++; }
  }

  /** How much the street lamp at x, z shines now. */
  readonly shine = (x: number, z: number) => lampOn(x, z, this.dark, this.time);

  /** `cars`: the cars round the player. */
  update(dt: number, at: THREE.Vector3, look: THREE.Vector3, cars: readonly Beam[], dark: number) {
    this.dots.visible = dark > 0; this.dark = dark; this.time += dt; this.flares.update(dt);
    if (dark <= 0) { this.from.x = Infinity; return; }
    if (at.distanceTo(this.from) > STEP || (this.wait -= dt) < 0) { this.from.copy(at); this.wait = 2; this.look(at); }
    const L = this.lamp.array as Float32Array, C = this.cone.array as Float32Array, H = this.hue.array as Float32Array, S = this.spot.array as Float32Array, T = this.tone.array as Float32Array, B = this.bulbs;
    let n = 0, k = 0;
    const dot = (x: number, y: number, z: number, wide: number, c: THREE.Color, much: number) => { if (k >= DOTS) return; S[k * 4] = x; S[k * 4 + 1] = y; S[k * 4 + 2] = z; S[k * 4 + 3] = wide; T[k * 3] = c.r * much; T[k * 3 + 1] = c.g * much; T[k * 3 + 2] = c.b * much; k++; };
    // `dx`, `dz`: the way it shines, none: all round; `h`: how high it counts as; `side`: 0 a narrow beam, 1 to all of one side.
    const pool = (x: number, y: number, z: number, reach: number, dx: number, dz: number, power: number, h: number, c: THREE.Color, side = 1) => {
      if (n >= MOST || power <= 0) return; const i = n++ * 4;
      L[i] = x; L[i + 1] = y; L[i + 2] = z; L[i + 3] = reach; C[i] = dx; C[i + 1] = dz; C[i + 2] = power; C[i + 3] = h; H[i] = c.r; H[i + 1] = c.g; H[i + 2] = c.b; H[i + 3] = side;
    };
    for (let i = 0; i < B.length / 3; i++) {
      const x = B[i * 3], y = B[i * 3 + 1], z = B[i * 3 + 2], on = this.shine(x, z);
      if (!on) continue;
      dot(x, y, z, 1.5, BULB, on); if (i < this.near) pool(x, y, z, REACH, 0, 0, on, 5.8, TONE.lamp);
    }
    for (let i = 0; i < this.shops.length; i += 7) pool(this.shops[i], this.shops[i + 1], this.shops[i + 2], REACH, 0, 0, this.shops[i + 3], 5.8, this.mix.fromArray(this.shops, i + 4));
    for (const f of this.flares.list) pool(f.x, f.y + RAISE, f.z, 16, 0, 0, this.flares.now(f), 1.6, f.tone);
    for (const c of cars) {
      if (!c.driven && !c.pilot) continue;
      const bb = c.shape.bb;
      const s = Math.sin(c.heading), o = Math.cos(c.heading), p = c.position, front = bb[5], back = bb[2], side = bb[3] * 0.72, high = Math.min(0.75, bb[4] * 0.45);
      pool(p.x + s * (front - 0.3), p.y + high + LIFT, p.z + o * (front - 0.3), BEAM, s, o, 2.2, 3.4, TONE.head, 0);
      // Behind it the street turns red, brighter when it brakes, and white when it backs up; the indicators blink on the kerb.
      const bx = p.x + s * (back + 0.2), bz = p.z + o * (back + 0.2); pool(bx, p.y + high + RAISE, bz, BACK, -s, -o, c.braking ? 0.3 : 0.05, 2, TONE.tail); if (c.backing) pool(bx, p.y + high + RAISE, bz, BACK, -s, -o, 0.3, 2, TONE.white);
      if (c.turning) for (const e of [front - 0.4, back + 0.4]) pool(p.x + s * e + o * side * c.turning, p.y + high + RAISE, p.z + o * e - s * side * c.turning, 6, o * c.turning, -s * c.turning, 0.14, 1.4, TONE.turn);
      // A lamp is seen from the side it shines to.
      const dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz) || 1, ahead = (dx * s + dz * o) / d;
      for (const l of [1, -1]) {
        const lamp = ahead > 0 ? front + 0.04 : back - 0.04;
        dot(p.x + s * lamp + o * side * l, p.y + high, p.z + o * lamp - s * side * l, ahead > 0 ? 0.9 : 0.45, ahead > 0 ? TONE.head : TONE.tail, Math.abs(ahead) * (ahead > 0 ? 1.2 : c.braking ? 1.6 : 0.6));
      }
    }
    for (let i = 0; i < this.panes.length; i += PANE) { const P = this.panes, own = P[i + 5]; pool(P[i], P[i + 1] + RAISE, P[i + 2], PANES, P[i + 3], P[i + 4], 0.3 * P[i + 6] * paneOn(own, 1), 2, paneTone(own, this.mix)); }
    this.dots.geometry.setDrawRange(0, k); this.pools.instanceCount = n;
    for (const a of [this.lamp, this.cone, this.hue]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
    this.spot.needsUpdate = this.tone.needsUpdate = true;
    const r = this.renderer, before = r.getRenderTarget(), u = (this.dots.material as THREE.ShaderMaterial).uniforms, step = this.wide / this.q.night.points;
    u.on.value = dark; u.high.value = r.getDrawingBufferSize(this.size).y * 0.5;
    // The picture lies ahead of the eye and moves in whole points, so that nothing swims.
    LIT.uLampAt.value.x = Math.round((at.x + look.x * this.wide * 0.3) / step) * step; LIT.uLampAt.value.y = Math.round((at.z + look.z * this.wide * 0.3) / step) * step; LIT.uLampAt.value.z = 1 / this.wide; LIT.uLampY.value = at.y;
    r.setRenderTarget(this.target); r.setClearColor(0, 0); r.clear(); const auto = r.autoClear; r.autoClear = false; r.render(this.scene, this.eye); r.autoClear = auto; r.setClearColor(0, 1); r.setRenderTarget(before);
  }
}
