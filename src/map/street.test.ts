import assert from 'node:assert/strict';
import test from 'node:test';
import { streetFrame, streetLink } from './street.ts';

test('Street View opens at the picked place, and in the page only with a key', () => {
  assert.equal(streetLink(32.268, 34.88), 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=32.268000,34.880000');
  assert.equal(streetFrame('', 32.268, 34.88, 'he'), null);
  assert.equal(new URL(streetFrame('k&1', 32.268, 34.88, 'he')!).searchParams.get('key'), 'k&1');
});
