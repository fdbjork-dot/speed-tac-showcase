// Speed-Tac Simulation Engine — range model: sway, breath, heat, ballistics, shots, strings.
// Pure functions. The Live Range controller owns the camera, DOM and audio and calls these.
import { BASE_RIFLE, RANGE, BALLISTICS_TABLE, TARGET_LANES, STEEL_RUN, MOTION_AIM } from './catalog.js';
import { clamp, smoothstep, lerp, sampleGaussianPair } from './util.js';
import { shooterSwayMods, shooterTriggerMods, breathTravelMoa, pulseBounceMoa } from './shooter.js';
import { longWindDriftMoa } from './trajectory.js';

export const MOA_PER_INCH_AT_100YD = 1 / 1.047;

export function inchesToMoa(inches, distanceYd) {
  return inches / (1.047 * (distanceYd / 100));
}
export function moaToInches(moa, distanceYd) {
  return moa * 1.047 * (distanceYd / 100);
}
// Angular radius of the plate as drawn and scored (true size x RANGE.target_scale).
export function plateRadiusMoa(lane) {
  return inchesToMoa(lane.plateRadiusIn, lane.distanceYd) * RANGE.target_scale;
}
export function getLane(laneId) {
  return TARGET_LANES.find((l) => l.id === laneId) || TARGET_LANES[1];
}

