// Speed-Tac Simulation Engine — long-range trajectory.
// A point-mass solver on the G7 standard drag curve, for ranges past the short table in
// BALLISTICS_TABLE (which stops at 350 yd). Gives bullet path, time of flight, remaining velocity
// and crosswind drift out to TRAJ.max_m, in air of any density. MODELED: one bullet (TRAJ.bullet),
// flat fire, no spin drift, no Coriolis, no humidity. The daily run still uses the short table.
import { clamp } from './util.js';

export const TRAJ = {
  label: 'MODELED',
  bullet: 'M855 62 gr',
  bc_g7: 0.151,                  // lb/in^2, G7
  sight_height_in: 2.6,          // sight line above the bore
  ref_zero_yd: 50,               // the path is given against the same 50 yd reference zero as BALLISTICS_TABLE
  max_m: 800,
  step_s: 0.0005,
  sample_m: 5,
  std_density: 1.225,            // kg/m^3 at sea level, 59 F
  site: { name: 'Phoenix', altitude_ft: 1100 },
  // Air temperature by the range's light, for the page to hand to airDensity.
  temp_f: { dawn: 62, midday: 104, dusk: 95, overcast: 80 },
};

// G7 standard drag coefficient against Mach number.
const G7 = [[0, .1198], [.05, .1197], [.1, .1196], [.15, .1194], [.2, .1193], [.25, .1194], [.3, .1194], [.35, .1194], [.4, .1193], [.45, .1193], [.5, .1194], [.55, .1193], [.6, .1194], [.65, .1197], [.7, .1202], [.725, .1207], [.75, .1215], [.775, .1226], [.8, .1242], [.825, .1266], [.85, .1306], [.875, .1368], [.9, .1464], [.925, .166], [.95, .2054], [.975, .2993], [1, .3803], [1.025, .4015], [1.05, .4043], [1.075, .4034], [1.1, .4014], [1.125, .3987], [1.15, .3955], [1.2, .3884], [1.25, .381], [1.3, .3732], [1.35, .3657], [1.4, .358], [1.5, .344], [1.55, .3376], [1.6, .3315], [1.65, .326], [1.7, .3209], [1.75, .316], [1.8, .3117], [1.85, .3078], [1.9, .3042], [1.95, .301], [2, .298], [2.05, .2951], [2.1, .2922], [2.15, .2892], [2.2, .2864], [2.25, .2835], [2.3, .2807], [2.35, .2779], [2.4, .2752], [2.45, .2725], [2.5, .2697], [2.55, .267], [2.6, .2643], [2.65, .2615], [2.7, .2588], [2.75, .2561], [2.8, .2533], [2.85, .2506], [2.9, .2479], [2.95, .2451], [3, .2424], [3.1, .2368], [3.2, .2313], [3.3, .2258], [3.4, .2205], [3.5, .2154]];
function cdG7(mach) {
  if (mach <= 0) return G7[0][1]; if (mach >= G7[G7.length - 1][0]) return G7[G7.length - 1][1];
  let lo = 0, hi = G7.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (G7[mid][0] <= mach) lo = mid; else hi = mid; }
  const [m0, c0] = G7[lo], [m1, c1] = G7[hi]; return c0 + (c1 - c0) * (mach - m0) / (m1 - m0);
}

// Air at the firing point. Dry air, standard pressure for the altitude.
export function airDensity({ tempF = 59, altitudeFt = 0 } = {}) {
  const tK = (tempF - 32) * 5 / 9 + 273.15, hM = altitudeFt * 0.3048;
  const pressure = 101325 * Math.pow(1 - 2.25577e-5 * hM, 5.25588), rho = pressure / (287.05 * tK);
  return { tempF, altitudeFt, rho: Number(rho.toFixed(4)), ratio: Number((rho / TRAJ.std_density).toFixed(3)), soundMps: Number((331.3 * Math.sqrt(tK / 273.15)).toFixed(1)) };
}
const STD_AIR = airDensity();

