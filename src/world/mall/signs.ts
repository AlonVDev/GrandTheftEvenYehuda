// Everything in the mall with letters or a picture on it: where it hangs, how large it is and what is on it. Drawn in render/mallsigns.ts, in our own lettering.
import { MALL, floorOf, inPlan } from './site.ts';

export type Art = 'lift' | 'plain' | 'blue' | 'pill' | 'pole' | 'books' | 'photo' | 'rules' | 'dark' | 'film' | 'banner' | 'round' | 'kiosk' | 'roll' | 'note' | 'wash' | 'number' | 'faint' | 'cinema';
/** Middle, the way it looks, height of its middle, width, height, kind, and the words. */
export interface Sign { u: number; v: number; nu: number; nv: number; z: number; w: number; h: number; art: Art; text?: string; small?: string; lean?: number }

const over = (name: string, art: Art, w: number, x = 0, text = name, small?: string, h = 0.38, z = 2.76): Sign => { const s = MALL.shops.find((q) => q.name === name)!, [u, v] = inPlan(s, x, -0.06); return { u, v, nu: s.nx, nv: s.ny, z: z + floorOf(s), w, h, art, text, small }; };

export const SIGNS: Sign[] = [
  over('LIFT', 'lift', 1.5, 1.6), over('מכבסה', 'plain', 1.9, 0, 'מכבסה', 'כביסה · גיהוץ · ניקוי יבש'), over('מכבסה', 'wash', 0.85, 1.5, '', undefined, 0.85, 1.35), over('מכבסה', 'wash', 0.85, -1.62, '', undefined, 0.85, 1.35),
  over('משרד', 'plain', 1.1, 0.9, 'משרד', undefined, 0.26, 2.33), over('מרכז דיאליזה', 'blue', 1.9, -0.95, 'מרכז דיאליזה', undefined, 0.62, 2.68), over('בית מרקחת', 'pill', 2.6), over('The Barber Club', 'pole', 2.4), over('פוטופון', 'photo', 2.2), over('צמרות פרדסיה', 'plain', 2.6, 0, 'צמרות פרדסיה', 'תיווך ונכסים'), over('מרפאת שיניים', 'plain', 2.6), over('תולעת ספרים', 'books', 2.4),
  { u: 12.14, v: -7.9, nu: -1, nv: 0, z: 1.37, w: 2.4, h: 1.2, art: 'lift' }, { u: 10.64, v: 0, nu: -1, nv: 0, z: 1.5, w: 1.3, h: 0.36, art: 'faint', text: 'Chandra' },
  { u: 2.25, v: -6.33, nu: 0, nv: 1, z: 7.35, w: 6.4, h: 1.9, art: 'film' }, { u: 0.8, v: -4.5, nu: 0, nv: 1, z: 2.9, w: 1.1, h: 2.7, art: 'banner', text: 'הלילה מוקרן' }, { u: 0.8, v: -4.53, nu: 0, nv: -1, z: 2.9, w: 1.1, h: 2.7, art: 'banner', text: 'הלילה מוקרן' }, { u: 1.06, v: -5.3, nu: 1, nv: 0, z: 2.9, w: 1.1, h: 2.7, art: 'banner', text: 'בקרוב בקולנוע' }, { u: 1.03, v: -5.3, nu: -1, nv: 0, z: 2.9, w: 1.1, h: 2.7, art: 'banner', text: 'בקרוב בקולנוע' },
  over('קולנוע לב', 'cinema', 2.2, 0.0, 'קולנוע לב', undefined, 0.34, 2.33),
  { u: -10.16, v: 0.085, nu: 0, nv: 1, z: 2.5, w: 0.7, h: 0.7, art: 'round', text: 'סטודיו' }, { u: -10.16, v: 0.015, nu: 0, nv: -1, z: 2.5, w: 0.7, h: 0.7, art: 'round', text: 'סטודיו' }, { u: -3, v: 9.05, nu: 0, nv: -1, z: 2.22, w: 1.7, h: 0.2, art: 'kiosk', text: 'הגרלות' }, { u: 5.49, v: 5.585, nu: -0.6, nv: -0.8, z: 1, w: 0.56, h: 1.8, art: 'roll', text: 'ברוכים הבאים' },
  { u: -15.9, v: -9.74, nu: 0, nv: 1, z: 1.5, w: 0.26, h: 0.18, art: 'note', text: 'חדר מדרגות' }, { u: -17.57, v: -8.01, nu: 1, nv: 0, z: 1.45, w: 0.2, h: 0.26, art: 'number', text: '1' }, { u: -13.2, v: -7.84, nu: 0, nv: -1, z: 1.6, w: 0.34, h: 0.2, art: 'note', text: 'חדר חשמל' },
  // The boards on legs lean back a little.
  ...[[4.4, -7.2, 0, 1, 'rules'], [-12.5, -8.25, 0.9, -0.43, 'rules'], [-7.3, 7.9, -0.5, 0.87, 'dark']].flatMap(([u, v, nu, nv, art]) => [1, -1].map((k): Sign => ({ u: (u as number) + (nu as number) * k * 0.143, v: (v as number) + (nv as number) * k * 0.143, nu: (nu as number) * k, nv: (nv as number) * k, z: 0.62, w: 0.6, h: 0.94, art: art as Art, text: art === 'dark' ? 'פתוח' : 'שימו לב', small: u === 4.4 ? '#f1ece0' : '#e39a4c', lean: 0.2 }))),
];