// Reticle wander from muscle sway, breathing and breath-hold oxygen debt (MOA).
export function computeSwayAndBreathMoa(tSec, stats, breathInfo) {
  const wRatio = (stats.weightOz - BASE_RIFLE.w_ref_oz) / BASE_RIFLE.w_ref_oz;
  // Heavier rifles sway a little less in the moment but tire the shooter faster.
  const cgNoseFactor = Math.max(0, stats.balanceIn - BASE_RIFLE.x_ideal_in) * 0.12;
  const fatigueMult = 1.0 + (breathInfo.fatigueAccum || 0) * (1.15 + Math.max(0, wRatio) * 1.8 + cgNoseFactor);
  const weightInstantScale = clamp(1.0 - 0.16 * wRatio, 0.78, 1.18);

  let kBreath = 1.0;
  let breathVerticalMoa = 0.0;
  let shakeMoa = 0.0;
  let cyc = 0;
  // Optional shooter profile (hand, breathing pattern, kit, nerves) and position. Absent = old behavior.
  const mods = shooterSwayMods(breathInfo.shooter, breathInfo.position);

  // body (optional, engine 3.0): a bodyView() from body.js. It owns the breath clock, the hold, the
  // tremor and how far the position lets each breath carry the sights.
  const body = breathInfo.body || null;
  if (body) breathInfo = { ...breathInfo, breathPhase: body.breathPhase, holding: body.holding, holdElapsed: body.holdElapsedScaled, exhausted: body.gasp };
  // breathPhase (0..1, optional): the caller owns the breath clock and stops it while the shooter
  // holds. The sights then stay where the lungs are, so holding at the natural pause (after the
  // exhale) is steady and on your natural point of aim, and holding on full lungs is neither.
  const phased = breathInfo.breathPhase != null;
  const waveAt = (c) => (c < RANGE.breath_active_share
    ? Math.sin((c / RANGE.breath_active_share) * Math.PI)
    : 0.04 * Math.sin(((c - RANGE.breath_active_share) / (1 - RANGE.breath_active_share)) * Math.PI));
  if (breathInfo.holding && breathInfo.exhausted <= 0.01) {
    const fill = phased ? Math.max(0, waveAt(breathInfo.breathPhase)) : 0;
    const reduction = RANGE.breath_hold_reduction * (1 - RANGE.breath_full_lung_penalty * fill);
    if (breathInfo.holdElapsed <= RANGE.breath_hold_steady_s) {
      kBreath = 1.0 - reduction * smoothstep(0.0, 0.25, breathInfo.holdElapsed);
    } else {
      const over = breathInfo.holdElapsed - RANGE.breath_hold_steady_s;
      kBreath = (1.0 - reduction) + over * 0.85;
      shakeMoa = Math.min(4.8, over * 1.65);
    }
    if (phased) { cyc = breathInfo.breathPhase; breathVerticalMoa = waveAt(cyc) * RANGE.breath_drift_moa; }
  } else {
    // Natural respiratory cycle with a quiet pause at the bottom of the exhale.
    cyc = phased ? breathInfo.breathPhase : (tSec % RANGE.breath_cycle_s) / RANGE.breath_cycle_s;
    breathVerticalMoa = waveAt(cyc) * RANGE.breath_drift_moa;
    if (breathInfo.exhausted > 0.01) {
      kBreath = 1.35 + breathInfo.exhausted * 0.45;
      shakeMoa = breathInfo.exhausted * 1.15;
    }
  }

  // stanceMult: 1 = standing unsupported. A supported position is far steadier.
  const stance = (breathInfo.stanceMult ?? mods.positionMult) * mods.swayMult;
  if (body) {
    // The position, not the muscle sway, sets how far a breath moves the sights.
    breathVerticalMoa = (breathVerticalMoa / RANGE.breath_drift_moa) * body.breathMoa * (mods.swayMult / Math.max(1e-6, mods.hrSwayMult || 1));
    shakeMoa = body.tremorMoa;
  } else breathVerticalMoa *= stance * (mods.breathMult ?? 1);
  const breath = breathTravelMoa(breathInfo.shooter, cyc, breathVerticalMoa * fatigueMult);
  if (body && breath.x === 0 && breath.y) breath.x = (breathInfo.shooter && breathInfo.shooter.hand === 'left' ? 1 : -1) * body.breathX * breath.y;
  // Motion aim: the player's own hand supplies most of the wobble, so the simulated muscle sway backs off.
  const motionShare = breathInfo.motionAim ? MOTION_AIM.muscle_sway_share : 1.0;
  const baseAmpMoa = RANGE.sway_base_moa * weightInstantScale * fatigueMult * kBreath * stance * motionShare;
  const pulse0 = pulseBounceMoa(breathInfo.shooter, tSec), pm = body ? body.pulseMult : 1, pulse = { x: pulse0.x * pm, y: pulse0.y * pm };
  const swayX =
    breath.x + pulse.x +
    baseAmpMoa * (0.58 * Math.sin(tSec * 1.17 + 0.4) + 0.31 * Math.sin(tSec * 2.43 + 1.7) + 0.14 * Math.cos(tSec * 4.11)) +
    shakeMoa * Math.sin(tSec * 23.0 + 0.8) +
    (body ? body.posturalMoa * (0.6 * Math.sin(tSec * 5.9 + 0.3) + 0.4 * Math.sin(tSec * 10.3 + 2.1)) : 0);
  const swayY =
    breath.y + pulse.y +
    baseAmpMoa * (0.52 * Math.cos(tSec * 0.93 + 1.1) + 0.28 * Math.sin(tSec * 2.09 + 2.6)) +
    shakeMoa * Math.cos(tSec * 27.5) +
    (body ? body.posturalMoa * (0.55 * Math.cos(tSec * 6.7 + 1.4) + 0.35 * Math.sin(tSec * 9.1 + 0.7)) : 0);

  return { swayXMoa: swayX, swayYMoa: swayY, kBreath, shakeMoa, baseAmpMoa, breathXMoa: breath.x, breathYMoa: breath.y };
}

// The breath clock for callers that pass breathPhase. It stops while the shooter holds.
export function breathPhaseStep(phase, dtSec, holding, cycleSeconds = RANGE.breath_cycle_s) {
  return holding ? phase : (phase + dtSec / cycleSeconds) % 1;
}
// What the lungs are doing at a phase: fill 0..1 and whether this is the natural pause.
export function breathState(phase) {
  const a = RANGE.breath_active_share;
  return { lungFill: phase < a ? Math.sin((phase / a) * Math.PI) : 0, inPause: phase >= a, inhaling: phase < a / 2, pauseStartsAt: a };
}

