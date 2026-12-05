// Speed-Tac Simulation Engine — the rifle as a machine: magazines, the bolt, stoppages, clearing.
// Pure state machine. Every action returns { w, event } with a new state; nothing is mutated.
// The UI shows what the shooter would see and feel (a click, a dead trigger, the bolt locked back)
// and never reads the hidden cause, the way a real shooter has to work it out.
import { WEAPON } from './catalog.js';

const clone = (w) => ({ ...w, mags: w.mags.map((m) => ({ ...m })), log: w.log.slice(-40) });

// mags: rounds in each magazine, in the order they will be used. dummy: { mag, round } puts a dummy
// round in magazine `mag` as the `round`-th round fed from it (0 = first).
export function createWeapon({ mags = [10, 10, 10, 10], dummy = null } = {}) {
  return {
    label: WEAPON.label,
    mags: mags.map((n, i) => ({ rounds: n, capacity: n, fed: 0, dummyAt: dummy && dummy.mag === i ? dummy.round : -1, used: false })),
    magIn: null, magSeated: true, nextMag: 0,
    chamber: 'empty',          // empty | live | dummy | dud
    bolt: 'locked',            // locked (to the rear) | forward
    stoppage: null,            // hidden cause, null when the rifle can run
    fired: 0, clicks: 0, log: [],
  };
}

function feed(w) {
  // The bolt runs forward and tries to strip a round from the magazine.
  const m = w.magIn == null ? null : w.mags[w.magIn];
  if (!m || !w.magSeated) { w.bolt = 'forward'; w.chamber = 'empty'; w.stoppage = 'failure_to_feed'; return 'empty_chamber'; }
  if (m.rounds <= 0) { w.bolt = 'locked'; w.chamber = 'empty'; return 'bolt_locked'; }   // last round bolt hold open
  w.chamber = m.fed === m.dummyAt ? 'dummy' : 'live'; m.rounds--; m.fed++; w.bolt = 'forward'; return 'chambered';
}

function rollStoppage(rng, pStop) {
  if (!rng || !(pStop > 0) || rng() >= pStop) return null;
  const list = Object.values(WEAPON.stoppages), total = list.reduce((a, s) => a + s.share, 0);
  let r = rng() * total; for (const s of list) { r -= s.share; if (r <= 0) return s.id; }
  return list[list.length - 1].id;
}

// The hidden stoppage a dead trigger means: the bolt never closed.
const boltBlocked = (w) => w.stoppage === 'failure_to_eject' || w.stoppage === 'double_feed' || w.stoppage === 'failure_to_extract';

// Pull the trigger. event: 'fired' | 'click' (hammer fell, nothing happened) | 'dead' (no hammer fall).
// opts: { rng, pStop } chance of a random stoppage on this round (use 1 / stats.mrbs; 0 for the record run).
export function pullTrigger(w0, opts = {}) {
  const w = clone(w0);
  if (w.bolt === 'locked' || boltBlocked(w)) { w.log.push('dead'); return { w, event: 'dead', after: null }; }
  if (w.chamber !== 'live') { w.clicks++; w.log.push('click'); if (!w.stoppage) w.stoppage = w.chamber === 'empty' ? 'failure_to_feed' : 'failure_to_fire'; return { w, event: 'click', after: null }; }
  const s = rollStoppage(opts.rng, opts.pStop);
  if (s === 'failure_to_fire') { w.chamber = 'dud'; w.stoppage = s; w.clicks++; w.log.push('click'); return { w, event: 'click', after: null }; }
  w.fired++; w.chamber = 'empty'; w.log.push('fired');
  if (s === 'failure_to_eject' || s === 'double_feed' || s === 'failure_to_extract') { w.stoppage = s; w.bolt = 'forward';
    if (s === 'double_feed' && w.magIn != null && w.mags[w.magIn].rounds > 0) { w.mags[w.magIn].rounds--; w.mags[w.magIn].fed++; }
    return { w, event: 'fired', after: 'stoppage' }; }
  if (s === 'failure_to_feed') { w.bolt = 'forward'; w.chamber = 'empty'; w.stoppage = s; return { w, event: 'fired', after: 'stoppage' }; }
  const after = feed(w); if (after === 'empty_chamber') w.stoppage = 'failure_to_feed';
  return { w, event: 'fired', after };
}

