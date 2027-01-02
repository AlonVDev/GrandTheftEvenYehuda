// The lights of the night: street lamps where they really stand, and the headlamps of cars. All of them are drawn from above into
// one small picture round the player, from which every surface reads what shines on it (lit.ts); so any number of lamps costs the same.
import * as THREE from 'three';
import { LIT } from './lit.ts';
import type { PropField } from './propfield.ts';
import type { Quality } from './quality.ts';

/** Where the bulbs are in a lamp's own frame: across, up, forward; metres. */
const BULBS: Record<string, readonly (readonly [number, number, number])[]> = { lamp_green: [[0, 5.75, 1.2]], lamp_modern: [[0, 5.85, 1.35]], lamp_median: [[-1.8, 8.9, 0], [1.8, 8.9, 0]] };
/** Metres to which a street lamp and a headlamp shine; the headlamps stand this much too high in the sums, or the road would only be grazed. */
const REACH = 24, BEAM = 34, LIFT = 1.9;
/** Metres the player walks before the lamps are looked for again. */
/** Boards of one shop front shine together, when they are this close. */
const FRONT = 7;
const STEP = 10, MOST = 300, DOTS = 900, BOARDS = 40;
const COLOR = { lamp: new THREE.Color('#ffc277'), head: new THREE.Color('#fff0d0'), tail: new THREE.Color('#ff2410') };

/** A car; its headlamps are on while somebody drives it. */
export interface Beam { readonly position: THREE.Vector3; readonly heading: number; readonly shape: { readonly bb: readonly number[] }; readonly braking: boolean; readonly driven: boolean; readonly pilot: unknown }

export class Lamps {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly wide: number;
  private readonly scene = new THREE.Scene();
  private readonly eye = new THREE.Camera();
  private readonly pools: THREE.InstancedBufferGeometry;
  private readonly lamp: THREE.InstancedBufferAttribute;
  private readonly cone: THREE.InstancedBufferAttribute;
  private readonly dots: THREE.Points;
  private readonly spot: THREE.BufferAttribute;
  private readonly tone: THREE.BufferAttribute;
  /** Street lamps near the player: x, y, z of each bulb. */
  readonly bulbs: number[] = [];
  /** Lit boards of shops near the player: x, y, z and the share of a street lamp each one shines with. */
  private readonly shops: number[] = [];
  private near = 0;
  private readonly from = new THREE.Vector3(Infinity, 0, 0);
  private wait = 0;
  private readonly size = new THREE.Vector2();