// Barrel heat: H decays with time, each shot adds heat, a hot barrel spreads shots wider.
export function decayBarrelHeat(heatVal, dtSec, tauSec = RANGE.heat_tau_s) {
  return Math.max(0, heatVal * Math.exp(-Math.max(0, dtSec) / tauSec));
}
export function addShotHeat(heatVal) {
  return heatVal + RANGE.heat_per_shot;
}
export function currentBarrelSpreadMoa(stats, heatVal) {
  return stats.coldMoa * (1.0 + stats.heatProfile * heatVal);
}

// External ballistics: interpolate the table by distance, then by muzzle velocity.
function interpRow(row, key, distanceYd) {
  const d = BALLISTICS_TABLE.distancesYd;
  const x = clamp(distanceYd, d[0], d[d.length - 1]);
  for (let i = 0; i < d.length - 1; i++) {
    if (x <= d[i + 1]) return lerp(row[key][i], row[key][i + 1], (x - d[i]) / (d[i + 1] - d[i]));
  }
  return row[key][d.length - 1];
}
export function evaluateExternalBallistics(distanceYd, muzzleVelFps = 2970) {
  const [lo, hi] = BALLISTICS_TABLE.rows;
  const t = clamp((muzzleVelFps - lo.muzzle_fps) / (hi.muzzle_fps - lo.muzzle_fps), -1.5, 1.5);
  const dropInches = lerp(interpRow(lo, 'path_in', distanceYd), interpRow(hi, 'path_in', distanceYd), t);
  const tofMs = lerp(interpRow(lo, 'tof_ms', distanceYd), interpRow(hi, 'tof_ms', distanceYd), t);
  return {
    dropInches: Number(dropInches.toFixed(2)),
    dropMoa: Number(inchesToMoa(dropInches, Math.max(1, distanceYd)).toFixed(2)),
    tofSec: Number((tofMs / 1000).toFixed(4)),
  };
}

// Crosswind drift, by the lag-time rule: drift = crosswind x (time of flight - time in a vacuum).
// windMph > 0 blows from right to left and pushes the round LEFT (+x, the engine's convention).
// Full-value crosswind; pass the crosswind component.
// Checked 2026-12-06 against Federal's published table for American Eagle AE193C (5.56 M193 55 gr FMJBT,
// 3165 fps, G1 BC .246; https://www.federalpremium.com/rifle/american-eagle/american-eagle-rifle/11-AE193C.html):
// 10 mph drift 1.1 / 4.8 / 11.8 in at 100 / 200 / 300 yd. This gives about 1.25 / 5.2 / 12.5 in (within
// 0.7 in, a little high from interpolating the table's time of flight). Pinned in tests/engine.test.mjs.
// Past the table's last row (350 yd) the table clamps its time of flight, so the drift used to shrink to
// zero by 500 yd. There the lag grows with the long-range solver's shape, anchored on the table at 350 yd.
export function windDriftMoa(distanceYd, windMph, muzzleVelFps = 2970) {
  if (!windMph || distanceYd <= 0) return 0;
  const last = BALLISTICS_TABLE.distancesYd[BALLISTICS_TABLE.distancesYd.length - 1];
  if (distanceYd > last) {
    const atLast = windDriftMoa(last, windMph, muzzleVelFps) * 1.047 * last / 100;
    const lagIn = (d) => longWindDriftMoa(d, 10, muzzleVelFps) * 1.047 * d / 100;
    return inchesToMoa(atLast * lagIn(distanceYd) / Math.max(1e-6, lagIn(last)), distanceYd);
  }
  const tof = evaluateExternalBallistics(distanceYd, muzzleVelFps).tofSec, vac = (distanceYd * 3) / muzzleVelFps;
  const driftIn = windMph * 17.6 * Math.max(0, tof - vac);
  return inchesToMoa(driftIn, distanceYd);
}

