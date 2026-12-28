// What the cars near you mirror: the street round the nearest one, drawn into a cube, one side per frame, as in White City's src/cars.js.
import * as THREE from 'three';

/** Only what stands still and is large is mirrored: the streets, houses and sky close by. Fences, plants and cars would cost more than they show. Lights must be on this layer too. */
export const MIRROR_LAYER = 3;
/** Metres the car moves, seconds that pass, and hours that the day goes on, before the street is drawn again. */
const MOVED = 0.8, PAUSE = 0.2, LATER = 0.06;

export interface Mirrored { position: THREE.Vector3; dressed: { full: { mirror: (t: THREE.Texture) => void } | null } }

export class Mirror {
  private readonly cube: THREE.WebGLCubeRenderTarget;
  private readonly eyes: THREE.CubeCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly soft: (THREE.WebGLRenderTarget | null)[] = [null, null];
  private readonly at = new THREE.Vector3(Infinity, 0, 0);
  private side = -1;
  private turn = 0;
  private wait = 0;
  private hour = -1;
  private car: Mirrored | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, size: number, reach: number) {
    this.cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
    this.eyes = new THREE.CubeCamera(0.5, reach, this.cube); this.pmrem = new THREE.PMREMGenerator(renderer);
    for (const c of this.eyes.children) c.layers.set(MIRROR_LAYER);
  }

  /** Once a frame, before the picture is drawn. `cars` are those that are drawn in full. */
  update(dt: number, hour: number, nearest: Mirrored | null, cars: readonly Mirrored[]) {
    if (!nearest) return;
    this.wait -= dt;
    if (this.side < 0) {
      if (this.wait > 0 || (nearest === this.car && nearest.position.distanceTo(this.at) < MOVED && Math.abs(hour - this.hour) < LATER)) return;
      this.hour = hour;
      this.car = nearest; this.at.copy(nearest.position); this.side = 0;
      this.eyes.position.copy(this.at); this.eyes.position.y += 0.95;
      // Which way each eye of the cube looks is known only after its first drawing.
      if (this.eyes.coordinateSystem === null) { this.eyes.coordinateSystem = this.renderer.coordinateSystem; this.eyes.updateCoordinateSystem(); }
      this.eyes.updateMatrixWorld(true);
    }
    const r = this.renderer, before = r.getRenderTarget(), shadows = r.shadowMap.autoUpdate;
    if (this.side < 6) {
      r.shadowMap.autoUpdate = false; r.setRenderTarget(this.cube, this.side); r.render(this.scene, this.eyes.children[this.side] as THREE.Camera);
      r.setRenderTarget(before); r.shadowMap.autoUpdate = shadows; this.side++; return;
    }
    // Rough things mirror softly: the same picture in steps of blur.
    this.turn ^= 1; const out = (this.soft[this.turn] = this.pmrem.fromCubemap(this.cube.texture, this.soft[this.turn] as THREE.WebGLCubeRenderTarget | null));
    r.setRenderTarget(before); this.side = -1; this.wait = PAUSE;
    for (const c of cars) c.dressed.full?.mirror(out.texture);
  }
}
