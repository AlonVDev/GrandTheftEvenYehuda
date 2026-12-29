import assert from 'node:assert/strict';
import test from 'node:test';
import { wheelZoom } from './input.ts';

const zoom = (deltaY: number, ctrlKey = false, times = 1) => wheelZoom({ deltaY, deltaMode: 0, ctrlKey }) ** times;

test('a notch, a swipe and a pinch each zoom by a useful amount', () => {
  assert.ok(zoom(-100) > 1.4 && zoom(-100) < 1.7, 'one notch of a mouse wheel');
  assert.ok(zoom(-8, false, 50) > 4, 'one two-finger swipe');
  assert.ok(zoom(-2, true, 25) > 2.5, 'one pinch');
  assert.ok(zoom(-5000) < 2, 'a wild event does not jump');
  assert.ok(Math.abs(zoom(-60) * zoom(60) - 1) < 1e-9, 'out undoes in');
});
