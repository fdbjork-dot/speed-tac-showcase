import test from 'node:test';
import assert from 'node:assert/strict';
import { createDetent, PITCH, LIMIT } from '../js/turret.js';

test('one pitch is one click, both ways, at any sample rate', () => {
  for (const parts of [1, 3, 16, 64]) for (const dir of [1, -1]) {
    const d = createDetent(); let clicks = 0;
    for (let i = 0; i < parts * 7; i++) clicks += d.push(dir * PITCH / parts + dir * 1e-9);
    d.release(); assert.equal(clicks, dir * 7); assert.equal(d.n, dir * 7);
  }
});
test('a thumb resting on the edge of a click does not chatter', () => {
  const d = createDetent(); let made = d.push(PITCH * 0.66); assert.equal(made, 1);
  for (let i = 0; i < 40; i++) made += Math.abs(d.push(i % 2 ? 3 : -3)); assert.equal(made, 1);
});
test('it leans before it lets go, drops back on release, and stops at the end', () => {
  const d = createDetent(); assert.equal(d.push(PITCH * 0.5), 0); assert.ok(d.lean > 0.1 && d.lean < 0.5);
  d.release(); assert.equal(d.lean, 0); d.push(1e6); assert.equal(d.n, LIMIT); assert.equal(d.push(NaN), 0);
  assert.equal(d.step(1), 0); assert.equal(d.step(-1), -1);
});
