// Tests the maths of the Life mode and the geometry of the moving legs, without a browser.

import assert from "node:assert/strict";
import test from "node:test";

import { ANT, ANTENNAE, LEGS, drawAnt } from "../../static/js/ant.js";
import { SWING, gait, mixColours, pose, smooth, turnAngle } from "../../static/js/life.js";

const QUARTER = Math.PI / 2;
const close = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-9, `${message ?? ""} ${a} vs ${b}`);

test("turning takes the short way round, and a U-turn goes clockwise", () => {
  for (let from = 0; from < 4; from++) {
    close(turnAngle(from, from), 0);
    close(turnAngle(from, (from + 1) % 4), QUARTER, "right");
    close(turnAngle(from, (from + 3) % 4), -QUARTER, "left");
    close(turnAngle(from, (from + 2) % 4), Math.PI, "back");
  }
});

test("smooth starts at 0, ends at 1 and never goes backwards", () => {
  assert.equal(smooth(-1), 0);
  assert.equal(smooth(2), 1);
  let previous = 0;
  for (let t = 0; t <= 1; t += 0.01) {
    assert.ok(smooth(t) >= previous);
    previous = smooth(t);
  }
});

test("at the start of a step the ant is where it was, at the end it is on the next cell", () => {
  for (let from = 0; from < 4; from++) {
    for (let to = 0; to < 4; to++) {
      const motion = { fromX: 10, fromY: 20, fromHeading: from, toHeading: to };
      const start = pose(motion, 0);
      close(start.x, 10.5);
      close(start.y, 20.5);
      close(Math.cos(start.angle), Math.cos(from * QUARTER));
      close(Math.sin(start.angle), Math.sin(from * QUARTER));

      const end = pose(motion, 1);
      close(end.x, 10.5 + [0, 1, 0, -1][to]);
      close(end.y, 20.5 + [-1, 0, 1, 0][to]);
      close(Math.cos(end.angle), Math.cos(to * QUARTER));
      close(Math.sin(end.angle), Math.sin(to * QUARTER));
    }
  }
});

test("the ant turns before it walks, and never walks backwards", () => {
  const motion = { fromX: 5, fromY: 5, fromHeading: 0, toHeading: 1 };
  assert.equal(pose(motion, 0.1).walk, 0, "still turning on the spot");
  let previousX = 0;
  for (let p = 0; p <= 1; p += 0.02) {
    const { x } = pose(motion, p);
    assert.ok(x >= previousX - 1e-12);
    previousX = x;
  }
});

test("the legs swing in two groups that always move opposite ways", () => {
  for (let walk = 0; walk <= 1; walk += 0.05) {
    const { groupA, groupB } = gait(walk);
    close(groupA, -groupB);
    assert.ok(Math.abs(groupA) <= SWING + 1e-12);
  }
});

test("everything is level when a stride starts, in the middle and when it ends", () => {
  for (const walk of [0, 0.5, 1]) {
    close(gait(walk).groupA, 0, `walk ${walk}`);
  }
  close(gait(0).antennae, gait(1).antennae, "antennae agree at both ends of a stride");
});

test("the six legs are the legs of the static drawing", () => {
  const segments = (text) => text.split("M").filter(Boolean).map((part) => part.split("L"));
  const key = (points) => points.map((p) => p.join(" ")).join(" > ");
  const fromDrawing = (text) => segments(text).map((points) => points.map((p) => p.trim()).join(" > ")).sort();

  assert.equal(LEGS.length, 6);
  const femurs = LEGS.map((leg) => key([leg.hip, leg.knee])).sort();
  const tibias = LEGS.map((leg) => key([leg.knee, leg.foot, leg.tip])).sort();
  assert.deepEqual(femurs, fromDrawing(ANT.femur));
  assert.deepEqual(tibias, fromDrawing(ANT.tibia));
});

test("the legs walk on a tripod: front-left, middle-right and hind-left together", () => {
  const row = (leg) => (leg.hip[1] < 40 ? "front" : leg.hip[1] < 47 ? "middle" : "hind");
  const names = (group) => LEGS.filter((leg) => leg.group === group).map((leg) => `${row(leg)}-${leg.side === -1 ? "left" : "right"}`).sort();
  assert.deepEqual(names(0), ["front-left", "hind-left", "middle-right"]);
  assert.deepEqual(names(1), ["front-right", "hind-right", "middle-left"]);
});

test("the antennae start where the static drawing starts them", () => {
  assert.equal(ANTENNAE.length, 2);
  assert.ok(ANT.feelers.includes("M47 13.4L41.6 5.2L34.4 2.6L29.4 5.6"));
  assert.ok(ANT.feelers.includes("M53 13.4L58.4 5.2L65.6 2.6L70.6 5.6"));
});

test("mixing colours", () => {
  assert.equal(mixColours("#000000", "#ffffff", 0), "rgb(0, 0, 0)");
  assert.equal(mixColours("#000000", "#ffffff", 1), "rgb(255, 255, 255)");
  assert.equal(mixColours("#ff0000", "#0000ff", 0.5), "rgb(128, 0, 128)");
});

test("a walking ant is drawn with its legs turned the way the gait says", () => {
  const rotations = [];
  const context = new Proxy({}, {
    get: (_t, name) => (name === "rotate" ? (angle) => rotations.push(angle) : () => {}),
    set: () => true,
  });
  globalThis.Path2D = class {};
  drawAnt(context, 0, 0, 0, 100, { fill: "#000", halo: "#fff" }, { groupA: 0.2, groupB: -0.2, antennae: 0 });
  const legTurns = rotations.filter((angle) => Math.abs(Math.abs(angle) - 0.2) < 1e-9);
  // Two passes (outline, then the ant), six legs each: forward legs and backward legs turn opposite ways.
  assert.equal(legTurns.length, 12);
  assert.equal(legTurns.filter((angle) => angle > 0).length, 8);
  assert.equal(legTurns.filter((angle) => angle < 0).length, 4);
});