// One shot. theta_shot = aim (player + sway + recoil) + trigger nudge + dispersion + drop.
// aimOffset is where the reticle sits relative to the plate center when the sear breaks.
// zeroShift: { x, y } MOA from zeroShiftMoa(zero, stats). Omit for a perfectly zeroed rifle.
// ballistics (optional): { dropMoa, tofSec, windXMoa } from longShotBallistics, for ranges past the short table. Absent = the table.
export function resolveShot({ stats, lane, aimOffsetXMoa, aimOffsetYMoa, barrelHeat, rng, zeroShift = null, shooter = null, press = null, windMph = 0, ballistics: given = null }) {
  const [gxTrig, gyTrig] = sampleGaussianPair(rng);
  const [gxDisp, gyDisp] = sampleGaussianPair(rng);

  // A left-handed shooter pushes the shot the other way; nerves make the press rougher.
  const trig = shooterTriggerMods(shooter);
  const trigMag = stats.triggerDisturbanceMoa * trig.magMult;
  // press: the result of evaluatePress(). The player's real squeeze replaces the assumed one.
  const trigXMoa = press
    ? trigMag * press.magMult * (0.9 * press.biasX + gxTrig * 0.25)
    : trigMag * (-0.55 * trig.handSign + gxTrig * 0.45);
  const trigYMoa = press
    ? trigMag * press.magMult * (0.6 * press.biasY + gyTrig * 0.25)
    : trigMag * (-0.35 + gyTrig * 0.45);

  const sigmaMoa = currentBarrelSpreadMoa(stats, barrelHeat) * RANGE.dispersion_sigma_factor;
  const dispXMoa = gxDisp * sigmaMoa;
  const dispYMoa = gyDisp * sigmaMoa;

  const ballistics = given || evaluateExternalBallistics(lane.distanceYd, stats.muzzleVelFps);
  const zx = zeroShift ? zeroShift.x : 0;
  const zy = zeroShift ? zeroShift.y : 0;
  const windX = given && Number.isFinite(given.windXMoa) ? given.windXMoa : windDriftMoa(lane.distanceYd, windMph, stats.muzzleVelFps);
  const impactXMoa = aimOffsetXMoa + trigXMoa + dispXMoa + zx + windX;
  const impactYMoa = aimOffsetYMoa + trigYMoa + dispYMoa + ballistics.dropMoa + zy;
  const radialMissMoa = Math.hypot(impactXMoa, impactYMoa);
  const radiusMoa = plateRadiusMoa(lane);

  return {
    laneId: lane.id,
    distanceYd: lane.distanceYd,
    hit: radialMissMoa <= radiusMoa,
    impactXMoa,
    impactYMoa,
    radialMissMoa,
    missInches: moaToInches(radialMissMoa, lane.distanceYd),
    plateRadiusMoa: radiusMoa,
    // The parts of this shot, so the app can say why it landed where it did (see explainShot).
    parts: { aimX: aimOffsetXMoa, aimY: aimOffsetYMoa, pressX: trigXMoa, pressY: trigYMoa, rifleX: dispXMoa, rifleY: dispYMoa,
             zeroX: zx, zeroY: zy, dropY: ballistics.dropMoa, windX },
    intrinsicXMoa: trigXMoa + dispXMoa,
    intrinsicYMoa: trigYMoa + dispYMoa,
    dropMoa: ballistics.dropMoa,
    tofSec: ballistics.tofSec,
    sigmaMoa,
  };
}

// Recorded split: the player's real pace, but never faster than the rifle can recover.
export function recordSplit({ stats, shotIndex, secondsSincePrev }) {
  const floor = shotIndex === 0 ? stats.firstShotSec : stats.splitTimeSec * 0.82;
  return Number(clamp(secondsSincePrev, floor, shotIndex === 0 ? 30 : 4.5).toFixed(2));
}

