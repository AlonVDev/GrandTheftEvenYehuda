// The year and the weather of Even Yehuda: what grows, falls and blooms on a day of the year, and what weather a month brings.
// Pure numbers. Month averages are those of the Sharon coast as we remember them from published climate tables (Israel Meteorological Service, 1991-2020): estimates, to be checked.

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export const SEASONS: Season[] = ['winter', 'spring', 'summer', 'autumn'];
export type Sky = 'clear' | 'cloudy' | 'rain' | 'storm' | 'dust' | 'haze';

/** January first: warmest and coldest hour of an average day in °C, days with rain, share of the sky with clouds, days with dust from the desert. */
export const MONTHS: { warm: number; cold: number; rain: number; cloud: number; dust: number }[] = [
  { warm: 17.5, cold: 8.5, rain: 12, cloud: 0.5, dust: 1 }, { warm: 18, cold: 8.5, rain: 10, cloud: 0.48, dust: 1.5 }, { warm: 20, cold: 10, rain: 8, cloud: 0.43, dust: 2.5 },
  { warm: 23.5, cold: 12.5, rain: 3, cloud: 0.36, dust: 3 }, { warm: 26, cold: 15.5, rain: 1, cloud: 0.27, dust: 2.5 }, { warm: 28.5, cold: 19, rain: 0, cloud: 0.16, dust: 0.5 },
  { warm: 30.5, cold: 21.5, rain: 0, cloud: 0.18, dust: 0 }, { warm: 31, cold: 22, rain: 0, cloud: 0.19, dust: 0 }, { warm: 30, cold: 20.5, rain: 0.3, cloud: 0.18, dust: 0.7 },
  { warm: 28, cold: 17, rain: 3, cloud: 0.28, dust: 2.5 }, { warm: 24, cold: 13, rain: 7, cloud: 0.38, dust: 2 }, { warm: 19.5, cold: 10, rain: 11, cloud: 0.46, dust: 1 },
];
const YEAR = 365.25;
/** Day of the year, 0 to 365. */
export const dayOf = (d: Date) => (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 864e5;
/** The middle of each season, for somebody who picks one: late January, late March, late July, late November. */
export const DAY: Record<Season, number> = { winter: 27, spring: 84, summer: 205, autumn: 329 };
export const monthOf = (day: number) => Math.floor((((day % YEAR) + YEAR) % YEAR) / (YEAR / 12));
export const seasonOf = (day: number): Season => { const m = monthOf(day); return m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 9 ? 'summer' : 'autumn'; };

/** A value over the year, given as [day, value] in order; it runs round new year. */
function over(day: number, list: readonly (readonly [number, number])[]): number {
  const n = list.length; let i = list.findIndex(([d]) => d > day); if (i < 0) i = 0;
  const a = list[(i + n - 1) % n], b = list[i], long = (b[0] - a[0] + YEAR) % YEAR || YEAR, k = ((day - a[0] + YEAR) % YEAR) / long, s = k * k * (3 - 2 * k);
  return a[1] + (b[1] - a[1]) * s;
}

export interface Growth { /** Wild grass and weeds: 0 straw, 1 fresh green. */ grass: number; /** Flowers in meadows and gardens. */ flowers: number; /** Dust on everything after months without rain. */ dust: number }
export const growthAt = (day: number): Growth => ({
  grass: over(day, [[15, 0.9], [60, 1], [95, 0.85], [125, 0.3], [150, 0.04], [290, 0], [325, 0.18], [345, 0.55]]),
  flowers: over(day, [[10, 0.12], [45, 0.6], [75, 1], [105, 0.75], [140, 0.2], [180, 0.06], [330, 0.02]]),
  dust: over(day, [[20, 0], [110, 0.1], [180, 0.5], [285, 1], [330, 0.45], [350, 0.05]]),
});

/** How full a crown is, how far its leaves have turned, and how full of blossom it is, 0 to 1 each. */
export interface Crown { leaves: number; turned: number; blossom: number }
const EVERGREEN: Crown = { leaves: 1, turned: 0, blossom: 0 };
/** The kinds that change over the year, as they do on the coastal plain; every other kind stays green. */
const CHANGES: Record<string, (day: number) => Crown> = {
  // Cherry plum: bare at midwinter, white and pink in February before its dark leaves come.
  plum: (d) => ({ leaves: over(d, [[10, 0], [50, 0.1], [78, 1], [318, 1], [345, 0.25], [360, 0]]), turned: over(d, [[20, 0], [290, 0], [325, 0.8], [350, 1]]), blossom: over(d, [[28, 0], [45, 1], [58, 0.9], [76, 0]]) }),
  // Jacaranda: turns yellow late in winter, stands thin in April and goes purple in May and June.
  jacaranda: (d) => ({ leaves: over(d, [[45, 1], [85, 0.3], [115, 0.25], [150, 0.85], [170, 1]]), turned: over(d, [[20, 0], [70, 0.8], [100, 0.9], [125, 0]]), blossom: over(d, [[118, 0], [138, 1], [160, 0.85], [182, 0]]) }),
  // Royal poinciana: thin in early spring, red all over from May to July.
  poinciana: (d) => ({ leaves: over(d, [[60, 1], [95, 0.35], [125, 0.4], [155, 0.95], [170, 1]]), turned: over(d, [[30, 0], [85, 0.7], [110, 0.6], [130, 0]]), blossom: over(d, [[130, 0], [150, 1], [185, 0.8], [215, 0]]) }),
  // Golden shower tree: half bare in spring, hung with yellow from late May into August.
  cassia: (d) => ({ leaves: over(d, [[60, 1], [105, 0.5], [140, 0.4], [175, 0.85], [215, 1]]), turned: over(d, [[50, 0], [100, 0.6], [120, 0.3], [140, 0]]), blossom: over(d, [[138, 0], [162, 1], [205, 0.7], [235, 0]]) }),
  mulberry: (d) => ({ leaves: over(d, [[60, 0], [88, 1], [322, 1], [346, 0.45], [362, 0]]), turned: over(d, [[60, 0], [300, 0], [335, 0.95], [355, 1]]), blossom: 0 }),
  pomegranate: (d) => ({ leaves: over(d, [[55, 0.05], [85, 1], [320, 1], [350, 0.35], [364, 0.05]]), turned: over(d, [[60, 0], [295, 0], [328, 1], [355, 1]]), blossom: 0 }),
  autumn: (d) => ({ leaves: over(d, [[5, 0.12], [20, 0], [62, 0], [90, 1], [325, 1], [350, 0.55]]), turned: over(d, [[60, 0], [290, 0], [330, 0.9], [355, 1]]), blossom: 0 }),
  bare: (d) => ({ leaves: over(d, [[55, 0], [84, 1], [315, 1], [338, 0.5], [355, 0]]), turned: over(d, [[60, 0], [285, 0], [320, 0.9], [350, 1]]), blossom: 0 }),
};
export const crownAt = (kind: string, day: number): Crown => CHANGES[kind]?.(day) ?? EVERGREEN;
export const changing = Object.keys(CHANGES);

/** °C at an hour: coldest before sunrise, warmest early in the afternoon. Dust days are hot, rain days cool. */
export function warmth(day: number, hour: number, sky: Sky): number {
  const m = MONTHS[monthOf(day)], k = 0.5 - 0.5 * Math.cos((((hour - 5 + 24) % 24) / 24) ** 0.85 * 2 * Math.PI), t = m.cold + (m.warm - m.cold) * k;
  return t + (sky === 'dust' ? 7 * k + 1 : sky === 'rain' || sky === 'storm' ? -3 * k : 0);
}

export interface Chance { sky: Sky; share: number }
/** What the next hours may bring, as shares that add up to one. A day with rain is not wet all day long: half of its hours count. */
export function chances(day: number, hour: number): Chance[] {
  const m = MONTHS[monthOf(day)], wet = (m.rain / 30) * 0.55, storm = wet * (m.rain > 9 ? 0.25 : m.rain > 2 ? 0.16 : 0), dust = m.dust / 30, warm = m.rain < 2;
  const haze = hour > 4 && hour < 9 ? (warm ? 0.45 : 0.2) : 0, rest = 1 - wet - dust, cloudy = rest * (1 - haze) * m.cloud;
  return [{ sky: 'rain', share: wet - storm }, { sky: 'storm', share: storm }, { sky: 'dust', share: dust }, { sky: 'haze', share: rest * haze }, { sky: 'cloudy', share: cloudy }, { sky: 'clear', share: rest * (1 - haze) - cloudy }];
}
/** `r` is 0..1. */
export function pickSky(day: number, hour: number, r: number): Sky { for (const c of chances(day, hour)) if ((r -= c.share) < 0) return c.sky; return 'clear'; }

/** The weather codes of the World Meteorological Organization, as weather services send them. */
export function skyOfCode(code: number, cloud: number): { sky: Sky; rain: number } {
  if (code >= 95) return { sky: 'storm', rain: 1 };
  if (code === 65 || code === 67 || code === 82) return { sky: 'rain', rain: 1 };
  if (code === 63 || code === 66 || code === 81) return { sky: 'rain', rain: 0.65 };
  if (code >= 51) return { sky: 'rain', rain: code < 60 ? 0.25 : 0.4 };
  if (code >= 40) return { sky: 'haze', rain: 0 };
  return { sky: cloud > 60 ? 'cloudy' : 'clear', rain: 0 };
}
