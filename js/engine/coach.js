// Speed-Tac Simulation Engine — the coach's eye.
// Reads a group the way a line coach does: fix the shooter before you touch the sights.
// A loose group says nothing reliable about the zero, so the advice is fundamentals first;
// only a tight group gets walked onto the mark.
import { COACH } from './catalog.js';

function axisStats(shots) {
  const n = shots.length;
  const mx = shots.reduce((a, s) => a + s.impactXMoa, 0) / n;
  const my = shots.reduce((a, s) => a + s.impactYMoa, 0) / n;
  const sdX = Math.sqrt(shots.reduce((a, s) => a + (s.impactXMoa - mx) ** 2, 0) / n);
  const sdY = Math.sqrt(shots.reduce((a, s) => a + (s.impactYMoa - my) ** 2, 0) / n);
  return { mx, my, sdX, sdY };
}
function extremeSpread(shots) {
  let m = 0;
  for (let i = 0; i < shots.length; i++) for (let j = i + 1; j < shots.length; j++) {
    m = Math.max(m, Math.hypot(shots[i].impactXMoa - shots[j].impactXMoa, shots[i].impactYMoa - shots[j].impactYMoa));
  }
  return m;
}
function clickText(n, pos, neg) {
  if (!n) return null;
  return `${Math.abs(n)} click${Math.abs(n) === 1 ? '' : 's'} ${n > 0 ? pos : neg}`;
}

// analysis: the result of analyzeZeroGroup. shots: the same shots ({ impactXMoa, impactYMoa }).
// Returns { call, focus, touchSights, line, detail }.
//   call: 'zeroed' | 'adjust_sights' | 'fundamentals' | 'off_paper'
//   focus: 'none' | 'sights' | 'breathing' | 'trigger' | 'flyer' | 'position' | 'boresight'
export function coachGroup(analysis, shots) {
  const out = { label: COACH.label, call: '', focus: 'none', touchSights: false, line: '', detail: '',
                sdXMoa: null, sdYMoa: null, groupMoa: analysis.groupMoa };
  if (!analysis.readable) {
    out.call = 'off_paper'; out.focus = 'boresight';
    out.line = 'Not enough holes on paper to read.';
    out.detail = 'Check you are on your own target, get back on the boresight, and fire again. Do not chase it with the sights.';
    return out;
  }
  if (analysis.zeroed) {
    out.call = 'zeroed';
    out.line = 'Tight and on the mark. That is a zero.';
    out.detail = 'Leave the sights alone and confirm at distance.';
    return out;
  }
  const { sdX, sdY } = axisStats(shots);
  out.sdXMoa = Number(sdX.toFixed(2)); out.sdYMoa = Number(sdY.toFixed(2));
  const tight = analysis.groupMoa <= COACH.tight_group_moa;
  if (tight) {
    const parts = [clickText(analysis.recommend.clicksX, 'left', 'right'), clickText(analysis.recommend.clicksY, 'up', 'down')].filter(Boolean);
    out.call = 'adjust_sights'; out.focus = 'sights'; out.touchSights = true;
    out.line = 'Good tight group. Now move it.';
    out.detail = parts.length ? `Come ${parts.join(' and ')}, then fire to confirm.` : 'It is close. Fire one more group to confirm.';
    return out;
  }
  // Loose group: the sights stay where they are.
  out.call = 'fundamentals';
  let flyer = false;
  if (shots.length >= 4) {
    const full = extremeSpread(shots);
    for (let i = 0; i < shots.length && !flyer; i++) {
      const rest = shots.filter((_, j) => j !== i);
      if (extremeSpread(rest) <= full * (1 - COACH.flyer_shrink) && extremeSpread(rest) <= COACH.tight_group_moa) flyer = true;
    }
  }
  if (flyer) {
    out.focus = 'flyer';
    out.line = 'Four together and one that got away.';
    out.detail = 'You know which one it was. Same hold, same press, fire again. Leave the sights alone.';
  } else if (sdY > sdX * COACH.string_ratio) {
    out.focus = 'breathing';
    out.line = 'The group is strung up and down. That is breathing.';
    out.detail = 'Fire at the same point in every breath, at the bottom of the exhale. Leave the sights alone.';
  } else if (sdX > sdY * COACH.string_ratio) {
    out.focus = 'trigger';
    out.line = 'The group is strung side to side. That is the trigger.';
    out.detail = 'Press straight back and let the shot surprise you. Leave the sights alone.';
  } else {
    out.focus = 'position';
    out.line = 'The group is loose all around. Settle in before anything else.';
    out.detail = 'Get every point of support you can: sandbag, magazine on the deck, same cheek weld. Leave the sights alone.';
  }
  return out;
}