// Probability of a hit for a steady, centered hold (no player aim error). Used for
// build-vs-build comparisons, where the player's own wobble should not decide the result.
export function modeledHitProbability(stats, lane, barrelHeat = 0) {
  const sigma = Math.hypot(
    currentBarrelSpreadMoa(stats, barrelHeat) * RANGE.dispersion_sigma_factor,
    stats.triggerDisturbanceMoa * 0.45,
    stats.aimHoldMoa * 0.5
  );
  const drop = evaluateExternalBallistics(lane.distanceYd, stats.muzzleVelFps).dropMoa;
  const biasX = stats.triggerDisturbanceMoa * -0.55;
  const biasY = stats.triggerDisturbanceMoa * -0.35 + drop;
  const r = plateRadiusMoa(lane);
  // Rice-style approximation: shrink the plate by the systematic bias.
  const effR = Math.max(0, r - Math.hypot(biasX, biasY) * 0.85);
  return 1 - Math.exp(-(effR * effR) / (2 * sigma * sigma));
}

// Summary of a string of shots. `distance` is the one distance all shots share, or 'mixed'.
export function summarizeString({ shots, zoomPenaltySec = 0, reloadPenaltySec = 0 }) {
  const n = shots.length;
  if (n === 0) {
    return { shots: 0, hits: 0, hitPct: 0, groupMoa: 0, groupInches: 0, groupIn100: 0, avgSplitSec: 0, firstShotSec: 0, totalTimeSec: 0, distanceYd: null, mixedDistance: false };
  }
  const hits = shots.filter((s) => s.hit).length;
  let maxPairMoa = 0;
  if (n === 1) {
    maxPairMoa = Math.hypot(shots[0].impactXMoa, shots[0].impactYMoa);
  } else {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const d = Math.hypot(shots[i].impactXMoa - shots[j].impactXMoa, shots[i].impactYMoa - shots[j].impactYMoa);
        if (d > maxPairMoa) maxPairMoa = d;
      }
    }
  }
  const distances = [...new Set(shots.map((s) => s.distanceYd))];
  const mixedDistance = distances.length > 1;
  const distanceYd = mixedDistance ? null : distances[0];
  const splits = shots.slice(1).map((s) => s.splitSec);
  const avgSplitSec = splits.length > 0 ? splits.reduce((a, c) => a + c, 0) / splits.length : shots[0].splitSec;
  const rawSum = shots.reduce((a, s) => a + s.splitSec, 0);
  return {
    shots: n,
    hits,
    hitPct: Math.round((hits / n) * 100),
    groupMoa: Number(maxPairMoa.toFixed(2)),
    groupInches: mixedDistance ? null : Number(moaToInches(maxPairMoa, distanceYd).toFixed(2)),
    groupIn100: Number((maxPairMoa * 1.047).toFixed(2)),
    avgSplitSec: Number(avgSplitSec.toFixed(2)),
    firstShotSec: shots[0].splitSec,
    totalTimeSec: Number((rawSum + zoomPenaltySec + reloadPenaltySec).toFixed(2)),
    distanceYd,
    mixedDistance,
  };
}

