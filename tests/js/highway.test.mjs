// Checks that static/js/highway.js finds the same highways as the Python detector
// (tests/fixtures/engine_parity.json), whatever the size of the batches it is fed.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { Simulation } from "../../static/js/engine.js";
import { HighwayDetector } from "../../static/js/highway.js";

const fixture = JSON.parse(
  readFileSync(new URL("../fixtures/engine_parity.json", import.meta.url), "utf8"),
);

/** Same shape as the fixture: period, displacement and the step at which it was found. */
const asFixture = (highway) =>
  highway && {
    period: highway.period,
    displacement: highway.displacement,
    detected_at: highway.detectedAt,
  };

function newSimulation(spec) {
  return new Simulation({
    width: spec.width,
    height: spec.height,
    rule: spec.rule,
    ants: spec.ants,
  });
}

/** Runs a case in batches of `batch` steps through the detector. */
function runWithDetector(spec, batch) {
  const simulation = newSimulation(spec);
  const detector = new HighwayDetector();
  for (let done = 0; done < spec.steps; done += batch) {
    detector.advance(simulation, Math.min(batch, spec.steps - done));
  }
  return { simulation, highway: detector.highway };
}

for (const spec of fixture.cases.filter((c) => c.watch_highway)) {
  test(`highway: ${spec.name}`, () => {
    const expected = fixture.results[spec.name].highway;
    // The answer must not depend on how the steps are grouped into batches.
    for (const batch of [1, 7, 513, spec.steps]) {
      const { simulation, highway } = runWithDetector(spec, batch);
      assert.deepEqual(asFixture(highway), expected, `batches of ${batch} steps`);
      assert.equal(simulation.steps, spec.steps);
    }
  });
}

test("watching the ant does not change the simulation", () => {
  const spec = fixture.cases[0];
  const watched = runWithDetector(spec, 1000).simulation;
  const plain = newSimulation(spec);
  plain.run(spec.steps);
  assert.deepEqual(watched.cells, plain.cells);
  assert.deepEqual(watched.ants, plain.ants);
});

test("once a highway is found the detector keeps reporting the same one", () => {
  const simulation = new Simulation({ width: 50, height: 50, rule: "NN" });
  const detector = new HighwayDetector();
  const first = detector.advance(simulation, 400);
  assert.equal(first.detectedAt, 300);
  assert.equal(detector.advance(simulation, 100), first);
  assert.equal(simulation.steps, 500);
});

test("steps already taken before the detector started are counted in detectedAt", () => {
  const simulation = new Simulation({ width: 50, height: 50, rule: "NN" });
  simulation.run(10);
  const detector = new HighwayDetector();
  assert.equal(detector.advance(simulation, 1000).detectedAt, 310);
});

test("a detector that only ever sees closed loops finds nothing", () => {
  const simulation = new Simulation({ width: 50, height: 50, rule: "RR" });
  const detector = new HighwayDetector();
  for (let i = 0; i < 40; i++) detector.advance(simulation, 100);
  assert.equal(detector.highway, null);
});

test("invalid detector settings are rejected", () => {
  for (const settings of [{ maxPeriod: 0 }, { repeats: 1 }, { minSteps: 0 }, { antIndex: -1 }]) {
    assert.throws(() => new HighwayDetector(settings), RangeError);
  }
});
