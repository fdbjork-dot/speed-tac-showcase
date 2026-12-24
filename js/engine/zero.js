// Speed-Tac Simulation Engine — zeroing.
// A zero is an angle: how far the line of sight is tilted from the ballistics table's
// reference alignment. Every shot at every distance is shifted by that angle, which is
// why a bad zero at 25 m becomes a miss at 300.
import { ZERO, ZERO_SCHEMES, DEFAULT_ZERO_SCHEME } from './catalog.js';
import { clamp, createSeededRng, hashString } from './util.js';
import { evaluateExternalBallistics } from './range.js';

// Angle (MOA, + = impacts move up) that makes point of aim = point of impact at the scheme's distance.
export function schemeOffsetMoa(schemeId, muzzleVelFps) {
  const scheme = ZERO_SCHEMES[schemeId] || ZERO_SCHEMES[DEFAULT_ZERO_SCHEME];
  return -evaluateExternalBallistics(scheme.poa_poi_yd, muzzleVelFps).dropMoa;
}

// A perfectly zeroed rifle for a scheme. The app starts here ("factory zero").
export function perfectZero(stats, schemeId = DEFAULT_ZERO_SCHEME) {
  return {
    scheme: ZERO_SCHEMES[schemeId] ? schemeId : DEFAULT_ZERO_SCHEME,
    opticId: stats.parts.optic.id,
    clickMoa: stats.parts.optic.click_moa,
    errorXMoa: 0, errorYMoa: 0, clicksX: 0, clicksY: 0,
    boresighted: true, confirmed: true, roundsFired: 0, groupsFired: 0, factory: true,
  };
}

// A freshly mounted optic: the sights are off by an unknown amount until the shooter fixes it.
export function unzeroedState(stats, schemeId, seedSalt = 'zero') {
  const rng = createSeededRng(hashString(`${stats.parts.optic.id}|${stats.parts.barrel.id}|${schemeId}|${seedSalt}`));
  const ang = rng() * Math.PI * 2;
  const mag = (0.45 + 0.55 * rng()) * ZERO.unboresighted_error_moa;
  return {
    ...perfectZero(stats, schemeId),
    errorXMoa: Math.cos(ang) * mag,
    errorYMoa: Math.sin(ang) * mag,
    boresighted: false, confirmed: false, factory: false,
  };
}

// Laser boresight: gets the sights close enough to hit paper. It does not zero the rifle.
export function applyBoresight(zero) {
  if (zero.boresighted) return zero;
  const mag = Math.hypot(zero.errorXMoa, zero.errorYMoa) || 1;
  const scale = Math.min(1, (ZERO.boresighted_error_moa * 0.8) / mag);
  return { ...zero, errorXMoa: zero.errorXMoa * scale, errorYMoa: zero.errorYMoa * scale, boresighted: true };
}

// Turn the turrets. + clicksY = UP, + clicksX = toward +X (the same sign the shot math uses).
export function applyClicks(zero, dClicksX, dClicksY) {
  return {
    ...zero,
    clicksX: zero.clicksX + Math.round(dClicksX),
    clicksY: zero.clicksY + Math.round(dClicksY),
    confirmed: false,
  };
}

// The angular shift this zero adds to every shot (MOA).
export function zeroShiftMoa(zero, stats) {
  if (!zero) return { x: 0, y: 0 };
  return {
    x: zero.errorXMoa + zero.clicksX * zero.clickMoa,
    y: schemeOffsetMoa(zero.scheme, stats.muzzleVelFps) - schemeOffsetMoa(DEFAULT_ZERO_SCHEME, stats.muzzleVelFps)
      + zero.errorYMoa + zero.clicksY * zero.clickMoa,
  };
}

// How far the residual zero error is from perfect (MOA). 0 = perfectly zeroed for its scheme.
export function zeroErrorMoa(zero) {
  return Math.hypot(zero.errorXMoa + zero.clicksX * zero.clickMoa, zero.errorYMoa + zero.clicksY * zero.clickMoa);
}