// Shooter actions. Each returns { w, event, ok }.
//   drop    mag release: the magazine falls out
//   insert  seat the next full magazine (opts.seatingLatched false = it did not lock on a closed bolt)
//   tap     slap the magazine up to seat it
//   release press the bolt catch: the bolt runs forward and chambers a round
//   rack    pull the charging handle all the way back and let go
//   lock    lock the bolt to the rear (remedial action)
//   strip   pull the magazine out (remedial action)
//   clear   work the charging handle until the chamber is clear (remedial action)
//   show    show clear to the safety: magazine out, bolt locked back, chamber empty
export function weaponAct(w0, action, opts = {}) {
  const w = clone(w0); w.log.push(action);
  switch (action) {
    case 'drop': case 'strip':
      if (w.magIn == null) return { w, event: 'no_magazine', ok: false };
      if (action === 'strip') w.stripped = w.magIn;   // remedial action keeps the magazine in hand
      w.magIn = null; w.magSeated = true;
      if (action === 'strip' && w.stoppage === 'double_feed') w.stoppage = 'double_feed_stripped';
      return { w, event: 'magazine_out', ok: true };
    case 'insert': {
      if (w.magIn != null) return { w, event: 'magazine_already_in', ok: false };
      // After remedial action the stripped magazine goes back in, rounds and all.
      const back = w.stripped != null && w.mags[w.stripped] && w.mags[w.stripped].rounds > 0 ? w.stripped : null; w.stripped = null;
      let i = back;
      if (i == null) { i = w.nextMag; while (i < w.mags.length && (w.mags[i].used || w.mags[i].rounds <= 0)) i++;
        if (i >= w.mags.length) return { w, event: 'out_of_magazines', ok: false };
        w.magIn = i; w.mags[i].used = true; w.nextMag = i + 1; }
      else w.magIn = i;
      // A full magazine on a closed bolt has to push the top round against the carrier. Whether it
      // locks is the seating model's answer, passed in from stats.seating.latched.
      const closedFull = w.bolt === 'forward' && w.chamber !== 'empty' && w.mags[i].rounds >= w.mags[i].capacity && w.mags[i].capacity > 28;
      w.magSeated = closedFull ? opts.seatingLatched !== false : true;
      return { w, event: w.magSeated ? 'magazine_seated' : 'magazine_not_seated', ok: true, reinserted: back != null };
    }
    case 'tap':
      if (w.magIn == null) return { w, event: 'no_magazine', ok: false };
      w.magSeated = true; return { w, event: 'tapped', ok: true };
    case 'release':
      if (w.bolt !== 'locked') return { w, event: 'bolt_already_forward', ok: false };
      return { w, event: feed(w), ok: w.chamber === 'live' || w.chamber === 'dummy' };
    case 'rack': {
      if (w.stoppage === 'double_feed' || w.stoppage === 'failure_to_extract') return { w, event: 'still_jammed', ok: false };
      w.stoppage = null; w.chamber = 'empty'; w.bolt = 'forward';
      const ev = feed(w);
      return { w, event: ev, ok: w.chamber === 'live' || w.chamber === 'dummy' };
    }
    case 'lock':
      w.bolt = 'locked'; if (w.stoppage === 'failure_to_extract') w.stoppage = 'failure_to_extract_locked';
      w.chamber = 'empty'; return { w, event: 'bolt_locked', ok: true };
    case 'clear':
      if (w.magIn != null) return { w, event: 'strip_first', ok: false };
      if (w.stoppage === 'double_feed_stripped' || w.stoppage === 'failure_to_extract_locked' || w.stoppage === 'double_feed' || w.stoppage === 'failure_to_extract') w.stoppage = null;
      w.chamber = 'empty'; w.bolt = 'locked'; return { w, event: 'cleared', ok: !w.stoppage };
    case 'show':   // unload and show clear: no magazine, bolt locked back, chamber empty
      if (w.magIn != null) return { w, event: 'magazine_still_in', ok: false };
      if (w.bolt !== 'locked' || w.chamber !== 'empty') return { w, event: 'not_locked_back', ok: false };
      w.shownClear = true; return { w, event: 'shown_clear', ok: true };
    default: return { w, event: 'unknown_action', ok: false };
  }
}

// What the shooter can see and feel right now, without the hidden cause.
export function weaponStatus(w) {
  const m = w.magIn == null ? null : w.mags[w.magIn];
  const spare = w.mags.filter((x, i) => !x.used && x.rounds > 0 && i !== w.magIn).length;
  const ready = w.bolt === 'forward' && !boltBlocked(w) && (w.chamber === 'live' || w.chamber === 'dummy' || w.chamber === 'dud' || w.chamber === 'empty');
  return { boltLocked: w.bolt === 'locked', magIn: w.magIn != null, magSeated: w.magSeated, roundsInMag: m ? m.rounds : 0,
           spareMags: spare, canPull: ready, outOfAmmo: spare === 0 && (!m || m.rounds === 0) && w.chamber === 'empty' };
}
export const isWeaponJammed = (w) => !!w.stoppage;

// Where today's dummy round goes: the same place for everyone on a date.
export function dailyDummy(rng, mags = [10, 10, 10, 10]) {
  const mag = 1 + Math.floor(rng() * Math.max(1, mags.length - 2));
  return { mag, round: 2 + Math.floor(rng() * Math.max(1, mags[mag] - 4)) };
}
