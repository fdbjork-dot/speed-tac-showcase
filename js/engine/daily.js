// Speed-Tac Simulation Engine — the daily run.
// One course per date, the same for every player: a timed zero, then 40 pop-up targets that come
// up as singles, pairs and triples across the field. Scoring is fixed and published here, so a
// run can be re-scored from its shot log.
import { DAILY } from './catalog.js';
import { createSeededRng, hashString } from './util.js';
import { qualTarget } from './qual.js';

// The date key everyone shares: the calendar day in Phoenix (UTC-7, no daylight saving).
export function dailyKey(nowMs = Date.now()) {
  return new Date(nowMs - 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function pick(rng, items, weights) {
  const total = weights.reduce((a, w) => a + w, 0); let r = rng() * total;
  for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}

// Build the course for a key (a date, or any string for practice).
export function dailyCourse(key) {
  const D = DAILY, rng = createSeededRng(hashString('daily:' + key) || 1);
  const events = []; let made = 0, t = D.lead_in_s, id = 0;
  while (made < D.targets) {
    let size = pick(rng, D.group_weight.map((g) => g[0]), D.group_weight.map((g) => g[1]));
    size = Math.min(size, D.targets - made);
    const slots = [-1, 0, 1].sort(() => rng() - 0.5).slice(0, size);          // left, middle, right thirds: never stacked
    const targets = slots.map((slot) => {
      const m = pick(rng, D.distances_m, D.distance_weight), tg = qualTarget(m);
      const third = (D.field_half_width_moa * 2) / 3;
      const x = slot * third + (rng() - 0.5) * (third - tg.halfWidthMoa * 2 - 8);
      const y = ((m - 50) / 250) * D.horizon_rise_moa + (rng() - 0.5) * 6;
      return { id: id++, distanceM: m, distanceYd: tg.distanceYd, xMoa: Number(x.toFixed(1)), yMoa: Number(y.toFixed(1)),
               halfWidthMoa: tg.halfWidthMoa, halfHeightMoa: tg.halfHeightMoa, points: D.points[m] };
    });
    const up = Math.max(...targets.map((g) => D.exposure_s[g.distanceM])) + (size - 1) * D.extra_target_s;
    events.push({ index: events.length, upS: Number(t.toFixed(2)), downS: Number((t + up).toFixed(2)), size, multiplier: D.multiplier[size], targets });
    t += up + D.gap_s; made += size;
  }
  const maxScore = Math.round(events.reduce((a, e) => a + e.targets.reduce((b, g) => b + g.points, 0) * e.multiplier * (1 + D.speed_bonus_share), 0));
  return { label: D.label, key, events, targets: made, rounds: D.rounds, durationS: Number((t - D.gap_s).toFixed(1)), maxScore, position: D.position };
}

// Score a run. hits: [{ targetId, tSec }] one entry per target that was hit, with when it was hit.
// A target counts once, only while it was up. Returns the total and the breakdown.
export function scoreDailyRun(course, hits, roundsFired = null) {
  const D = DAILY, when = new Map();
  for (const h of hits || []) if (!when.has(h.targetId)) when.set(h.targetId, h.tSec);
  let score = 0, hitCount = 0, pairs = 0, triples = 0, base = 0, bonus = 0;
  const byDistance = {};
  for (const e of course.events) {
    let evBase = 0, evBonus = 0, evHits = 0;
    for (const g of e.targets) {
      const d = (byDistance[g.distanceM] ||= { distanceM: g.distanceM, targets: 0, hits: 0 }); d.targets++;
      const t = when.get(g.id);
      if (t == null || t < e.upS || t > e.downS) continue;
      evHits++; d.hits++; evBase += g.points;
      evBonus += g.points * D.speed_bonus_share * Math.max(0, 1 - (t - e.upS) / (e.downS - e.upS));
    }
    const cleared = evHits === e.size, mult = cleared ? e.multiplier : 1;
    if (cleared && e.size === 2) pairs++; if (cleared && e.size === 3) triples++;
    hitCount += evHits; base += evBase * mult; bonus += evBonus * mult;
  }
  score = Math.round(base + bonus);
  return { label: D.label, score, hits: hitCount, of: course.targets, pairsCleared: pairs, triplesCleared: triples,
           basePoints: Math.round(base), speedBonus: Math.round(bonus), roundsFired, maxScore: course.maxScore,
           byDistance: Object.values(byDistance).sort((a, b) => a.distanceM - b.distanceM) };
}

// A short code that ties a name, a date and a score together, to read off a screen recording.
export function runCode(key, name, score, hits) {
  return (hashString(`${key}|${String(name).trim().toLowerCase()}|${score}|${hits}`) >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(-6);
}
