// The instruments and the screen of the car you drive: one picture for whichever car it is, drawn a few times a second.
import * as THREE from 'three';

/** What the instruments show. x and z in the frame of Three.js. */
export interface Gauges { kmh: number; steer: number; hand: boolean; health: number; reverse: boolean; hour: number; x: number; z: number; heading: number; top: number }

const W = 1024, H = 320, DIAL = 256, FROM = Math.PI * 0.75, SWEEP = Math.PI * 1.5;
/** Pictures a second, metres of town across half the screen. */
const RATE = { desktop: 15, phone: 8, /** Seen from behind the car. */ far: 2 }, AROUND = 130;
/** Share of the top speed at which each gear ends. */
const GEARS = [0.17, 0.3, 0.45, 0.62, 0.82, 1.01];

export class Dash {
  readonly picture: THREE.CanvasTexture;
  private readonly d: CanvasRenderingContext2D;
  private wait = 0;
  private needle = 0;
  private revs = 0;
  private blink = 0;
  private streets: Float32Array[] = [];

  constructor(private readonly phone: boolean) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; this.d = c.getContext('2d')!;
    const t = this.picture = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
    // The files keep the instruments in the left half and the screen in the right half of a square picture, both at its top.
    t.repeat.set(1, 1024 / H);
  }

  /** Lines in the frame of the map: x east, y north. */
  roads(lines: { pts: [number, number][] }[]) { this.streets = lines.map((l) => new Float32Array(l.pts.flatMap(([x, y]) => [x, -y]))); }

  update(dt: number, g: Gauges, close = true) {
    const gear = Math.max(0, GEARS.findIndex((k) => g.kmh / g.top < k)), low = gear ? GEARS[gear - 1] * 0.72 : 0, rev = 0.12 + 0.72 * Math.min(1, Math.max(0, (g.kmh / g.top - low) / (GEARS[gear] - low)));
    this.needle += (g.kmh - this.needle) * Math.min(1, dt * 10); this.revs += (rev - this.revs) * Math.min(1, dt * 7); this.blink += dt;
    const every = 1 / (!close ? RATE.far : this.phone ? RATE.phone : RATE.desktop);
    if ((this.wait = Math.min(this.wait, every) - dt) > 0) return;
    this.wait = every;
    this.instruments(g, gear); this.screen(g); this.picture.needsUpdate = true;
  }

  private dial(x: number, value: number, most: number, step: number, small: number, red: number, unit: string) {
    const d = this.d, y = 132, r = 104;
    const back = d.createRadialGradient(x, y, 10, x, y, r + 8); back.addColorStop(0, '#0d1420'); back.addColorStop(0.75, '#070a10'); back.addColorStop(1, '#1a2230'); d.fillStyle = back; d.beginPath(); d.arc(x, y, r + 8, 0, 7); d.fill();
    d.lineWidth = 2; d.strokeStyle = '#5b6b82'; d.beginPath(); d.arc(x, y, r + 7, 0, 7); d.stroke();
    d.textAlign = 'center'; d.textBaseline = 'middle'; d.font = '600 17px sans-serif';
    for (let v = 0; v <= most; v += step / small) {
      const a = FROM + (v / most) * SWEEP, big = Math.abs(v / step - Math.round(v / step)) < 0.01, c = Math.cos(a), s = Math.sin(a), hot = v >= red;
      d.strokeStyle = hot ? '#ff4836' : big ? '#f2f6ff' : '#8b9ab0'; d.lineWidth = big ? 3.4 : 1.6; d.beginPath(); d.moveTo(x + c * (r - (big ? 14 : 8)), y + s * (r - (big ? 14 : 8))); d.lineTo(x + c * r, y + s * r); d.stroke();
      if (big) { d.fillStyle = hot ? '#ff6a58' : '#e6edfa'; d.fillText(String(Math.round(v)), x + c * (r - 31), y + s * (r - 31)); }
    }
    const a = FROM + Math.min(1.02, Math.max(0, value / most)) * SWEEP;
    d.strokeStyle = 'rgba(64,150,255,.5)'; d.lineWidth = 5; d.beginPath(); d.arc(x, y, r + 1, FROM, a); d.stroke();
    d.save(); d.translate(x, y); d.rotate(a); d.fillStyle = '#ff5a34'; d.shadowColor = '#ff5a34'; d.shadowBlur = 8; d.beginPath(); d.moveTo(-14, -3.5); d.lineTo(r - 12, -1); d.lineTo(r - 12, 1); d.lineTo(-14, 3.5); d.fill(); d.restore();
    const cap = d.createRadialGradient(x - 4, y - 4, 1, x, y, 15); cap.addColorStop(0, '#7d8796'); cap.addColorStop(1, '#12161d'); d.fillStyle = cap; d.beginPath(); d.arc(x, y, 14, 0, 7); d.fill();
    d.fillStyle = '#93a2ba'; d.font = '500 13px sans-serif'; d.fillText(unit, x, y + 52);
  }

  private instruments(g: Gauges, gear: number) {
    const d = this.d; d.fillStyle = '#030507'; d.fillRect(0, 0, 512, DIAL);
    this.dial(122, this.revs * 8, 8, 1, 4, 6.5, 'x1000 rpm'); this.dial(390, this.needle, 260, 40, 4, 999, 'km/h');
    d.textAlign = 'center'; d.fillStyle = '#f4f7ff'; d.font = '700 44px sans-serif'; d.fillText(String(Math.round(this.needle)), 256, 96);
    d.font = '700 30px sans-serif'; d.fillStyle = '#6fb7ff'; d.fillText(g.reverse ? 'R' : g.hand && g.kmh < 1 ? 'P' : `D${gear + 1}`, 256, 142);
    // Turn arrows blink while the wheel is turned, and the warning lamps tell the truth.
    const on = this.blink % 0.8 < 0.45, arrow = (x: number, s: number, lit: boolean) => { d.fillStyle = lit && on ? '#3dff74' : '#12301c'; d.beginPath(); d.moveTo(x + s * 15, 34); d.lineTo(x, 22); d.lineTo(x, 29); d.lineTo(x - s * 12, 29); d.lineTo(x - s * 12, 39); d.lineTo(x, 39); d.lineTo(x, 46); d.fill(); };
    arrow(230, -1, g.steer > 0.25); arrow(282, 1, g.steer < -0.25);
    d.font = '700 15px sans-serif'; const lamp = (x: number, t: string, lit: boolean, c: string) => { d.strokeStyle = d.fillStyle = lit ? c : '#231e1e'; d.lineWidth = 2; d.beginPath(); d.arc(x, 188, 12, 0, 7); d.stroke(); d.fillText(t, x, 189); };
    lamp(222, 'P', g.hand, '#ff4a3c'); lamp(256, '!', g.health < 0.75, '#ffb02e'); lamp(290, '≋', g.health < 0.45, '#ff4a3c');
    const fuel = 0.35 + 0.4 * g.health; d.fillStyle = '#1a222e'; d.fillRect(211, 218, 90, 7); d.fillStyle = '#7fd0ff'; d.fillRect(211, 218, 90 * fuel, 7); d.fillStyle = '#8b9ab0'; d.font = '600 12px sans-serif'; d.fillText('E', 202, 222); d.fillText('F', 311, 222);
  }

  /** The streets round the car, the way it goes up. */
  private screen(g: Gauges) {
    const d = this.d, x0 = 512, k = 256 / AROUND; d.save(); d.beginPath(); d.rect(x0, 0, 512, H); d.clip();
    d.fillStyle = '#16202b'; d.fillRect(x0, 0, 512, H); d.translate(x0 + 300, 205); d.rotate(g.heading + Math.PI); d.scale(k, k); d.translate(-g.x, -g.z); d.lineCap = d.lineJoin = 'round';
    const near = this.streets.filter((s) => { for (let i = 0; i < s.length; i += 2) if (Math.abs(s[i] - g.x) < AROUND * 1.7 && Math.abs(s[i + 1] - g.z) < AROUND * 1.7) return true; return false; });
    for (const [w, c] of [[9.5, '#2c3a49'], [7, '#8296ab']] as const) { d.lineWidth = w; d.strokeStyle = c; d.beginPath(); for (const s of near) { d.moveTo(s[0], s[1]); for (let i = 2; i < s.length; i += 2) d.lineTo(s[i], s[i + 1]); } d.stroke(); }
    d.restore();
    d.save(); d.translate(x0 + 300, 205); d.fillStyle = 'rgba(70,150,255,.25)'; d.beginPath(); d.arc(0, 0, 26, 0, 7); d.fill(); d.fillStyle = '#4aa0ff'; d.strokeStyle = '#fff'; d.lineWidth = 3; d.beginPath(); d.moveTo(0, -15); d.lineTo(11, 12); d.lineTo(0, 6); d.lineTo(-11, 12); d.closePath(); d.fill(); d.stroke(); d.restore();
    // The bar at the side: time, a compass, buttons.
    d.fillStyle = 'rgba(8,12,18,.92)'; d.fillRect(x0, 0, 92, H); d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillStyle = '#f2f6ff'; d.font = '600 27px sans-serif';
    const h = Math.floor(g.hour) % 24, m = Math.floor((g.hour % 1) * 60); d.fillText(`${h}:${String(m).padStart(2, '0')}`, x0 + 46, 34);
    d.save(); d.translate(x0 + 46, 92); d.strokeStyle = '#51637a'; d.lineWidth = 2; d.beginPath(); d.arc(0, 0, 25, 0, 7); d.stroke(); d.rotate(g.heading + Math.PI); d.fillStyle = '#ff5a44'; d.beginPath(); d.moveTo(0, -21); d.lineTo(6, 0); d.lineTo(-6, 0); d.fill(); d.fillStyle = '#c9d4e4'; d.beginPath(); d.moveTo(0, 21); d.lineTo(6, 0); d.lineTo(-6, 0); d.fill(); d.restore();
    ['#37c46b', '#4a90ff', '#f0a63a'].forEach((c, i) => { d.fillStyle = c; d.beginPath(); d.roundRect(x0 + 25, 140 + i * 56, 42, 42, 11); d.fill(); d.strokeStyle = '#fff'; d.lineWidth = 3; d.beginPath(); if (i === 0) { d.arc(x0 + 46, 161, 9, 0.6, 4.4); } else if (i === 1) { d.moveTo(x0 + 41, 227); d.lineTo(x0 + 41, 207); d.lineTo(x0 + 53, 204); d.lineTo(x0 + 53, 223); } else { for (const y of [265, 273, 281]) { d.moveTo(x0 + 36, y); d.lineTo(x0 + 56, y); } } d.stroke(); });
  }
}

