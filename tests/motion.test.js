import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/notes.css", import.meta.url), "utf8");
const SPRINGS = { panel: [15, 0.78], retreat: [19, 1], follow: [22, 0.82], bounce: [25, 0.42] };

// Where a spring that starts at 0 and heads for 1 is after `seconds`.
function springAt(omega, zeta, seconds) {
  if (zeta === 1) return 1 - (1 + omega * seconds) * Math.exp(-omega * seconds);
  const damped = omega * Math.sqrt(1 - zeta ** 2);
  return 1 - Math.exp(-zeta * omega * seconds) * (Math.cos(damped * seconds) + ((zeta * omega) / damped) * Math.sin(damped * seconds));
}

for (const [name, [omega, zeta]] of Object.entries(SPRINGS)) {
  test(`the ${name} curve follows its spring and ends at rest`, () => {
    const points = css.match(new RegExp(`--spring-${name}: linear\\(([^)]*)\\)`))[1].split(",").map(Number);
    const seconds = Number(css.match(new RegExp(`--spring-${name}-time: (\\d+)ms`))[1]) / 1000;
    assert.equal(points[0], 0);
    assert.equal(points.at(-1), 1);
    points.forEach((point, index) => {
      const expected = springAt(omega, zeta, (seconds * index) / (points.length - 1));
      assert.ok(Math.abs(point - expected) < 0.006, `${name} at ${index}: ${point}, spring ${expected}`);
    });
  });
}
