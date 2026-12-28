// The light of the day: every system that needs a colour of the sky or the direction of the sun reads it here.
import * as THREE from 'three';

export const LIGHT = {
  top: '#3f7ac4', horizon: '#d3e0ea', ground: '#8f887c', sun: '#ffedd2',
  /** Morning sun from the south east: direction to the sun, Three.js frame. tools/clouds.py lights the clouds from here too. */
  toSun: new THREE.Vector3(0.58, 0.68, 0.5).normalize(),
  sunPower: 4.5, skyPower: 1.45, exposure: 0.66,
  /** The light of the sky is greyer than the sky looks: haze and clouds mix it. */
  fillTop: '#b3c4dc', fillHorizon: '#e4e6e6', fillGround: '#b3a794',
  hazeFrom: 320, hazeTo: 1500,
};