// Where a correctly zeroed rifle prints on the 25 m target, relative to the point of aim (MOA).
// This is the "zero offset mark" the group should be moved onto.
// Where the main aim point sits when the scheme's 25 m aim point is on the diamond (MOA, + = up).
// 0 for every optic except the 4x chevron, whose 25 m aim point is the 300 m post.
export function zeroAimOffsetMoa(zero) {
  return { x: 0, y: (ZERO_SCHEMES[zero.scheme] || {}).aim25_below_tip_moa || 0 };
}

export function zeroTargetMarkMoa(zero, stats) {
  const ideal = { ...zero, errorXMoa: 0, errorYMoa: 0, clicksX: 0, clicksY: 0 };
  const shift = zeroShiftMoa(ideal, stats);
  const drop = evaluateExternalBallistics(ZERO.distance_yd, stats.muzzleVelFps).dropMoa;
  // When the 25 m aim point sits below the main aim point (the 4x chevron's 300 m post), the main
  // aim point rides that far above the diamond, and so does the group.
  const below = zeroAimOffsetMoa(zero).y;
  return { x: 0, y: Number((drop + shift.y + below).toFixed(2)) };
}

export function moaToInchesAtZero(moa) {
  return moa * 1.047 * (ZERO.distance_yd / 100);
}

// Read a group on the zero target, the way a shooter does when they walk downrange.
// shots: [{ impactXMoa, impactYMoa }] relative to the point of aim.
export function analyzeZeroGroup(shots, zero, stats) {
  const mark = zeroTargetMarkMoa(zero, stats);
  const onPaper = shots.filter((s) =>
    Math.abs(s.impactXMoa) <= ZERO.paper_half_width_moa && Math.abs(s.impactYMoa) <= ZERO.paper_half_height_moa);
  const result = {
    mark, shots: shots.length, onPaper: onPaper.length, readable: onPaper.length >= 3,
    centerXMoa: null, centerYMoa: null, offXMoa: null, offYMoa: null, offInches: null,
    groupMoa: null, inInner: 0, inOuter: 0, recommend: { clicksX: 0, clicksY: 0 }, zeroed: false, verdict: '',
  };
  if (!result.readable) {
    result.verdict = zero.boresighted
      ? 'Too few holes on paper to read a group. Check your position and fire again.'
      : 'Rounds are missing the paper. Boresight the rifle before spending more ammunition.';
    return result;
  }
  const cx = onPaper.reduce((a, s) => a + s.impactXMoa, 0) / onPaper.length;
  const cy = onPaper.reduce((a, s) => a + s.impactYMoa, 0) / onPaper.length;
  let spread = 0;
  for (let i = 0; i < onPaper.length; i++) for (let j = i + 1; j < onPaper.length; j++) {
    spread = Math.max(spread, Math.hypot(onPaper[i].impactXMoa - onPaper[j].impactXMoa, onPaper[i].impactYMoa - onPaper[j].impactYMoa));
  }
  const dist = (s) => Math.hypot(s.impactXMoa - mark.x, s.impactYMoa - mark.y);
  result.centerXMoa = Number(cx.toFixed(2));
  result.centerYMoa = Number(cy.toFixed(2));
  result.offXMoa = Number((cx - mark.x).toFixed(2));
  result.offYMoa = Number((cy - mark.y).toFixed(2));
  result.offInches = Number(moaToInchesAtZero(Math.hypot(result.offXMoa, result.offYMoa)).toFixed(2));
  result.groupMoa = Number(spread.toFixed(2));
  result.inInner = shots.filter((s) => dist(s) <= ZERO.inner_ring_moa / 2).length;
  result.inOuter = shots.filter((s) => dist(s) <= ZERO.outer_ring_moa / 2).length;
  // Move the group onto the mark: clicks are the opposite of the error.
  result.recommend = {
    clicksX: Math.round(-result.offXMoa / zero.clickMoa),
    clicksY: Math.round(-result.offYMoa / zero.clickMoa),
  };
  const centered = Math.hypot(result.offXMoa, result.offYMoa) <= ZERO.center_tolerance_moa;
  result.zeroed = shots.length >= ZERO.rounds_per_group && centered && result.inInner >= ZERO.pass_hits_in_inner;
  result.verdict = result.zeroed
    ? 'Zeroed. Group is on the mark. Confirm at distance.'
    : (centered
        ? 'Group center is on the mark but the group is too loose. Tighten up and fire again.'
        : 'Group is off the mark. Adjust the sights and fire again.');
  return result;
}

