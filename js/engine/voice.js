// Range voice: what the tower and the line coach say, in a range NCO's voice.
// Lines are data; each pick is a pure function of the day key and the run, so every phone says the
// same thing for the same run. Flavor only: nothing here decides a hit, a zone or a score.
// Rules for every line: no em dashes, never "official" or "Army-approved", plain words.
import { DAILY } from './catalog.js';

export const VOICE = {
  // Spoken right before commence fire on the run.
  watch_lane: [
    'Watch your lane.',
    'Firers, watch your lane.',
    'Eyes downrange. Watch your lane.',
    'Lane {lane}, eyes on your lane.',
  ],
  // Spoken after "Lane N, clear.", picked by hits (bands match the result card).
  sendoff: [
    { min: 36, lines: ['Lane {lane}, good shooting. Police your brass and come off the line.', 'That is how it is done, lane {lane}. Off the line.'] },
    { min: 30, lines: ['Lane {lane}, solid string. Clean up those misses next time.', 'Good work, lane {lane}. A few got away. Off the line.'] },
    { min: 23, lines: ['Lane {lane}, you got through it. Go see your coach.', 'Lane {lane}, that will do. Fix the misses before your next run.'] },
    { min: 0, lines: ['Lane {lane}, rough string. Slow down, breathe, press in the pause.', 'Lane {lane}, take a knee and reset. The targets are not going anywhere.'] },
  ],
  // Coach lines on screen when a streak of real targets reaches these counts.
  miss_streak: { at: [3, 6], lines: [
    ['Three gone. Stop rushing.', 'Breathe out, find the pause, then press.'],
    ['Reset, shooter.', 'Sight picture first. Speed comes after.'],
    ['You are chasing it.', 'Settle the dot and let the pause come to you.'],
  ] },
  hit_streak: { at: [5, 10], lines: [
    ['Five straight. Keep doing that.', 'Same breath, same press.'],
    ['Five for five.', 'Do not change a thing.'],
    ['That is a string.', 'Stay in your bubble.'],
  ], ten: ['Ten straight. That is shooting.', 'Nobody on the line is doing better.'] },
  // Last word on the written debrief, by hits.
  closer: [
    { min: 36, lines: ['Range NCO: nothing to fix but consistency. Come back tomorrow and do it again.'] },
    { min: 30, lines: ['Range NCO: you are close. Pick the one thing above and fix only that.'] },
    { min: 23, lines: ['Range NCO: fundamentals before speed. Dry fire the press tonight, shoot again tomorrow.'] },
    { min: 0, lines: ['Range NCO: everybody has a bad day on the line. Slow it all down and the hits come back.'] },
  ],
};

function hashKey(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function fill(line) { return line.replaceAll('{lane}', String(DAILY.lane_number)); }
export function voicePick(lines, key, salt = '') { return lines[hashKey(`${key}|${salt}`) % lines.length]; }

export function towerWatchCall(key) { return fill(voicePick(VOICE.watch_lane, key, 'watch')); }
function band(set, hits) { return set.find((b) => hits >= b.min) || set[set.length - 1]; }
export function towerSendoff(hits, key) { return fill(voicePick(band(VOICE.sendoff, hits).lines, key, 'send')); }
export function debriefCloser(hits, key) { return fill(voicePick(band(VOICE.closer, hits).lines, key, 'close')); }

// results: true/false per real target engaged, in order. Returns { text, sub, kind } on the shot that
// makes a streak reach a call count, else null. Rotates lines by how many streak calls came before.
export function streakCall(results, key = '') {
  const n = results.length; if (!n) return null;
  const last = results[n - 1]; let run = 0; for (let i = n - 1; i >= 0 && results[i] === last; i--) run++;
  const S = last ? VOICE.hit_streak : VOICE.miss_streak; if (!S.at.includes(run)) return null;
  if (last && run === 10) return { text: S.ten[0], sub: S.ten[1], kind: 'good' };
  const [text, sub] = voicePick(S.lines, key, `${last ? 'h' : 'm'}${n}`);
  return { text: fill(text), sub: fill(sub), kind: last ? 'good' : 'bad' };
}

// Every line the voice can say, for checks.
export function allVoiceLines() {
  const out = [...VOICE.watch_lane];
  for (const set of [VOICE.sendoff, VOICE.closer]) for (const b of set) out.push(...b.lines);
  for (const s of [VOICE.miss_streak, VOICE.hit_streak]) for (const p of s.lines) out.push(...p);
  out.push(...VOICE.hit_streak.ten);
  return out.map(fill);
}
