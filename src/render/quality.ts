// One set of numbers per device class. Every system reads its limits here, so phones have a version from the start.
export interface Quality {
  phone: boolean;
  /** Texture and model file suffix. */
  suffix: '' | '_s';
  maxPixelRatio: number;
  shadow: { size: number; radius: number };
  /** Metres to which things are drawn: window frames and fences, street objects, tree models, tree pictures. */
  kits: number;
  props: number;
  treeNear: number;
  treeMid: number;
  treeFar: number;
  cards: number;
  /** Share of the houses and trees in the distance that are drawn. */
  farTrees: number;
  anisotropy: number;
}

const DESKTOP: Quality = {
  phone: false, suffix: '', maxPixelRatio: 1.5, shadow: { size: 4096, radius: 85 },
  kits: 130, props: 160, treeNear: 16, treeMid: 45, treeFar: 130, cards: 900, farTrees: 1, anisotropy: 8,
};
const PHONE: Quality = {
  phone: true, suffix: '_s', maxPixelRatio: 1.25, shadow: { size: 1536, radius: 38 },
  kits: 34, props: 70, treeNear: 0, treeMid: 0, treeFar: 22, cards: 420, farTrees: 0.4, anisotropy: 2,
};

export function pickQuality(): Quality {
  const ask = new URLSearchParams(location.search).get('quality');
  if (ask === 'phone') return PHONE;
  if (ask === 'desktop') return DESKTOP;
  const touch = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 1100;
  return touch ? PHONE : DESKTOP;
}