// One flight, sampled every TRAJ.sample_m: gravity drop from the bore line, time and speed.
const flights = new Map();
function flight(muzzleVelFps, air) {
  const key = `${Math.round(muzzleVelFps)}|${air.rho}|${air.soundMps}`; let f = flights.get(key); if (f) return f;
  const k = (Math.PI / 8) * air.rho / (TRAJ.bc_g7 * 703.07), g = 9.80665, dt = TRAJ.step_s, maxX = TRAJ.max_m + 60;
  let x = 0, y = 0, vx = muzzleVelFps * 0.3048, vy = 0, t = 0, next = 0; const out = [];
  while (x <= maxX && vx > 60) {
    if (x >= next) { out.push({ m: next, dropM: y, tofS: t, velMps: Math.hypot(vx, vy) }); next += TRAJ.sample_m; }
    const v = Math.hypot(vx, vy), a = k * cdG7(v / air.soundMps) * v;      // drag acceleration per unit of velocity
    // Midpoint step.
    const mvx = vx - a * vx * dt / 2, mvy = vy - (g + a * vy) * dt / 2, mv = Math.hypot(mvx, mvy), ma = k * cdG7(mv / air.soundMps) * mv;
    x += mvx * dt; y += mvy * dt; vx -= ma * mvx * dt; vy -= (g + ma * mvy) * dt; t += dt;
  }
  if (flights.size > 24) flights.clear();
  flights.set(key, out); return out;
}
function at(f, m) {
  const i = clamp(Math.floor(m / TRAJ.sample_m), 0, f.length - 2), a = f[i], b = f[i + 1], u = clamp((m - a.m) / (b.m - a.m), 0, 1);
  return { dropM: a.dropM + (b.dropM - a.dropM) * u, tofS: a.tofS + (b.tofS - a.tofS) * u, velMps: a.velMps + (b.velMps - a.velMps) * u };
}

// The same shape as evaluateExternalBallistics, good to TRAJ.max_m: where the round is against a
// sight line zeroed at TRAJ.ref_zero_yd, how long it took and how fast it is still going.
export function longRangeBallistics(distanceYd, muzzleVelFps = 2970, air = STD_AIR) {
  const f = flight(muzzleVelFps, air), m = clamp(distanceYd * 0.9144, 1, TRAJ.max_m + 50), zM = TRAJ.ref_zero_yd * 0.9144, h = TRAJ.sight_height_in * 0.0254;
  const p = at(f, m), z = at(f, zM), pathM = -h + p.dropM + (m / zM) * (h - z.dropM);
  const pathIn = pathM / 0.0254, yd = m / 0.9144, moa = pathIn / (1.047 * yd / 100);
  return { dropInches: Number(pathIn.toFixed(2)), dropMoa: Number(moa.toFixed(2)), tofSec: Number(p.tofS.toFixed(4)),
           velFps: Math.round(p.velMps / 0.3048), mach: Number((p.velMps / air.soundMps).toFixed(2)) };
}

// Crosswind drift by the lag-time rule, on the solver's time of flight. + wind blows right to left
// and pushes the round left (+x), the engine's convention.
export function longWindDriftMoa(distanceYd, windMph, muzzleVelFps = 2970, air = STD_AIR) {
  if (!windMph || distanceYd <= 0) return 0;
  const tof = longRangeBallistics(distanceYd, muzzleVelFps, air).tofSec, vac = (distanceYd * 3) / muzzleVelFps;
  const driftIn = windMph * 17.6 * Math.max(0, tof - vac);
  return Number((driftIn / (1.047 * distanceYd / 100)).toFixed(2));
}

// Everything one long shot needs, to pass as `ballistics` to resolveShot / resolveQualShot.
export function longShotBallistics({ distanceYd, muzzleVelFps = 2970, air = STD_AIR, windMph = 0 }) {
  const b = longRangeBallistics(distanceYd, muzzleVelFps, air);
  return { ...b, windXMoa: longWindDriftMoa(distanceYd, windMph, muzzleVelFps, air), supersonic: b.mach > 1.05, label: TRAJ.label };
}
