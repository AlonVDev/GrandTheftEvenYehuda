// What the player asks for in a frame, whatever it is asked with.
export interface Actions {
  /** Walking direction, or steering and gas in a car, -1..1. */
  moveX: number; moveY: number;
  /** Radians this frame. */
  lookX: number; lookY: number;
  /** A blow, a kick, and down or up again. */ hit: boolean; kick: boolean; duck: boolean;
  zoom: number; run: boolean; jump: boolean; jumpHeld: boolean;
  /** Get in or out of a car. */
  use: boolean;
  /** Debug mode: start or stop flying, and go down while flying. */
  fly: boolean; sink: boolean;
  /** Open or shut the part of a car you stand at; at the wheel, the glovebox. */
  open: boolean;
  /** Out of your own eyes, or from behind. */
  view: boolean;
  /** Open or close the big map. */
  map: boolean;
  /** On to the next part of the day. */
  later: boolean;
}

export const NO_ACTIONS: Actions = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, hit: false, kick: false, duck: false, zoom: 0, run: false, jump: false, jumpHeld: false, use: false, fly: false, sink: false, view: false, map: false, open: false, later: false };
