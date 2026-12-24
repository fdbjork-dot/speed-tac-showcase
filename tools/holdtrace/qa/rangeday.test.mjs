import test from 'node:test';
import assert from 'node:assert/strict';
import { createMagFeel, ROUNDS } from '../js/rangeday.js';

test('every round takes a longer push than the last, and ten fill it', () => {
  const m = createMagFeel(); let last = 0;
  while (!m.full) { const n = m.n; assert.ok(m.need > last); last = m.need; let px = 0; while (m.n === n) { m.push(1); px++; } assert.equal(px, Math.ceil(last)); }
  assert.equal(m.n, ROUNDS); assert.equal(m.push(999), false); assert.equal(m.n, ROUNDS);
});
test('letting go early springs back, and one long swipe never loads two', () => {
  const m = createMagFeel(); m.push(30); assert.ok(m.depth > 0 && m.depth < 1); assert.equal(m.release(), true); assert.equal(m.depth, 0); assert.equal(m.n, 0);
  assert.equal(m.push(5000), true); assert.equal(m.n, 1); assert.equal(m.depth, 0); assert.equal(m.push(NaN), false); m.push(-50); assert.equal(m.depth, 0);
});
test('the safety brief: four short rules in plain words, no official claim', async () => { const { RULES } = await import('../js/rangeday.js'); assert.equal(RULES.length, 4); for (const [a, b, c] of RULES) { assert.ok(a.length <= 16 && b.length <= 24 && c.length <= 52, a); assert.ok(!/official|army|—/i.test(a + b + c)); } });
