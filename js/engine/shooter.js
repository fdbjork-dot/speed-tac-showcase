// Speed-Tac Simulation Engine — the shooter.
// Hand, breathing pattern, position, kit and nerves change how the reticle moves and how the
// trigger press lands. Everything here is MODELED; the shooter picks what matches their own experience.
import { SHOOTER } from './catalog.js';
import { clamp } from './util.js';

export const DEFAULT_SHOOTER = Object.freeze({
  hand: 'right', breathPattern: 'vertical', breathLean: null, kit: 'slick', nerves: 0,
});

export function normalizeShooter(raw) {
  const r = raw || {};
  const hand = SHOOTER.hands.includes(r.hand) ? r.hand : DEFAULT_SHOOTER.hand;
  return {
    hand,
    breathPattern: SHOOTER.breath_patterns[r.breathPattern] ? r.breathPattern : DEFAULT_SHOOTER.breathPattern,
    breathLean: (r.breathLean === 'up_left' || r.breathLean === 'up_right') ? r.breathLean : SHOOTER.default_lean[hand],
    kit: SHOOTER.kits[r.kit] ? r.kit : DEFAULT_SHOOTER.kit,
    nerves: clamp(Number(r.nerves) || 0, 0, 1),
    heartRate: r.heartRate == null ? null : clamp(Number(r.heartRate) || SHOOTER.heart.rest_bpm, SHOOTER.heart.min_bpm, SHOOTER.heart.max_bpm),
  };
}

export function positionSwayMult(positionId) {
  return (SHOOTER.positions[positionId] || SHOOTER.positions.standing_unsupported).sway_mult;
}

// Multipliers on reticle wobble. No shooter and no position = 1 (standing unsupported, slick, calm).
export function shooterSwayMods(rawShooter, positionId) {
  const positionMult = positionId ? positionSwayMult(positionId) : 1.0;
  if (!rawShooter) return { positionMult, swayMult: 1.0, breathMult: 1.0 };
  const s = normalizeShooter(rawShooter);
  const hr = s.heartRate == null ? 1 : 1 + SHOOTER.heart.sway_per_bpm * Math.max(0, s.heartRate - SHOOTER.heart.rest_bpm);
  const breathMult = s.heartRate == null ? 1 : 1 + SHOOTER.heart.breath_depth_per_bpm * Math.max(0, s.heartRate - SHOOTER.heart.rest_bpm);
  return { positionMult, swayMult: SHOOTER.kits[s.kit].sway_mult * (1 + SHOOTER.nerves_sway_gain * s.nerves) * hr, breathMult, hrSwayMult: hr };
}

// Trigger press: which way the shot gets pushed and how hard.
export function shooterTriggerMods(rawShooter) {
  if (!rawShooter) return { handSign: 1, magMult: 1 };
  const s = normalizeShooter(rawShooter);
  return { handSign: s.hand === 'left' ? -1 : 1, magMult: 1 + SHOOTER.nerves_trigger_gain * s.nerves };
}

// Where the breath carries the reticle. cyc: 0..1 through the breath cycle. verticalMoa: the rise
// the engine computed for this instant. +x = shooter's left, +y = up.
export function breathTravelMoa(rawShooter, cyc, verticalMoa) {
  if (!rawShooter || !verticalMoa) return { x: 0, y: verticalMoa || 0 };
  const s = normalizeShooter(rawShooter);
  if (s.breathPattern === 'diagonal') {
    const side = s.breathLean === 'up_left' ? 1 : -1;
    return { x: side * SHOOTER.diagonal_x_share * verticalMoa, y: verticalMoa };
  }
  if (s.breathPattern === 'figure8') {
    const u = clamp(cyc / 0.64, 0, 1);   // the active part of the breath
    const peak = Math.abs(verticalMoa) / Math.max(0.05, Math.sin(u * Math.PI));
    return { x: SHOOTER.figure8_x_share * Math.min(peak, Math.abs(verticalMoa) * 4) * Math.sin(u * 4 * Math.PI), y: verticalMoa };
  }
  return { x: 0, y: verticalMoa };
}

// The heartbeat in the sights: a quick bump on every beat, bigger the faster the heart is going.
// Returns { x, y } MOA. Nothing unless the shooter set a heart rate.
export function pulseBounceMoa(rawShooter, tSec) {
  if (!rawShooter || rawShooter.heartRate == null) return { x: 0, y: 0 };
  const s = normalizeShooter(rawShooter), H = SHOOTER.heart;
  const amp = H.pulse_moa_at_rest + H.pulse_moa_per_bpm * Math.max(0, s.heartRate - H.rest_bpm);
  // beatPhase (optional): a beat clock the caller keeps (body.js), so a changing rate never jumps.
  const ph = rawShooter.beatPhase != null ? ((rawShooter.beatPhase % 1) + 1) % 1 : (tSec * s.heartRate / 60) % 1;
  const beat = Math.exp(-(((ph - 0.12) / 0.07) ** 2)) - 0.35 * Math.exp(-(((ph - 0.3) / 0.1) ** 2));
  return { x: amp * 0.35 * beat, y: amp * beat };
}
// The heartbeat for the UI: the bounce, how strong it is right now (0..1) and which beat this is,
// so a page can tick the reticle and play a beat without knowing the amplitudes.
export function pulseState(rawShooter, tSec) {
  if (!rawShooter || rawShooter.heartRate == null) return { x: 0, y: 0, beat01: 0, beatIndex: -1, bpm: null };
  const s = normalizeShooter(rawShooter), H = SHOOTER.heart, b = pulseBounceMoa(rawShooter, tSec);
  const amp = H.pulse_moa_at_rest + H.pulse_moa_per_bpm * Math.max(0, s.heartRate - H.rest_bpm);
  return { x: b.x, y: b.y, beat01: clamp(b.y / Math.max(1e-6, amp), 0, 1), beatIndex: Math.floor(rawShooter.beatPhase != null ? rawShooter.beatPhase : tSec * s.heartRate / 60), bpm: s.heartRate };
}
// How long the next breath takes: faster with a higher heart rate, and never exactly the same twice.
export function breathCycleSeconds(baseSeconds, rawShooter, rng = null) {
  const H = SHOOTER.heart, hr = rawShooter && rawShooter.heartRate != null ? normalizeShooter(rawShooter).heartRate : H.rest_bpm;
  const jitter = rng ? 1 + H.breath_jitter * (rng() * 2 - 1) : 1;
  return baseSeconds * Math.pow(H.rest_bpm / hr, H.breath_rate_exp) * jitter;
}

export function kitInfo(rawShooter) {
  return SHOOTER.kits[normalizeShooter(rawShooter).kit];
}

// Recoil recovery by position. Prone on a support drops back on target; standing, the rifle jumps
// further, comes back slower and settles somewhere new. MODELED. The carrier does not enter into it.
export function recoilRecovery(positionId, stats = null) {
  const p = SHOOTER.positions[positionId] || SHOOTER.positions.prone_supported, r = p.recoil || { peak: 1, stiffness: 150, damping: 15, rest_moa: 0 };
  const base = 5 + (stats && Number.isFinite(stats.recoilIndex) ? stats.recoilIndex : 0.5) * 4;
  return { peakMoa: Number((base * r.peak).toFixed(2)), stiffness: r.stiffness, damping: r.damping, restMoa: r.rest_moa,
    settleS: Number((4 / r.damping * 2).toFixed(2)) };      // about how long until the sights are still again
}
