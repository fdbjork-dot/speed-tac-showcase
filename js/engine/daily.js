// Speed-Tac Simulation Engine — the daily run.
// One course per date, the same for every player: a timed zero, then 40 pop-up targets that come
// up as singles, pairs and triples across the field. Scoring is fixed and published here, so a
// run can be re-scored from its shot log.
import { DAILY, RANGE } from './catalog.js';
import { createSeededRng, hashString } from './util.js';
import { qualTarget, onSilhouette } from './qual.js';
import { evaluateExternalBallistics } from './range.js';
import { dailyDummy } from './weapon.js';

// The date key everyone shares: the calendar day in Phoenix (UTC-7, no daylight saving).
export function dailyKey(nowMs = Date.now()) {
  return new Date(nowMs - 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function pick(rng, items, weights) {
  const total = weights.reduce((a, w) => a + w, 0); let r = rng() * total;
  for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}

// Where a target at a distance sits in the sight picture: near ones low, far ones high, the field
// centered on the sight line.
const fieldY = (m) => ((m - 50) / 250 - 0.5) * DAILY.horizon_rise_moa;
// The ground line (where the foot of a target at that distance sits).
const groundY = (m) => fieldY(m) - qualTarget(m).halfHeightMoa;

// The ground line at any distance, for drawing the range: interpolated between the target rows,
// the backstop behind 300 m.
export function dailyGroundYMoa(m) {
  const D = DAILY, ds = D.distances_m;
  if (m >= D.backstop_m) return groundY(ds[ds.length - 1]) + 2;
  if (m >= ds[ds.length - 1]) return groundY(ds[ds.length - 1]) + 2 * (m - ds[ds.length - 1]) / (D.backstop_m - ds[ds.length - 1]);
  if (m <= ds[0]) return groundY(ds[0]) - 30 * (ds[0] - m) / (ds[0] - D.near_ground_m);
  for (let i = 1; i < ds.length; i++) if (m <= ds[i]) return groundY(ds[i - 1]) + (groundY(ds[i]) - groundY(ds[i - 1])) * (m - ds[i - 1]) / (ds[i] - ds[i - 1]);
  return groundY(ds[ds.length - 1]);
}

// The fixed target emplacements of a lane: three per distance, one in each third. The same every day;
// what changes is which ones come up, and when.
// How large the day's targets are, by difficulty. 1.0 is true angular size (hard, and the record run).
export function dailyTargetScale(difficultyId = DAILY.record_difficulty) { return dailyDifficulty(difficultyId).target_scale ?? RANGE.target_scale; }
// What the range tells the shooter at a difficulty: the round count, and the call to reload.
export function dailyAssists(difficultyId = DAILY.record_difficulty) { return { round_count: false, reload_call: false, ...(dailyDifficulty(difficultyId).assists || {}) }; }
function dailyTarget(m, difficultyId) {
  const tg = qualTarget(m), k = dailyTargetScale(difficultyId) / RANGE.target_scale;
  return { ...tg, halfWidthMoa: Number((tg.halfWidthMoa * k).toFixed(2)), halfHeightMoa: Number((tg.halfHeightMoa * k).toFixed(2)) };
}
export function dailyEmplacements(difficultyId = DAILY.record_difficulty) {
  const D = DAILY, third = (D.field_half_width_moa * 2) / 3, out = [];
  for (const m of D.distances_m) for (const slot of [-1, 0, 1]) {
    // Where a target stands never changes with its size: the place comes from the full-size target.
    const base = qualTarget(m), tg = dailyTarget(m, difficultyId), r = createSeededRng(hashString(`empl:${m}:${slot}`) || 1);
    const x = slot * third + (r() - 0.5) * Math.max(0, third - base.halfWidthMoa * 2 - 8);
    const y = fieldY(m) + (r() - 0.5) * 6 - base.halfHeightMoa + tg.halfHeightMoa;      // feet on the same ground
    out.push({ id: `${m}:${slot}`, type: tg.type, distanceM: m, slot, xMoa: Number(x.toFixed(1)), yMoa: Number(y.toFixed(1)),
               halfWidthMoa: tg.halfWidthMoa, halfHeightMoa: tg.halfHeightMoa, groundYMoa: Number((y - tg.halfHeightMoa).toFixed(2)) });
  }
  return out;
}

// The day's theme, from the calendar: null on a standard day and for any key that is not a date
// (practice keys). Every player on that date gets the same theme.
export function dailyTheme(key) {
  const C = DAILY.theme_calendar, k = String(key || '');
  if (!C || !/^\d{4}-\d{2}-\d{2}$/.test(k) || k < C.from) return null;
  const id = C.weekdays[new Date(k + 'T12:00:00Z').getUTCDay()];
  return (id && DAILY.course_themes[id]) || null;
}
// A theme by id (practice can borrow the day's theme), or null.
export const courseTheme = (id) => (id && DAILY.course_themes[id]) || null;

// The day's wind: a base crosswind and a gust on top, both seeded by the key. A themed day can
// set its own limits; the seed and the draw order are the same, so a standard day never changes.
export function dailyWind(key, theme = dailyTheme(key)) {
  const W = { ...DAILY.wind, ...((theme && theme.wind) || {}) }, r = createSeededRng(hashString('wind:' + key) || 1), dir = r() < 0.5 ? -1 : 1;
  return { baseMph: Number((dir * W.max_base_mph * (W.min_base_share + (1 - W.min_base_share) * r())).toFixed(1)), gustMph: Number((W.max_gust_mph * r()).toFixed(1)),
           periodS: Number((W.gust_period_s[0] + (W.gust_period_s[1] - W.gust_period_s[0]) * r()).toFixed(1)), phase: Number((r() * 6.283).toFixed(2)) };
}
// Crosswind (mph, + blows right to left) at a moment of the run.
export function dailyWindAt(wind, tSec) {
  if (!wind) return 0;
  const g = Math.max(0, Math.sin((tSec / wind.periodS) * 6.283 + wind.phase)) ** 2;
  return Number((wind.baseMph + Math.sign(wind.baseMph || 1) * wind.gustMph * g).toFixed(2));
}

// Safety: a round fired outside your left and right limits.
export const isOutsideLimits = (xMoa) => Math.abs(xMoa) > DAILY.lane_limit_moa;

export function dailyDifficulty(id) { return DAILY.difficulty[id] || DAILY.difficulty[DAILY.record_difficulty]; }

// The center of a target is a circle: its radius is a share of the target's narrow side, so it
// shrinks with distance like the target does. A hit outside it is an edge hit.
export function dailyCenterRadiusMoa(target, difficultyId = DAILY.record_difficulty) {
  return dailyDifficulty(difficultyId).center_share * Math.min(target.halfWidthMoa, target.halfHeightMoa);
}
// Which part of the target a round landed on. impactX/Y are measured from the target's center.
export function dailyZone(target, impactXMoa, impactYMoa, difficultyId = DAILY.record_difficulty) {
  if (!onSilhouette({ type: target.type || qualTarget(target.distanceM).type, ...target }, impactXMoa, impactYMoa)) return 'miss';
  return Math.hypot(impactXMoa, impactYMoa) <= dailyCenterRadiusMoa(target, difficultyId) ? 'center' : 'edge';
}

// Where a round that hit no target ends up, in the same sight-picture angles as the course:
// short rounds land in the dirt in front, high rounds fly on to the backstop.
export function bermImpact({ xMoa, yMoa, muzzleVelFps }) {
  const D = DAILY, ds = [D.near_ground_m, ...D.distances_m, D.backstop_m];
  const gy = (m) => (m <= D.near_ground_m ? groundY(50) - 30 : m >= D.backstop_m ? groundY(300) + 2 : groundY(m));
  let distanceM = D.backstop_m, where = 'backstop', y = yMoa;
  if (yMoa <= gy(D.backstop_m)) { where = 'ground';
    if (yMoa <= gy(ds[0])) distanceM = ds[0];
    else for (let i = 1; i < ds.length; i++) { const a = gy(ds[i - 1]), b = gy(ds[i]); if (yMoa <= b) { distanceM = ds[i - 1] + (ds[i] - ds[i - 1]) * (yMoa - a) / Math.max(1e-6, b - a); break; } }
  } else y = Math.min(yMoa, gy(D.backstop_m) + D.backstop_height_moa);
  const tofSec = evaluateExternalBallistics(distanceM * 1.0936, muzzleVelFps).tofSec;
  return { where, distanceM: Number(distanceM.toFixed(1)), tofSec, xMoa, yMoa: Number(y.toFixed(2)) };
}

// Build the course for a key (a date, or any string for practice).
// theme: a course theme object or id; absent = the theme of the date in the key (none for practice keys).
export function dailyCourse(key, difficultyId = DAILY.record_difficulty, theme = dailyTheme(key)) {
  if (typeof theme === 'string') theme = courseTheme(theme);
  const D = DAILY, rng = createSeededRng(hashString('daily:' + key) || 1);
  const events = []; let made = 0, t = D.lead_in_s, id = 0;
  const EMPL = dailyEmplacements(difficultyId), magSize = D.mags[0];
  while (made < D.targets) {
    let size = pick(rng, D.group_weight.map((g) => g[0]), D.group_weight.map((g) => g[1]));
    size = Math.min(size, D.targets - made);
    const opening = D.opening && events.length === 0;
    if (opening) size = 1;                                                    // the opening shot: one close target, standing
    const slots = opening ? [0] : [-1, 0, 1].sort(() => rng() - 0.5).slice(0, size);          // left, middle, right thirds: never stacked
    const targets = slots.map((slot) => {
      const m = opening ? D.opening.distance_m : pick(rng, D.distances_m, D.distance_weight), tg = dailyTarget(m, difficultyId);
      const em = EMPL.find((e) => e.distanceM === m && e.slot === slot);
      return { id: id++, emplacement: em.id, type: tg.type, distanceM: m, distanceYd: tg.distanceYd, xMoa: em.xMoa, yMoa: em.yMoa,
               halfWidthMoa: tg.halfWidthMoa, halfHeightMoa: tg.halfHeightMoa, points: D.points[m] };
    });
    const up = Math.max(...targets.map((g) => D.exposure_s[g.distanceM])) + (size - 1) * D.extra_target_s;
    events.push({ index: events.length, upS: Number(t.toFixed(2)), downS: Number((t + up).toFixed(2)), size, multiplier: D.multiplier[size], targets });
    t += up + D.gap_s + (opening ? D.opening.get_down_s : 0);
    if (Math.floor((made + size) / magSize) > Math.floor(made / magSize) && made + size < D.targets) t += D.reload_gap_s;   // a clean shooter reloads here
    made += size;
  }
  const dummy = D.dummy_round ? dailyDummy(createSeededRng(hashString('dummy:' + key) || 1), D.mags) : null;
  const mags = D.mags.slice(); if (dummy) mags[dummy.mag] += 1;     // the dummy is an extra round: everyone still has 40 live rounds
  const maxScore = Math.round(events.reduce((a, e) => a + e.targets.reduce((b, g) => b + g.points, 0) * e.multiplier * (1 + D.speed_bonus_share), 0));
  return { label: D.label, key, events, targets: made, rounds: D.rounds, durationS: Number((t - D.gap_s).toFixed(1)), maxScore, position: D.position,
           mags, dummy, positions: D.mag_positions.slice(0, mags.length), opening: D.opening ? { position: D.opening.position, eventIndex: 0 } : null, wind: dailyWind(key, theme), theme: theme ? { id: theme.id, name: theme.name, blurb: theme.blurb } : null, emplacements: EMPL, laneLimitMoa: D.lane_limit_moa, lane: D.lane_number };
}

// Score a run. hits: [{ targetId, tSec, zone }] one entry per target that was hit, with when it was
// hit and where ('center' or 'edge'; absent = center).
// A target counts once, only while it was up. Returns the total and the breakdown.
// safety: { crossLane, afterCeaseFire } counts of rounds; each costs DAILY.penalties points.
// notCleared: true if the rifle was not unloaded and shown clear after cease fire.
export function scoreDailyRun(course, hits, roundsFired = null, safety = null) {
  const D = DAILY, when = new Map(), zone = new Map();
  for (const h of hits || []) if (!when.has(h.targetId)) { when.set(h.targetId, h.tSec); zone.set(h.targetId, h.zone === 'edge' ? 'edge' : 'center'); }
  let score = 0, hitCount = 0, pairs = 0, triples = 0, base = 0, bonus = 0, centers = 0;
  const byDistance = {};
  for (const e of course.events) {
    let evBase = 0, evBonus = 0, evHits = 0;
    for (const g of e.targets) {
      const d = (byDistance[g.distanceM] ||= { distanceM: g.distanceM, targets: 0, hits: 0 }); d.targets++;
      const t = when.get(g.id);
      if (t == null || t < e.upS || t > e.downS) continue;
      const pay = zone.get(g.id) === 'edge' ? D.zones.edge_pay : D.zones.center_pay; if (pay === D.zones.center_pay) centers++;
      evHits++; d.hits++; evBase += g.points * pay;
      evBonus += g.points * pay * D.speed_bonus_share * Math.max(0, 1 - (t - e.upS) / (e.downS - e.upS));
    }
    const cleared = evHits === e.size, mult = cleared ? e.multiplier : 1;
    if (cleared && e.size === 2) pairs++; if (cleared && e.size === 3) triples++;
    hitCount += evHits; base += evBase * mult; bonus += evBonus * mult;
  }
  const crossLane = (safety && safety.crossLane) || 0, afterCease = (safety && safety.afterCeaseFire) || 0;
  const notCleared = !!(safety && safety.notCleared);
  const penalty = crossLane * D.penalties.cross_lane + afterCease * D.penalties.after_cease_fire + (notCleared ? D.penalties.not_cleared : 0);
  score = Math.max(0, Math.round(base + bonus) - penalty);
  return { label: D.label, score, hits: hitCount, centerHits: centers, edgeHits: hitCount - centers, of: course.targets, pairsCleared: pairs, triplesCleared: triples,
           basePoints: Math.round(base), speedBonus: Math.round(bonus), penalty, crossLane, afterCeaseFire: afterCease, notCleared, roundsFired, maxScore: course.maxScore,
           byDistance: Object.values(byDistance).sort((a, b) => a.distanceM - b.distanceM) };
}

// A short code that ties a name, a date and a score together, to read off a screen recording.
export function runCode(key, name, score, hits) {
  return (hashString(`${key}|${String(name).trim().toLowerCase()}|${score}|${hits}`) >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(-6);
}

// The share grid: one square per target in the order they came up, ten to a row (green center, yellow
// edge, black miss). It shows how the run went without giving away where the targets stand, so a
// friend can still shoot the same course. A hit only counts inside its exposure, the same rule as scoring.
export const SHARE_MARKS = { center: '\u{1F7E9}', edge: '\u{1F7E8}', miss: '\u2B1B' };
export function shareGrid(course, hits, { key = '', score = 0, record = false, perRow = 10 } = {}) {
  const got = new Map();
  for (const h of hits || []) if (!got.has(h.targetId)) got.set(h.targetId, h);
  const marks = [];
  for (const e of course.events) for (const g of e.targets) {
    const h = got.get(g.id), inTime = h && h.tSec >= e.upS && h.tSec <= e.downS;
    marks.push(!inTime ? SHARE_MARKS.miss : h.zone === 'edge' ? SHARE_MARKS.edge : SHARE_MARKS.center);
  }
  const n = marks.filter((m) => m !== SHARE_MARKS.miss).length, rows = [];
  for (let i = 0; i < marks.length; i += perRow) rows.push(marks.slice(i, i + perRow).join(''));
  const head = `Holdtrace ${key}${record ? '' : ' practice'} · ${score} · ${n}/${marks.length}`;
  return { head, rows, hits: n, of: marks.length, text: [head, ...rows].join('\n') };
}
