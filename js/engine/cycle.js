// Speed-Tac Simulation Engine — internal cycle twin (internal_cycle_twin_v1).
// Connects carrier mass, buffer, gas system, gas port and barrel length to:
// carrier launch velocity, unlock timing, residual chamber pressure, buffer impact,
// cycle time / cyclic rate and the brass ejection clock. All values MODELED.
import { BUFFERS, GAS_SYSTEMS, GAS_PORTS, BARREL_EXIT, CYCLE } from './catalog.js';
import { clamp } from './util.js';

const OZ_TO_KG = 0.0283495;
const PSI_TO_PA = 6894.76;
const IN2_TO_M2 = 6.4516e-4;

function springEnergyJ(xM) {
  return CYCLE.spring_preload_N * xM + 0.5 * CYCLE.spring_rate_N_per_m * xM * xM;
}

function launchVelocity(drive, massKg) {
  const mRefKg = CYCLE.m_ref_oz * OZ_TO_KG;
  return CYCLE.v_ref_mps * drive * Math.pow(mRefKg / massKg, CYCLE.mass_exponent);
}

// Raw physics for one set of inputs. Exported for tests and for the reference solve.
export function solveCycle({ carrierOz, bufferOz, gasSystem, barrelLengthIn, drive, eta }) {
  const massKg = (carrierOz + bufferOz) * OZ_TO_KG;
  const exit = BARREL_EXIT[barrelLengthIn] || BARREL_EXIT[14.5];
  const strokeM = CYCLE.stroke_mm / 1000;

  const longDwell = barrelLengthIn >= 16 ? gasSystem.long_dwell_drive : 1.0;
  const totalDrive = gasSystem.drive * longDwell * drive;
  const v0 = launchVelocity(totalDrive, massKg);

  // Carrier gas pressure: fills during dwell (port to muzzle exit).
  const dwellMs = Math.max(0.05, exit.t_exit_ms - gasSystem.t_port_ms);
  const peakGasPsi = eta * gasSystem.port_psi * (1 - Math.exp(-dwellMs / CYCLE.tau_fill_ms));

  // Unlock: time for the carrier to cover its free travel under gas force.
  const gasForceN = CYCLE.piston_area_in2 * IN2_TO_M2 * (eta * gasSystem.port_psi) * PSI_TO_PA;
  const tUnlockMs = gasSystem.t_port_ms + Math.sqrt((2 * (CYCLE.x_free_mm / 1000) * massKg) / gasForceN) * 1000;
  const residualPsi = exit.exit_psi * Math.exp(-Math.max(0, tUnlockMs - exit.t_exit_ms) / CYCLE.tau_blowdown_ms);

  // Rearward stroke against the action spring, then buffer impact with what is left.
  const kineticJ = 0.5 * massKg * v0 * v0;
  const impactJ = kineticJ - springEnergyJ(strokeM);
  const shortStroke = impactJ <= 0;
  const vImpact = shortStroke ? 0 : Math.sqrt((2 * impactJ) / massKg);

  // Carrier speed as the case clears the ejection port sets where the brass lands.
  const ejectSq = v0 * v0 - (2 * springEnergyJ(CYCLE.eject_x_mm / 1000)) / massKg;
  const vEject = Math.sqrt(Math.max(0, ejectSq));
  const ejectionClock = shortStroke
    ? 5.0
    : clamp(CYCLE.clock_at_ref - CYCLE.clock_hours_per_mps * (vEject - CYCLE.clock_v_ref_mps), 1.0, 5.0);

  // Cycle time: unlock + rear stroke + return stroke + lock.
  let cycleMs = null;
  if (!shortStroke) {
    const tRear = strokeM / ((v0 + vImpact) / 2);
    const a = CYCLE.net_return_force_N / massKg;
    const vb = CYCLE.rebound * vImpact;
    const tFwd = (-vb + Math.sqrt(vb * vb + 2 * a * strokeM)) / a;
    cycleMs = tUnlockMs + (tRear + tFwd) * 1000 + CYCLE.lock_ms;
  }

  return {
    reciprocatingOz: carrierOz + bufferOz,
    massKg,
    drive: totalDrive,
    v0,
    peakGasPsi,
    tUnlockMs,
    residualPsi,
    impactJ: Math.max(0, impactJ),
    vImpact,
    vEject,
    ejectionClock,
    shortStroke,
    cycleMs,
  };
}

// An adjustable gas block is turned down until the buffer impact reaches the tuned target.
function solveTunedDrive(base) {
  let lo = CYCLE.tuned_drive_min;
  let hi = CYCLE.tuned_drive_max;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const r = solveCycle({ ...base, drive: mid, eta: GAS_PORTS.standard.eta * mid });
    if (r.impactJ < CYCLE.tuned_impact_J) lo = mid;
    else hi = mid;
  }
  return hi;
}

