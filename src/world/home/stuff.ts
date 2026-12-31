// What things in a house are made of.
import { type RGB, rgb, shade } from '../build/mesh.ts';
import type { Look, Stuff } from './paint.ts';

export const S = (css: string, look?: Look, gloss = 0, glow = 0): Stuff => ({ c: rgb(css), look, gloss, glow });
export const WHITE = S('#f2f1ec', undefined, 0.15), STEEL = S('#b9bcbd', 'metal', 0.45), BLACK = S('#1c1d1f', undefined, 0.3), GLASS = S('#1a2126', undefined, 0.7), PORCELAIN = S('#f5f6f4', undefined, 0.5), LAMP = S('#fff0d6', undefined, 0, 0.9), LINEN = S('#f3f1ea', 'linen'), RUBBER = S('#26272a');
export const LEG = S('#26272a', undefined, 0.2), TOP = S('#dcd8d0', 'marble', 0.4);
export const cloth = (c: RGB, tone = 1): Stuff => ({ c: shade(c, tone), look: 'cloth' });
export const of = (c: RGB, look: Look, tone = 1, gloss = 0): Stuff => ({ c: shade(c, tone), look, gloss });
/** The backs of books, as they stand on a shelf: mostly quiet, now and then a strong one. */
export const SPINES = ['#7c3a33', '#2f4558', '#d8ccb4', '#4e6450', '#e6e1d6', '#59506a', '#a8763f', '#33363b', '#b9b3a6', '#8a5a3c', '#6d7f88', '#c7b48c'].map((c) => S(c, 'linen', 0.05));
export const LEAVES = ['#47632f', '#587840', '#38522b', '#6a8848'].map((c) => S(c, undefined, 0.18));
