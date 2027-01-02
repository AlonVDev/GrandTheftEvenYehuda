import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Flight } from './crumbs.ts';

test('a grain flies, bounces, rolls out and lies on the ground until it is kicked', () => {
  const f = new Flight(4, () => 2), i = f.throw(0, 2.1, 0, 3, 3, 0, 0.02); let high = 0, n = 0;
  while (f.step(1 / 60) && n++ < 600) high = Math.max(high, f.at[1]);
  assert.ok(high > 2.4 && high < 2.7, `${high}`); assert.equal(f.state[i], 2, `state ${f.state[i]} after ${n}`); assert.ok(n > 40 && n < 200, `${n}`);
  assert.ok(Math.abs(f.at[1] - 2.008) < 0.001); const x = f.at[0]; assert.ok(x > 1.2 && x < 3.5, `${x}`);
  f.kick(x + 2, 0, 5, 0, 0.3); assert.equal(f.state[i], 2); f.kick(x, 0, 5, 0, 0.3); assert.equal(f.state[i], 1);
  for (n = 0; f.step(1 / 60) && n < 600; n++); assert.ok(f.at[0] > x + 0.2); assert.equal(f.state[i], 2);
});
