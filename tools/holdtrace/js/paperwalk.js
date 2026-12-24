// Walking down to your own paper. Pure: where your eye is, second by second, and where the sheet lands on the
// screen from there. The page draws; js/zerolane.js renders the lane from the same eye so the two line up.
// Meters: x right, y up, z back toward you. The sheet hangs at (0, .30, -25). f = focal length in pixels.
import { DIST, EYE, CENTER, MOA } from './zerolane.js';
export const STAND_S = 1.1, WALK_S = 4.4, LEAN_S = 1.0, TOTAL_S = STAND_S + WALK_S + LEAN_S;
const M = DIST * Math.tan(MOA), mix = (a, b, u) => a + (b - a) * u, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (u) => u * u * (3 - 2 * u);
export const focalFor = (ppm) => ppm / Math.tan(MOA);          // the zoom you had behind the sight
// Where you end up: close enough that the group and the ring fill the clear part of the screen.
export function closeLook({ f, w, clearH, center, mark, ring = 6 }) {
  const wide = Math.abs(center.x - mark.x) + ring + 4, tall = Math.abs(center.y - mark.y) + ring + 4, ppm = clamp(Math.min(w * 0.94 / wide, clearH * 0.94 / tall), 9, 30);
  return { d: f * M / ppm, x: -(center.x + mark.x) / 2 * M, y: CENTER + (center.y + mark.y) / 2 * M };
}
// t seconds in. from: { f, py } behind the rifle; f1: walking focal length; end: closeLook(); w, h, eyeY: the screen and the row the look ends on.
export function walkPose(t, { from, f1, end, w, h, eyeY }) {
  const s = ease(clamp(t / STAND_S)), k = clamp((t - STAND_S * 0.7) / (WALK_S + STAND_S * 0.3)), go = ease(k), l = ease(clamp((t - STAND_S - WALK_S) / LEAN_S));
  const f = Math.exp(mix(Math.log(from.f), Math.log(f1), s)), near = 1.15;                      // you stop an arm and a bit away, then lean in
  const z = mix(mix(-0.02, -DIST + near, go), -DIST + end.d, l), y = mix(mix(EYE, 1.66, s), end.y, ease(clamp((t - STAND_S - WALK_S * 0.72) / (WALK_S * 0.28 + LEAN_S)))), x = mix(0.55 * Math.sin(Math.PI * clamp(k * 1.6)) * s, end.x, l), d = z + DIST;
  // The spot you look at slides from the middle of the sheet to the middle of what matters, and stays in the clear part of the screen.
  const fx = mix(0, end.x, l), fy = mix(CENTER, end.y, l), drop = (y - fy) * f / d, row = mix(mix(from.py, h * 0.40 + Math.min(drop, h * 0.14), s), eyeY, ease(clamp((t - STAND_S - WALK_S * 0.8) / (WALK_S * 0.2 + LEAN_S))));
  const ppm = f * M / d, px = w / 2 - fx * f / d, py = row + (fy - CENTER) * f / d;
  return { x, y, z, d, f, ppm, px, py, step: k > 0 && k < 1 ? go * (DIST - near) : -1 };
}
