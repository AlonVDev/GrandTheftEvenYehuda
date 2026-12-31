import assert from 'node:assert/strict';
import test from 'node:test';
import { Finder, normal } from './find.ts';

const finder = new Finder({
  homes: { השומרון: [['4', 10, 20], ['6', 12, 20], ['14', 30, 20]], המיסדים: [['1', 0, 0]] },
  places: [{ name: 'סופר-פארם', sub: '', category: 'pharm', x: 5, y: 6 }, { name: 'גוטלה', sub: 'קפה · קונדיטוריה', category: 'bakery', x: 7, y: 8 }],
}, [{ name: 'השומרון', lines: [[0, 0, 5, 5, 9, 9]] }, { name: 'המייסדים', lines: [[1, 1, 2, 2]] }], { pharm: ['בית מרקחת', 'Pharmacy'] });
const titles = (text: string) => finder.find(text, (w) => w).map((h) => h.title);

test('names are found however they are written', () => {
  assert.equal(normal('רחוב  המייסדים'), normal('המיסדים'));
  assert.deepEqual(titles('סופר פארם'), ['סופר-פארם']);
  assert.deepEqual(titles('שומר'), ['השומרון']);
  assert.deepEqual(titles('השומררן'), ['השומרון']);
  assert.deepEqual(titles('xyz'), []);
  assert.deepEqual(titles(' "'), []);
});

test('places are found by what they are, in both languages', () => {
  assert.deepEqual(titles('pharmacy'), ['סופר-פארם']);
  assert.deepEqual(titles('קפה'), ['גוטלה']);
});

test('a number finds the house, or the nearest numbers', () => {
  assert.deepEqual(titles('השומרון 4'), ['השומרון 4', 'השומרון 6', 'השומרון 14']);
  assert.equal(titles('6 השומרון')[0], 'השומרון 6');
  assert.equal(titles('השומרון 13')[0], 'השומרון 14');
  assert.equal(titles('רחוב המייסדים 1')[0], 'המיסדים 1');
});
