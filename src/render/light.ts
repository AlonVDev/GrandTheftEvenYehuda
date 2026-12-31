// The light of the day: every system that needs a colour of the sky or the direction of the sun reads it here. daylight.ts holds the colours by the hour.
import * as THREE from 'three';

/** For rooms: light of the sky that comes in through a window, of the sun behind it, and how far the lamps are lit. */
export const INDOOR = { day: new THREE.Color(1, 1, 1), sun: new THREE.Color(1, 1, 1), lamps: 0 };

export const LIGHT = {
  /** The hour at which the game starts: the morning sun stands in the south east. */
  start: 9.5,
  sun: '#ffedd2',
  /** Direction to the light, the sun or at night the moon; Three.js frame. It moves. tools/clouds.py lights the clouds from the first one. */
  toSun: new THREE.Vector3(0.58, 0.68, 0.5).normalize(),
  sunPower: 4.5, skyPower: 1.45, exposure: 0.66,
  hazeFrom: 320, hazeTo: 1500,
  /** Rounds of the sky per second that the clouds make. */
  drift: 0.00035,
  /** Share of the sun a thick cloud takes from the ground. */
  cloudShade: 0.62,
  /** Brightness of street lamps, of lit windows, and of shop rooms by day and by night. */
  lamps: 95, homes: 0.95, shops: [0.28, 1.5],
  /** Strength of the rays of a low sun. */
  rays: 0.55,
  /** Light on pictures that were taken in the morning (distant trees), beside that of the morning. */
  tint: { value: new THREE.Color(1, 1, 1) },
};