// 60-second Steel Run scorer: wraps summarizeString and scales points with distance,
// target transitions, center-ring accuracy, and consecutive hit streak.
export function scoreSteelRun({ shots, zoomPenaltySec = 0, reloadPenaltySec = 0 }) {
  const summary = summarizeString({ shots, zoomPenaltySec, reloadPenaltySec });
  let score = 0;
  let streak = 0;
  let bestStreak = 0;
  let transitions = 0;
  let prevHitLaneId = null;
  const byLane = {
    yd25: { shots: 0, hits: 0 },
    yd100: { shots: 0, hits: 0 },
    yd300: { shots: 0, hits: 0 },
  };
  const events = [];

  for (const s of shots) {
    if (byLane[s.laneId]) {
      byLane[s.laneId].shots += 1;
      if (s.hit) byLane[s.laneId].hits += 1;
    }
    if (s.hit) {
      streak += 1;
      if (streak > bestStreak) bestStreak = streak;
      const mult = Math.min(STEEL_RUN.max_mult, 1 + (streak - 1) * STEEL_RUN.streak_step_mult);
      const basePts = STEEL_RUN.lane_points[s.laneId] ?? 100;
      const isTransition = Boolean(prevHitLaneId && prevHitLaneId !== s.laneId);
      if (isTransition) transitions += 1;
      const transPts = isTransition ? STEEL_RUN.transition_bonus_pts : 0;
      const centerPts = (s.plateRadiusMoa > 0 && s.radialMissMoa <= s.plateRadiusMoa * 0.45)
        ? STEEL_RUN.center_hit_bonus_pts
        : 0;
      const pts = Math.round((basePts + transPts + centerPts) * mult);
      score += pts;
      prevHitLaneId = s.laneId;
      events.push({ hit: true, laneId: s.laneId, pts, mult: Number(mult.toFixed(2)), streak, isTransition });
    } else {
      streak = 0;
      prevHitLaneId = null;
      events.push({ hit: false, laneId: s.laneId, pts: 0, mult: 1.0, streak: 0, isTransition: false });
    }
  }

  const nextMultiplier = streak > 0
    ? Number(Math.min(STEEL_RUN.max_mult, 1 + streak * STEEL_RUN.streak_step_mult).toFixed(2))
    : 1.0;

  return {
    label: STEEL_RUN.label,
    score,
    streak,
    bestStreak,
    nextMultiplier,
    transitions,
    byLane,
    summary,
    events,
  };
}

// Fair build-vs-build comparison between two completed strings.
// Shot results are compared only when both strings were fired at the same single distance.
// Rifle capability (split floor, trigger nudge, cold spread, goal score) is always comparable.
export function compareStrings(prev, cur, goalId) {
  const out = { sameDistance: false, group: null, hits: null, split: null, modelSplit: null, modelSpread: null, goal: null };
  if (!prev || !cur) return out;
  const pct = (a, b2) => (a > 0 ? Math.round(((a - b2) / a) * 100) : 0);

  out.sameDistance = Boolean(
    prev.grp.distanceYd && cur.grp.distanceYd && prev.grp.distanceYd === cur.grp.distanceYd
  );
  if (out.sameDistance && prev.grp.shots >= 2 && cur.grp.shots >= 2 && prev.grp.groupMoa > 0.05) {
    out.group = { prev: prev.grp.groupMoa, cur: cur.grp.groupMoa, pctTighter: pct(prev.grp.groupMoa, cur.grp.groupMoa), distanceYd: cur.grp.distanceYd };
    out.hits = { prev: prev.grp.hits, cur: cur.grp.hits, shots: cur.grp.shots };
    out.split = { prev: prev.grp.avgSplitSec, cur: cur.grp.avgSplitSec, pctFaster: pct(prev.grp.avgSplitSec, cur.grp.avgSplitSec) };
  }
  out.modelSplit = { prev: prev.stats.splitTimeSec, cur: cur.stats.splitTimeSec, pctFaster: pct(prev.stats.splitTimeSec, cur.stats.splitTimeSec) };
  const spread = (st) => Math.hypot(st.coldMoa, st.triggerDisturbanceMoa);
  out.modelSpread = { prev: Number(spread(prev.stats).toFixed(2)), cur: Number(spread(cur.stats).toFixed(2)), pctTighter: pct(spread(prev.stats), spread(cur.stats)) };
  const pg = prev.stats.goalScores[goalId];
  const cg = cur.stats.goalScores[goalId];
  out.goal = { prev: pg, cur: cg, delta: cg - pg };
  return out;
}

