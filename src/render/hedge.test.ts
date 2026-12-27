import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BEHIND, HALF, HEDGE_BAY } from '../world/build/fence.ts';
import { hedgeLevels } from './hedge.ts';
import type { Quality } from './quality.ts';

test('no leaf of a hedge comes through the wall in front of it', () => {
  for (const phone of [true, false]) {
    for (const levels of hedgeLevels(new THREE.MeshBasicMaterial(), { phone, treeNear: 18, treeMid: 55 } as Quality, HEDGE_BAY)) {
      for (const { geometry } of levels) {
        geometry.computeBoundingBox();
        assert.ok(BEHIND - Math.max(geometry.boundingBox!.max.z, -geometry.boundingBox!.min.z) > HALF);
      }
    }
  }
});
