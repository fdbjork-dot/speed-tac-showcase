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