/** The glass over the instruments: black when the car is off. */
export function panel(): THREE.MeshStandardMaterial { return new THREE.MeshStandardMaterial({ name: 'panel', color: 0x050608, side: THREE.DoubleSide, roughness: 0.12, emissive: 0xffffff, emissiveIntensity: 0 }); }

/** A phone in a holder, for the cars whose own dashboard has no screen. Its picture is the right half of the dash. */
export function handheld(): THREE.BufferGeometry {
  const w = 0.078, h = 0.05, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([w, h, 0, -w, h, 0, w, -h, 0, -w, -h, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0.502, 0.002, 0.998, 0.002, 0.502, 0.31, 0.998, 0.31], 2)); g.setIndex([0, 2, 1, 1, 2, 3]);
  return g;
}

/** The lining of a cabin up close: the grain of leather and plastic, and light in the corners that the picture leaves black. */
export function lining(m: THREE.MeshStandardMaterial, lit: (s: { uniforms: Record<string, THREE.IUniform> }) => void, fine: boolean) {
  m.aoMapIntensity = 0.55; m.envMapIntensity = 1.25;
  m.onBeforeCompile = (s) => {
    lit(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCab; varying vec3 vCabN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCab = (modelMatrix*vec4(position,1.)).xyz-modelMatrix[3].xyz; vCab = vCab*mat3(modelMatrix)/dot(modelMatrix[0].xyz,modelMatrix[0].xyz); vCabN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vCab; varying vec3 vCabN;
      vec2 spot(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
      float cells(vec2 p){ vec2 i = floor(p), f = p-i; float a = 8., b = 8.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g = vec2(x,y), r = g+spot(i+g)-f; float d = dot(r,r); if(d < a){ b = a; a = d; } else b = min(b,d); } return min(1.,(sqrt(b)-sqrt(a))*2.2); }`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = pow(diffuseColor.rgb,vec3(.88))*1.06+.007;');
    if (fine) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 n = abs(vCabN); vec2 q = (n.x > n.y && n.x > n.z ? vCab.yz : n.y > n.z ? vCab.xz : vCab.xy)*330.; vec2 w = fwidth(q); float near = 1.-smoothstep(.25,.8,max(w.x,w.y));
        if(near > .01 && roughnessFactor > .35){ float c = cells(q); vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py,normal), r2 = cross(normal,px); float det = dot(px,r1);
          vec2 dh = vec2(dFdx(c),dFdy(c))*.00042*near; normal = normalize(abs(det)*normal-sign(det)*(dh.x*r1+dh.y*r2)); roughnessFactor = min(1.,roughnessFactor*(1.12-.2*c*near)); diffuseColor.rgb *= 1.-.16*(1.-c)*near; } }`);
  };
}
