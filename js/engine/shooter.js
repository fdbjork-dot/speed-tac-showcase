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
  };
}

export function positionSwayMult(positionId) {
  return (SHOOTER.positions[positionId] || SHOOTER.positions.standing_unsupported).sway_mult;
}

// Multipliers on reticle wobble. No shooter and no position = 1 (standing unsupported, slick, calm).
export function shooterSwayMods(rawShooter, positionId) {
  const positionMult = positionId ? positionSwayMult(positionId) : 1.0;
  if (!rawShooter) return { positionMult, swayMult: 1.0 };
  const s = normalizeShooter(rawShooter);
  return { positionMult, swayMult: SHOOTER.kits[s.kit].sway_mult * (1 + SHOOTER.nerves_sway_gain * s.nerves) };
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

export function kitInfo(rawShooter) {
  return SHOOTER.kits[normalizeShooter(rawShooter).kit];
}
