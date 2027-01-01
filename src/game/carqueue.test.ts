import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Near, nextKinds } from './carqueue.ts';

const cars = (): Near[] => [{ kind: 'c3', distance: 12 }, { kind: 'coupe', distance: 1 }, { kind: 'charger', distance: 7 }, { kind: 'coupe', distance: 3 }, { kind: 'cop', distance: 4 }];
const none = new Set<never>();

test('the nearest car is asked for first, whatever order the cars come in', () => assert.deepEqual(nextKinds(cars(), () => false, none, 3, 2), ['coupe', 'cop']));
test('a car that is still coming does not hold up the next one', () => assert.deepEqual(nextKinds(cars(), () => false, new Set(['coupe'] as const), 3, 2), ['cop']));
test('no more files at once than there are lines', () => assert.deepEqual(nextKinds(cars(), () => false, new Set(['tesla', 'mini'] as const), 3, 2), []));
test('only the nearest kinds are wanted, and those that are here are not asked for again', () => assert.deepEqual(nextKinds(cars(), (k) => k !== 'c3', none, 3, 2), []));