let _reference = null;
// Reference rifle the multipliers are measured against: full-mass carrier, H2 buffer,
// carbine gas, 14.5 in barrel, standard port.
export function referenceCycle() {
  if (!_reference) {
    _reference = solveCycle({
      carrierOz: 11.5,
      bufferOz: BUFFERS.buffer_h2.weight_oz,
      gasSystem: GAS_SYSTEMS.gas_carbine,
      barrelLengthIn: 14.5,
      drive: GAS_PORTS.standard.drive,
      eta: GAS_PORTS.standard.eta,
    });
  }
  return _reference;
}

export function ejectionLabel(clock, shortStroke) {
  if (shortStroke) return 'SHORT STROKE';
  if (clock < 2.5) return 'OVERGASSED';
  if (clock > 4.75) return 'UNDERGASSED';
  return 'TUNED';
}

export function formatClock(clock) {
  const h = Math.floor(clock);
  let m = Math.round(((clock - h) * 60) / 5) * 5;
  if (m === 60) return `${h + 1}:00`;
  return `${h}:${String(m).padStart(2, '0')}`;
}

export function evaluateCycle({ carrier, buffer, gasSystem, gasPort, barrel, gasTuned }) {
  const base = {
    carrierOz: carrier.weight,
    bufferOz: buffer.weight_oz,
    gasSystem,
    barrelLengthIn: barrel.length_in || 14.5,
  };
  const usesAdjustableBlock = Boolean(carrier.supports_gas_tune && gasTuned);
  let drive = gasPort.drive;
  let eta = gasPort.eta;
  if (usesAdjustableBlock) {
    drive = solveTunedDrive(base);
    eta = GAS_PORTS.standard.eta * drive;
  }
  const r = solveCycle({ ...base, drive, eta });
  const ref = referenceCycle();

  // Hooks into the stat engine.
  const impactRatio = r.vImpact / ref.vImpact;
  const recoilFactor = r.shortStroke ? 0.6 : 0.6 + 0.4 * (Math.abs(impactRatio - 1) < CYCLE.recoil_deadband ? 1 : impactRatio);
  // Small differences (a few percent) are inside normal tolerance and change nothing.
  const pressureExcess = Math.max(0, r.residualPsi / ref.residualPsi - 1 - CYCLE.stoppage_pressure_deadband);
  const stoppageMult = (1 + CYCLE.stoppage_pressure_gain * pressureExcess)
    * (r.shortStroke ? CYCLE.short_stroke_stoppage_mult : 1);
  const lifeRaw = Math.sqrt(ref.residualPsi / r.residualPsi);
  const lifeMult = Math.abs(lifeRaw - 1) < CYCLE.stoppage_pressure_deadband ? 1 : clamp(lifeRaw, 0.6, 1.1);

  // What the oscilloscope and shaders need, in the display's phase-fraction layout.
  const refCycleMs = ref.cycleMs;
  const cycleMs = r.shortStroke ? refCycleMs : r.cycleMs;
  const unlockShift = (ref.tUnlockMs - r.tUnlockMs) * 0.046;      // earlier unlock moves left on the graph
  const unlockStartP = clamp(0.452 - unlockShift, 0.425, 0.475);
  const display = {
    cycleMs: Number(cycleMs.toFixed(1)),
    cyclicRpm: r.shortStroke ? 0 : Math.round(60000 / cycleMs),
    peakGasPsi: Math.round(r.peakGasPsi),
    unlockStartP,
    unlockPeakP: unlockStartP + clamp(0.048 * (ref.v0 / r.v0), 0.034, 0.060),
    gasDecay: clamp(23.0 * (ref.v0 / r.v0), 16.0, 30.0),
    accelExp: clamp(Math.pow(ref.v0 / r.v0, 0.7), 0.6, 1.15),
    camMult: clamp(0.92 * (1 + r.residualPsi / CYCLE.grip_psi) / (1 + ref.residualPsi / CYCLE.grip_psi), 0.7, 1.3),
    dwellDecay: (BARREL_EXIT[base.barrelLengthIn] || BARREL_EXIT[14.5]).dwell_decay,
    strokeFracMax: r.shortStroke ? clamp(0.5 * (r.v0 / ref.v0) + 0.3, 0.4, 0.92) : 1.0,
  };

  return {
    label: CYCLE.label,
    usesAdjustableBlock,
    gasDrive: Number(r.drive.toFixed(3)),
    reciprocatingOz: Number(r.reciprocatingOz.toFixed(2)),
    launchVelocityMps: Number(r.v0.toFixed(2)),
    peakGasPsi: Math.round(r.peakGasPsi),
    unlockMs: Number(r.tUnlockMs.toFixed(2)),
    residualPsi: Math.round(r.residualPsi),
    bufferImpactMps: Number(r.vImpact.toFixed(2)),
    bufferImpactJ: Number(r.impactJ.toFixed(2)),
    shortStroke: r.shortStroke,
    cycleMs: r.shortStroke ? null : Number(r.cycleMs.toFixed(1)),
    cyclicRpm: display.cyclicRpm,
    ejectionClock: Number(r.ejectionClock.toFixed(2)),
    ejectionClockText: formatClock(r.ejectionClock),
    ejectionLabel: ejectionLabel(r.ejectionClock, r.shortStroke),
    recoilFactor,
    stoppageMult,
    lifeMult,
    display,
  };
}
