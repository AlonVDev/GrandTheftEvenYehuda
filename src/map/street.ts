// Addresses of Google's own Street View. The page only shows it: no picture or fact from it is kept.
/** Google shows the closest panorama within this many metres; a house in the middle of a block is further than its default of 50. */
const REACH = 100;
const place = (lat: number, lon: number) => `${lat.toFixed(6)},${lon.toFixed(6)}`;

/** Opens Google Maps in a new tab; needs no key. */
export const streetLink = (lat: number, lon: number) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${place(lat, lon)}`;

/** For a frame in the page (Maps Embed API); null without a key. */
export const streetFrame = (key: string | undefined, lat: number, lon: number, lang: string) =>
  key ? `https://www.google.com/maps/embed/v1/streetview?${new URLSearchParams({ key, location: place(lat, lon), radius: String(REACH), source: 'outdoor', language: lang })}` : null;
