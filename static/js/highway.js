// Detection of Langton's "highway": a periodic drift of an ant across the grid.
//
// This is the JavaScript counterpart of engine/highway.py and gives the same answers (a test checks
// it against the Python engine). The rule is the same: a period `p` is accepted when the most
// recent moves repeat every `p` steps, the repetition covers at least `repeats` periods and at
// least `minSteps` steps, and the ant does not end up where it started.
//
// One difference is deliberate. The Python detector looks at every single step, which costs about
// 200 comparisons per step. In the browser the engine can run hundreds of thousands of steps per
// frame, so this detector looks at the moves in batches, after each call to `advance`, and works
// out afterwards the exact step at which the Python detector would have fired.

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

export class HighwayDetector {
  constructor({ antIndex = 0, maxPeriod = 200, repeats = 3, minSteps = 300 } = {}) {
    if (!(antIndex >= 0 && maxPeriod >= 1 && repeats >= 2 && minSteps >= 1)) {
      throw new RangeError(
        "Invalid highway detector settings: antIndex >= 0, maxPeriod >= 1, repeats >= 2 and minSteps >= 1 are required.",
      );
    }
    this.antIndex = antIndex;
    this.maxPeriod = maxPeriod;
    // needed[p] = how long the periodic stretch must be to accept period p (index 0 unused)
    this.needed = Array.from({ length: maxPeriod + 1 }, (_, p) => Math.max(repeats * p, minSteps));
    // How many recent moves to remember: enough to recognise any stretch that could qualify.
    this.keep = Math.max(repeats * maxPeriod, minSteps) + maxPeriod + 8;
    this.tail = new Uint8Array(0); // the most recent moves of the watched ant
    this.observed = 0; // how many moves have been recorded so far
    this.log = new Uint8Array(0);
    this.buffer = new Uint8Array(0);
    /** `{ period, displacement: [dx, dy], detectedAt }` once a highway is found, else null. */
    this.highway = null;
  }

  /**
   * Run `steps` steps of `simulation`, watching the moves of one ant.
   * Returns the highway as soon as one has been found (the same object on later calls), or null.
   * Once a highway is found the detector stops looking and only runs the simulation.
   */
  advance(simulation, steps) {
    if (this.highway !== null) {
      simulation.run(steps);
      return this.highway;
    }
    if (this.log.length < steps) this.log = new Uint8Array(Math.max(steps, this.log.length * 2));
    const startSteps = simulation.steps;
    simulation.run(steps, this.log, this.antIndex);

    const length = this.tail.length + steps;
    if (this.buffer.length < length) {
      this.buffer = new Uint8Array(Math.max(length, this.buffer.length * 2));
    }
    this.buffer.set(this.tail, 0);
    this.buffer.set(this.log.subarray(0, steps), this.tail.length);

    this.highway = this.#look(length, steps, startSteps);

    const keep = Math.min(this.keep, length);
    this.tail = this.buffer.slice(length - keep, length);
    this.observed += steps;
    return this.highway;
  }

  #look(length, steps, startSteps) {
    const moves = this.buffer;
    const end = length - 1;
    const lastIndex = this.observed + steps - 1; // number of the last move recorded so far
    let best = null;
    for (let p = 1; p <= this.maxPeriod; p++) {
      // For how many consecutive moves, counting back from the end, equals the move p steps earlier?
      let i = end;
      while (i - p >= 0 && moves[i] === moves[i - p]) i--;
      const run = end - i;
      if (run + p < this.needed[p]) continue;

      let dx = 0;
      let dy = 0;
      for (let k = end - p + 1; k <= end; k++) {
        dx += DX[moves[k]];
        dy += DY[moves[k]];
      }
      if (dx === 0 && dy === 0) continue;

      // The move at which the stretch first became long enough, and so the step count at that time.
      const first = lastIndex - run + (this.needed[p] - p);
      if (best === null || first < best.first) {
        best = { first, period: p, displacement: [dx, dy] };
      }
    }
    if (best === null) return null;
    return {
      period: best.period,
      displacement: best.displacement,
      detectedAt: startSteps + (best.first - this.observed) + 1,
    };
  }
}
