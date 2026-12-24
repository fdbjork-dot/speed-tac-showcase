import test from 'node:test';
import assert from 'node:assert/strict';
import { fovFor, ppmAt, DIST, MOA } from '../js/zerolane.js';
import { ZERO } from '../../../js/engine/index.js';

test('the lane is 25 meters and its scale matches the engine', () => {
  assert.ok(Math.abs(DIST - ZERO.distance_yd * 0.9144) < 0.02);
  for (const h of [390, 618, 700]) for (const ppm of [1.5, 5, 7.6, 12]) assert.ok(Math.abs(ppmAt(h, fovFor(h, ppm)) / ppm - 1) < 1e-9);
  // One MOA at 25 m drawn through that field of view is ppm pixels tall.
  const h = 618, ppm = 6, m = DIST * Math.tan(MOA), px = m / (2 * DIST * Math.tan(fovFor(h, ppm) * Math.PI / 360)) * h; assert.ok(Math.abs(px - ppm) < 1e-6);
  // A letter size sheet: 31 by 40 MOA is about 8.9 by 11.5 inches out there.
  assert.ok(Math.abs(2 * ZERO.paper_half_width_moa * m / 0.0254 - 8.9) < 0.2);
});