// For a line of shooters: who the coach walks to first. Off paper, then loosest group.
// entries: [{ id, analysis }]. Returns the ids in coaching order.
export function coachingOrder(entries) {
  const rank = (a) => (!a.readable ? 1000 : a.zeroed ? -1 : a.groupMoa);
  return [...entries].sort((p, q) => rank(q.analysis) - rank(p.analysis)).map((e) => e.id);
}

// ---------------------------------------------------------------------------------------------
// The run coach: reads a whole string of shots the way a coach with a shot-tape trainer does.
// log: one entry per round fired at a target:
//   { n, distanceM, position, hit, zone, dxMoa, dyMoa (impact from target center, + = left / up),
//     halfWMoa, halfHMoa, tape (analyzeTape result or null), inPause, pressCall, windXMoa, bpm,
//     holdS (breath held this long at the break), comfortS, reactS (target up to shot), afterReload,
//     cause (explainShot cause) }
// ctx: { baseBpm, zeroErrXMoa, zeroErrYMoa, hand }
// Returns { shots, hits, findings: [{ key, severity 0..1, line, evidence }], top, drill, facts }.
// Every line is built from counts in the log. MODELED; it never claims a medical or official reading.
export function coachRun(log, ctx = {}) {
  const L = (log || []).filter((s) => s && s.distanceM), n = L.length, out = { label: 'MODELED', shots: n, hits: 0, findings: [], top: [], drill: '', facts: {} };
  if (n < 5) { out.drill = 'Fire a full string and the coach will have something to read.'; return out; }
  const rate = (a) => (a.length ? a.filter((s) => s.hit).length / a.length : null), pct = (v) => Math.round(v * 100), avg = (a, f) => (a.length ? a.reduce((x, s) => x + f(s), 0) / a.length : 0);
  const hits = L.filter((s) => s.hit), miss = L.filter((s) => !s.hit); out.hits = hits.length;
  const F = [], add = (key, severity, line, evidence) => F.push({ key, severity: Number(Math.max(0, Math.min(1, severity)).toFixed(2)), line, evidence });
  // Breathing: shots that broke outside the pause, and what it cost.
  const inP = L.filter((s) => s.inPause), outP = L.filter((s) => !s.inPause);
  if (outP.length >= 3) { const a = rate(inP), b = rate(outP);
    add('breath', (outP.length / n) * (a != null && b != null ? 0.6 + Math.max(0, a - b) : 0.6), `${outP.length} of ${n} rounds broke while you were still breathing${a != null && b != null && a - b > 0.1 ? `: you hit ${pct(a)}% in the pause and ${pct(b)}% outside it` : ''}. Let it out, wait for the still moment, then press.`, { outsidePause: outP.length, hitInPause: a, hitOutside: b }); }
  // Holding too long.
  const long = L.filter((s) => s.comfortS && s.holdS > s.comfortS);
  if (long.length >= 2) add('hold_long', 0.35 + long.length / n, `You held your breath past the steady window on ${long.length} rounds, and hit ${pct(rate(long) || 0)}% of them. When the shake starts, breathe and start over. Do not force the shot.`, { rounds: long.length, hitRate: rate(long) });
  // Trigger.
  const bad = L.filter((s) => s.pressCall && s.pressCall !== 'clean' && s.pressCall !== 'ok'), kinds = {}; for (const s of bad) kinds[s.pressCall] = (kinds[s.pressCall] || 0) + 1;
  const pressMiss = miss.filter((s) => s.cause === 'press').length;
  if (bad.length >= 3 || pressMiss >= 2) { const top = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0], word = { slapped: 'slapped', jerked: 'snatched at the end', pushed_left: 'pushed left', pushed_right: 'pushed right' }[top ? top[0] : ''] || 'rushed';
    add('press', 0.3 + bad.length / n + pressMiss * 0.08, `The trigger: ${bad.length} of ${n} presses were ${word}${pressMiss ? `, and the press alone threw ${pressMiss} round${pressMiss > 1 ? 's' : ''} off the target` : ''}. Same speed all the way through the break, straight back.`, { roughPresses: bad.length, kinds, missesFromPress: pressMiss }); }
  // The hold itself (from the tape).
  const tapes = L.filter((s) => s.tape && s.tape.ok);
  if (tapes.length >= 5) { const parts = {}; for (const k of ['hold', 'aim', 'press', 'breath', 'follow']) parts[k] = Math.round(avg(tapes, (s) => s.tape.parts[k])); out.facts.tape = { average: Math.round(avg(tapes, (s) => s.tape.total)), parts };
    if (parts.follow < 65) add('follow', (70 - parts.follow) / 70 + 0.2, `Follow-through scored ${parts.follow} of 100. You are coming off the trigger and the sights as the shot breaks. Hold the trigger back and call where the sights were.`, { follow: parts.follow });
    if (parts.aim < 65) add('aim', (70 - parts.aim) / 70 + 0.15, `Your hold is steady but parked off the middle (aim ${parts.aim} of 100). Move the whole position, not just the muzzle.`, { aim: parts.aim }); }
  // Where the rounds center: a zero or hold problem, not a wobble problem.
  { const real = L.filter((s) => Number.isFinite(s.dxMoa)), mx = avg(real, (s) => s.dxMoa), my = avg(real, (s) => s.dyMoa), m = Math.hypot(mx, my);
    out.facts.center = { xMoa: Number(mx.toFixed(1)), yMoa: Number(my.toFixed(1)) };
    const ze = Math.hypot(ctx.zeroErrXMoa || 0, ctx.zeroErrYMoa || 0);
    if (m >= 1.5 && real.length >= 8) add('center', Math.min(1, m / 5) * (ze >= 1.5 ? 1 : 0.7), `Your rounds center ${m.toFixed(1)} MOA ${Math.abs(my) > 0.7 ? (my > 0 ? 'high' : 'low') : ''}${Math.abs(my) > 0.7 && Math.abs(mx) > 0.7 ? ' and ' : ''}${Math.abs(mx) > 0.7 ? (mx > 0 ? 'left' : 'right') : ''} of where you aimed.${ze >= 1.5 ? ` Your zero was off ${ze.toFixed(1)} MOA: that is the rifle, not you. Fix it on the paper.` : ' The zero was good, so that is your hold or your press.'}`, { xMoa: mx, yMoa: my, zeroErrMoa: ze }); }
  // Far targets.
  const far = L.filter((s) => s.distanceM >= 250), near = L.filter((s) => s.distanceM <= 150);
  if (far.length >= 3 && rate(far) < 0.7) { const low = far.filter((s) => !s.hit && s.dyMoa < -s.halfHMoa * 0.5).length, fm = far.filter((s) => !s.hit).length;
    add('far', (0.75 - rate(far)) + 0.3, `At 250 and 300 m you hit ${far.filter((s) => s.hit).length} of ${far.length}${low >= 2 ? `, and ${low} of the ${fm} misses went low. The round drops out there: hold on the head` : '. Slow down out there: the target is small and stays up longer than you think'}.`, { hit: rate(far), missedLow: low }); }
  // Wind.
  const wind = miss.filter((s) => Math.abs(s.windXMoa || 0) > 1 && Math.abs(s.dxMoa) > s.halfWMoa);
  if (wind.length >= 2) add('wind', 0.3 + wind.length * 0.1, `${wind.length} misses went off the side with the wind pushing more than a minute. Read the flag before the target comes up and hold into it.`, { rounds: wind.length });
  // Heart rate.
  if (ctx.baseBpm) { const hot = L.filter((s) => s.bpm > ctx.baseBpm + 8), cool = L.filter((s) => s.bpm <= ctx.baseBpm + 8);
    if (hot.length >= 4 && cool.length >= 4 && rate(cool) - rate(hot) > 0.12) add('heart', 0.3 + (rate(cool) - rate(hot)), `With your heart rate up you hit ${pct(rate(hot))}%, settled you hit ${pct(rate(cool))}%. After you move, take two full breaths before the first round.`, { hot: rate(hot), settled: rate(cool) });
    out.facts.bpm = { base: ctx.baseBpm, peak: Math.round(Math.max(...L.map((s) => s.bpm || 0))) }; }
  // Positions.
  { const by = {}; for (const s of L) (by[s.position] ||= []).push(s); const rows = Object.entries(by).filter(([, a]) => a.length >= 4).map(([p, a]) => ({ p, r: rate(a), n: a.length })).sort((a, b) => a.r - b.r);
    out.facts.positions = rows.map((x) => ({ position: x.p, hit: Number(x.r.toFixed(2)), rounds: x.n }));
    if (rows.length >= 2 && rows[rows.length - 1].r - rows[0].r >= 0.2) add('position', 0.25 + (rows[rows.length - 1].r - rows[0].r) * 0.6, `${rows[0].p.replace(/_/g, ' ')} is where it came apart: ${pct(rows[0].r)}% against ${pct(rows[rows.length - 1].r)}% ${rows[rows.length - 1].p.replace(/_/g, ' ')}. Build that position first, then look for the target.`, { worst: rows[0], best: rows[rows.length - 1] }); }
  // Rushing, and the first round after a reload.
  const quick = L.filter((s) => s.reactS != null && s.reactS < 0.9);
  if (quick.length >= 4 && rate(quick) < (rate(L) || 0) - 0.12) add('rush', 0.3 + (rate(L) - rate(quick)), `Rounds fired inside a second of the target coming up hit ${pct(rate(quick))}%. Your average is ${pct(rate(L))}%. See the sights, then press.`, { quick: quick.length, hit: rate(quick) });
  const ar = L.filter((s) => s.afterReload); if (ar.length >= 2 && rate(ar) <= 0.34) add('after_reload', 0.4, `You missed ${ar.filter((s) => !s.hit).length} of the ${ar.length} first rounds after a reload. Reload, get your position back, breathe, then shoot.`, { rounds: ar.length, hit: rate(ar) });
  // Fading or improving.
  { const h = Math.floor(n / 2), a = rate(L.slice(0, h)), b = rate(L.slice(-h)); out.facts.trend = { firstHalf: Number(a.toFixed(2)), secondHalf: Number(b.toFixed(2)) };
    if (a - b > 0.2) add('fading', 0.3 + (a - b) * 0.6, `You faded: ${pct(a)}% in the first half, ${pct(b)}% in the second. That is breathing and patience running out, not skill.`, { first: a, second: b }); }
  F.sort((x, y) => y.severity - x.severity); out.findings = F; out.top = F.slice(0, 3);
  const DR = { breath: 'Drill: five rounds, each one only in the pause. Count "out, two, press".', hold_long: 'Drill: if the shot has not broken in four seconds, breathe and restart. Ten reps.', press: 'Drill: ten slow presses on the 25 m paper, same speed start to finish.',
    follow: 'Drill: hold the trigger back for a full second after every shot and say where the sights were.', aim: 'Drill: close your eyes, breathe, open them. If the sights moved off, shift your body, not your arms.', center: 'Drill: back to the 25 m paper. Shoot five, move the group onto the mark, confirm with five.',
    far: 'Drill: practice lane, only 250 and 300 m targets. Hold on the head.', wind: 'Drill: before every exposure, say the wind out loud: direction and how hard.', heart: 'Drill: stress shoot. Ten push-ups, two breaths, then one round. Repeat.', position: 'Drill: dry practice getting into that position ten times before you fire it again.',
    rush: 'Drill: say "sights" out loud before every press.', after_reload: 'Drill: reload, then touch your cheek to the stock and breathe once before you look for the target.', fading: 'Drill: shoot the last magazine first while you are fresh, and notice the difference.' };
  out.drill = F.length ? DR[F[0].key] : 'No weak spot in that string. Do it again on a harder setting.';
  out.facts = { ...out.facts, shots: n, hits: hits.length, center_hits: hits.filter((s) => s.zone !== 'edge').length, outsidePause: outP.length, roughPresses: bad.length, heldTooLong: long.length,
    far: far.length ? { rounds: far.length, hits: far.filter((s) => s.hit).length } : null, near: near.length ? { rounds: near.length, hits: near.filter((s) => s.hit).length } : null,
    zeroErrMoa: Number(Math.hypot(ctx.zeroErrXMoa || 0, ctx.zeroErrYMoa || 0).toFixed(1)) };
  return out;
}
