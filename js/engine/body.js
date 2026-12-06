// Speed-Tac Simulation Engine: the body behind the rifle (engine 3.0). MODELED.
// Heart rate, breathing and air, stepped every frame by the page. Position changes, reloads and
// stoppages raise the heart rate; steady breathing brings it back down. The heart rate sets how fast
// you breathe and how short the pause is. A held breath is steady for a few seconds, then a tremor
// grows, the view tunnels, and finally the body takes a breath on its own. The position decides how
// far each breath carries the sights and how much the pulse shows.
//
// createBody(...) returns a plain state object; bodyStep mutates and returns it (it runs every
// frame). Same inputs in the same order give the same result, so the daily run stays fair.
import { BODY, RANGE } from './catalog.js';
import { clamp, smoothstep, createSeededRng } from './util.js';

const posOf = (id) => BODY.positions[id] || BODY.positions.standing_unsupported;

export function createBody({ baseBpm = BODY.rest_bpm, position = 'prone_supported', kit = 'slick', seed = 1 } = {}) {
  const b = { base: baseBpm, bpm: baseBpm, exert: 0, stress: 0, position, kit, phase: 0, cycleS: 0, pauseShare: 0,
    holding: false, beat: 0, holdS: 0, debt: 0, gasp: 0, recovery: 0, sinceHold: 99, fatigue: 0, rng: createSeededRng(seed >>> 0 || 1), breaths: 0 };
  newCycle(b);
  b.phase = 1 - b.pauseShare * 0.5;   // start in the middle of a pause
  return b;
}

// Heart-rate cost of moving from one position to another.
export function positionExertBpm(from, to, kit = 'slick') {
  const h = BODY.heights, a = h[from] ?? 2, c = h[to] ?? 2; if (from === to) return 0;
  const up = Math.max(0, c - a), down = Math.max(0, a - c);
  let bpm = up * BODY.exert_bpm_per_level + down * BODY.exert_bpm_going_down + (a === 0 && c > 0 ? BODY.exert_bpm_from_prone : 0);
  if (kit === 'full_kit') bpm *= BODY.kit_exert_mult;
  return bpm;
}

// How long a held breath stays steady right now, in seconds.
export function holdComfortS(b) {
  return BODY.hold_comfort_s_at_rest * Math.pow(BODY.rest_bpm / Math.max(40, b.bpm), BODY.hold_comfort_rate_exp) * posOf(b.position).hold_mult;
}

function newCycle(b) {
  const r = BODY.rest_bpm / Math.max(40, b.bpm), jit = 1 + BODY.cycle_jitter * (b.rng() * 2 - 1);
  const rec = b.recovery;   // air hunger after a long hold: quicker breaths
  b.cycleS = BODY.cycle_s_at_rest * Math.pow(r, BODY.cycle_rate_exp) * jit * (1 - BODY.recovery_rate * rec);
  b.pauseShare = clamp(BODY.pause_share_at_rest * Math.pow(r, BODY.pause_rate_exp) * (1 - 0.5 * rec), 0.12, 0.5);
  b.breaths++;
}

