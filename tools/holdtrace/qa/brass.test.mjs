import test from 'node:test';
import assert from 'node:assert/strict';
import { createPile, CASE } from '../js/brasspile.js';

for (const [count, w] of [[1, 340], [18, 340], [40, 340], [40, 262], [40, 700]]) test(`${count} cases in ${w} px settle, stay in the tray and do not sink into each other`, () => {
  const p = createPile({ count, w, h: 150, seed: count + w }); let landed = 0, n = 0; while (!p.done && n < 120 * 15) { p.step(() => landed++); n++; }
  assert.equal(p.cases.length, count); assert.equal(landed, count); assert.ok(n < 120 * 14, 'comes to rest by itself');
  for (const c of p.cases) { for (const q of [c.a, c.b]) { assert.ok(q.x > 0 && q.x < w && q.y < 150 && q.y > 0, `out of the tray ${q.x} ${q.y}`); } const d = Math.hypot(c.a.x - c.b.x, c.a.y - c.b.y); assert.ok(Math.abs(d - (CASE.len - 2 * CASE.r)) < 3, `length ${d}`); }
  let worst = 0; const pts = (c) => [0, 0.25, 0.5, 0.75, 1].map((u) => [c.a.x + (c.b.x - c.a.x) * u, c.a.y + (c.b.y - c.a.y) * u]);
  for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) for (const a of pts(p.cases[i])) for (const b of pts(p.cases[j])) worst = Math.max(worst, 2 * CASE.r - Math.hypot(a[0] - b[0], a[1] - b[1]));
  assert.ok(worst < CASE.r * 0.9, `overlap ${worst}`);
});
test('the same run always makes the same pile', () => { const go = () => { const p = createPile({ count: 12, w: 340, h: 150, seed: 5 }); for (let i = 0; i < 900; i++) p.step(); return p.cases.map((c) => c.a.x.toFixed(3)).join(); }; assert.equal(go(), go()); });
