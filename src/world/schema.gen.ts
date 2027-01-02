// Written by tools/schema.mjs from data/schema. Do not edit.
export interface Landmark {
  name: string;
  at: number[];
  ring: number[][];
  pit: number[][];
  pitFloor: number;
  street: number;
}
/** What tiles exist and what stands out: public/world/index.json */
export interface WorldIndex {
  size: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  tiles: number[][];
  treeKinds: string[];
  /** x, y, heading */
  spawn: number[];
  landmarks: Landmark[];
}
/** A blue board on a post; dx dy is the direction of the street */
export interface StreetName {
  name: string;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
}
/** A house number with its street, on the wall; nx ny looks away from the wall */
export interface Plate {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  number: string;
  street: string;
}
export type Numbers = number[];
export interface Heights {
  step: number;
  n: number;
  cm: string;
}
/** One byte per cell with a border of one: 0 none, 1 lawn, 2 dry grass, 3 sand, 4 dark soil, 5 paving, 6 garden trees, 7 red soil */
export interface Cover {
  step: number;
  n: number;
  classes: string;
}
export interface Layer {
  count: number;
  pos: string;
  nrm: string;
  idx: string;
  wide: boolean;
  turn?: string;
  /** Colour of every corner, three bytes */
  col?: string;
}
export interface Building {
  id: number;
  kind: string;
  floors: number;
  ring: Numbers[];
  low: number;
  base: number;
  top: number;
  /** 0 flat, 1 hip, 4 rises from every edge, 5 made of wings, 6 a thin sheet over the walls */
  roof: 0 | 1 | 4 | 5 | 6;
  facade: string;
  material: "plaster" | "stone" | "wood";
  wall: string;
  roofColor: string;
  /** Small things on the walls: edge, metres along and above the floor, which one (model part_*) */
  parts?: (number | string)[][];
  /** edge, metres along it, centre above the floor, width, height, kit name, shop, or open for a passage without a door, how far the shutter is down 0..1 */
  openings: (number | string)[][];
  /** Stair rooms on a flat roof: x, y, width, depth, direction */
  rooms?: Numbers[];
  /** Solar panels on the roof: x, y, direction */
  solar?: Numbers[];
  /** Wood or stone on a stretch of wall: edge, from, to, surface, colour */
  panels?: (number | string)[][];
  /** A pergola stands in front of the door */
  pergola?: boolean;
  /** Another building that is part of this house inside */
  with?: number;
  /** Stretches without a wall, where a part of the same house stands: edge, from, to, height above the floor where the wall begins */
  joined?: Numbers[];
  posSource: string;
  annex?: boolean;
  /** Colour of the window frames where they are not the usual ones */
  frame?: string;
  doorColor?: string;
  door?: Numbers;
  /** x, y, outward direction, ground height in front, and where the steps go when there is no room ahead: 1 or -1 along the wall, 2 nowhere */
  doorAt?: Numbers;
  rect?: Numbers;
  wings?: Numbers[];
  pits?: Numbers[];
}
export interface Fence {
  kind: "front" | "side" | "rear";
  wall?: "plaster" | "stone" | "rubble";
  h: number;
  panel?: "rail" | "slat" | "mesh" | "reed" | "picket";
  ph?: number;
  /** Plants that hang over the top: leaves, or in flower */
  climber?: "leaf" | "pink" | "purple";
  hedge?: number;
  color: string;
  tint: string;
  pts: Numbers[];
}
export interface Gate {
  at: Numbers;
  angle: number;
  wall?: "plaster" | "stone" | "rubble";
  h: number;
  panel?: "rail" | "slat" | "mesh" | "reed" | "picket";
  ph?: number;
  hedge?: number;
  color: string;
  tint: string;
}
export interface Shop {
  name: string;
  sub: string;
  category: string;
  bg: string;
  fg: string;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  w: number;
  /** height of the board, 0.82 when missing */
  h?: number;
  major: boolean;
  /** the board is a lamp: how much of a street lamp it throws on what stands round it; none when missing */
  lit?: number;
  source: string;
}
/** One 128 m square of the town, written by data/build/6_tiles.py. Metres, x east, y north, z up. Base64 fields hold little-endian numbers. */
export interface Tile {
  x0: number;
  y0: number;
  size: number;
  heights: Heights;
  cover: Cover;
  layers: Record<string, Layer>;
  /** ax ay az bx by bz, unit direction to the pavement or island, paint (0 plain, 1 red, 2 white, 3 yellow, 4 blue, 5 black) */
  kerbs: Numbers[];
  buildings: Building[];
  fences: Fence[];
  gates: Gate[];
  /** model name to [x, y, z, yaw, scale]; guard_rail: scale is its length, and rise per metre follows */
  props: Record<string, Numbers[]>;
  /** x, y, z, kind, width scale, height scale, yaw */
  trees: Numbers[];
  /** ax ay az bx by bz of both ends, sag in the middle, 1 for a thick twisted cable */
  wires: Numbers[];
  /** Ten bytes each: x, y, z as int16 cm from the tile corner (z above the sea), then a byte for turn, width and height in 3 %, and the kind (see world/build/plants.ts) */
  plants: string;
  /** x, y, z of the middle, direction, width, length, cell of the crack picture, mirrored (1 across, 2 along) */
  cracks: Numbers[];
  /** Speed bumps: x, y, direction of the street, both ends across it, ground height */
  bumps: Numbers[];
  names: StreetName[];
  plates: Plate[];
  /** x, y, z of the pole's foot, direction, width and height of the cloth, length of the pole, how far it leans */
  flags: Numbers[];
  /** By surface: x, y, z of the foot, length, width, height, direction of the length, colour, colour of the top where it differs */
  boxes: Record<string, (number | string)[][]>;
  /** Loose shapes by surface; cloth and goods are seen from both sides, goods (packs, fruit) only from near */
  shells: Record<string, Layer>;
  shops: Shop[];
}
export interface FarHouse {
  ring: Numbers[];
  low: number;
  top: number;
  roof: 0 | 1 | 4 | 5 | 6;
  wall: string;
  roofColor: string;
  stone?: boolean;
  rect?: Numbers;
  wings?: Numbers[];
  pits?: Numbers[];
  /** windows and doors, five numbers each: edge, then in 0.1 m the distance along it, the centre above `low`, width and height */
  holes: number[];
}
/** The whole town as seen from far away: public/world/far.json, written by data/build/far.py */
export interface FarTown {
  step: number;
  nx: number;
  ny: number;
  /** ground heights in cm, signed 16 bit, row by row from the south west, packed (see pack in data/build/far.py) */
  cm: string;
  /** packed, six per tree: x and y in 0.1 m from the south west corner, height in 5 cm steps above -100 m, kind, width and height scale in 1/100 */
  trees: string;
  /** houses by tile: "ix,iy" */
  tiles: Record<string, FarHouse[]>;
  /** garden walls and hedges by tile, packed, eight per band: x y of both ends in 0.1 m from the south west corner, foot at both ends in 5 cm steps above -500 m, height in 5 cm steps, colour */
  walls: Record<string, string>;
  wallColors: string[];
}
export interface PlanArea {
  kind: "field" | "grass" | "school" | "park" | "wood" | "cemetery" | "play" | "pitch" | "water";
  /** per shape its outline and then its holes */
  shapes: Numbers[][];
}
export interface PlanRoad {
  kind: "foot" | "street" | "main" | "highway";
  w: number;
  line: Numbers;
  name?: string;
}
export interface PlanMark {
  name: string;
  kind: string;
  x: number;
  y: number;
}
/** The town as a drawn map: public/world/plan.json, written by data/build/plan.py. Points are x, y in `unit` metres, the first from zero, every other one from the point before it. */
export interface TownPlan {
  unit: number;
  border: Numbers;
  areas: PlanArea[];
  roads: PlanRoad[];
  houses: Numbers[];
  /** the few places that are named on the map */
  marks: PlanMark[];
}
export interface PhotoRecord {
  /** short name, used once */
  id: string;
  from: "web" | "alon" | "amit";
  /** https address of the page it is on; needed for web */
  page: (string | null);
  title: string;
  /** as the page credits it, or unknown */
  author: string;
  /** as the page states it, or unknown */
  licence: string;
  /** https address of the licence text; needed for a copy of a photo from the web */
  licenceLink?: string;
  /** YYYY, YYYY-MM or YYYY-MM-DD; null when not known */
  taken: (string | null);
  /** YYYY-MM-DD */
  found: string;
  /** x, y of the camera in map metres */
  at: number[];
  /** degrees clockwise from north */
  heading: (number | null);
  /** how well the place is known */
  sure: "exact" | "near" | "guess";
  /** what proved the place */
  how: string;
  /** ids of the buildings it was used for */
  buildings: number[];
  /** what was changed or confirmed because of it, one fact each */
  used: string[];
  /** file in public/map/found/, only when the licence allows a copy */
  copy: (string | null);
}
/** Every ground photo or video the map was corrected from: data/photos.json, written by hand */
export interface PhotoList {
  note: string;
  photos: PhotoRecord[];
}