// What a dialed setting does before it is locked in: where the same group would print, and how far there is to go.
// dClicksX / dClicksY use the applyClicks signs. Returns null when there was no readable group.
export function previewClicks(analysis, zero, dClicksX, dClicksY) {
  if (!analysis || !analysis.readable) return null;
  const x = Math.round(dClicksX) || 0, y = Math.round(dClicksY) || 0;
  const offX = analysis.offXMoa + x * zero.clickMoa, offY = analysis.offYMoa + y * zero.clickMoa;
  return {
    centerXMoa: Number((analysis.centerXMoa + x * zero.clickMoa).toFixed(2)),
    centerYMoa: Number((analysis.centerYMoa + y * zero.clickMoa).toFixed(2)),
    offMoa: Number(Math.hypot(offX, offY).toFixed(2)),
    leftX: analysis.recommend.clicksX - x, leftY: analysis.recommend.clicksY - y,
    onMark: Math.hypot(offX, offY) <= ZERO.center_tolerance_moa,
  };
}

// Score for a finished zero: fewer rounds and a smaller residual error are better. 0..100.
export function scoreZero(zero) {
  if (!zero.confirmed) return 0;
  const roundsPenalty = clamp((zero.roundsFired - 10) * 2.5, 0, 45);
  const errorPenalty = clamp(zeroErrorMoa(zero) * 18, 0, 40);
  const boresightPenalty = zero.boresighted ? 0 : 10;
  return Math.round(clamp(100 - roundsPenalty - errorPenalty - boresightPenalty, 0, 100));
}

// "Ride the bullet": the round's height relative to the line of sight, sampled from the
// muzzle to the target, for the zero in use. Teaches why a round starts below the sights,
// crosses the line of sight twice, and why holds change with distance.
// zeroShift: { x, y } MOA from zeroShiftMoa(zero, stats). Omit for the table's 50/200 alignment.
export function trajectoryPath({ stats, distanceYd, zeroShift = null, stepYd = 5 }) {
  const mv = stats.muzzleVelFps;
  const maxYd = clamp(distanceYd, 10, 350);
  const shiftY = zeroShift ? zeroShift.y : 0;
  const p25 = evaluateExternalBallistics(25, mv), p50 = evaluateExternalBallistics(50, mv);
  const heightAt = (d) => {
    let inches, tofSec;
    if (d >= 25) { const b = evaluateExternalBallistics(d, mv); inches = b.dropInches; tofSec = b.tofSec; }
    else {          // inside the table: the path is close to a straight line from the muzzle
      inches = p25.dropInches + (p50.dropInches - p25.dropInches) * ((d - 25) / 25);
      tofSec = p25.tofSec * (d / 25);
    }
    return { inches: inches + shiftY * 1.047 * (d / 100), tofSec };
  };
  const points = [];
  for (let d = 0; d < maxYd; d += stepYd) points.push(d);
  points.push(maxYd);
  const samples = points.map((d) => {
    const h = heightAt(d);
    return { distanceYd: d, heightIn: Number(h.inches.toFixed(2)), tofSec: Number(h.tofSec.toFixed(4)) };
  });
  const crossings = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    if ((a.heightIn < 0 && b.heightIn >= 0) || (a.heightIn > 0 && b.heightIn <= 0)) {
      const f = a.heightIn / (a.heightIn - b.heightIn);
      crossings.push(Number((a.distanceYd + f * (b.distanceYd - a.distanceYd)).toFixed(1)));
    }
  }
  const apex = samples.reduce((m, s) => (s.heightIn > m.heightIn ? s : m), samples[0]);
  const end = samples[samples.length - 1];
  return {
    label: 'MODELED',
    samples,                                   // heightIn: + above the line of sight, - below
    sightHeightIn: Number((-samples[0].heightIn).toFixed(2)),
    crossingsYd: crossings,                    // where point of aim = point of impact
    apex: { distanceYd: apex.distanceYd, heightIn: apex.heightIn },
    atTarget: { distanceYd: end.distanceYd, heightIn: end.heightIn, tofSec: end.tofSec,
                holdMoa: Number((-end.heightIn / (1.047 * end.distanceYd / 100)).toFixed(2)) },
  };
}
