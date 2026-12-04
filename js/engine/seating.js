// Speed-Tac Simulation Engine — closed-bolt magazine seating.
// F_req(n, x) = F_spring(n, x) + F_interference(n, x) + F_tol(x)
// The mag stops at the first insertion depth where F_req exceeds the push.
import { BASE_RIFLE } from './catalog.js';
import { clamp, smoothstep } from './util.js';

export function evaluateMagSeatingForceAt(carrierPart, magPart, insertion01) {
  const x = clamp(insertion01, 0, 1);
  const n = magPart.capacity || 30;

  // Follower spring: rises with round count and with insertion lift.
  const fSpring = 6.5 + 12.2 * Math.pow(n / 30, 1.65) * smoothstep(0.0, 0.92, x);

  // Top-round interference against the carrier underside on a closed bolt.
  // Only a full magazine (n > 28) near full insertion reaches the carrier.
  let fInterference = 0.0;
  if (n > 28) {
    const fullFactor = clamp((n - 28) / 2.0, 0, 1);
    fInterference = 31.0 * (carrierPart.seating_interference ?? 0.90) * fullFactor * smoothstep(0.81, 0.90, x);
  }

  // Out-of-spec magazine body / feed-lip drag.
  const fTol = (magPart.tolerance_drag || 0.0) * smoothstep(0.35, 0.78, x);

  return { x, fSpring, fInterference, fTol, fReq: fSpring + fInterference + fTol };
}

export function evaluateMagSeatingSummary(carrierPart, magPart, maxPushLbf = BASE_RIFLE.player_max_push_lbf) {
  let stopX = 1.0;
  let peakForceLbf = 0.0;
  for (let i = 0; i <= 200; i++) {
    const x = i / 200;
    const step = evaluateMagSeatingForceAt(carrierPart, magPart, x);
    if (step.fReq > maxPushLbf) {
      stopX = x;
      peakForceLbf = step.fReq;
      break;
    }
    peakForceLbf = Math.max(peakForceLbf, step.fReq);
  }
  const latched = stopX >= 0.985;
  const stopPct = Math.round(stopX * 100);
  const outOfSpec = (magPart.tolerance_drag || 0) > 5;
  return {
    latched,
    stopPct,
    roundsSeated: magPart.capacity || 30,
    peakForceLbf: Number(peakForceLbf.toFixed(1)),
    maxPushLbf,
    cause: latched ? 'none' : (outOfSpec ? 'magazine_tolerance' : 'carrier_interference'),
    statusText: latched
      ? `CLICK! ${magPart.capacity}/${magPart.capacity} LATCHED (${peakForceLbf.toFixed(1)} lbf)`
      : (outOfSpec
          ? `OUT-OF-SPEC DRAG — STOPS AT ${stopPct}%`
          : `FLAT-CARRIER BIND — STOPS AT ${stopPct}%`),
  };
}
