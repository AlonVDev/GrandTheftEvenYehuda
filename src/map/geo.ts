// Between the map frame (metres from the origin, x east, y north) and satellite tiles. Pure math.
const ORIGIN = { lat: 32.268, lon: 34.88 };
const RAD = Math.PI / 180, SIN2 = Math.sin(ORIGIN.lat * RAD) ** 2, COS = Math.cos(ORIGIN.lat * RAD), TAN = Math.tan(ORIGIN.lat * RAD);
const AXIS = 6378137, E2 = 0.00669437999014;
/** Radii of the earth's curve at the origin: along the meridian, and across it. */
const MERIDIAN = (AXIS * (1 - E2)) / (1 - E2 * SIN2) ** 1.5, ACROSS = AXIS / Math.sqrt(1 - E2 * SIN2);

/** Transverse Mercator about the origin, short form: within a few centimetres over the town. */
export function toMetres(lon: number, lat: number): [number, number] {
  const dLon = (lon - ORIGIN.lon) * RAD, dLat = (lat - ORIGIN.lat) * RAD;
  return [ACROSS * COS * dLon * (1 - TAN * dLat), MERIDIAN * dLat + (ACROSS * COS * COS * TAN * dLon * dLon) / 2];
}

export function toLonLat(x: number, y: number): [number, number] {
  const dLat = (y - (TAN * x * x) / (2 * ACROSS)) / MERIDIAN;
  return [ORIGIN.lon + x / (ACROSS * COS * (1 - TAN * dLat)) / RAD, ORIGIN.lat + dLat / RAD];
}

/** Position in web tiles, with fractions; y grows to the south. */
export function lonLatToTile(lon: number, lat: number, zoom: number): [number, number] {
  const n = 2 ** zoom;
  return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2) * n];
}

/** The north-west corner of a tile, in map metres. */
export function tileCorner(x: number, y: number, zoom: number): [number, number] {
  const n = 2 ** zoom;
  return toMetres((x / n) * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) / RAD);
}