// One frame. inputs: { holding, position }. Events go through bodyEvent.
// measuredBpm (optional): a real pulse reading. The real heart already contains the exertion, so the
// modeled exertion and stress pools are dropped and the beat follows the reading.
export function bodyStep(b, dtSec, { holding = false, position = b.position, measuredBpm = null } = {}) {
  const dt = Math.max(0, Math.min(0.1, dtSec));
  const real = Number.isFinite(measuredBpm) && measuredBpm > 0;
  if (position !== b.position) { if (!real) b.exert += positionExertBpm(b.position, position, b.kit); b.position = position; }
  if (real) { b.base = clamp(measuredBpm, 40, 200); b.exert = 0; b.stress = 0; b.measured = true; } else b.measured = false;
  // Arms: tire while the rifle is held up, recover on a support.
  b.fatigue = clamp((b.fatigue || 0) + (BODY.fatigue_per_s[b.position] ?? 0) * dt, 0, 1);
  // Hold or breathe.
  const canHold = holding && b.gasp <= 0;
  if (canHold) {
    b.holdS += dt; b.sinceHold = 0;
    b.debt += dt / (holdComfortS(b) * BODY.hold_out_ratio);
    if (b.debt >= 1) { b.gasp = BODY.gasp_s; b.holdS = 0; b.recovery = 1; b.debt = 1; }
  } else {
    if (b.holdS > 0) b.recovery = Math.max(b.recovery, clamp(b.debt * 1.2, 0, 1));
    b.holdS = 0; b.sinceHold += dt;
    b.debt = Math.max(0, b.debt - dt * BODY.debt_recover_per_s * (1 + b.recovery));
    b.gasp = Math.max(0, b.gasp - dt);
  }
  b.holding = canHold && b.gasp <= 0;
  // Heart: a pool of exertion and stress over the baseline, the beat chasing it.
  const tau = b.sinceHold > 8 ? BODY.exert_tau_breathing_s : BODY.exert_tau_s;
  b.exert *= Math.exp(-dt / tau); b.stress *= Math.exp(-dt / BODY.stress_tau_s);
  const comfort = holdComfortS(b);
  const holdBpm = canHold ? (b.holdS < comfort ? BODY.hold_dive_bpm * smoothstep(0, 3, b.holdS) : BODY.hold_dive_bpm + 10 * smoothstep(comfort, comfort * BODY.hold_out_ratio, b.holdS)) : 0;
  const target = b.base + b.exert + b.stress + (real ? 0 : holdBpm);
  b.bpm += (target - b.bpm) * (1 - Math.exp(-dt / (target > b.bpm ? BODY.bpm_rise_tau_s : BODY.bpm_fall_tau_s)));
  b.beat += dt * b.bpm / 60;   // the beat clock: continuous even while the rate changes
  // Lungs: the breath clock stops while holding and runs fast while gasping.
  if (!canHold) {
    b.phase += dt / b.cycleS * (b.gasp > 0 ? 1.8 : 1);
    if (b.phase >= 1) { b.phase -= 1; b.recovery *= 0.45; if (b.recovery < 0.03) b.recovery = 0; newCycle(b); }
  }
  return b;
}

// Something happened: 'reload', 'malfunction', 'cross_lane'.
export function bodyEvent(b, kind) { b.stress += BODY.stress_bpm[kind] || 0; return b; }

// The body's phase mapped onto the standard breath clock, so breathState() and
// computeSwayAndBreathMoa() read it unchanged: inhale and exhale first, then the pause.
export function bodyBreathPhase(b) {
  const A = RANGE.breath_active_share, a = 1 - b.pauseShare;
  return b.phase < a ? (b.phase / a) * A : A + ((b.phase - a) / Math.max(1e-6, 1 - a)) * (1 - A);
}

// What the rest of the engine needs from the body this frame.
export function bodyView(b) {
  const p = posOf(b.position), comfort = holdComfortS(b);
  const depth = (1 + BODY.depth_per_bpm * Math.max(0, b.bpm - BODY.rest_bpm)) * (1 + BODY.recovery_depth * b.recovery);
  const tremorMoa = b.holding ? BODY.tremor_max_moa * smoothstep(comfort, comfort * BODY.hold_out_ratio, b.holdS) : b.gasp > 0 ? 1.1 * (b.gasp / BODY.gasp_s) : 0;
  return {
    bpm: Math.round(b.bpm * 10) / 10, beatPhase: b.beat, measured: !!b.measured,
    breathPhase: bodyBreathPhase(b),
    breathMoa: p.breath_moa * depth, breathX: p.breath_x, pulseMult: p.pulse_mult,
    posturalMoa: p.postural_moa * (1 + 0.006 * Math.max(0, b.bpm - BODY.rest_bpm)) * (b.holding ? 0.8 : 1) * (1 + BODY.fatigue_sway * (b.fatigue || 0)),
    fatigue: b.fatigue || 0, stress01: smoothstep(BODY.tunnel_bpm[0], BODY.tunnel_bpm[1], b.bpm),
    holding: b.holding, holdS: b.holdS, holdComfortS: comfort, holdLeftS: Math.max(0, comfort - b.holdS),
    tremorMoa, debt: b.debt, gasp: b.gasp, vision: Math.max(smoothstep(0.55, 1, b.debt) * (b.holding ? 1 : 0.6), BODY.tunnel_max * smoothstep(BODY.tunnel_bpm[0], BODY.tunnel_bpm[1], b.bpm)),
    // For the old hold curve in computeSwayAndBreathMoa: hold time rescaled so its steady window
    // matches this body's comfort window.
    holdElapsedScaled: b.holdS * (RANGE.breath_hold_steady_s / comfort),
    pauseS: b.cycleS * b.pauseShare, cycleS: b.cycleS,
  };
}
