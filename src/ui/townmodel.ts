// What the maps ask of the 3D town. The maps draw names, blips and buttons over it and never see how it is made.

/** Where a map looks from: the point in its middle (x east, y south), metres away from it, turn as the game's camera and tilt from flat, radians. */
export interface Eye { x: number; y: number; distance: number; yaw: number; pitch: number }

/** The last picture that was drawn, in CSS pixels of its own frame. */
export interface Lens {
  /** Screen place of a point `up` metres over the land, or null when it lies behind the eye. The array is reused. */
  project(x: number, y: number, up?: number): readonly [number, number] | null;
  /** The place on the land under a screen point. */
  pick(px: number, py: number): readonly [number, number] | null;
}

export interface TownModel {
  readonly big: Lens;
  readonly mini: Lens;
  /** The small map is drawn again every so many frames. */
  readonly every: number;
  /** Draws the town on the whole screen. True while something is still loading into the picture. */
  drawBig(eye: Eye): boolean;
  /** Draws the small map anew; it stays at `frame` until the next call. */
  drawMini(eye: Eye, frame: DOMRect): void;
  hideMini(): void;
  /** The drawn map of the whole town, laid over the land. */
  setTown(picture: HTMLCanvasElement, x0: number, y0: number, x1: number, y1: number): void;
  /** A sharper drawn map of a square, `metres` wide round x, y. */
  setSheet(picture: HTMLCanvasElement, x: number, y: number, metres: number): void;
}
