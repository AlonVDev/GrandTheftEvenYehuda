// The light of the day: every system that needs a colour of the sky or the direction of the sun reads it here.
import * as THREE from 'three';

export const LIGHT = {
  top: '#3f7ac4', horizon: '#d3e0ea', ground: '#8f887c', sun: '#ffedd2',
  /** Morning sun from the south east: direction to the sun, Three.js frame. tools/clouds.py lights the clouds from here too. */
  toSun: new THREE.Vector3(0.58, 0.68, 0.5).normalize(),
  sunPower: 4.6, skyPower: 0.92, exposure: 0.64,
  /** The light of the sky is greyer than the sky looks: haze and clouds mix it. */
  fillTop: '#8fb2e0', fillHorizon: '#d9e2ea', fillGround: '#a89c8a',
  hazeFrom: 320, hazeTo: 1500,
};
