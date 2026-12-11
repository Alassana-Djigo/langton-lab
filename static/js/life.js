// The maths of the "Life" mode: how the ant looks at a moment in the middle of a step.
//
// Nothing here touches the simulation. The engine decides a step first. These functions only say
// where the ant is, which way it faces, and how its legs and antennae are placed while it walks from
// one cell to the next.

export const LIFE_MAX_STEPS_PER_SECOND = 6; // faster than this, the ant is drawn the normal way
export const WALK_MS = 420; // the longest a step takes to walk, however slow the speed is

const TURN_END = 0.4; // the turn takes the first 40% of a step...
const WALK_START = 0.2; // ...and the walk starts at 20%, so the two overlap a little
const QUARTER = Math.PI / 2;
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

export const SWING = 0.26; // how far the legs swing, in radians (about 15 degrees)
export const SWAY = 0.12; // how far the antennae sway
export const WIGGLE = 0.04; // how much the body rocks from side to side

const clamp01 = (value) => Math.min(Math.max(value, 0), 1);

/** Starts and ends gently: 0 stays near 0, 1 stays near 1. */
export const smooth = (t) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

/** How far to turn, in radians, to go from heading `from` to heading `to` (0 north ... 3 west). */
export function turnAngle(from, to) {
  // The short way round. A U-turn goes clockwise.
  return [0, QUARTER, Math.PI, -QUARTER][(((to - from) % 4) + 4) % 4];
}

/**
 * Where the ant is, `progress` (0 to 1) of the way through a step.
 * `motion` holds the cell it started from and its heading before (`fromHeading`) and after
 * (`toHeading`) the step. Positions are in cells: the centre of a cell is (x + 0.5, y + 0.5).
 * `walk` goes from 0 to 1 while the ant crosses to the next cell.
 */
export function pose(motion, progress) {
  const turn = smooth(progress / TURN_END);
  const walk = smooth((progress - WALK_START) / (1 - WALK_START));
  return {
    x: motion.fromX + 0.5 + DX[motion.toHeading] * walk,
    y: motion.fromY + 0.5 + DY[motion.toHeading] * walk,
    angle: motion.fromHeading * QUARTER + turnAngle(motion.fromHeading, motion.toHeading) * turn,
    walk,
  };
}

/**
 * How the limbs are placed while the ant walks. Real ants walk on a tripod: three legs swing
 * forward while the other three push back (front-left, middle-right and hind-left together, then
 * the others). One stride is one whole turn of `walk`, and everything is level again at its end.
 */
export function gait(walk) {
  const wave = Math.sin(2 * Math.PI * walk);
  return {
    groupA: SWING * wave,
    groupB: -SWING * wave,
    antennae: SWAY * Math.sin(2 * Math.PI * walk + 1.2),
    wiggle: WIGGLE * wave,
  };
}

/** Mixes two "#rrggbb" colours: `t` of 0 gives `from`, 1 gives `to`. */
export function mixColours(from, to, t) {
  const a = Number.parseInt(from.slice(1), 16);
  const b = Number.parseInt(to.slice(1), 16);
  const channel = (shift) => {
    const start = (a >> shift) & 255;
    const end = (b >> shift) & 255;
    return Math.round(start + (end - start) * clamp01(t));
  };
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}
