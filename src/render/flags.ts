// Israeli flags on their poles, waving in the wind.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lit } from './lit.ts';

const CLOTH = { across: 18, up: 5, below: 0.1, wave: 0.13 }, POLE = { thick: 0.045, thin: 0.018, tall: 3 }, PICTURE = [220, 160] as const, BLUE = '#0038b8';

export class Flags {
  private readonly time = { value: 0 };
  private material?: THREE.MeshStandardMaterial;

  /** All flags of a tile in one mesh. A row: x, y, z of the pole's foot, direction, width and height of the cloth, length of the pole, how far it leans. */
  mesh(rows: number[][]): THREE.Mesh | null {
    if (!rows.length) return null;
    const parts = rows.flatMap(([x, y, z, yaw, w, h, pole, tilt]) => {
      const r = pole > POLE.tall ? POLE.thick : POLE.thin, stick = new THREE.CylinderGeometry(r, r, pole, 8).translate(0, pole / 2, 0), cloth = new THREE.PlaneGeometry(w, h, CLOTH.across, CLOTH.up).translate(w / 2 + r, pole - h / 2 - CLOTH.below, 0);
      // The pole takes the white of the cloth and stands still.
      const uv = stick.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0, 0.5);
      return [stick, cloth].map((g) => g.rotateZ(-tilt).rotateY(yaw).translate(x, z, -y));
    });
    const mesh = new THREE.Mesh(mergeGeometries(parts), (this.material ??= this.make()));
    mesh.name = 'flags'; mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  update(dt: number) { this.time.value = (this.time.value + dt) % 600; }

  private make(): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ map: picture(), roughness: 0.8, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      lit(s);
      s.uniforms.uTime = this.time;
      // u runs from the pole to the loose end: the wave grows on the way and travels outward.
      const wave = `float k = uv.x*uv.x*(3.-2.*uv.x), at = uv.x*7.5-uTime*5.2+uv.y*.8+position.x*.7;`;
      s.vertexShader = 'uniform float uTime;\n' + s.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${wave} vec3 side = objectNormal; objectNormal = normalize(objectNormal+cross(vec3(0.,1.,0.),objectNormal)*-k*.45*cos(at));`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += side*k*${CLOTH.wave}*sin(at); transformed.y -= k*(.12+.03*sin(at*.6));`);
    };
    m.customProgramCacheKey = () => 'flag';
    return m;
  }
}

function picture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'), [w, h] = PICTURE;
  canvas.width = w; canvas.height = h;
  const c = canvas.getContext('2d')!, r = h * 0.19;
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
  c.fillStyle = BLUE; c.fillRect(0, h * 0.094, w, h * 0.156); c.fillRect(0, h * 0.75, w, h * 0.156);
  c.strokeStyle = BLUE; c.lineWidth = h * 0.034;
  for (const s of [1, -1]) {
    c.beginPath();
    for (let k = 0; k < 3; k++) c.lineTo(w / 2 + Math.sin((k * 2 * Math.PI) / 3) * r, h / 2 - s * Math.cos((k * 2 * Math.PI) / 3) * r);
    c.closePath(); c.stroke();
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