// Closed-bolt tactical reload on the clock.
export function resolveTacReload(stats) {
  return stats.seating.latched
    ? { latched: true, penaltySec: 0, stopPct: 100 }
    : { latched: false, penaltySec: RANGE.reload_stall_penalty_s, stopPct: stats.seating.stopPct };
}

// Vertical field of view of the range camera for the equipped optic (degrees).
export function viewFovDeg(stats) {
  return RANGE.view_fov_1x_deg / Math.max(1, stats.activeMag);
}

// Screen pixels per MOA for a viewport height and vertical FOV. Lets the UI draw
// reticles and plates at their true angular size.
export function pixelsPerMoa(viewportHeightPx, fovDeg) {
  const halfFovRad = (fovDeg * Math.PI) / 360;
  return (viewportHeightPx / 2 / Math.tan(halfFovRad)) * Math.tan(Math.PI / 180 / 60);
}

// Where to hold for each lane: how far BELOW the aiming point the correct hold mark sits (MOA).
// Positive = the bullet lands low at that distance, so hold that mark on the plate.
// idealShiftYMoa: the zero scheme's vertical shift (0 for the reference 50/200 zero).
export function holdMarksMoa(stats, idealShiftYMoa = 0) {
  return TARGET_LANES.map((lane) => {
    const drop = evaluateExternalBallistics(lane.distanceYd, stats.muzzleVelFps).dropMoa + idealShiftYMoa;
    return { laneId: lane.id, distanceYd: lane.distanceYd, belowAimMoa: Number((-drop).toFixed(2)) };
  });
}

// Reticle description for the equipped optic. Pure data: the UI draws it at pixelsPerMoa.
export function reticleSpec(stats, idealShiftYMoa = 0) {
  const optic = stats.parts.optic;
  const type = optic.type;
  const marks = holdMarksMoa(stats, idealShiftYMoa);
  if (type === 'iron_sights') {
    return {
      kind: 'irons',
      postWidthMoa: optic.post_width_moa ?? 7.0,
      apertureRadiusMoa: optic.aperture_radius_moa ?? 175,
      eyeReliefIn: optic.eye_relief_in ?? 2.2,
      marks: [],
    };
  }
  if (type === 'red_dot') {
    return {
      kind: 'dot',
      dotMoa: optic.dot_moa ?? 2.0,
      windowRadiusMoa: optic.window_radius_moa ?? 195,
      housingWallMoa: optic.housing_wall_moa ?? 24,
      eyeReliefIn: optic.eye_relief_in ?? 99.0,
      marks: [],
    };
  }
  if (type === 'fixed_prism') {
    const baseMoa = optic.chevron_base_moa ?? 5.53;
    return {
      kind: 'chevron',
      chevronBaseMoa: baseMoa,
      chevronHalfWidthMoa: Number((baseMoa / 2).toFixed(3)),
      chevronHeightMoa: optic.chevron_height_moa ?? 4.80,
      strokeMoa: optic.stroke_moa ?? 0.52,
      fovFt100Yd: optic.fov_ft_100yd ?? 36.8,
      eyeReliefIn: optic.eye_relief_in ?? 1.5,
      bdcStadia: optic.bdc_stadia ?? [],
      marks: marks.filter((m) => m.belowAimMoa > 0.6),
    };
  }
  // First focal plane variable optic: subtensions are constant in MOA, so the reticle grows with zoom.
  return {
    kind: 'ffp_cross',
    dotMoa: optic.dot_moa ?? 0.65,
    horseshoeRadiusMoa: optic.horseshoe_radius_moa ?? 4.8,
    hashEveryMoa: optic.hash_every_moa ?? 2,
    hashCount: optic.hash_count ?? 10,
    eyeReliefIn: optic.eye_relief_in ?? 3.8,
    marks: marks.filter((m) => m.belowAimMoa > 0.6),
  };
}
