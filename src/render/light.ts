// The light of the day: every system that needs a colour of the sky or the direction of the sun reads it here.
import * as THREE from 'three';

export const LIGHT = {
  top: '#7fadde', horizon: '#dfe9f0', ground: '#a89f92', sun: '#fffcf8',
  /** Late morning sun from the south, a little east: direction to the sun, Three.js frame. */
  toSun: new THREE.Vector3(0.3, 0.7, 0.66).normalize(),
  sunPower: 3.4, skyPower: 1.25, exposure: 0.68,
  /** The light of the sky is greyer than the sky looks: haze and clouds mix it. */
  fillTop: '#a9bfdc', fillHorizon: '#e2e7ea', fillGround: '#aba79e',
  hazeFrom: 320, hazeTo: 1500, clouds: 0.62,
};
