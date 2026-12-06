// Speed-Tac Simulation Engine — the try-it lab.
// Fire the same short string twice with one thing changed and read the two groups side by side.
// Everything here is MODELED. The lab only offers changes the engine models as affecting where a
// round lands (optic, trigger, position). The carrier is not offered: its relief geometry changes
// magazine seating only, so it has nothing to show on a group.
import { PARTS_BY_ID, SHOOTER } from './catalog.js';
import { sessionTape } from './tape.js';

export const LAB = {
  label: 'MODELED',
  rounds: 5,
  distances_m: [100, 200, 300],
  even_within: 0.15,             // groups within 15% of each other are called even
  part_gap: 10,                  // a tape part has to move this many points to be worth naming
  kinds: {
    optic: { name: 'Optic', options: ['optic_reddot', 'optic_prism4x', 'optic_irons'] },
    trigger: { name: 'Trigger', options: ['trig_milspec', 'trig_enhanced', 'trig_twostage', 'trig_cassette'] },
    position: { name: 'Position', options: ['prone_supported', 'prone_unsupported', 'kneeling_supported', 'standing_supported', 'standing_unsupported'] },
  },
};

// What the engine knows about one option, for the "what changed" line.
export function labOption(kind, id) {
  if (kind === 'position') { const p = SHOOTER.positions[id]; return p ? { kind, id, name: p.name, swayMult: p.sway_mult } : null; }
  const part = PARTS_BY_ID.get(id); if (!part) return null;
  if (kind === 'optic') return { kind, id, name: part.shortName || part.name, magnification: part.magnification || 1 };
  if (kind === 'trigger') return { kind, id, name: part.shortName || part.name, pullLb: part.pull_weight, stages: part.stages || 1 };
  return null;
}

// shots: [{ x, y, hit, tape }] impacts in MOA from the target center (+x left, +y up).
export function labGroup(shots, distanceM = 100) {
  const s = (shots || []).filter((q) => q && Number.isFinite(q.x) && Number.isFinite(q.y)), n = s.length;
  if (!n) return { n: 0, hits: 0, centerX: 0, centerY: 0, meanRadiusMoa: 0, extremeSpreadMoa: 0, meanRadiusIn: 0, tape: sessionTape([]) };
  const cx = s.reduce((a, q) => a + q.x, 0) / n, cy = s.reduce((a, q) => a + q.y, 0) / n;
  const mr = s.reduce((a, q) => a + Math.hypot(q.x - cx, q.y - cy), 0) / n;
  let es = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) es = Math.max(es, Math.hypot(s[i].x - s[j].x, s[i].y - s[j].y));
  const inPerMoa = 1.047 * (distanceM * 1.0936) / 100, r2 = (v) => Number(v.toFixed(2));
  return { n, hits: s.filter((q) => q.hit).length, centerX: r2(cx), centerY: r2(cy), meanRadiusMoa: r2(mr), extremeSpreadMoa: r2(es),
    meanRadiusIn: Number((mr * inPerMoa).toFixed(1)), tape: sessionTape(s.map((q) => q.tape)) };
}

const PART_NAME = { hold: 'hold', aim: 'aim', press: 'trigger press', breath: 'breathing', follow: 'follow-through' };

// a, b: { option: labOption(...), group: labGroup(...) }. Returns the verdict and the lines to show.
export function compareLab({ kind, a, b, distanceM = 100 }) {
  const A = a.option, B = b.option, ga = a.group, gb = b.group, lines = [];
  const enough = ga.n >= 3 && gb.n >= 3, big = Math.max(ga.meanRadiusMoa, gb.meanRadiusMoa);
  const rel = enough && big > 0 ? (gb.meanRadiusMoa - ga.meanRadiusMoa) / big : 0;
  const winner = !enough ? 'none' : Math.abs(rel) < LAB.even_within ? 'even' : rel > 0 ? 'a' : 'b';
  if (!enough) lines.push('Not enough rounds landed to read a group. Fire all of them.');
  else if (winner === 'even') lines.push(`No real difference in group size: ${ga.meanRadiusMoa.toFixed(1)} against ${gb.meanRadiusMoa.toFixed(1)} MOA.`);
  else { const w = winner === 'a' ? a : b, l = winner === 'a' ? b : a;
    lines.push(`Tighter with ${w.option.name}: ${w.group.meanRadiusMoa.toFixed(1)} MOA against ${l.group.meanRadiusMoa.toFixed(1)}. That is ${w.group.meanRadiusIn.toFixed(1)} in against ${l.group.meanRadiusIn.toFixed(1)} in at ${distanceM} m.`); }
  if (ga.hits !== gb.hits) lines.push(`Hits: ${ga.hits} of ${ga.n} with ${A.name}, ${gb.hits} of ${gb.n} with ${B.name}.`);
  // What the engine models the change as doing. Facts about the setup, not a promise about the shooter.
  if (kind === 'optic') lines.push(A.magnification === B.magnification ? `Both are ${A.magnification}x. The difference is the sight picture.`
    : `${A.name} is ${A.magnification}x, ${B.name} is ${B.magnification}x. Magnification shows you your wobble. It does not take it away.`);
  if (kind === 'trigger') lines.push(`${A.name} breaks near ${A.pullLb} lb, ${B.name} near ${B.pullLb} lb. Less weight and travel moves the sights less at the break.`);
  if (kind === 'position') { const lo = A.swayMult <= B.swayMult ? A : B, hi = lo === A ? B : A;
    lines.push(lo.swayMult === hi.swayMult ? 'Both positions carry the same wobble.' : `${hi.name} carries ${(hi.swayMult / lo.swayMult).toFixed(1)} times the wobble of ${lo.name.toLowerCase()}.`); }
  // The part of the shot that moved the most between the strings.
  let focus = null;
  if (ga.tape.shots && gb.tape.shots) { const d = Object.keys(PART_NAME).map((k) => ({ k, va: ga.tape.parts[k], vb: gb.tape.parts[k] })).sort((p, q) => Math.abs(q.va - q.vb) - Math.abs(p.va - p.vb))[0];
    if (Math.abs(d.va - d.vb) >= LAB.part_gap) { focus = d.k; lines.push(`The biggest change was your ${PART_NAME[d.k]}: ${d.va} with ${A.name}, ${d.vb} with ${B.name}.`); } }
  const caveat = `${Math.max(ga.n, gb.n)} rounds each is a small sample. Run it again before you trust it.`;
  return { label: LAB.label, kind, winner, relDiff: Number(rel.toFixed(2)), focus, lines, caveat };
}