  constructor(private readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene, private readonly q: Quality, private readonly field: PropField, private readonly boards: () => Iterable<readonly number[]> = () => []) {
    this.wide = q.night.wide;
    this.target = new THREE.WebGLRenderTarget(q.night.points, q.night.points, { type: THREE.HalfFloatType, depthBuffer: false });
    const g = (this.pools = new THREE.InstancedBufferGeometry()), one = (n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('lamp', (this.lamp = one(4))); g.setAttribute('cone', (this.cone = one(4)));
    const pool = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uLampAt: LIT.uLampAt, uLampY: LIT.uLampY }, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec4 lamp, cone; uniform vec4 uLampAt; varying vec2 vTo; varying vec4 vLamp, vCone;
        void main(){ vec2 off = position.xy*lamp.w; vTo = -off; vLamp = lamp; vCone = cone; gl_Position = vec4((lamp.xz+off-uLampAt.xy)*uLampAt.z*2.,0.,1.); }`,
      // The share of a lamp falls with the square of the way to it, and to nothing at its reach.
      fragmentShader: `varying vec2 vTo; varying vec4 vLamp, vCone; uniform float uLampY;
        void main(){ float r = length(vTo), h = vCone.w, k = max(0.,1.-r*r/(vLamp.w*vLamp.w)), i = vCone.z*k*k/(h*h+r*r);
          if(vCone.x != 0. || vCone.y != 0.){ float c = dot(-vTo/max(r,.01),vCone.xy); i *= smoothstep(.80,.97,c)*smoothstep(.2,2.5,r); }
          gl_FragColor = vec4(i, vTo.x*i, vTo.y*i, (vLamp.y-uLampY)*i); }`,
    }));
    pool.frustumCulled = false; this.scene.add(pool);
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
    const found: [number, number, number, number][] = [], fronts: THREE.Vector4[] = [];
    this.shops.length = 0;
    for (const l of this.boards()) for (let i = 0; i < l.length && this.shops.length < BOARDS * 4; i += 5) if (Math.hypot(l[i] - at.x, l[i + 2] - at.z) < this.wide * 0.72 + REACH) {
      this.shops.push(l[i], l[i + 1], l[i + 2], l[i + 3]); if (!l[i + 4]) continue;
      const f = fronts.find((q) => Math.hypot(q.x / q.z - l[i], q.y / q.z - l[i + 2]) < FRONT) ?? fronts[fronts.push(new THREE.Vector4(0, 0, 0, REACH * REACH)) - 1];
      f.x += l[i] * l[i + 3]; f.y += l[i + 2] * l[i + 3]; f.z += l[i + 3];
    }
    for (const f of fronts) { f.x /= f.z; f.y /= f.z; }
    fronts.sort((a, b) => Math.hypot(a.x - at.x, a.y - at.z) - Math.hypot(b.x - at.x, b.y - at.z));
    LIT.uShopAt.value.forEach((v, i) => { if (fronts[i]) v.copy(fronts[i]); else v.z = 0; });
    this.field.near(BULBS, at.x, at.z, this.q.night.seen, (name, l, i) => {
      if (l[i + 1] < -1000) return; // knocked over
      const c = Math.cos(l[i + 3]), s = Math.sin(l[i + 3]);
      for (const [x, y, z] of BULBS[name]) { const px = l[i] + c * x * l[i + 4] + s * z * l[i + 6], pz = l[i + 2] - s * x * l[i + 4] + c * z * l[i + 6]; found.push([px, l[i + 1] + y * l[i + 5], pz, Math.hypot(px - at.x, pz - at.z)]); }
    });
    found.sort((a, b) => a[3] - b[3]); this.bulbs.length = 0; this.near = 0;
    for (const [x, y, z, d] of found) { if (this.bulbs.length / 3 >= DOTS - 200) break; this.bulbs.push(x, y, z); if (d < this.wide * 0.72 + REACH && this.near < MOST - 40 - BOARDS) this.near++; }
  }

  /** `cars`: the cars round the player. */
  update(dt: number, at: THREE.Vector3, look: THREE.Vector3, cars: readonly Beam[], dark: number) {
    this.dots.visible = dark > 0;
    if (dark <= 0) { this.from.x = Infinity; return; }
    if (at.distanceTo(this.from) > STEP || (this.wait -= dt) < 0) { this.from.copy(at); this.wait = 2; this.look(at); }
    const L = this.lamp.array as Float32Array, C = this.cone.array as Float32Array, S = this.spot.array as Float32Array, T = this.tone.array as Float32Array, B = this.bulbs;
    let n = 0, k = 0;
    const dot = (x: number, y: number, z: number, wide: number, c: THREE.Color, much: number) => { if (k >= DOTS) return; S[k * 4] = x; S[k * 4 + 1] = y; S[k * 4 + 2] = z; S[k * 4 + 3] = wide; T[k * 3] = c.r * much; T[k * 3 + 1] = c.g * much; T[k * 3 + 2] = c.b * much; k++; };
    for (let i = 0; i < B.length / 3; i++) {
      const x = B[i * 3], y = B[i * 3 + 1], z = B[i * 3 + 2];
      dot(x, y, z, 1.5, COLOR.lamp, 1);
      if (i >= this.near) continue;
      L[n * 4] = x; L[n * 4 + 1] = y; L[n * 4 + 2] = z; L[n * 4 + 3] = REACH; C[n * 4] = C[n * 4 + 1] = 0; C[n * 4 + 2] = 1; C[n * 4 + 3] = 5.8; n++;
    }
    for (let i = 0; i < this.shops.length; i += 4) { L.set([this.shops[i], this.shops[i + 1], this.shops[i + 2], REACH], n * 4); C.set([0, 0, this.shops[i + 3], 5.8], n * 4); n++; }
    for (const c of cars) {
      if (n >= MOST) break;
      if (!c.driven && !c.pilot) continue;
      const bb = c.shape.bb;
      const s = Math.sin(c.heading), o = Math.cos(c.heading), p = c.position, front = bb[5], back = bb[2], side = bb[3] * 0.72, high = Math.min(0.75, bb[4] * 0.45);
      L[n * 4] = p.x + s * (front - 0.3); L[n * 4 + 1] = p.y + high + LIFT; L[n * 4 + 2] = p.z + o * (front - 0.3); L[n * 4 + 3] = BEAM; C[n * 4] = s; C[n * 4 + 1] = o; C[n * 4 + 2] = 2.2; C[n * 4 + 3] = 3.4; n++;
      // A lamp is seen from the side it shines to.
      const dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz) || 1, ahead = (dx * s + dz * o) / d;
      for (const l of [1, -1]) {
        const lamp = ahead > 0 ? front + 0.04 : back - 0.04;
        dot(p.x + s * lamp + o * side * l, p.y + high, p.z + o * lamp - s * side * l, ahead > 0 ? 0.9 : 0.45, ahead > 0 ? COLOR.head : COLOR.tail, Math.abs(ahead) * (ahead > 0 ? 1.2 : c.braking ? 1.6 : 0.6));
      }
    }
    this.dots.geometry.setDrawRange(0, k); this.pools.instanceCount = n;
    for (const a of [this.lamp, this.cone]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
    this.spot.needsUpdate = this.tone.needsUpdate = true;
    const r = this.renderer, before = r.getRenderTarget(), u = (this.dots.material as THREE.ShaderMaterial).uniforms, step = this.wide / this.q.night.points;
    u.on.value = dark; u.high.value = r.getDrawingBufferSize(this.size).y * 0.5;
    // The picture lies ahead of the eye and moves in whole points, so that nothing swims.
    LIT.uLampAt.value.x = Math.round((at.x + look.x * this.wide * 0.3) / step) * step; LIT.uLampAt.value.y = Math.round((at.z + look.z * this.wide * 0.3) / step) * step; LIT.uLampAt.value.z = 1 / this.wide; LIT.uLampY.value = at.y;
    r.setRenderTarget(this.target); r.setClearColor(0, 0); r.clear(); const auto = r.autoClear; r.autoClear = false; r.render(this.scene, this.eye); r.autoClear = auto; r.setClearColor(0, 1); r.setRenderTarget(before);
  }
}
