// Holdtrace: the daily range. The page draws and listens; every number comes from the engine.
import * as E from '../../../js/engine/index.js';
import { createScene, themeForKey, THEMES, groundForKey, GROUNDS } from './scene.js';
import { createAudio, createTower } from './audio.js';
import { drawResultCard } from './card.js';
import { createField } from './field.js';
// Inside a viewer frame the host has already moved the page below its own bar; counting the top inset again
// pushes the HUD and buttons down onto the sights. Standalone (repo page, installed) keeps the real inset.
if (window.self !== window.top) document.documentElement.style.setProperty('--safe-t', '0px');
import { bindDrag, STANDARD } from './thumb.js';
import { createThumbPanel } from './thumb-panel.js';
import { createPulse } from './pulse.js';
import { renderCoach } from './coachui.js';
import { createWhyCam } from './whycam.js';
import { drawLabResult } from './labui.js';
import { createFpv } from './fpv.js';
import { createNews } from './news.js';
import { createTurrets } from './turret.js';
import { createRideOut } from './rideout.js';
import { createRangeDay } from './rangeday.js';
import { walkPose, closeLook, focalFor, TOTAL_S } from './paperwalk.js';
import { createCutaway } from './cutaway.js';
import { mountSnap } from './snap.js';
import { createWeatherDial, createLever } from './weatherdial.js';
import { createOpticDial } from './opticdial.js';
import { createZeroLane, ppmAt } from './zerolane.js';
import { mountBrass, loadBrass, drawTumble } from './brasspile.js';

const $ = (id) => document.getElementById(id);
const whycam = createWhyCam(document.getElementById('why'), E);
if (typeof ResizeObserver === 'function') new ResizeObserver(() => { const c = document.getElementById('coach'); c.parentElement.style.setProperty('--coach-h', (c.hidden ? 0 : c.offsetHeight) + 'px'); }).observe(document.getElementById('coach'));
const app = $('app'), view = $('view'), scope = $('scope'), ctx = scope.getContext('2d'), trig = $('trig'), bBtn = $('breath');
const qp = new URLSearchParams(location.search);
const FAST = qp.has('fast');                       // tests: skip the kit check and the tower's pauses
const DZ = E.DAILY.zero;
const AUDIO_BASE = '../../assets/audio/foley/';

// ---------------------------------------------------------------- state
const S = {
  lane: 'menu', trigger: 'trig_milspec', position: 'prone_supported', breathPattern: 'vertical', optic: 'red_dot', hr: 80,
  cycleS: E.RANGE.breath_cycle_s, nudge: 0, aim: { x: 0, y: 0 }, kick: { x: 0, y: 0, vx: 0, vy: 0 }, flash: 0, fx: [], later: [],
  heat: 0, buf: [], t: 0, phase: 0.1, holes: [], aimVel: 0, smoke: [], hfx: [], nbFlash: [],
  breath: { holding: false, holdElapsed: 0, exhausted: 0, fatigueAccum: 0 },
  track: null, mustLift: false, ft: null, zero: null, group: [], groupNo: 1, pending: null, weapon: null,
  rng: E.createSeededRng((Number(qp.get('seed')) || (Date.now() & 0xffffff)) | 1),
};
const G = {
  mode: 'menu', key: '', record: false, diff: 'hard', drills: false, course: null, t0: 0, zeroT0: 0, hits: [], scored: new Set(), down: new Map(),
  zoneOf: new Map(), holesOn: new Map(), score: 0, lastEv: -1, name: '', shots: 0, crossLane: 0, afterCease: 0, ceaseAt: 0, reloads: [], ia: [], lastShotT: 0,
};
let stats = null, lane = null, ppm = 2, dpr = 1, maxPanPx = 160;
const isZero = () => S.lane === 'zero', isRun = () => S.lane === 'run' || S.lane === 'menu';
const live = () => G.mode === 'zero' || G.mode === 'run' || G.mode === 'cease' || G.mode === 'fam';

const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} } };
const cleanName = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9 _.\-]/g, '').trim().slice(0, 16);
const CHALLENGE = (() => { const b = qp.get('beat'), by = cleanName(qp.get('by')); if (b == null || !Number.isFinite(Number(b))) return null; const sc = Math.round(Number(b)), who = by || 'CHALLENGER'; return { score: sc, by: who, text: `Beat ${who}: ${sc}` }; })();

// ---------------------------------------------------------------- scene, sound, tower
const scene = createScene(E);
if (qp.get('photo') !== '0') scene.loadPlates('../../assets/img/holdtrace/');
scene.setTheme(qp.get('light') || themeForKey(E.dailyKey())); scene.setGround(qp.get('ground') || groundForKey(E.dailyKey()));
const audio = createAudio({ shot1: AUDIO_BASE + 'ar15_556_shot_1.wav', shot2: AUDIO_BASE + 'ar15_556_shot_2.wav', clink: AUDIO_BASE + 'brass_eject_clink.mp3',
  magseat: AUDIO_BASE + 'mag_seat_click.mp3', bolt: AUDIO_BASE + 'bolt_lug_lockup.mp3', hammer: AUDIO_BASE + 'sear_hammer_snap.mp3',
  maginsert: AUDIO_BASE + 'ar15_mag_insert.mp3', magdetach: AUDIO_BASE + 'ar15_mag_detach.mp3', boltdrop: AUDIO_BASE + 'ar15_bolt_drop.mp3', fullrack: AUDIO_BASE + 'ar15_full_rack.mp3', pullback: AUDIO_BASE + 'ar15_bolt_pull_back.mp3',
  dryfire: AUDIO_BASE + 'ar15_dry_fire.mp3', safety: AUDIO_BASE + 'ar15_safety.mp3', trigreset: AUDIO_BASE + 'ar15_trigger_reset.mp3', shotfar: AUDIO_BASE + 'ar15_556_shot_far.mp3',
  shotside: AUDIO_BASE + 'ar15_556_shot_side.mp3' });
const field = createField({ store, fast: FAST, audio });
let radioT = 0;
const cap = (n) => (window.claude && typeof window.claude.use === 'function' ? window.claude.use(n).catch(() => null) : Promise.resolve(null));
const tower = createTower(audio, (text, sub) => { $('rTxt').textContent = text; $('rSub').textContent = sub || ''; $('radio').classList.add('on'); radioT = performance.now() + Math.max(2600, text.length * 75); }, cap('tts'));
// Every delayed step belongs to one trip to the line. Quitting starts a new session, so anything
// still waiting from the old one does nothing.
if (!store.get('ht_field_sound', true)) { audio.on = false; tower.enabled = false; }
let session = 0;
const inSession = (fn) => { const my = session; return (...a) => { if (my === session) fn(...a); }; };
const later = (fn, ms) => setTimeout(inSession(fn), ms);
function say(text, sub, cb, pause) { if (FAST) { $('rTxt').textContent = text; if (cb) later(cb, 30); return; } tower.say(text, sub, pause); if (cb) waitTower(cb); }
function waitTower(cb) { const my = session; const iv = setInterval(() => { if (my !== session) { clearInterval(iv); return; } if (tower.idle) { clearInterval(iv); cb(); } }, 120); }

// ---------------------------------------------------------------- words
const TERMS = {
  moa: 'MOA: minute of angle. About 1 inch at 100 yards, a quarter inch at 25 meters. One square on the zero sheet.',
  zero: 'Zero: adjusting the sights so the round lands where you aim.',
  group: 'Group: the cluster your rounds make. A tight group means you are consistent, even if it is off center.',
  click: 'Click: the hammer fell and nothing happened. Tap the magazine, rack the charging handle, get back on target.',
  pause: 'Pause: the still moment after you breathe out, before the next breath. Shoot there.',
  limits: 'Limits: the red and white stakes at the edges of your lane. Never fire outside them.',
};
const termRe = new RegExp('\\b(' + Object.keys(TERMS).join('|') + ')(s|ed|ing)?\\b', 'gi');
const withTerms = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(termRe, (m, k) => `<u data-term="${k.toLowerCase()}">${m}</u>`);
document.addEventListener('click', (e) => { const u = e.target.closest('u[data-term]'); if (u) $('ctext').querySelector('span').textContent = TERMS[u.dataset.term]; });
// The coach card folds away by itself while you are shooting, so it never sits on the range. Tap it to fold it
// now; tap the small Coach tab to read it again. It comes back on its own whenever there is something new.
let coachT = 0;
let coachTabT = 0;
function coachFold(away) { clearTimeout(coachT); clearTimeout(coachTabT); $('coach').classList.toggle('away', away); $('coachTab').hidden = true; if (away && !$('coach').hidden) coachTabT = setTimeout(() => { $('coachTab').hidden = !$('coach').classList.contains('away') || $('coach').hidden; }, 280); }
function setCoach(head, sub = '', cls = '') { const c = $('ctext'); c.querySelector('b').innerHTML = withTerms(head); c.querySelector('span').innerHTML = withTerms(sub); $('coach').className = cls; coachFold(false); if (S.whyUp) { S.whyUp = false; whycam.hide(); }
  if (head && (G.mode === 'run' || G.mode === 'fam' || G.mode === 'cease') && $('zbtns').style.display === 'none') coachT = setTimeout(() => coachFold(true), G.free ? 5000 : 3500); }
$('coach').addEventListener('pointerdown', (e) => { if (e.target.closest('button, u[data-term]') || S.pending || !live()) return; e.stopPropagation(); coachFold(true); });
$('coachTab').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); coachFold(false); coachT = setTimeout(() => coachFold(true), 7000); });
let bannerT = 0;
function banner(text, ms = 900) { const b = $('banner'); b.textContent = text; b.classList.toggle('on', !!text); bannerT = text ? performance.now() + ms : 0; }
function buzz(ms) { try { if (GP.on) rumble(ms * 4, Math.min(1, ms / 40)); if (navigator.vibrate) navigator.vibrate(ms); else $('hxl').click(); } catch (_) {} }

// ---------------------------------------------------------------- rifle and view
const breathRng = E.createSeededRng(977);
let lefty = !!store.get('ht_lefty', false);
const shooterNow = () => ({ breathPattern: S.breathPattern, heartRate: S.bv ? S.bv.bpm : S.hr, beatPhase: S.bv ? S.bv.beatPhase : null, hand: lefty ? 'left' : 'right' });
function rebuild() {
  drag.cancel();
  stats = E.evaluateBuildStats({ ...E.DEFAULT_BUILD, trigger: S.trigger, optic: S.optic === 'chevron_bdc' ? 'optic_prism4x' : S.optic === 'irons' ? 'optic_irons' : 'optic_reddot' });
  lane = isZero() ? { id: 'zero', distanceYd: E.ZERO.distance_yd, plateRadiusIn: 1 } : { id: 'run', distanceYd: 164, plateRadiusIn: 1 };
  S.holes = []; S.aim = { x: 0, y: 0 }; S.group = []; S.groupNo = 1; S.pending = null; S.walk = null; $('zLeave').hidden = false;
  S.zero = E.applyBoresight(E.unzeroedState(stats, S.optic === 'chevron_bdc' ? 'meter_100' : S.optic === 'irons' ? E.RETICLES.irons.zero_scheme : 'combat_50_200', 'daily' + G.key));
  zeroPanel(false); newTrack(); resize();
}
function newTrack() {
  S.track = E.triggerTrack(stats, S.rng); S.feel = E.triggerFeel(stats, S.track);
  const len = S.track.lengthPx; $('rail').style.height = len + 'px';
  const w = $('wall'); w.style.display = S.track.wallAt ? 'block' : 'none'; if (S.track.wallAt) w.style.top = (36 + S.track.wallAt * len + 48) + 'px';
  setKnob(0, 0);
}
const K = { y: 0, x: 0, ty: 0, tx: 0, squash: 0 };
function setKnob(y, xPx, squash = 0) { K.ty = y; K.tx = xPx; K.squash = squash; }
// The trigger, side view: the blade swings with your thumb, the gauge shows slack, the wall, the creep
// and the band the break hides in. After the shot a green mark shows where it resets.
function drawTrigger() {
  const cv = $('trgv'), w = trig.clientWidth, h = trig.clientHeight, f = S.feel; if (!w || !f || padMode !== 'trigger') return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const y = K.y, live = !!tp, held = !!S.held || trig.classList.contains('hold'), gx = 17, gt = 38, gb = Math.max(gt + 80, h - 56), Y = (v) => gt + (gb - gt) * v;
  const bar = (a, b, col, wd = 6) => { g.fillStyle = col; g.fillRect(gx - wd / 2, Y(a), wd, Y(b) - Y(a)); };
  bar(0, 1, 'rgba(255,255,255,.07)'); bar(0, f.wallAt, 'rgba(255,255,255,.10)'); bar(f.wallAt, f.breakFrom, 'rgba(242,193,75,.38)'); bar(f.breakFrom, f.breakTo, 'rgba(255,107,85,.6)', 10);
  g.fillStyle = '#f2c14b'; g.fillRect(gx - 9, Y(f.wallAt) - 1, 18, 2.5);
  if (held || (tp && tp.fromReset)) { g.fillStyle = '#8fe39a'; g.fillRect(gx - 9, Y(f.resetAt) - 1, 18, 2.5); }
  g.font = '700 9px "Barlow Condensed", sans-serif'; g.textAlign = 'left'; g.fillStyle = 'rgba(241,235,219,.55)'; g.fillText('WALL', gx + 11, Y(f.wallAt) + 3); g.fillText('BREAK', gx + 11, Y((f.breakFrom + f.breakTo) / 2) + 3);
  if (held || (tp && tp.fromReset)) { g.fillStyle = 'rgba(143,227,154,.8)'; g.fillText('RESET', gx + 11, Y(f.resetAt) + 3); }
  g.beginPath(); g.arc(gx, Y(Math.min(1, y)), 5.5, 0, 6.283); g.fillStyle = held ? '#8fe39a' : live ? '#ffd27f' : '#e2e6ea'; g.fill();
  // Receiver, guard and blade, sized to the pad.
  const gl = 60, px = gl + (w - gl - 10) * 0.5, py = 54, ang = Math.min(y, 1) * 0.42, bl = Math.max(46, gb - py - 12), k = bl / 82;
  g.fillStyle = '#2c2f2a'; g.beginPath(); g.roundRect(gl - 4, 34, w - gl - 4, 20, 4); g.fill();
  g.strokeStyle = '#3d4039'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(gl, 54); g.quadraticCurveTo(gl - 2, gb + 6, gl + 16, gb + 8); g.lineTo(w - 22, gb + 8); g.quadraticCurveTo(w - 9, gb + 6, w - 10, 54); g.stroke();
  g.save(); g.translate(px, py); g.rotate(-ang); g.scale(k, k);
  const gr = g.createLinearGradient(-14, 0, 10, 0); const c1 = held ? '#b3ebba' : live ? '#ffd27f' : '#e2e6ea', c2 = held ? '#5fae6b' : live ? '#e0921f' : '#8f979e'; gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr; g.shadowColor = live ? 'rgba(255,190,90,.5)' : 'transparent'; g.shadowBlur = live ? 10 : 0;
  g.beginPath(); g.moveTo(-8, -2); g.quadraticCurveTo(-20, 42, -6, 82); g.lineTo(5, 80); g.quadraticCurveTo(-6, 42, 8, -2); g.closePath(); g.fill(); g.restore();
  g.fillStyle = '#1a1c18'; g.beginPath(); g.arc(px, py, 3.5, 0, 6.283); g.fill();
  // What your finger should be feeling right now.
  const base = $('knob').textContent, lab = live ? (tp.atWall ? 'WALL' : y < f.wallAt - 0.01 ? 'SLACK' : 'PRESS') : S.held ? (S.ft && S.ft.done ? 'EASE OUT' : 'HOLD') : base;
  g.textAlign = 'center'; g.font = '800 15px "Barlow Condensed", sans-serif'; g.fillStyle = held ? '#8fe39a' : live ? '#ffd27f' : 'rgba(241,235,219,.85)'; g.fillText(lab, w / 2, gb + 30);
  g.font = '600 10px "Barlow Condensed", sans-serif'; g.fillStyle = 'rgba(241,235,219,.5)'; g.fillText(S.held ? 'ease out to green' : live ? '' : GP.on ? 'right trigger' : 'slide down anywhere', w / 2, gb + 44);
}
function drawKnob(dt) { const a = Math.min(1, dt * (tp || S.held ? 30 : 14)); K.y += (K.ty - K.y) * a; K.x += (K.tx - K.x) * a; drawTrigger();
  $('knob').style.transform = `translate(${K.x.toFixed(1)}px, ${(K.y * S.track.lengthPx).toFixed(1)}px) scaleY(${(1 - K.squash * 0.12).toFixed(3)})`; }
const cutaway = createCutaway({ host: $('view'), store });
// First person: eyes down on the rifle while your hands work, the wall you are braced on, getting up.
// Practice only, picture only. The record run keeps the plain view, the same for everyone.
const fpv = createFpv({ view, scope, base: './fp/', plates: '../../assets/img/holdtrace/', force: qp.has('fp') });   // ?fp=1: tests keep it on without a graphics chip
let fpOn = store.get('ht_prac_fpv', true) !== false;
const fpWant = () => fpOn && !G.record && (live() || G.mode === 'load' || G.mode === 'ready' || G.mode === 'transition');
function fpFrame(dt) {
  const w = scope.clientWidth; let edge = w * 0.16;
  // The wall never covers a place a target can stand: its edge stops short of the outermost one on that side.
  if (isRun()) { const cx = w / 2 + camPan(w, scope.clientHeight) * ppm, list = G.free || G.lab ? G.famT || [] : scene.emplacements;
    for (const t of list) edge = Math.min(edge, lefty ? w - (cx - (t.xMoa - t.halfWidthMoa) * ppm) - 6 : cx - (t.xMoa + t.halfWidthMoa) * ppm - 6); }
  const mode = padMode, hands = mode === 'load' || mode === 'reload' || mode === 'ia' || mode === 'remedial' || mode === 'unload';
  fpv.frame(dt, { on: fpWant(), step: hands ? steps[Math.min(stepIdx, steps.length - 1)] || null : null, weapon: S.weapon, lefty, optic: S.optic, position: S.position, edgePx: Math.max(-40, edge),
    breath01: E.breathState(S.phase).lungFill, beat: S.pulseBeat ? S.pulseBeat.beat01 : 0, theme: String(scene.theme.name || 'midday').toLowerCase(), ground: scene.ground, night: G.cond === 'night', dust: G.cond === 'dust', flash: S.flash });
}
// The zero as a place (js/zerolane.js), practice only for now. Your eye moves between three distances: sitting back
// from the rifle, settled behind the sight, and up at the paper while you turn the dials.
const zlane = createZeroLane({ base: './fp/', plates: '../../assets/img/holdtrace/', force: qp.has('fp') });
// Walking down to your own paper after a group (js/paperwalk.js), practice only. The line is cold while you are out there, so the clock waits.
const holeArt = new Image();
const canWalk = () => inPlace() && zlane.state === 'ready' && S.pending && S.pending.a.readable && !G.holdoff;
function offerWalk() {
  const a = E.analyzeZeroGroup(S.group, S.zero, stats), c = E.coachGroup(a, S.group); S.pending = { a, c };
  if (!canWalk()) { readGroup(); return; }
  S.walk = { phase: 'ask', t: 0, last: S.t, foot: 0 }; if (!holeArt.src) holeArt.src = './studio/paper_holes.webp'; $('knob').textContent = 'DECIDE';
  setCoach('Cease fire. The line is clear.', S.groupNo > 1 ? 'Go down and see what the sights did?' : 'Walk down and see your own five holes?', ''); walkButtons('Walk down', 'Read it from here');
}
function walkButtons(a, b) { $('zbtns').style.display = 'flex'; $('turrets').hidden = true; const p = $('zAdjust'), q = $('zLeave'); p.disabled = false; p.hidden = !a; p.textContent = a; q.hidden = !b; q.textContent = b; p.classList.add('rec'); q.classList.remove('rec'); }
function walkTap(yes) {
  const k = S.walk; if (k.phase === 'ask') { if (!yes) { endWalk(); return; } k.phase = 'down'; setCoach('Walking down.', '', ''); walkButtons('', 'Skip ahead'); if (matchMedia('(prefers-reduced-motion:reduce)').matches) k.t = TOTAL_S; }
  else if (k.phase === 'down') k.t = TOTAL_S; else if (k.phase === 'look') { k.phase = 'back'; k.t = 0; audio.rustle(1.2); walkButtons('', ''); $('zbtns').style.display = 'none'; }
}
function endWalk() { S.walk = null; $('zLeave').hidden = false; S.zk = null; S.lift = 0; readGroup(); }
function walkTick(dt) {
  const k = S.walk; if (!k) return; const gone = S.t - k.last; k.last = S.t; if (G.zw && G.zw.t0 === G.zeroT0) G.zw.t0 += gone; G.zeroT0 += gone;
  if (!isZero() || !S.pending) { S.walk = null; $('zLeave').hidden = false; return; } if (!inPlace()) { endWalk(); return; }
  if (k.phase === 'down') { if (!k.hold) k.t += dt; if (k.t >= TOTAL_S) { k.phase = 'look'; const a = S.pending.a, inch = (v) => Math.abs(E.moaToInchesAtZero(v)).toFixed(1), on = a.zeroed || Math.hypot(a.offXMoa, a.offYMoa) <= E.ZERO.center_tolerance_moa; audio.paper(); buzz(10);
    setCoach(on ? 'Right where it should be.' : `${inch(a.offXMoa)} in ${a.offXMoa > 0 ? 'left' : 'right'}, ${inch(a.offYMoa)} in ${a.offYMoa > 0 ? 'high' : 'low'}.`, `Your holes land ${inch(a.groupMoa)} inches apart at the widest. ${on ? 'Leave the sights alone.' : 'The dials move them all together.'}`, on ? 'good' : 'mid'); walkButtons('Back to the rifle', ''); } }
  else if (k.phase === 'back') { k.t += dt; if (k.t >= 0.45) endWalk(); }
}
function drawWalk(w, h) {
  const k = S.walk, top = $('coach').offsetTop, head = w > h ? 20 : 70, f1 = h / 2 / Math.tan((w > h ? 21 : 27) * Math.PI / 180), a = S.pending.a, mark = E.zeroTargetMarkMoa(S.zero, stats), eyeY = (head + top) / 2;
  if (!k.from) k.from = { f: focalFor(ppm), py: h / 2 + (S.lift || 0) };
  const p = walkPose(k.phase === 'down' ? k.t : TOTAL_S, { from: k.from, f1, end: closeLook({ f: f1, w, clearH: top - head, center: { x: a.centerXMoa, y: a.centerYMoa }, mark }), w, h, eyeY });
  if (p.step >= 0) { const s = Math.floor(p.step / 1.5); if (s !== k.foot) { k.foot = s; audio.step(0); if (s % 3 === 0) audio.rustle(0.4); } p.bob = -Math.abs(Math.sin(p.step / 1.5 * Math.PI)) * 0.02; p.py += p.bob * p.f / p.d; }
  zlane.walk(ctx, w, h, p, { wind: windNow(), t: S.t }); ppm = p.ppm; drawSheet(p.px, p.py, w, h, false);
  if (k.phase === 'back') { ctx.fillStyle = `rgba(6,9,7,${Math.min(1, k.t / 0.36).toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
}
const inPlace = () => isZero() && !G.record && zlane.ready;
const zeroNear = (w, h) => Math.min(w / (2 * (E.ZERO.paper_half_width_moa + 1.5)), h / 26);
function zeroPpm(w, h, dialing) {
  if (!inPlace()) { S.zk = null; return zeroNear(w, h); }
  const settled = zeroNear(w, h) * (S.optic === 'chevron_bdc' ? 0.60 : 0.46), wide = ppmAt(h, w > h ? 34 : 50), want = dialing ? 1.5 : (G.mode === 'load' || G.mode === 'transition') ? 0 : 1, now = performance.now(), dt = Math.min(FAST ? 0.4 : 0.05, (now - (S.zkT || now)) / 1000); S.zkT = now;
  if (S.zk == null) { S.zk = want; S.zv = 0; } else { const c = want > 0.5 && S.zk < 0.9 ? 2.6 : 6; S.zk += (want - S.zk) * (1 - Math.exp(-dt * c)); if (Math.abs(want - S.zk) < 0.002) S.zk = want; }
  // Holding your breath, the eye locks on and everything else drops away: a quarter closer, eased in and out.
  const f = !dialing && G.mode === 'zero' && S.breath.holding ? 1 : 0; S.zf = (S.zf || 0) + (f - (S.zf || 0)) * (1 - Math.exp(-dt * (f ? 3.2 : 4.5)));
  const k = S.zk, near = zeroNear(w, h) * 0.96; return k <= 1 ? Math.exp(Math.log(wide) + (Math.log(settled) - Math.log(wide)) * k) * (1 + 0.25 * S.zf * k) : Math.exp(Math.log(settled) + (Math.log(near) - Math.log(settled)) * (k - 1) * 2);
}
function resize() {
  const r = view.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
  scope.width = Math.round(r.width * dpr); scope.height = Math.round(r.height * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ppm = isZero() ? Math.min(r.width / (2 * (E.ZERO.paper_half_width_moa + 1.5)), r.height / (2 * 13))
                 : Math.min(2.3, Math.max(r.width / (2 * (E.DAILY.field_half_width_moa + 12)), Math.min(r.width < r.height ? 1.9 : 2.3, r.height / 110)));   // portrait is a little wider than landscape so every target position is on screen at once
  const F = E.DAILY.lane_limit_moa + 40; maxPanPx = F * ppm + 40;   // the view follows the rifle all the way to the limits
}
addEventListener('resize', resize);

// ---------------------------------------------------------------- screen drag
// Tilt to aim (optional): the phone is the rifle. Turn it to swing across the lane, tip it to come up
// and down; the drag pad still works for big moves. Real hand shake replaces most of the simulated sway.
let tiltOn = !!store.get('ht_tilt', false), tilt = null, tiltSample = null;
// The motion sensor is only listened to once the shooter turns tilt on.
let tiltBound = false; function tiltBind() { if (tiltBound) return; tiltBound = true; addEventListener('deviceorientation', (e) => { if (e.alpha == null || e.beta == null) return; tiltSample = { xDeg: e.alpha, yDeg: e.beta }; }); }
if (tiltOn) tiltBind();
function tiltRecenter() { tilt = tiltSample ? E.motionAimRecenter(null, tiltSample) : null; }
function tiltStep(dt) {
  if (!tiltOn || !tiltSample || !(live() || G.mode === 'load' || G.mode === 'ready')) return;
  if (!tilt) { tiltRecenter(); return; }
  let dx = tiltSample.xDeg - tilt.refX; dx = ((dx + 540) % 360) - 180;
  const before = { x: tilt.xMoa, y: tilt.yMoa };
  tilt = E.motionAimStep(tilt, { xDeg: tilt.refX + dx, yDeg: tiltSample.yDeg }, dt, { position: S.position });
  const F = E.DAILY.lane_limit_moa + 40;
  S.aim.x = Math.max(-F, Math.min(F, S.aim.x + (tilt.xMoa - before.x))); S.aim.y = Math.max(-40, Math.min(34, S.aim.y + (tilt.yMoa - before.y)));
  S.aimVel = Math.max(S.aimVel || 0, Math.hypot(tilt.xMoa - before.x, tilt.yMoa - before.y) / Math.max(1e-3, dt));
}
async function askTilt() {
  try { if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') return false; } } catch (_) { return false; }
  return true;
}
let leftOnPad=false, lastMoveT=0, motionX=0, motionY=0;
const thumbs=createThumbPanel(store, {
  getLeft:()=>lefty,
  setLeft(v){ if(v!==lefty) $('mLefty').click(); }
});
// Targets standing in your lane right now.
function upTargets() { if (G.mode !== 'run' && G.mode !== 'fam') return []; return ownTargets(S.t - G.t0).filter((o) => o.st.up01 > 0.6 && !(o.st.fall01 > 0.05)).map((o) => o.tg); }
// The display moves by the accepted displacement immediately. Leaving the
// existing simulation queue separate means lifting cannot erase game motion.
function moveView(x,y) {
  S.aim.x+=x; S.aim.y+=y;
  if(!isRun())return;
  const limit=E.DAILY.lane_limit_moa+40;
  S.aim.x=Math.max(-limit,Math.min(limit,S.aim.x));
  S.aim.y=Math.max(-40,Math.min(G.free ? 80 : 34,S.aim.y));
}
function aimMove(dx,dy,ms,travel,x,y,distance) {
  if(G.free && G.free.lock && G.free.lock.aim)return;   // first shots: the aim is not yours yet
  const length=Math.hypot(dx,dy);
  // Test net movement between samples. A stream of subpixel events is still a drag.
  motionX+=dx; motionY+=dy;
  if(motionX*motionX+motionY*motionY>1.44) {
    motionX=motionY=0;
    lastMoveT=S.t;
  }
  const run=isRun();
  const mag=run && S.optic==='chevron_bdc' ? E.RETICLES.chevron_bdc.magnification : 1;
  const profile=G.record ? STANDARD : thumbs.profile;
  const gain=travel.scale(dx,dy,ms,mag>1,profile);
  const factor=(run ? 1 : .45)*gain/(ppm*mag);
  if(run)S.aimVel=Math.max(S.aimVel||0,length*factor*1000/Math.max(4,Math.min(60,ms)));
  moveView(-dx*factor,-dy*factor);
  thumbs.track(x,y,distance);
}
const aimPend = { x: 0, y: 0 };
function aimEase(dt) {
  if (!aimPend.x && !aimPend.y) return;
  const k=1-Math.exp(-dt/.016), ax=aimPend.x*k, ay=aimPend.y*k;
  aimPend.x-=ax; aimPend.y-=ay;
  if(Math.abs(aimPend.x)<.003)aimPend.x=0;
  if(Math.abs(aimPend.y)<.003)aimPend.y=0;
  moveView(ax,ay);
}
const breathLocked=()=>!!(G.free && G.free.lock && G.free.lock.breath);
const drag=bindDrag(app,{
  enabled:()=>live()||G.mode==='load'||G.mode==='ready',
  surface(e){
    if(app.inert || app.classList.contains('menuing'))return null;
    // A thumb can land in the narrow gap between pads. That is a harmless
    // drag origin. Buttons and linked text always keep their own gestures.
    if(e.target.id==='hands')return $('thumbPan');
    return e.target.closest('#scope,#thumbPan,#breath');
  },
  start(pad,x,y){
    leftOnPad=pad===bBtn;
    motionX=motionY=0;
    lastMoveT=S.t;
    S.breath.holding=leftOnPad && !breathLocked();
    thumbs.start(pad,x,y);
  },
  change:aimMove,
  finish(){
    leftOnPad=false;
    S.breath.holding=false;
    thumbs.stop();
  }
});
for (const el of [trig, scope, bBtn, $('thumbPan')]) for (const ev of ['touchstart', 'touchmove']) el.addEventListener(ev, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });

// ---------------------------------------------------------------- right hand: trigger, or the rifle's controls
// padMode: 'trigger' | 'load' | 'reload' | 'ia' | 'remedial' | 'unload' | 'empty' | 'off'
let padMode = 'off', steps = [], stepIdx = 0, stepT0 = 0, actStart = null;
const GESTURE = { drop: 'down', insert: 'up', release: 'tapg', tap: 'tapg', rack: 'downlong', lock: 'hold', strip: 'down', clear: 'down', show: 'tapg' };
const LABEL = { drop: ['Drop mag', 'swipe down', '↓'], insert: ['Insert mag', 'swipe up hard', '↑'], release: ['Bolt catch', 'tap', '●'], tap: ['Tap mag', 'tap', '●'],
  rack: ['Rack', 'pull all the way down', '⇣'], lock: ['Lock bolt back', 'press and hold', '■'], strip: ['Strip mag', 'swipe down', '↓'], clear: ['Clear', 'swipe down', '⇣'], show: ['Show clear', 'tap', '●'] };
function setPad(mode, list = []) {
  actStart=null;
  if(mode==='off')drag.cancel();
  view.toggleAttribute('data-setup',mode === 'load');
  padMode = mode; steps = list; stepIdx = 0; stepT0 = S.t;
  trig.classList.toggle('actmode', mode !== 'trigger' && mode !== 'off');
  if (mode === 'trigger') { $('knob').textContent = (S.zero && S.zero.roundsFired) ? 'PRESS' : 'SLIDE ↓'; setKnob(0, 0); }
  renderAct();
}
// The rifle, side view, so you can see what your hands just did: magazine in, seated or out; bolt
// forward or locked back; what is in the chamber. The part the next step works on glows.
const PART_OF = { drop: 'mag', insert: 'mag', strip: 'mag', tap: 'mag', release: 'bolt', rack: 'bolt', lock: 'bolt', clear: 'bolt', show: 'chamber' };
function drawWeaponState(focus, cv = $('wpn')) {
  if (!cv || !S.weapon) return; const g = cv.getContext('2d'), w = S.weapon, W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H); const amber = '#f2c14b', steel = '#5b5f58', dark = '#2a2c28', glow = (on) => { g.shadowColor = on ? amber : 'transparent'; g.shadowBlur = on ? 14 : 0; };
  // Stock, lower, upper, barrel.
  g.fillStyle = dark; g.fillRect(8, 40, 64, 30); g.fillRect(70, 46, 26, 22);
  g.fillStyle = steel; g.fillRect(96, 30, 150, 24); g.fillRect(96, 54, 120, 26); g.fillRect(246, 36, 100, 10);
  g.fillStyle = dark; g.fillRect(250, 26, 70, 30);   // handguard
  // Ejection port with the bolt carrier showing through it.
  g.fillStyle = '#121310'; g.fillRect(150, 33, 70, 18);
  const back = w.bolt === 'locked'; glow(focus === 'bolt'); g.fillStyle = focus === 'bolt' ? '#d7c39a' : '#9a9a90'; g.fillRect(back ? 132 : 158, 36, 52, 12); glow(false);
  // Chamber.
  glow(focus === 'chamber'); const cx = 226, cy = 42;
  if (w.stoppage === 'double_feed' || w.stoppage === 'double_feed_stripped') { g.fillStyle = '#c9a24a'; g.save(); g.translate(cx, cy); g.rotate(-0.35); g.fillRect(-14, -4, 26, 7); g.rotate(0.6); g.fillRect(-14, -1, 26, 7); g.restore(); }
  else if (w.chamber !== 'empty') { g.fillStyle = '#c9a24a'; g.fillRect(cx - 14, cy - 4, 22, 8); g.fillStyle = w.chamber === 'dummy' ? '#e0602e' : '#b0703a'; g.beginPath(); g.moveTo(cx + 8, cy - 4); g.lineTo(cx + 16, cy); g.lineTo(cx + 8, cy + 4); g.fill(); }
  else { g.strokeStyle = focus === 'chamber' ? amber : 'rgba(255,255,255,.25)'; g.lineWidth = 2; g.strokeRect(cx - 14, cy - 5, 30, 10); }
  glow(false);
  // Magazine: in and seated, in but low, or out (dashed outline where it goes).
  glow(focus === 'mag'); const mx = 150, my = 80, low = w.magIn != null && !w.magSeated ? 10 : 0;
  if (w.magIn != null) { g.fillStyle = focus === 'mag' ? '#8a8f7c' : '#6c7064'; g.beginPath(); g.moveTo(mx, my - 6 + low); g.lineTo(mx + 34, my - 6 + low); g.lineTo(mx + 40, my + 44 + low); g.lineTo(mx + 6, my + 44 + low); g.closePath(); g.fill();
    const r = w.mags[w.magIn].rounds; g.fillStyle = '#c9a24a'; for (let i = 0; i < Math.min(10, r); i++) g.fillRect(mx + 8 + (i % 2) * 6, my + 36 + low - i * 4, 14, 3); }
  else { g.setLineDash([5, 4]); g.strokeStyle = focus === 'mag' ? amber : 'rgba(255,255,255,.3)'; g.lineWidth = 2; g.beginPath(); g.moveTo(mx, my - 6); g.lineTo(mx + 34, my - 6); g.lineTo(mx + 40, my + 44); g.lineTo(mx + 6, my + 44); g.closePath(); g.stroke(); g.setLineDash([]); }
  glow(false);
  g.font = '600 15px "Barlow Condensed", sans-serif'; g.fillStyle = 'rgba(241,235,219,.75)';
  g.fillText(back ? 'BOLT BACK' : 'BOLT FWD', 104, 22); g.fillText(w.magIn == null ? 'NO MAG' : w.magSeated ? 'MAG SEATED' : 'NOT SEATED', 200, 128);
}
function renderAct() {
  if (padMode === 'empty') { $('aArrow').textContent = '-'; $('aArrow').className = 'arrow'; $('aLab').textContent = 'Out of ammo'; $('aHow').textContent = 'wait for cease fire'; $('aDots').innerHTML = ''; return; }
  if (!steps.length) return;
  const s = steps[Math.min(stepIdx, steps.length - 1)], [lab, how, arrow] = LABEL[s];
  $('aArrow').textContent = arrow; $('aArrow').className = 'arrow ' + (GESTURE[s] === 'up' ? 'up' : GESTURE[s] === 'tapg' || GESTURE[s] === 'hold' ? 'tapg' : '');
  $('aLab').textContent = lab; $('aHow').textContent = how;
  if (padMode === 'load' && s === 'release' && stepIdx > 0) { const q = $('ctext').querySelector('span'); if (/^Insert/.test(q.textContent)) q.textContent = 'Magazine in. Now hit the bolt catch.'; }
  $('aDots').innerHTML = steps.map((_, i) => `<i class="${i < stepIdx ? 'done' : i === stepIdx ? 'now' : ''}"></i>`).join('');
  drawWeaponState(PART_OF[s]);
  if (padMode === 'unload') clearCard(s);
}
// Unload and show clear, in front of the shooter: the rifle, the three steps, and what to do now.
function clearCard(s, state) {
  const c = $('clear'); c.hidden = false; c.className = state || '';
  if (state === 'ok') { $('clH').textContent = 'Clear'; $('clNow').textContent = `Lane ${E.DAILY.lane_number} is clear.`; $('clT').textContent = ''; [...$('clS').children].forEach((li) => { li.className = 'done'; }); drawWeaponState(null, $('clC')); return; }
  if (state === 'bad') { $('clH').textContent = 'Not cleared'; $('clNow').textContent = 'Always unload and show clear.'; $('clT').textContent = ''; return; }
  $('clH').textContent = 'Unload and show clear'; const order = ['drop', 'lock', 'show'], at = order.indexOf(s);
  [...$('clS').children].forEach((li) => { const i = order.indexOf(li.dataset.s); li.className = i < at ? 'done' : i === at ? 'now' : ''; });
  const [lab, how] = LABEL[s]; $('clNow').textContent = `${lab}: ${how}`; $('clT').textContent = `Use the action pad. You have ${E.DAILY.clear_s} seconds.`;
  drawWeaponState(PART_OF[s], $('clC'));
}
function classify(a, b, dt) {
  const dy = b.y - a.y, dx = b.x - a.x;
  if (Math.abs(dy) < 16 && Math.abs(dx) < 16) return dt > 520 ? 'hold' : 'tapg';
  if (dy > 70) return 'downlong';
  if (dy > 34) return 'down';
  if (dy < -34) return 'up';
  return 'none';
}
function doStep(gesture) {
  const s = steps[stepIdx]; if (!s) return;
  const want = GESTURE[s], okG = gesture === want || (want === 'down' && gesture === 'downlong');
  if (!okG) { $('act').classList.remove('bad'); void $('act').offsetWidth; $('act').classList.add('bad'); buzz(12); return; }
  const r = E.weaponAct(S.weapon, s, { seatingLatched: stats.seating.latched }); S.weapon = r.w; if (fpWant()) fpv.act(s, r);
  ({ drop: () => audio.magOut(), strip: () => audio.magOut(), insert: () => audio.magIn(r.w.magSeated), release: () => audio.boltRelease(), tap: () => audio.tap(), rack: () => audio.rack(), lock: () => audio.lockBack(), clear: () => audio.rack(), show: () => audio.safety() })[s]();
  if (s === 'drop' || s === 'strip') S.hfx.push({ kind: 'magdrop', t0: S.t }); if (s === 'insert') S.hfx.push({ kind: 'magin', t0: S.t, seated: r.w.magSeated });
  if (s === 'rack' || s === 'clear' || s === 'lock') S.hfx.push({ kind: 'eject', t0: S.t, live: s === 'rack' });
  if (s === 'tap') S.hfx.push({ kind: 'tapfx', t0: S.t });
  buzz(s === 'release' || s === 'rack' ? 30 : 15);
  if (s === 'insert' && r.event === 'out_of_magazines') { setPad('empty'); return; }
  if (s === 'insert' && G.loadFor === 'run' && r.w.magIn != null && !r.reinserted && !(G.course.opening && !G.openDone && r.w.magIn === 0)) setPosition(G.course.positions[r.w.magIn] || G.course.position);
  if (s === 'insert' && !r.w.magSeated && !steps.includes('tap')) { steps.splice(stepIdx + 1, 0, 'tap'); setCoach('It did not lock.', 'Slap it home.', 'mid'); }
  if (s === 'rack' && r.event === 'still_jammed') { setCoach('Still down.', 'Remedial action: lock the bolt back, strip the mag, clear it, reload.', 'bad'); setPad('remedial', ['lock', 'strip', 'clear', 'insert', 'release']); return; }
  stepIdx++; renderAct();
  if (stepIdx >= steps.length) finishSteps();
}
const POS_NAME = { prone_supported: 'prone supported', prone_unsupported: 'prone unsupported', kneeling_supported: 'kneeling supported', standing_supported: 'standing supported', standing_unsupported: 'standing unsupported' };
function setPosition(p) { if (S.position === p) return; S.position = p; if (G.mode === 'run' || G.mode === 'load' || G.mode === 'ready') { const [a, ...b] = POS_NAME[p].split(' '); showCall('pos', a.toUpperCase(), `${b.join(' ') || 'position'} · mag ${(S.weapon && S.weapon.magIn != null ? S.weapon.magIn + 1 : 1)} of ${G.course ? G.course.mags.length : 4}${p !== 'prone_supported' ? ` · ${(E.positionSwayMult(p) / E.positionSwayMult('prone_supported')).toFixed(1)}x the wobble of prone` : ' · steadiest'}`); } else banner(POS_NAME[p].toUpperCase(), 1300); if (G.mode === 'run' && !FAST) tower.now(`Assume the ${POS_NAME[p]} position.`); }
function finishSteps() {
  const took = S.t - stepT0, mode = padMode;
  if (mode === 'reload') G.reloads.push(took); if (mode === 'ia' || mode === 'remedial') G.ia.push(took);
  if (mode === 'reload') G.justReloaded = true;
  if (S.body && (mode === 'reload' || mode === 'ia' || mode === 'remedial')) E.bodyEvent(S.body, mode === 'reload' ? 'reload' : 'malfunction');
  setPad('trigger'); newTrack();
  if (G.mode === 'load') { onLoaded(); return; }
  if (mode === 'unload') { setPad('off'); clearCard(null, 'ok'); setCoach('Weapon clear.', 'That is how every string ends.', 'good'); say(`Lane ${E.DAILY.lane_number}, clear.`); say(E.towerSendoff(G.scored ? G.scored.size : 0, G.key), '', () => finish()); return; }
  if (mode === 'reload') setCoach(`Reloaded in ${took.toFixed(1)} s.`, 'Back on target.', took < 3 ? 'good' : 'mid');
  else if (mode === 'ia' || mode === 'remedial') setCoach(`Back in the fight in ${took.toFixed(1)} s.`, 'Reassess and press.', took < 2.5 ? 'good' : 'mid');
}
trig.addEventListener('pointerdown', (e) => {
  if (padMode === 'off' || e.button !== 0) return;
  // A second contact cannot take over an existing action.
  const active=actStart || tp || S.held;
  if (active && active.id!==e.pointerId && (active.gp || trig.hasPointerCapture(active.id))) return;
  trig.setPointerCapture(e.pointerId);
  if (padMode !== 'trigger') { actStart = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; return; }
  if (!live()) return;
  if (S.pending) { setCoach('Decide first: adjust, or leave the sights.', '', 'mid'); $('zbtns').animate([{ transform: 'scale(1.04)' }, { transform: 'scale(1)' }], 250); buzz(12); return; }
  if (S.ft && !S.ft.done) finishFollowThrough((performance.now() - S.ft.t0) / 1000);
  S.mustLift = false; trig.classList.remove('hold'); $('knob').textContent = 'PRESS';
  S.held = null; tp = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), samples: [], walled: false, len: slideLen(e.clientY) };
  trig.classList.add('live');
});
trig.addEventListener('pointermove', (e) => { const t = tp && e.pointerId === tp.id ? tp : S.held && e.pointerId === S.held.id ? S.held : null; if (t) { t.x = e.clientX; t.y = e.clientY; t.moved = true; } });
let tp = null;
const tEnd = (e) => {
  if (actStart && e.pointerId === actStart.id) {
    const origin=actStart;
    actStart=null;
    if(e.type==='pointerup' && padMode!=='trigger') {
      doStep(classify(origin,{x:e.clientX,y:e.clientY},performance.now()-origin.t));
    }
    return;
  }
  const mine = (tp && tp.id === e.pointerId) || (S.held && S.held.id === e.pointerId);
  if (!mine && !(S.mustLift && !tp && !S.held)) return;
  if (e.type==='pointerup' && tp && !tp.fromReset && Math.abs(tp.y - tp.y0) < 14 && !S.pending && padMode === 'trigger') setCoach('Slide it down. Do not tap.', '', 'mid');
  liftTrigger();
};
// The finger comes all the way off the trigger.
function liftTrigger() {
  if (S.brk && S.brk.released == null) { S.brk.released = S.t; audio.trigReset(); }
  if (S.ft && !S.ft.done) finishFollowThrough((performance.now() - S.ft.t0) / 1000);
  tp = null; S.held = null; S.mustLift = false; trig.classList.remove('live', 'hold'); if (padMode === 'trigger') $('knob').textContent = S.pending ? 'DECIDE' : 'PRESS'; setKnob(0, 0);
}
trig.addEventListener('pointerup', tEnd); trig.addEventListener('pointercancel', tEnd); trig.addEventListener('lostpointercapture', tEnd);
const wallStop = () => (S.feel && S.feel.stages === 2 ? 0.14 : 0.07);   // thumb travel spent leaning on the wall before it gives
function slideNeed() { const st = 0.06 + 0.08 * (stats.parts.trigger.pull_rel ?? 1), b = 0.97; return (1 - Math.sqrt(Math.max(0, 1 - 4 * st * b))) / (2 * st) + wallStop(); }
function slideLen(startY) { const want = S.track.lengthPx * 0.48, room = (window.innerHeight - startY - 10) / slideNeed(); return Math.max(46, Math.min(want, room)); }
// Thumb (or controller trigger) travel to blade travel. Slack moves freely; at the wall the thumb keeps
// going while the blade stops, then it gives and the creep is stiff all the way to the break.
function pressProgress(t = tp) {
  const wall = S.feel.wallAt, stop = wallStop(), stiff = 0.06 + 0.08 * (stats.parts.trigger.pull_rel ?? 1), len = t.len;
  let raw = t.gp ? t.raw : Math.max(0, (t.y - t.y0) / len), squash = 0; t.atWall = false;
  const rw = (1 - Math.sqrt(1 - 4 * stiff * wall)) / (2 * stiff);
  if (raw >= rw && raw < rw + stop) { squash = (raw - rw) / stop; raw = rw; t.atWall = true; if (!t.walled) { t.walled = true; audio.tick(900, 0.05); buzz(10); } }
  else if (raw >= rw + stop) { raw -= stop; if (!t.through) { t.through = true; audio.tick(600, 0.04); } }
  const y = Math.min(1, Math.max(0, raw - stiff * raw * raw));
  // Creep: small steps of grit between the wall and the break, heard and (on phones that can) felt.
  if (t === tp && y > wall + 0.01) { const step = Math.floor((y - wall) / Math.max(0.02, (S.feel.breakTo - wall) / S.feel.creepTicks)); if (t.grit != null && step > t.grit) { audio.grit(S.feel.grit); if (navigator.vibrate) try { navigator.vibrate(3); } catch (_) {} } t.grit = step; }
  return { y, x: t.gp ? 0 : -(t.x - t.x0) / len, xPx: t.gp ? 0 : Math.max(-24, Math.min(24, t.x - t.x0)), squash };
}
// A game controller: the right trigger is the trigger (real spring, real travel), the left stick aims,
// the left trigger or bumper holds your breath. D-pad and A / B work the rifle during reloads.
const GP = { on: false, hold: false, pad: null, btn: {} };
function gpPoll(dt) {
  let gp = null; try { const l = navigator.getGamepads ? navigator.getGamepads() : []; for (const x of l) if (x && x.connected && x.buttons.length > 7) { gp = x; break; } } catch (_) {}
  if (!gp) { GP.on = false; GP.pad = null; return; }
  if (!GP.on) { GP.on = true; banner('CONTROLLER CONNECTED', 1500); audio.unlock(); } GP.pad = gp;
  const dz = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88), ax = dz(gp.axes[0] || 0), ay = dz(gp.axes[1] || 0);
  if ((ax || ay) && (live() || G.mode === 'load' || G.mode === 'ready')) { const fine = S.optic === 'chevron_bdc' ? 0.45 : 1, sp = (v) => Math.sign(v) * (7 * Math.abs(v) + 75 * Math.abs(v) ** 3) * fine, F = E.DAILY.lane_limit_moa + 40, k = isRun() ? 1 : 0.3;
    S.aim.x = Math.max(-F, Math.min(F, S.aim.x - sp(ax) * dt * k)); S.aim.y = Math.max(-40, Math.min(34, S.aim.y - sp(ay) * dt * k)); S.aimVel = Math.max(S.aimVel || 0, Math.hypot(sp(ax), sp(ay)) * k); }
  const hold = gp.buttons[6].value > 0.3 || !!(gp.buttons[4] && gp.buttons[4].pressed); if (hold !== GP.hold) { GP.hold = hold; if (!drag.active) S.breath.holding = hold && !breathLocked(); }
  const rt = gp.buttons[7].value;
  if (padMode === 'trigger') {
    const raw = rt * slideNeed() * 1.04;
    if (!tp && !S.held && !S.mustLift && rt > 0.04 && live() && !S.pending) { tp = { id: 'gp', gp: true, raw, x0: 0, x: 0, y0: 0, y: 0, t0: performance.now(), samples: [], walled: false, len: 1, moved: true }; trig.classList.remove('hold'); trig.classList.add('live'); }
    const t = tp && tp.gp ? tp : S.held && S.held.gp ? S.held : null;
    if (t) { if (raw !== t.raw) { t.raw = raw; t.moved = true; } if (rt < 0.02) liftTrigger(); }
    else if (S.mustLift && !tp && !S.held && rt < 0.02 && GP.rt >= 0.02) liftTrigger();
  } else if (padMode !== 'off') {
    const edge = (i) => { const now = !!(gp.buttons[i] && gp.buttons[i].pressed), was = !!GP.btn[i]; GP.btn[i] = now; return now && !was ? 'down' : !now && was ? 'up' : null; };
    const d = edge(13); if (d === 'down') GP.dT = performance.now(); if (d === 'up') doStep(performance.now() - (GP.dT || 0) > 420 ? 'downlong' : 'down');
    if (edge(12) === 'down') doStep('up'); if (edge(0) === 'down') doStep('tapg'); if (edge(1) === 'down') doStep('hold');
  }
  GP.rt = rt;
}
function rumble(ms, strong) { try { const a = GP.pad && GP.pad.vibrationActuator; if (a && a.playEffect) a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 }); } catch (_) {} }

// ---------------------------------------------------------------- the shot
function sightOffset() {
  const sw = E.computeSwayAndBreathMoa(S.t, stats, { ...S.breath, breathPhase: S.phase, body: S.bv, motionAim: tiltOn && !!tiltSample, position: S.position, shooter: shooterNow() });
  return { x: S.aim.x + sw.swayXMoa + S.kick.x, y: S.aim.y + sw.swayYMoa + S.kick.y };
}
function sightNoKick() { const s = sightOffset(); return { x: s.x - S.kick.x, y: s.y - S.kick.y }; }
let lastPress = null;
const HOLD_TIP = { red_dot: 'Hold high at 250 and 300.', chevron_bdc: 'Chevron tip to 150, inside point at 200, post tip at 300.', irons: 'Zeroed for 300: hold low, at the belt, from 100 to 200.' };
const one = () => G.lab || G.free;
const windNow = () => windBase() * (G.cond === 'dust' ? 1.8 : 1);
const windBase = () => (G.free ? (G.free.wind ? E.dailyWindAt(G.free.windObj, S.t - (G.nbT0 || 0)) : 0) : G.course && !G.lab ? E.dailyWindAt(G.course.wind, G.mode === 'run' || G.mode === 'cease' ? S.t - G.t0 : S.t - (G.nbT0 || 0)) : 0);
// Does the range call your reloads? On hard, and on the record run, nobody tells you: the bolt locks
// back, the trigger goes dead, and you reach for a magazine yourself.
const callOn = () => !G.assist || G.assist.call || G.mode !== 'run';
function reachForMag() { if (G.mode !== 'run' || padMode !== 'trigger' || !S.weapon) return; const ws = E.weaponStatus(S.weapon); if (!ws.boltLocked) return; audio.tick(900, 0.03, 0.06); setPad(ws.spareMags ? 'reload' : 'empty', E.WEAPON.emergency_reload.slice()); }
function pStop() { return G.record || one() ? 0 : (1 / Math.max(50, stats.mrbs)) * (G.drills ? E.WEAPON.practice_stoppage_mult : 1); }
function fire(samples) {
  const heldTp = tp, press = E.evaluatePress(samples, S.feel.judgeTrack, { fromReset: !!(tp && tp.fromReset) });
  trig.classList.remove('live'); tp = null; S.mustLift = true; S.held = null;
  const pull = E.pullTrigger(S.weapon, { rng: S.rng, pStop: pStop() }); S.weapon = pull.w;
  if (pull.event !== 'fired') {
    // A click or a dead trigger: no recoil, no round. The shooter has to work out what to do.
    trig.classList.add('hold'); $('knob').textContent = pull.event === 'click' ? 'CLICK' : 'DEAD'; setKnob(Math.min(1, S.track.breakAt + 0.1), 0);
    if (pull.event === 'click') audio.click(); buzz(8);
    if (E.weaponStatus(S.weapon).boltLocked) { setCoach(callOn() ? 'Bolt is locked back.' : 'Dead trigger.', callOn() ? 'Reload: drop, insert, release.' : '', 'mid'); later(() => setPad(E.weaponStatus(S.weapon).spareMags ? 'reload' : 'empty', E.WEAPON.emergency_reload.slice()), 250); }
    else { setCoach(pull.event === 'click' ? 'Click.' : 'Dead trigger.', callOn() ? 'Immediate action: tap, rack.' : '', 'bad'); later(() => setPad('ia', E.WEAPON.immediate_action.slice()), 200); }
    if (G.mode === 'cease') G.afterCease += 0;     // no round went downrange
    newTrack(); return;
  }
  const at = sightOffset(), bs = E.breathState(S.phase);
  const zeroShift = E.zeroShiftMoa(S.zero, stats);
  const run = isRun() ? runShot(at) : null;
  if (run) lane = { id: 'run', distanceYd: run.tgt.distanceYd, plateRadiusIn: 1 };
  const windMph = windNow();
  const shot = run ? E.resolveQualShot({ stats, target: run.tgt, aimOffsetXMoa: at.x - run.tgt.xMoa, aimOffsetYMoa: at.y - run.tgt.yMoa, barrelHeat: S.heat, rng: S.rng, zeroShift, shooter: shooterNow(), press, windMph, ballistics: G.free ? E.longShotBallistics({ distanceYd: run.tgt.distanceYd, muzzleVelFps: stats.muzzleVelFps, air: G.free.air, windMph }) : null })
                   : E.resolveShot({ stats, lane, aimOffsetXMoa: at.x, aimOffsetYMoa: at.y, barrelHeat: S.heat, rng: S.rng, press, zeroShift, windMph });
  G.shots++;
  if (run && G.mode !== 'fam') runScore(run, shot, at);
  // Bullet trace is a practice aid: you see it through glass on a real range, but the record run is a test.
  if (run && run.real && !G.record) {
    const tAlpha = { chevron_bdc: 0.95, red_dot: 0.5, irons: 0.4 }[S.optic] ?? 0.5;
    S.fx.push({ kind: 'trace', tracer: G.cond === 'night', layer: G.cond === 'night' ? 'tracer' : 'front', long: !!G.free, mv: stats.muzzleVelFps, air: G.free ? G.free.air : null, t0: S.t, dur: shot.tofSec + 0.12, tof: shot.tofSec, distM: run.tgt.distanceM, ax: at.x, ay: at.y,
      ix: run.tgt.xMoa + shot.impactXMoa, iy: run.tgt.yMoa + shot.impactYMoa, alpha: tAlpha }); }
  S.heat = E.addShotHeat(S.heat); S.fx.push(spawnBrass(stats.cycle.ejectionClock));
  if (isRun() && S.position.startsWith('prone')) S.fx.push({ kind: 'mdust', t0: S.t, dur: 1.5, sx: Math.random() - 0.5, big: S.position === 'prone_unsupported' ? 1.15 : 1, wind: Math.max(-1, Math.min(1, windNow() / 10)) });
  S.smoke.push({ t0: S.t, x: Math.random() * 0.6 - 0.3 });
  const why = E.explainShot(shot, press); lastPress = press;
  const prev = S.brk; S.brk = { t: S.t, shot, press, why, inPause: bs.inPause, released: null };
  if (G.free && run) run.facts = { inPause: !!bs.inPause, held: !!S.breath.holding, fromReset: !!(heldTp && heldTp.fromReset), pressCall: press.call, prevHeldS: prev && prev.released != null ? prev.released - prev.t : null, splitS: prev ? S.t - prev.t : null }; S.held = heldTp ? { ...heldTp, reset: false, moved: false } : null;
  // The jump and the recovery depend on the position: prone drops back on target, standing you find it again.
  const rr = E.recoilRecovery(S.position, stats), peak = rr.peakMoa; S.kickDyn = rr; S.kick.vy += peak * 19; S.kick.vx += (S.rng() - 0.35) * peak * 7;
  if (isRun() && rr.restMoa > 0.05) { const an = Math.random() * 6.283, d = rr.restMoa * (0.5 + Math.random() * 0.7); aimPend.x += Math.cos(an) * d; aimPend.y += Math.abs(Math.sin(an)) * d * 0.8; } S.flash = 1; if (G.cond === 'night') S.blind = 1; S.ft = { t0: performance.now(), done: false };
  trig.classList.add('hold'); $('knob').textContent = 'HOLD'; setKnob(Math.min(1, S.track.breakAt + 0.1), 0);
  buzz(40);
  const tof = shot.tofSec, ringAt = tof + lane.distanceYd * 3 / 1125;
  audio.shot({ hit: !isZero() && !!(run && run.real && shot.hit), delay: ringAt, distM: run ? run.tgt.distanceM : 23 });
  if (isZero()) S.zero = { ...S.zero, roundsFired: S.zero.roundsFired + 1 };
  S.later.push({ at: S.t + tof - 1e-4, fn: () => {
    if (run) runLand(run, shot, why);
    else if (isZero() && G.mode === 'zero') {
      S.group.push({ impactXMoa: shot.impactXMoa, impactYMoa: shot.impactYMoa }); S.holes.push({ x: shot.impactXMoa, y: shot.impactYMoa, g: S.groupNo });
      S.fx.push({ kind: 'punch', x: shot.impactXMoa, y: shot.impactYMoa, t0: S.t, dur: 0.5 });
      if (S.group.length >= DZ.rounds_per_group) offerWalk();
      else setCoach(`Round ${S.group.length} of ${DZ.rounds_per_group}.`, bs.inPause ? 'That one broke in the pause.' : 'That one broke mid-breath. Wait for the pause.', bs.inPause ? 'good' : 'mid');
    } } });
  // The shot log for the coach, and the why cam: what the sights, the lungs, the heart and the trigger were doing.
  if (run && run.real && (G.mode === 'run' || G.mode === 'fam')) { const brkT = S.t, tg = run.tgt, bvn = S.bv || {}, inPause = bs.inPause, sess = session, labRec = G.lab ? G.lab.shots[G.lab.step] : G.free ? G.free.shots : null;
    let entry = null;
    if (G.mode === 'run') { entry = { n: G.log.length, distanceM: tg.distanceM, type: tg.type, position: S.position, hit: !!(shot.hit && !run.cross && !run.after), zone: run.zone || null, dxMoa: shot.impactXMoa, dyMoa: shot.impactYMoa, halfWMoa: tg.halfWidthMoa, halfHMoa: tg.halfHeightMoa,
      tape: null, inPause, pressCall: press.call, windXMoa: shot.parts.windX || 0, bpm: bvn.bpm || S.hr, holdS: bvn.holdS || 0, comfortS: bvn.holdComfortS || 0, reactS: run.ev ? run.rt - run.ev.upS : null, afterReload: !!G.justReloaded, cause: why.cause };
      G.justReloaded = false; G.log.push(entry); }
    S.later.push({ at: S.t + E.TAPE.follow_s + 0.05, fn: () => { // The trace is where the round would land for where the sights were: the drop and the wind are part of the aim, so a correct hold-over reads as on target.
      const hx = shot.parts.windX || 0, hy = shot.parts.dropY || 0, smp = S.buf.filter((q) => q.t >= brkT - 1.4).map((q) => ({ t: q.t, x: q.x - tg.xMoa + hx, y: q.y - tg.yMoa + hy }));
      const tape = E.analyzeTape({ samples: smp, breakT: brkT, releaseT: S.brk && S.brk.t === brkT ? S.brk.released : null, pressPushMoa: { x: shot.parts.pressX, y: shot.parts.pressY }, inPause, ringMoa: Math.min(tg.halfWidthMoa, tg.halfHeightMoa) });
      if (entry) entry.tape = tape;
      if (labRec && sess === session) labRec.push({ x: shot.impactXMoa, y: shot.impactYMoa, hit: !!shot.hit, tape, distM: tg.distanceM });
      // Practice only: the record run is a test, so it gets the call and nothing else.
      if (!G.record && sess === session && (G.mode === 'run' || G.mode === 'fam')) { const hit = !!(shot.hit && !run.cross && !run.after), lesson = E.shotLesson({ why, tape, hit });
        if (entry) entry.lesson = lesson.focus;
        if (!(G.free && G.free.les && G.free.les.live)) whycam.show({ mini: G.mode === 'run' || !!G.free, tape, lesson, target: { type: tg.type, halfWMoa: tg.halfWidthMoa, halfHMoa: tg.halfHeightMoa }, impact: { x: shot.impactXMoa, y: shot.impactYMoa }, hit });
        // One card at a time: the why line says it better, so the call card steps aside. Anything new from the coach takes the place back.
        if (G.mode === 'run' && !$('why').hidden) { if (/^(Miss|Center|Edge|No target)/.test($('ctext').querySelector('b').textContent)) { coachFold(true); S.whyUp = true; } } } } }); }
  S.later.sort((a, b) => a.at - b.at); newTrack();
  if (G.mode === 'fam' && !G.free && (++G.famShots >= (G.lab ? E.LAB.rounds : FAM.rounds) || pull.after === 'bolt_locked')) later(G.lab ? endLabString : endFam, G.lab ? 1900 : 1400);
  if (pull.after === 'bolt_locked' && G.free && !E.weaponStatus(S.weapon).spareMags) later(showFreeResult, 1800);
  if (pull.after === 'bolt_locked' && (G.mode !== 'fam' || G.free)) S.later.push({ at: S.t + 0.45, fn: () => { if (live() && !callOn()) { audio.lockBack(); buzz(18); } else if (live()) { setCoach('Bolt locked back.', E.weaponStatus(S.weapon).spareMags ? 'Reload: drop, insert, release.' : 'That was your last round.', 'mid'); setPad(E.weaponStatus(S.weapon).spareMags ? 'reload' : 'empty', E.WEAPON.emergency_reload.slice()); } } });
}
function finishFollowThrough(held) {
  S.ft.done = true; const f = E.evaluateFollowThrough(held);
  if (!f.ok) { S.kick.vy *= f.recoveryMult; S.kick.vx *= f.recoveryMult; S.kick.vy += 40; } else audio.tick(520, 0.05, 0.08);
}

// ---------------------------------------------------------------- zero
// The dials: js/turret.js owns how they feel, the engine says where the group goes.
function zeroPanel(on) { $('zbtns').style.display = on ? 'flex' : 'none'; if (!on) { $('turrets').hidden = true; turrets.cancel(); S.dial = null; } }
const turrets = createTurrets({ root: $('turrets'), onClick: (dir) => { audio.detent(dir); buzz(8); },
  onChange: (v) => { if (!S.pending) return; S.dial = E.previewClicks(S.pending.a, S.zero, v.x, v.y); zeroButtons(); } });
function zeroButtons() {
  const { a, c } = S.pending, last = S.groupNo >= DZ.groups, r = a.recommend, turned = turrets.turned;
  $('zAdjust').textContent = turned ? (last ? 'Lock it in, done' : 'Lock it in') : a.readable ? `Turn ${Math.abs(r.clicksX)} ${r.clicksX >= 0 ? 'L' : 'R'}, ${Math.abs(r.clicksY)} ${r.clicksY >= 0 ? 'up' : 'down'} for me` : 'Adjust';
  $('zAdjust').hidden = !turned && a.readable && !r.clicksX && !r.clicksY;
  $('zLeave').textContent = turned ? 'Put it back' : last ? 'Leave them, done' : 'Leave the sights';
  $('zAdjust').classList.toggle('rec', turned || c.touchSights); $('zLeave').classList.toggle('rec', !turned && !c.touchSights);
}
function zeroAdjust() {
  if (S.walk) { walkTap(true); return; }
  if (!S.pending || turrets.busy) return; const { a } = S.pending;
  if (turrets.turned || !a.readable || !(a.recommend.clicksX || a.recommend.clicksY)) { nextGroup(true); return; }
  turrets.turnTo({ x: a.recommend.clicksX, y: a.recommend.clicksY }, () => nextGroup(true));
}
function zeroLeave() {
  if (S.walk) { walkTap(false); return; }
  if (!S.pending || turrets.busy) return;
  if (turrets.turned) turrets.turnTo({ x: 0, y: 0 }); else nextGroup(false);
}
function readGroup() {
  const a = E.analyzeZeroGroup(S.group, S.zero, stats), c = E.coachGroup(a, S.group);
  S.pending = { a, c };
  setCoach(c.line, a.readable ? `Group ${a.groupMoa} MOA, center ${Math.abs(a.offXMoa)} ${a.offXMoa > 0 ? 'left' : 'right'}, ${Math.abs(a.offYMoa)} ${a.offYMoa > 0 ? 'high' : 'low'}.` : c.detail,
    c.call === 'zeroed' ? 'good' : c.call === 'adjust_sights' ? 'mid' : 'bad');
  zeroPanel(true); $('knob').textContent = 'DECIDE';
  S.dial = null; $('turrets').hidden = !a.readable || !!G.holdoff; turrets.open({ x: a.recommend.clicksX, y: a.recommend.clicksY }, a.readable && c.touchSights); zeroButtons();
  if (G.holdoff && a.readable) { const off = E.zeroShiftMoa(S.zero, stats); G.holdNote = `It shoots ${Math.abs(off.x).toFixed(0)} MOA ${off.x > 0 ? 'left' : 'right'} and ${Math.abs(off.y).toFixed(0)} ${off.y > 0 ? 'high' : 'low'}. Hold ${off.x > 0 ? 'right' : 'left'} and ${off.y > 0 ? 'low' : 'high'}.`;
    $('zAdjust').textContent = 'Sights are locked'; $('zAdjust').disabled = true; $('zLeave').textContent = S.groupNo >= DZ.groups ? 'Got it, done' : 'Got it, five more'; $('zLeave').classList.add('rec');
    setCoach('Sights locked. Learn it.', `Group center ${Math.abs(a.offXMoa)} MOA ${a.offXMoa > 0 ? 'left' : 'right'}, ${Math.abs(a.offYMoa)} ${a.offYMoa > 0 ? 'high' : 'low'} of where you aimed. Aim the opposite way by that much.`, 'mid'); }
  else $('zAdjust').disabled = false;
}
function nextGroup(adjust) {
  if (!S.pending) return;
  const { a, c } = S.pending; S.pending = null; if (adjust) lockDials(a); zeroPanel(false); $('knob').textContent = 'PRESS';
  if (S.groupNo >= DZ.groups) { endZero(); return; }
  S.group = []; S.groupNo++;
  setCoach(adjust ? (c.touchSights ? 'Sights moved. Five more to confirm.' : 'Sights moved on a loose group. Watch this one.') : 'Sights left alone. Five more to confirm.', '', '');
}
// What the dials say is what the rifle has.
function lockDials(a) { if (a.readable && !G.holdoff && turrets.turned) S.zero = E.applyClicks(S.zero, turrets.value.x, turrets.value.y); }
$('zAdjust').onclick = zeroAdjust; $('zLeave').onclick = zeroLeave;

// ---------------------------------------------------------------- the run
function runShot(at) {
  const rt = S.t - G.t0, ev = G.mode === 'run' ? G.course.events.find((e) => rt >= e.upS && rt <= e.downS) : null; let best = null, bd = 1e9;
  if (G.mode === 'fam') { for (const t of G.famT) { if (!one() && G.famDown.has(t.id) && S.t - G.famDown.get(t.id) < 1.8) continue; const d = Math.hypot((at.x - t.xMoa) / t.halfWidthMoa, (at.y - t.yMoa) / t.halfHeightMoa); if (d < bd) { bd = d; best = t; } }
    return best ? { tgt: best, ev: null, rt, real: true, fam: true } : { tgt: { id: -1, distanceM: 150, distanceYd: 164, xMoa: at.x, yMoa: at.y, halfWidthMoa: -1, halfHeightMoa: -1 }, ev: null, rt, real: false, fam: true }; }
  if (ev) for (const t of ev.targets) { if (G.scored.has(t.id)) continue; const d = Math.hypot((at.x - t.xMoa) / t.halfWidthMoa, (at.y - t.yMoa) / t.halfHeightMoa); if (d < bd) { bd = d; best = t; } }
  return best ? { tgt: best, ev, rt, real: true } : { tgt: { id: -1, distanceM: 150, distanceYd: 164, xMoa: at.x, yMoa: at.y, halfWidthMoa: -1, halfHeightMoa: -1 }, ev: null, rt, real: false };
}
function runScore(run, shot, at) {
  G.lastShotT = S.t;
  const out = E.isOutsideLimits(run.tgt.xMoa + shot.impactXMoa), after = G.mode === 'cease';
  if (out && G.mode === 'run') { G.crossLane++; run.cross = true; }
  if (after) { G.afterCease++; run.after = true; }
  { const p = S.position, b = (G.byPos[p] ||= { shots: 0, hits: 0 }); if (run.real && !out && !after) { b.shots++; if (shot.hit) b.hits++;
    G.plot.push({ fx: shot.impactXMoa / run.tgt.halfWidthMoa, fy: 0.5 - shot.impactYMoa / (2 * run.tgt.halfHeightMoa), hit: !!shot.hit, m: run.tgt.distanceM, type: run.tgt.type }); } }
  if (!out && !after && run.real && shot.hit) {
    run.zone = E.dailyZone(run.tgt, shot.impactXMoa, shot.impactYMoa, G.diff); G.zoneOf.set(run.tgt.id, run.zone);
    G.scored.add(run.tgt.id); G.hits.push({ targetId: run.tgt.id, tSec: run.rt, zone: run.zone });
    const hl = G.holesOn.get(run.tgt.id) || []; hl.push({ x: shot.impactXMoa, y: shot.impactYMoa }); G.holesOn.set(run.tgt.id, hl);
  }
  G.score = E.scoreDailyRun(G.course, G.hits, G.shots, { crossLane: G.crossLane, afterCeaseFire: G.afterCease }).score;
}
// When the wind moved the round more than a minute, say so, and which way to hold.
function windLine(shot) {
  const wx = shot.parts && shot.parts.windX || 0; if (Math.abs(wx) < 1) return '';
  return `The wind pushed it ${Math.abs(wx).toFixed(1)} MOA ${wx > 0 ? 'left' : 'right'}. Watch the flags and hold ${wx > 0 ? 'right' : 'left'}.`;
}
// Every case leaves a little differently: speed, angle, spin, how it lands and how many times it skips.
// The ejection clock (from the engine's cycle model) sets the general direction.
function spawnBrass(clock) {
  const r = Math.random, fwd = ((clock || 3.5) - 3.5) * -0.22;                 // earlier than 3:30 throws forward, later throws back
  return { kind: 'brass', t0: S.t, dur: 1.5, clock, vx: 0.55 + r() * 0.55, vy: 0.5 + r() * 0.7, fwd: fwd + (r() - 0.5) * 0.25, spin: (8 + r() * 16) * (r() < 0.2 ? -1 : 1), tumble: r() * 6.283,
    floor: 0.9 + r() * 0.06, rest: 0.28 + r() * 0.3, skid: 0.4 + r() * 0.5, len: 12 + r() * 4, tone: r(), clinked: 0 };
}
function spawnDirt(x, y, distM, layer) {
  const near = Math.max(0, Math.min(1, (300 - (distM || 150)) / 250)), parts = [];
  for (let i = 0; i < 9; i++) parts.push({ vx: (Math.random() - 0.5) * 2.4, vy: 1.2 + Math.random() * 2.6, r: 0.4 + Math.random() * 0.8 });
  // The dust hangs and leans with the wind, and the strike leaves a mark you can correct from.
  const wn = (G.course || G.free) ? windNow() : 0, drift = Math.abs(wn) > 1 ? -Math.sign(wn) * (0.6 + Math.min(1.6, Math.abs(wn) / 6)) : (Math.random() * 0.6 + 0.5) * (Math.random() < 0.25 ? -1 : 1);
  if (layer !== 'scar') S.fx.push({ kind: 'scar', x, y, distM: distM || 150, near, layer, t0: S.t, dur: 22 });
  return { kind: 'dirt', x, y, distM: distM || 150, near, layer, t0: S.t, dur: 1.5 + 0.9 * near, drift, parts };
}
// The shot call: big, at the top of the view, where the aiming hand never covers it.
let callT = 0;
function showCall(cls, big, small) { const c = $('call'); c.className = 'on ' + cls; c.firstElementChild.textContent = big; c.lastElementChild.textContent = small || ''; clearTimeout(callT); callT = setTimeout(() => c.classList.remove('on'), 1500); }
function missDir(shot, tgt) { const dy = shot.impactYMoa, dx = shot.impactXMoa, v = Math.abs(dy) > tgt.halfHeightMoa * 0.5 ? (dy < 0 ? 'low' : 'high') : '', hz = Math.abs(dx) > tgt.halfWidthMoa * 0.5 ? (dx > 0 ? 'left' : 'right') : ''; return [v, hz].filter(Boolean).join(' ') || 'just off'; }
function runLand(run, shot, why) {
  const x = run.tgt.xMoa + shot.impactXMoa, y = run.tgt.yMoa + shot.impactYMoa, hit = run.real && shot.hit && !run.cross && !run.after;
  if (hit) { S.fx.push({ kind: 'hitpuff', x, y, distM: run.tgt.distanceM, t0: S.t, dur: 0.6 }, { kind: 'flashring', x, y, distM: run.tgt.distanceM, t0: S.t, dur: 0.18 });
    const gx = run.tgt.xMoa, gy0 = run.tgt.yMoa - run.tgt.halfHeightMoa;
    S.later.push({ at: S.t + 0.3, fn: () => S.fx.push({ ...spawnDirt(gx, gy0, run.tgt.distanceM, 'front'), slam: true, w: run.tgt.halfWidthMoa }) }); S.later.sort((a, b) => a.at - b.at); }
  else {
    { const wx = shot.parts.windX || 0; if (run.cross || run.after) {} else if (run.real && Math.abs(wx) > 1 && !E.onSilhouette(run.tgt, shot.impactXMoa - wx, shot.impactYMoa)) {} else if (run.real && Math.abs(wx) > 1) G.windCost++; }
    const missHigh = run.real && shot.impactYMoa > run.tgt.halfHeightMoa;
    if (G.free && missHigh) { /* over the top at long range: it lands far behind, out of sight */ }
    else if (missHigh || !run.real) {
      const bi = E.bermImpact({ xMoa: x, yMoa: y, muzzleVelFps: stats.muzzleVelFps });
      S.later.push({ at: S.t + Math.max(0.03, bi.tofSec - shot.tofSec), fn: () => S.fx.push(spawnDirt(bi.xMoa, bi.yMoa, bi.distanceM, 'back')) }); S.later.sort((a, b) => a.at - b.at);
    } else S.fx.push(spawnDirt(x, Math.min(y, run.tgt.yMoa - run.tgt.halfHeightMoa + 0.3), run.tgt.distanceM, 'front'));
  }
  if (run.cross) showCall('pen', 'CROSS-LANE', `minus ${E.DAILY.penalties.cross_lane}`); else if (run.after) showCall('pen', 'CEASE FIRE', `minus ${E.DAILY.penalties.after_cease_fire}`);
  else if (G.mode === 'run') { if (!run.real) showCall('miss', 'NO TARGET', 'round wasted'); else if (hit) showCall(run.zone === 'edge' ? 'edge' : 'hit', run.zone === 'edge' ? 'EDGE' : 'HIT', `${run.tgt.distanceM} m · ${run.zone === 'edge' ? 'half points' : 'center'}`); else showCall('miss', 'MISS', `${run.tgt.distanceM} m · ${missDir(shot, run.tgt)}`); }
  if (run.cross) { setCoach(`Lane ${E.DAILY.lane_number}, check your fire.`, `That round went outside your limits. Minus ${E.DAILY.penalties.cross_lane}.`, 'bad'); if (!FAST) tower.now(`Lane ${E.DAILY.lane_number}, check your fire.`); return; }
  if (run.after) { setCoach('Round after cease fire.', `Minus ${E.DAILY.penalties.after_cease_fire}. Cease fire means stop.`, 'bad'); return; }
  if (run.fam) { if (one() && hit) { const hl = G.holesOn.get(run.tgt.id) || []; hl.push({ x: shot.impactXMoa, y: shot.impactYMoa }); G.holesOn.set(run.tgt.id, hl); }
    const dLab = G.free && G.free.hide ? 'range unknown' : `${run.tgt.distanceM} m`;
    if (hit) { G.famDown.set(run.tgt.id, S.t); showCall('hit', 'HIT', dLab); } else showCall('miss', 'MISS', run.real ? `${dLab} · ${missDir(shot, run.tgt)}` : 'no target');
    if (G.free && G.free.drill) { const sess = session; if (G.free.les && G.free.les.live) drillAfterShot(hit, shot, run.facts); else later(() => { if (sess === session) drillAfterShot(hit, shot, run.facts); }, FAST ? 750 : 1100); } return; }
  if (G.mode !== 'run') return;
  if (G.spotter && !FAST) { const dy = shot.impactYMoa, dx = shot.impactXMoa, v = Math.abs(dy) > run.tgt.halfHeightMoa * 0.4 ? (dy < 0 ? 'low' : 'high') : '', hz = Math.abs(dx) > run.tgt.halfWidthMoa * 0.4 ? (dx > 0 ? 'left' : 'right') : '';
    const call = !run.real ? '' : hit ? (run.zone === 'edge' ? `Edge, ${[v, hz].filter(Boolean).join(' ') || 'close'}.` : '') : `Miss, ${[v, hz].filter(Boolean).join(' ') || 'just off'}.${Math.abs(shot.parts.windX || 0) > 1.5 ? ' Wind.' : ''}`;
    if (call && tower.idle) tower.say(call, 'spotter', 100); }
  if (hit) { G.down.set(run.tgt.id, S.t); buzz(15); const all = run.ev.targets.every((t) => G.scored.has(t.id));
    const dir = Math.abs(shot.impactYMoa) >= Math.abs(shot.impactXMoa) ? (shot.impactYMoa < 0 ? 'low' : 'high') : (shot.impactXMoa > 0 ? 'left' : 'right');
    setCoach(run.zone === 'edge' ? `Edge, ${dir}. ${run.tgt.distanceM} m.` : `Center. ${run.tgt.distanceM} m.`,
      all && run.ev.size > 1 ? `${run.ev.size === 3 ? 'Triple' : 'Pair'} cleared, ${run.ev.multiplier}x.` : run.zone === 'edge' ? `Half points.${S.optic === 'red_dot' && shot.impactYMoa < 0 && run.tgt.distanceM >= 250 ? ' Hold higher out here.' : S.optic === 'irons' && shot.impactYMoa > 0 && run.tgt.distanceM <= 200 ? ' Irons shoot high here: hold lower.' : ''} ${windLine(shot)}` : '',
      run.zone === 'edge' ? 'mid' : 'good');
    if (all && run.ev.size > 1) banner(`${run.ev.size === 3 ? 'TRIPLE' : 'PAIR'} · ${run.ev.multiplier}x`, 800);
  } else setCoach(run.real ? `Miss. ${run.tgt.distanceM} m.` : 'No target up.', run.real ? windLine(shot) || why.line : 'Round wasted. Wait for the target.', 'bad');
  if (run.real && G.streak) { G.streak.push(!!hit); const sc = E.streakCall(G.streak, G.key); if (sc) setCoach(sc.text, sc.sub, sc.kind); }
}

// ---------------------------------------------------------------- flow
let famOn = store.get('ht_fam', true) !== false;
let pracDiff = store.get('ht_prac_diff', 'medium'); if (!E.DAILY.difficulty[pracDiff]) pracDiff = 'medium';
let pDial = null, fDial = null, wDial = null, lever = null;
let pracOptic = ['red_dot', 'chevron_bdc', 'irons'].includes(store.get('ht_prac_optic', 'red_dot')) ? store.get('ht_prac_optic', 'red_dot') : 'red_dot', pracDrill = !!store.get('ht_prac_drill', false), pracHold = !!store.get('ht_prac_hold', false), pracSpot = !!store.get('ht_prac_spot', false);
const presetAssist = (d) => { const a = E.dailyAssists(d); return { count: a.round_count, call: a.reload_call, trueSize: E.dailyTargetScale(d) === 1 }; };
let pracAssist = { ...presetAssist(pracDiff), ...(store.get('ht_prac_assist', null) || {}) };
// Your real pulse (practice only: the record run is the same heart for everyone).
const pulse = createPulse(E); let pracPulse = !!store.get('ht_prac_pulse', false);
function syncMenu() {
  [...$('pCond').children].forEach((x) => x.setAttribute('aria-pressed', x.dataset.cond === pracCond)); wDial?.set(pracCond);
  $('pCount').setAttribute('aria-pressed', pracAssist.count); $('pCall').setAttribute('aria-pressed', pracAssist.call); $('pTrue').setAttribute('aria-pressed', pracAssist.trueSize);
  syncLab(); syncFree(); renderCork();
  [...$('pDiff').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.diff === pracDiff)); lever?.set(pracDiff);
  [...$('pOptic').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.optic === pracOptic)); pDial?.set(pracOptic);
  $('mFam').setAttribute('aria-pressed', famOn); $('mTilt').setAttribute('aria-pressed', tiltOn); $('mLefty').setAttribute('aria-pressed', lefty); app.classList.toggle('lefty', lefty);
  $('pFpv').setAttribute('aria-pressed', fpOn); $('pPulse').setAttribute('aria-pressed', pracPulse); $('pDrill').setAttribute('aria-pressed', pracDrill); $('pHold').setAttribute('aria-pressed', pracHold); $('pSpot').setAttribute('aria-pressed', pracSpot); $('mSnd').setAttribute('aria-pressed', audio.on);
  $('sndState').textContent = !audio.on ? '(off)' : '';
}
function pickDiff(d) { pracDiff = d; store.set('ht_prac_diff', pracDiff); pracAssist = presetAssist(pracDiff); store.set('ht_prac_assist', pracAssist); syncMenu(); }
$('pDiff').onclick = (e) => { const b = e.target.closest('[data-diff]'); if (b) { if (b.dataset.diff !== pracDiff) clunk(); pickDiff(b.dataset.diff); } };
for (const [id, key] of [['pCount', 'count'], ['pCall', 'call'], ['pTrue', 'trueSize']]) $(id).onclick = () => { pracAssist[key] = !pracAssist[key]; store.set('ht_prac_assist', pracAssist); syncMenu(); };
const pracSizeDiff = () => (pracAssist.trueSize ? 'hard' : pracDiff === 'hard' ? 'easy' : pracDiff);
$('mags').addEventListener('pointerdown', (e) => { e.stopPropagation(); reachForMag(); });
let pracCond = ['clear', 'night', 'dust', 'rain'].includes(store.get('ht_prac_cond', 'clear')) ? store.get('ht_prac_cond', 'clear') : 'clear';
$('pCond').onclick = (e) => { const b = e.target.closest('[data-cond]'); if (b) { if (b.dataset.cond !== pracCond) clunk(); pickCond(b.dataset.cond); } };
function pickCond(c) { pracCond = c; store.set('ht_prac_cond', pracCond); syncMenu(); }
// Conditions are practice only. Night and rain pick their own light; a dust storm hides far targets and blows harder.
function setCond(c) { G.cond = c || 'clear'; if (G.cond === 'rain') scene.setGround('damp'); scene.setWeather(G.cond === 'dust' ? 0.93 : G.cond === 'rain' ? 0.22 : 0); if (G.cond === 'night') scene.setTheme('dusk'); else if (G.cond === 'rain') scene.setTheme('overcast'); S.blind = 0; }
// The optic wheel over each row of buttons (js/opticdial.js). Tapping a button turns the wheel with the same clunk.
const opticDial = (row, pick) => createOpticDial({ row: $(row), base: './studio/', photo: '../../assets/img/holdtrace/plate_midday.jpg', onPick: pick, onClunk: clunk });
function clunk() { audio.clunk(); buzz(18); }
// The weather dial and the difficulty lever (js/weatherdial.js), over their own buttons.
wDial = createWeatherDial({ row: $('pCond'), base: './studio/', say: $('wSay'), onPick: pickCond, onClunk: clunk, says: { clear: 'What the day gives you.', night: 'Tracers. Your own flash costs you your night eyes.', dust: 'The wind blows almost twice as hard. Far targets fade.', rain: 'Wet ground, gray light, a little less to see.' } });
lever = createLever({ row: $('pDiff'), base: './studio/', bpm: Object.fromEntries(['easy', 'medium', 'hard'].map((d) => [d, E.dailyDifficulty(d).heartRate])), onPick: pickDiff, onClunk: clunk });
pDial = opticDial('pOptic', (o) => { pracOptic = o; store.set('ht_prac_optic', o); syncMenu(); });
$('pOptic').onclick = (e) => { const b = e.target.closest('[data-optic]'); if (b) { if (b.dataset.optic !== pracOptic) clunk(); pracOptic = b.dataset.optic; store.set('ht_prac_optic', pracOptic); syncMenu(); } };
$('pDrill').onclick = () => { pracDrill = !pracDrill; store.set('ht_prac_drill', pracDrill); syncMenu(); };
$('pSpot').onclick = () => { pracSpot = !pracSpot; store.set('ht_prac_spot', pracSpot); syncMenu(); };
$('pHold').onclick = () => { pracHold = !pracHold; store.set('ht_prac_hold', pracHold); syncMenu(); };
$('mFam').onclick = () => { famOn = !famOn; store.set('ht_fam', famOn); syncMenu(); };
$('mLefty').onclick = () => { lefty = !lefty; store.set('ht_lefty', lefty); syncMenu(); setTimeout(resize, 50); };
$('pFpv').onclick = () => { fpOn = !fpOn; store.set('ht_prac_fpv', fpOn); syncMenu(); };
$('pPulse').onclick = () => { pracPulse = !pracPulse; store.set('ht_prac_pulse', pracPulse); syncMenu(); };
$('mTilt').onclick = async () => { if (!tiltOn) { const ok = await askTilt(); if (!ok) { $('tiltState').textContent = 'not allowed on this device'; return; } } tiltOn = !tiltOn; store.set('ht_tilt', tiltOn); tilt = null; if (tiltOn) tiltBind(); $('tiltState').textContent = ''; syncMenu();
  if (tiltOn) setTimeout(() => { if (tiltOn && !tiltSample) { tiltOn = false; store.set('ht_tilt', false); $('tiltState').textContent = 'no motion sensor in this viewer'; syncMenu(); } }, 1500); };
$('mSnd').onclick = () => { audio.on = !audio.on; tower.enabled = audio.on; store.set('ht_field_sound', audio.on); syncMenu(); if (audio.on) setTimeout(() => audio.tick(660, 0.1), 60); };
const prevDayKey = (k) => new Date(Date.parse(k + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
function recordDays() { const s = new Set(store.get('ht_streak_days_v1', [])); for (const r of store.get('ht_board_v1', [])) if (r && /^\d{4}-\d{2}-\d{2}$/.test(r.key)) s.add(r.key); return s; }
function streak(today) { const s = recordDays(); let cur = s.has(today) ? today : prevDayKey(today), n = 0; while (s.has(cur)) { n++; cur = prevDayKey(cur); } return n; }
function boardHtml(el, key, meCode) {
  const rows = store.get('ht_board_v1', []).filter((r) => r.key === key).sort((a, b) => b.score - a.score).slice(0, 10);
  el.innerHTML = ''; const h = document.createElement('h3'); h.textContent = 'Today on this phone'; el.appendChild(h);
  if (!rows.length) { const d = document.createElement('div'); d.textContent = 'No record runs yet today.'; d.style.color = 'var(--mute)'; el.appendChild(d); return; }
  rows.forEach((r, i) => { const d = document.createElement('div'); if (r.code === meCode) d.className = 'me'; const n = document.createElement('span'); n.textContent = `${i + 1}.`;
    const b = document.createElement('b'); b.textContent = r.name; const s = document.createElement('span'); s.textContent = `${r.score} · ${r.hits}/40`; d.append(n, b, s); el.appendChild(d); });
}
function showMenu() {
  drag.cancel(); firstPanels(null, null); syncFirstCard();
  setCond('clear'); $('spotBar').hidden = true;
  audio.muffle(0); S.muff = 0;
  $('clear').hidden = true; whycam.hide(); G.lab = null; G.free = null; $('freeBar').hidden = true; renderCork(); $('labDone').hidden = true;
  $('famSkip').hidden = true; session++; S.body = null; S.hr = 70; if (pulse.state.live) pulse.stopLive(); G.mode = 'menu'; S.lane = 'menu'; S.later = []; S.pending = null; zeroPanel(false); tower.clear(); setPad('off'); app.classList.add('menuing');
  $('hud').hidden = true; $('tally').hidden = true; $('clockBar').hidden = true; $('coach').hidden = true; $('coachTab').hidden = true; $('radio').classList.remove('on'); $('quit').hidden = true;
  const key = E.dailyKey(), used = store.get('ht_used_' + key, false), st = streak(key);
  $('mDate').textContent = new Date(key + 'T12:00:00Z').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  $('mLane').textContent = E.DAILY.lane_number; $('nm').value = store.get('ht_name', ''); $('unit').value = store.get('ht_unit', '');
  const ms = $('mStreak'); ms.hidden = !st; ms.lastElementChild.textContent = st ? `${st}-day streak` : 'No streak yet'; ms.classList.toggle('hot', st > 0);
  if (CHALLENGE) { $('mChall').textContent = CHALLENGE.text; $('mChall').hidden = false; }
  const fixed = E.dailyDifficulty(E.DAILY.record_difficulty);
  $('recordMeta').textContent = fixed.name + ' · ' + fixed.heartRate + ' bpm · Red dot';
  $('goRec').disabled = !!used; $('goRec').firstChild.textContent = used ? 'Done for today' : 'Start record run';
  boardHtml($('mBoard'), key, null); syncMenu(); scene.setTheme(qp.get('light') || themeForKey(key)); scene.setGround(qp.get('ground') || groundForKey(key));
  { const dc = E.dailyCourse(key), wd = dc.wind, mph = Math.abs(wd.baseMph); $('mCond').textContent = `${dc.theme ? dc.theme.name + ' · ' : ''}${THEMES[themeForKey(key)].name} · ${GROUNDS[groundForKey(key)].name.toLowerCase()} · wind ${mph < 2 ? 'calm' : mph < 5 ? 'light' : 'steady'}${mph >= 2 ? ', from the ' + (wd.baseMph > 0 ? 'right' : 'left') : ''}${wd.gustMph > 2 ? ', gusting' : ''}`; }
  $('done').hidden = true; $('brief').hidden = true; $('menu').hidden = false; banner('');
  field.enter(themeForKey(key), used);
  rebuild(); resize();
}
function startGame(record) {
  G.walkedIn = false; G.lab = null; G.free = null; if (fpOn && !record) fpv.load(); if (!record) zlane.load();
  audio.unlock(); if (tiltOn) askTilt();
  G.record = !!record; G.key = record ? E.dailyKey() : 'practice-' + Math.random().toString(36).slice(2, 8);
  G.name = cleanName($('nm').value) || 'SHOOTER'; store.set('ht_name', G.name); G.unit = cleanName($('unit').value).slice(0, 18); store.set('ht_unit', G.unit);
  G.pulse = !record && pracPulse; G.realBpm = null; pulse.reset(); $('pulseBox').hidden = !G.pulse; G.fam = famOn && (!FAST || qp.get('fam') === '1'); G.diff = record ? E.DAILY.record_difficulty : pracDiff; G.drills = !record && pracDrill; G.holdoff = !record && pracHold; G.spotter = !record && pracSpot;
  S.hr = E.dailyDifficulty(G.diff).heartRate; S.optic = record ? 'red_dot' : pracOptic; $('hrN').textContent = S.hr;
  S.cycleS = E.breathCycleSeconds(E.RANGE.breath_cycle_s, shooterNow(), breathRng);
  G.assist = record ? presetAssist(E.DAILY.record_difficulty) : { ...pracAssist }; G.sizeDiff = record ? E.DAILY.record_difficulty : pracSizeDiff();
  G.course = E.dailyCourse(G.key, G.sizeDiff, E.dailyTheme(E.dailyKey())); scene.setDifficulty(G.sizeDiff); scene.setTheme(qp.get('light') || themeForKey(G.key)); scene.setGround(qp.get('ground') || groundForKey(G.key)); setCond(record ? 'clear' : pracCond);
  if (FAST) { $('menu').hidden = true; toLine(); return; }
  $('bKick').textContent = record ? `Record run · ${E.dailyKey()}${G.course.theme ? ' · ' + G.course.theme.name : ''}` : `Practice${G.course.theme ? ' · ' + G.course.theme.name : ''} · ${E.dailyDifficulty(G.diff).name}${G.drills ? ' · malfunction drills' : ''}${G.holdoff ? ' · hold-off drill' : ''}`;
  [...$('kit').children].forEach((b) => b.setAttribute('aria-pressed', 'false')); $('goLine').disabled = true; goSnap.reset();
  audio.paper(); $('menu').hidden = true; $('brief').hidden = false; $('brief').scrollTop = 0;
}
$('kit').onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); audio.tick(1500, 0.02, 0.05);
  const all = [...$('kit').children].every((x) => x.getAttribute('aria-pressed') === 'true'); $('goLine').disabled = !all; $('goLine').querySelector('small').textContent = all ? 'the tower runs the range from here' : 'tap each item to check it'; };
$('bBack').onclick = showMenu;
pulse.onChange((p) => { $('puBpm').textContent = p.bpm ? Math.round(p.bpm) : '--'; $('puSrc').textContent = p.bpm ? ({ live: 'live from the camera', clip: 'from your clip', tap: 'tapped' })[p.source] : 'no reading yet'; $('puStatus').textContent = p.status || ''; $('puLive').textContent = p.live ? 'Stop camera' : 'Camera, live'; });
$('puLive').onclick = () => { audio.unlock(); if (pulse.state.live) pulse.stopLive(); else pulse.startLive(); };
$('puClip').onchange = async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; $('puStatus').textContent = 'Reading your clip.'; await pulse.analyzeClip(f, (u) => { $('puStatus').textContent = `Reading your clip: ${Math.round(u * 100)}%`; }); e.target.value = ''; };
$('puTap').addEventListener('pointerdown', (e) => { e.preventDefault(); pulse.tap(); audio.tick(700, 0.03, 0.06); });
const goSnap = mountSnap($('goLine'), { sheet: './studio/switch_sear_v3.webp', onTick: () => { audio.grit(0.8); buzz(4); }, onSnap: () => { audio.clunk(); buzz(18); }, onGo: () => { if (G.record) store.set('ht_used_' + G.key, true); if (G.pulse && pulse.state.bpm) { G.realBpm = Math.round(pulse.state.bpm); S.hr = G.realBpm; } $('brief').hidden = true; toLine(); } });
$('radio').addEventListener('pointerdown', (e) => { e.stopPropagation(); tower.skip(); });
$('quit').onclick = () => { if (confirmQuit()) { tower.clear(); showMenu(); } };
function confirmQuit() { const q = $('quit'); if (q.dataset.armed === '1') { q.dataset.armed = ''; q.textContent = '✕'; return true; }
  q.dataset.armed = '1'; q.textContent = '?'; setCoach(G.record ? 'Leave the range? Tap ✕ again.' : 'Leave the lane? Tap again.', G.record ? 'Your record run for today is used either way.' : '', 'mid');
  setTimeout(() => { q.dataset.armed = ''; q.textContent = '✕'; }, 2500); return false; }
// Range day: the way to the lane, practice only. It hands over to the same firing line however it ends.
const rangeday = createRangeDay({ host: app, base: './fp/', plates: '../../assets/img/holdtrace/', audio, buzz, maxDt: FAST ? 0.35 : 0.05 });
// And the way home: your brass, then the bus and three beats (js/rideout.js). Only after a range day you walked into.
const rideout = createRideOut({ host: app, base: './studio/', plates: '../../assets/img/holdtrace/', art: loadBrass('./studio/'), audio, buzz });
// The three beats are the engine's own words: its score, the coach's first finding, the drill that goes with it.
function dayBeats() {
  const r = G.result, c = G.coach || {}, f = c.top && c.top[0], cut = (t) => { const m = t.match(/^[^.!?]+[.!?](?=\s|$)/); return m ? [m[0], t.slice(m[0].length).trim()] : [t, '']; }, why = f ? cut(f.line) : ['Nothing stood out.', 'No one habit cost you today.'], fix = (c.drill || '').replace(/^Drill:\s*(.)/, (m, q) => q.toUpperCase()), next = cut(fix || 'Do it again.');
  return [{ kick: 'Your hits', head: `${r.hits} of ${r.of}`, line: `${r.centerHits} dead center. Score ${r.score}${r.newPb && r.pb ? `, your best yet, up from ${r.pb}` : ''}.` }, { kick: f ? 'What cost you' : 'What cost you', head: why[0], line: why[1] }, { kick: 'Next time', head: next[0], line: next[1] }];
}
async function startRangeDay() { startGame(false); $('brief').hidden = true; const s = session; const wd = E.dailyWindAt(G.course.wind, 0); const how = await rangeday.play({ light: qp.get('light') || themeForKey(G.key), windMph: wd }); if (s !== session) return; G.walkedIn = how === 'walked'; toLine(); }
$('goDay').onclick = startRangeDay;
$('goRec').onclick = () => startGame(true); $('goPrac').onclick = () => startGame(false);
$('dPrac').onclick = () => startGame(false); $('dMenu').onclick = showMenu;

// On the firing line: prone for the zero, the tower calls it.
function toLine() {
  field.begin();
  app.classList.remove('menuing'); $('hud').hidden = false; $('coach').hidden = false; $('clockBar').hidden = false; $('quit').hidden = false;
  if (!G.record) zlane.light(zTheme()); S.zk = null;
  session++; tilt = null; G.famT = null; G.mode = 'load'; S.lane = 'zero'; S.position = 'prone_supported';
  S.body = E.createBody({ baseBpm: S.hr, position: 'prone_supported', kit: 'full_kit', seed: [...String(G.key)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) }); S.later = []; S.pending = null; S.fx = []; S.smoke = []; G.shots = 0; G.crossLane = 0; G.afterCease = 0; G.reloads = []; G.ia = [];
  rebuild(); S.weapon = E.createWeapon({ mags: [DZ.groups * DZ.rounds_per_group] }); G.loadFor = 'zero';
  if (G.holdoff) { const a = S.rng() * 6.283, m = 3 + S.rng() * 3; S.zero = { ...S.zero, errorXMoa: Math.cos(a) * m, errorYMoa: Math.sin(a) * m }; }
  scene.resetNeighbours(); G.nbT0 = S.t;
  setCoach('Load your rifle.', 'Insert the magazine, then hit the bolt catch.', 'mid');
  setPad('load', ['insert', 'release']); updateHud();
  say('Firers, assume a prone supported position.'); say('With one ten round magazine, lock and load.');
}
function onLoaded() {
  if (G.loadFor === 'zero') {
    G.mode = 'ready'; setCoach('Loaded. Wait for the tower.', 'Find the diamond on the paper.', '');
    say('Is the firing line ready?'); say('The firing line is ready.', '', null, 120);
    say(`You have ${DZ.seconds} seconds to zero. The clock is top right.`, `${DZ.groups} groups of ${DZ.rounds_per_group}.`); say('Commence fire.', `Zero: ${DZ.groups} groups of ${DZ.rounds_per_group}. ${DZ.seconds} seconds.`, () => { G.mode = 'zero'; G.zeroT0 = S.t; setCoach(`Zero. Fire ${DZ.rounds_per_group} at the diamond. ${DZ.seconds} s on the clock.`, S.optic === 'chevron_bdc' ? 'Put the lit tip of the post, under the chevron, on the diamond. Not the chevron tip. Fire in the pause.' : 'Breathe out. In the pause, slide the trigger down and hold.', ''); });
  } else {
    G.mode = 'ready'; setCoach('Loaded. Watch your lane.', 'Targets come up between your red and white stakes.', '');
    if (G.course.theme && G.course.theme.id === 'wind') say('Wind day on the range. Strong crosswind all run. Read your flags and hold into it.', G.course.theme.blurb);
    say(E.towerWatchCall(G.key)); say('Commence fire.', `40 targets. 4 magazines of 10.`, () => { G.mode = 'run'; G.t0 = S.t; G.lastShotT = S.t; G.lastEv = -1; setCoach('Commence fire.', G.holdoff && G.holdNote ? G.holdNote : `Read the flags for wind. ${HOLD_TIP[S.optic] || HOLD_TIP.red_dot}`, G.holdoff ? 'mid' : ''); });
  }
}
function endZero() {
  if (G.mode !== 'zero') return;
  G.mode = 'transition'; S.pending = null; zeroPanel(false); setPad('off');
  say('Cease fire. Cease fire.'); say('Clear your weapons.', '', null, 200);
  if (G.fam) say('Familiarization fire.', 'Every target position comes up. Five rounds, not scored.', () => startFam(goPositions));
  else goPositions();
}
function goPositions() {
  const op = G.course.opening, first = op ? op.position : G.course.positions[0];
  if (op) say(`Firers, stand up. The first target is fired ${POS_NAME[op.position]}.`, `Then get down: ${G.course.positions.map((p) => POS_NAME[p]).join(', ')}. One position per magazine.`);
  say(op ? 'Standing unsupported. Watch your lane.' : `Firers, assume the ${POS_NAME[first]} position.`, op ? 'One close target, then you get down.' : 'One position per magazine: prone unsupported, prone supported, kneeling, standing.', () => {
    S.lane = 'run'; S.position = first; G.openDone = !op; lane = { id: 'run', distanceYd: 164, plateRadiusIn: 1 }; tilt = null;
    S.holes = []; S.aim = { x: 0, y: 0 }; S.group = []; G.t0 = S.t; G.hits = []; G.zoneOf = new Map(); G.holesOn = new Map(); G.scored = new Set(); G.down = new Map(); G.score = 0; G.shots = 0; G.byPos = {}; G.windCost = 0; G.plot = []; G.log = []; G.justReloaded = false; G.streak = [];
    S.weapon = E.createWeapon({ mags: G.course.mags, dummy: G.course.dummy }); G.loadFor = 'run'; G.mode = 'load'; resize(); newTrack(); updateHud();
  setCoach('Load your first magazine.', 'Insert, then bolt catch.', 'mid'); setPad('load', ['insert', 'release']);
    say('Lock and load your first ten round magazine.');
  });
}
// ---------------------------------------------------------------- the try-it lab
// Five rounds, then the same five with one thing changed. The sights are zeroed for you, the wind
// is off and the rifle does not malfunction, so the change is the only difference. Not scored.
const LAB_OPTIC = { optic_reddot: 'red_dot', optic_prism4x: 'chevron_bdc', optic_irons: 'irons' };
let labKind = E.LAB.kinds[store.get('ht_lab_kind', 'optic')] ? store.get('ht_lab_kind', 'optic') : 'optic', labPick = store.get('ht_lab_pick', {}) || {}, labDist = E.LAB.distances_m.includes(store.get('ht_lab_dist', 100)) ? store.get('ht_lab_dist', 100) : 100;
function labChoice() { const o = E.LAB.kinds[labKind].options, p = labPick[labKind] || {}; const a = o.includes(p.a) ? p.a : o[0]; let b = o.includes(p.b) ? p.b : o[1]; if (b === a) b = o.find((x) => x !== a); return { a, b }; }
function syncLab() {
  [...$('lKind').children].forEach((x) => x.setAttribute('aria-pressed', x.dataset.kind === labKind));
  if (!$('lDist').children.length) $('lDist').innerHTML = E.LAB.distances_m.map((d) => `<button data-dist="${d}">${d} m</button>`).join('');
  [...$('lDist').children].forEach((x) => x.setAttribute('aria-pressed', Number(x.dataset.dist) === labDist));
  const c = labChoice(), opts = E.LAB.kinds[labKind].options.map((id) => `<option value="${id}">${E.labOption(labKind, id).name.replace(/\s*\(.*?\)/g, '').replace(/^\d+x\d*\s+/, '')}</option>`).join('');
  $('lA').innerHTML = opts; $('lB').innerHTML = opts; $('lA').value = c.a; $('lB').value = c.b;
}
function setLabPick(side, id) { const c = labChoice(), other = side === 'a' ? 'b' : 'a'; if (c[other] === id) c[other] = c[side]; c[side] = id; labPick[labKind] = c; store.set('ht_lab_pick', labPick); syncLab(); }
$('lKind').onclick = (e) => { const x = e.target.closest('[data-kind]'); if (x) { labKind = x.dataset.kind; store.set('ht_lab_kind', labKind); syncLab(); } };
$('lDist').onclick = (e) => { const x = e.target.closest('[data-dist]'); if (x) { labDist = Number(x.dataset.dist); store.set('ht_lab_dist', labDist); syncLab(); } };
$('lA').onchange = (e) => setLabPick('a', e.target.value); $('lB').onchange = (e) => setLabPick('b', e.target.value);
$('goLab').onclick = () => startLab(); $('lrMenu').onclick = showMenu;
$('lrSwap').onclick = () => { const c = labChoice(); labPick[labKind] = { a: c.b, b: c.a }; store.set('ht_lab_pick', labPick); syncLab(); startLab(); };
function startLab() {
  field.begin(); if (fpOn) fpv.load();
  audio.unlock(); const c = labChoice(); G.free = null; $('freeBar').hidden = true;
  G.record = false; G.key = 'lab-' + Math.random().toString(36).slice(2, 8); G.pulse = false; $('pulseBox').hidden = true; G.fam = false; G.drills = false; G.holdoff = false; G.spotter = false;
  G.diff = pracDiff; S.hr = E.dailyDifficulty(G.diff).heartRate; $('hrN').textContent = S.hr; S.cycleS = E.breathCycleSeconds(E.RANGE.breath_cycle_s, shooterNow(), breathRng);
  G.assist = { count: true, call: true }; G.sizeDiff = pracSizeDiff(); G.course = E.dailyCourse(G.key, G.sizeDiff); scene.setDifficulty(G.sizeDiff); scene.setTheme(qp.get('light') || themeForKey(G.key)); scene.setGround(qp.get('ground') || groundForKey(G.key)); setCond(pracCond);
  const tg = scene.emplacements.filter((e) => e.distanceM === labDist).sort((p, q) => Math.abs(p.xMoa) - Math.abs(q.xMoa))[0];
  G.lab = { kind: labKind, ids: [c.a, c.b], opts: [E.labOption(labKind, c.a), E.labOption(labKind, c.b)], distM: labDist, step: 0, shots: [[], []],
    base: { optic: pracOptic, trigger: 'trig_milspec', position: 'prone_supported' }, tgt: { ...tg, id: 'lab', emplacement: tg.id, distanceYd: tg.distanceM * 1.0936 } };
  $('menu').hidden = true; $('done').hidden = true; $('labDone').hidden = true; $('brief').hidden = true;
  app.classList.remove('menuing'); $('hud').hidden = false; $('coach').hidden = false; $('clockBar').hidden = false; $('quit').hidden = false; $('tally').hidden = true;
  session++; tilt = null; S.later = []; S.pending = null; S.fx = []; S.smoke = []; G.shots = 0; G.log = []; G.mode = 'transition'; S.lane = 'run';
  S.body = E.createBody({ baseBpm: S.hr, position: 'prone_supported', kit: 'full_kit', seed: 11 }); scene.resetNeighbours(); G.nbT0 = S.t;
  labString(0);
}
function labString(i) {
  const L = G.lab; if (!L) return; L.step = i;
  const cfg = { ...L.base }; if (L.kind === 'optic') cfg.optic = LAB_OPTIC[L.ids[i]]; else cfg[L.kind] = L.ids[i];
  S.optic = cfg.optic; S.trigger = cfg.trigger; S.position = cfg.position; rebuild();
  S.zero = E.perfectZero(stats, S.optic === 'chevron_bdc' ? 'meter_100' : S.optic === 'irons' ? E.RETICLES.irons.zero_scheme : 'combat_50_200');
  G.mode = 'fam'; S.lane = 'run'; G.famNext = null; G.famT0 = S.t; G.famDown = new Map(); G.holesOn = new Map(); G.famShots = 0; G.famT = [L.tgt];
  S.aim = { x: L.tgt.xMoa + 5, y: L.tgt.yMoa - 4 };
  let w = E.createWeapon({ mags: [E.LAB.rounds] }); w = E.weaponAct(w, 'insert').w; S.weapon = E.weaponAct(w, 'release').w;
  lane = { id: 'run', distanceYd: L.tgt.distanceYd, plateRadiusIn: 1 }; resize(); setPad('trigger'); newTrack(); updateHud();
  showCall('pos', i ? 'STRING B' : 'STRING A', L.opts[i].name);
  setCoach(`String ${i ? 'B' : 'A'}: ${L.opts[i].name}.`, `${E.LAB.rounds} rounds at ${L.distM} m. ${HOLD_TIP[S.optic] || ''}`, '');
}
function endLabString() {
  const L = G.lab; if (!L || G.mode !== 'fam') return;
  G.mode = 'transition'; setPad('off');
  if (L.step === 0) { setCoach('String A is in.', `Now one change: ${L.opts[1].name}. Same ${E.LAB.rounds} rounds.`, 'good'); later(() => labString(1), FAST ? 300 : 2600); }
  else later(showLabResult, FAST ? 100 : 900);
}
function showLabResult() {
  const L = G.lab; if (!L) return;
  const side = (i) => ({ option: L.opts[i], shots: L.shots[i].map(({ x, y, hit, tape }) => ({ x, y, hit, tape })), group: E.labGroup(L.shots[i], L.distM) }), a = side(0), b = side(1);
  const r = E.compareLab({ kind: L.kind, a, b, distanceM: L.distM });
  const res = { type: 'lab', t: Date.now(), cfg: { kind: L.kind, a: L.ids[0], b: L.ids[1], dist: L.distM },
    kick: `Try-it lab · ${E.LAB.kinds[L.kind].name} · ${L.distM} m · ${r.label.toLowerCase()}`,
    head: r.winner === 'a' || r.winner === 'b' ? `Tighter with ${(r.winner === 'a' ? a : b).option.name}.` : r.winner === 'even' ? 'No real difference.' : 'Not enough rounds to call it.',
    sides: [a, b].map((s2, i) => ({ tag: i ? 'B' : 'A', name: s2.option.name, target: slimTarget(L.tgt), shots: s2.shots.map(({ x, y, hit }) => ({ x, y, hit })), group: slimGroup(s2.group) })), lines: r.lines, cav: r.caveat };
  corkAdd(res); endToResult(res);
}
const slimTarget = (t) => ({ type: t.type, halfWidthMoa: t.halfWidthMoa, halfHeightMoa: t.halfHeightMoa, distanceM: t.distanceM });
const slimGroup = (g) => ({ n: g.n, hits: g.hits, centerX: g.centerX, centerY: g.centerY, meanRadiusMoa: g.meanRadiusMoa, meanRadiusIn: g.meanRadiusIn, score: g.tape && g.tape.shots ? g.tape.total : null });
function endToResult(res) {
  field.complete(res.kick.split(' · ')[0], res.head, scene.theme.name);
  $('spotBar').hidden = true; whycam.hide(); G.mode = 'done'; banner(''); setPad('off'); $('hud').hidden = true; $('clockBar').hidden = true; $('quit').hidden = true; $('coach').hidden = true; $('coachTab').hidden = true; $('freeBar').hidden = true; $('radio').classList.remove('on'); app.classList.add('menuing'); $('menu').hidden = true; showResult(res); }
// One result card for the lab, free play and anything pinned to the corkboard.
let shownRes = null;
function showResult(res) {
  shownRes = res; $('lrKick').textContent = res.kick; $('lrHead').textContent = res.head;
  drawLabResult($('lrCv'), { E, sides: res.sides });
  $('lrStats').innerHTML = res.sides.map((s2) => `<div><b>${s2.tag} · ${s2.name}</b><span>${s2.group.n ? `${s2.group.hits} of ${s2.group.n} hit${s2.group.n === 1 ? "" : "s"}<br>${s2.group.n > 1 ? `Group ${s2.group.meanRadiusMoa.toFixed(1)} MOA (${s2.group.meanRadiusIn.toFixed(1)} in)<br>` : ""}Shot score ${s2.group.score ?? 'n/a'}` : 'No rounds landed'}</span></div>`).join('');
  $('lrLines').innerHTML = res.lines.map((t) => `<li>${t}</li>`).join(''); $('lrCav').textContent = res.cav; $('lrSwap').hidden = res.type !== 'lab'; $('lrShare').textContent = 'Share this card';
  $('labDone').hidden = false; $('labDone').scrollTop = 0;
}
function rerun(res) { if (!res) return; const c = res.cfg;
  if (res.type === 'lab') { labKind = c.kind; labPick[labKind] = { a: c.a, b: c.b }; labDist = c.dist; store.set('ht_lab_kind', labKind); store.set('ht_lab_pick', labPick); store.set('ht_lab_dist', labDist); syncLab(); startLab(); }
  else if (c.drill) startDrill(c.drill);
  else { freeOptic = c.optic; freeWind = !!c.wind; freeDist = c.dist; syncFree(); startFree(); } }
$('lrAgain').onclick = () => rerun(shownRes);
$('lrShare').onclick = async () => { const res = shownRes; if (!res) return;
  // The card as a picture: the groups, with the verdict written under them.
  const src = $('lrCv'), cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height + 150; const g = cv.getContext('2d');
  g.fillStyle = '#12140f'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(src, 0, 0);
  g.fillStyle = '#f2a93b'; g.font = '800 22px "Barlow Condensed", sans-serif'; g.textAlign = 'left'; g.fillText(res.kick.toUpperCase(), 20, src.height + 34, cv.width - 40);
  g.fillStyle = '#f1ebdb'; g.font = '800 38px "Barlow Condensed", sans-serif'; g.fillText(res.head, 20, src.height + 78, cv.width - 40);
  g.fillStyle = 'rgba(241,235,219,.7)'; g.font = '500 19px "Barlow", sans-serif'; g.fillText(res.cav, 20, src.height + 112, cv.width - 40); g.fillText('Holdtrace · modeled, not measured', 20, src.height + 138, cv.width - 40);
  const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png')); if (!blob) return; const fname = `holdtrace-${res.type}-${res.t}.png`, file = new File([blob], fname, { type: 'image/png' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Holdtrace', text: res.head }); $('lrShare').textContent = 'Shared'; return; } } catch (err) { if (err && err.name === 'AbortError') return; }
  try { const dl = await cap('downloads'); if (dl) { await dl.save({ filename: fname, data: blob }); $('lrShare').textContent = 'Saved'; return; } } catch (_) {}
  const a = document.createElement('a'), obj = URL.createObjectURL(blob); a.href = obj; a.download = fname; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(obj), 3000); $('lrShare').textContent = 'Saved';
};
// ---------------------------------------------------------------- the corkboard
// Every lab and free play result is pinned here with what you were running, on this phone.
const CORK_MAX = 12;
function corkAdd(res) { const list = store.get('ht_cork', []) || []; list.unshift(res); store.set('ht_cork', list.slice(0, CORK_MAX)); }
function renderCork() {
  const list = store.get('ht_cork', []) || [], el = $('corkList'); if (!list.length) $('corkCard').hidden = true; $('jCork').hidden = !list.length;
  { const cd = store.get('ht_cold', null), b = $('dCold'); let tag = b.querySelector('small.done'); if (cd && cd.key === E.dailyKey()) { if (!tag) { tag = document.createElement('small'); tag.className = 'done'; b.appendChild(tag); } tag.textContent = `Done today: ${cd.res.head.replace(/\.$/, '')}. Tap to see it.`; } else if (tag) tag.remove(); }
  if (!list.length) return;
  el.innerHTML = list.map((r, i) => `<button class="cork" data-i="${i}"><b>${r.head}</b><span>${new Date(r.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${r.kick.split(' · ').slice(0, 3).join(' · ')}</span></button>`).join('');
}
$('corkList').onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b) return; const r = (store.get('ht_cork', []) || [])[Number(b.dataset.i)]; if (r) { $('menu').hidden = true; showResult(r); } };
$('corkClear').onclick = () => { if ($('corkClear').dataset.armed !== '1') { $('corkClear').dataset.armed = '1'; $('corkClear').textContent = 'Tap again to clear'; setTimeout(() => { $('corkClear').dataset.armed = ''; $('corkClear').textContent = 'Clear the board'; }, 2500); return; } store.set('ht_cork', []); renderCork(); };

// ---------------------------------------------------------------- free play, out to 800 m
// One true-size target at any distance. The long-range trajectory model flies the round: drop, time
// of flight and wind in the day's air. Perfect zero, no stoppages, not scored.
let freeOptic = ['red_dot', 'chevron_bdc', 'irons'].includes(store.get('ht_free_optic', 'chevron_bdc')) ? store.get('ht_free_optic', 'chevron_bdc') : 'chevron_bdc', freeWind = !!store.get('ht_free_wind', false), freeDist = E.FREE.distances_m.includes(store.get('ht_free_dist', 300)) ? store.get('ht_free_dist', 300) : 300;
function syncFree() {
  [...$('fOptic').children].forEach((x) => x.setAttribute('aria-pressed', x.dataset.optic === freeOptic)); fDial?.set(freeOptic); $('fWind').setAttribute('aria-pressed', freeWind);
  if (!$('fDist').options.length) $('fDist').innerHTML = E.FREE.distances_m.map((d) => `<option value="${d}">${d} m</option>`).join(''); $('fDist').value = String(freeDist);
  store.set('ht_free_optic', freeOptic); store.set('ht_free_wind', freeWind); store.set('ht_free_dist', freeDist);
}
fDial = opticDial('fOptic', (o) => { freeOptic = o; syncFree(); }); fDial.set(freeOptic);
$('fOptic').onclick = (e) => { const x = e.target.closest('[data-optic]'); if (x) { if (x.dataset.optic !== freeOptic) clunk(); freeOptic = x.dataset.optic; syncFree(); } };
$('fWind').onclick = () => { freeWind = !freeWind; syncFree(); }; $('fDist').onchange = (e) => { freeDist = Number(e.target.value); syncFree(); };
$('goFree').onclick = () => startFree();
// Where a free play target stands in the picture: on the lane's own ground out to 300 m, then closing on the horizon the way distance does.
function freeTargetAt(d, given) {
  const tg = given || E.freeTarget(d), em = (m) => scene.emplacements.find((e) => e.distanceM === m && e.slot === 0), hz = scene.horizonMoa, g300 = em(300).groundYMoa;
  let ground; if (d <= 300) { const lo = Math.max(100, Math.floor(d / 50) * 50), hi = Math.min(300, lo + 50), u = hi === lo ? 0 : (d - lo) / (hi - lo); ground = em(lo).groundYMoa + (em(hi).groundYMoa - em(lo).groundYMoa) * u; } else ground = hz - (hz - g300) * 300 / d;
  return { ...tg, id: 'free' + d + (given ? 'L' + given.level : ''), emplacement: null, xMoa: 0, yMoa: Number((ground + tg.halfHeightMoa).toFixed(2)), groundYMoa: ground };
}
function startFree(opts = {}) {
  field.begin(); if (fpOn) fpv.load();
  const drill = opts.drill || null, cold = drill === 'cold' ? E.coldBore(E.dailyKey()) : null, D = drill ? E.DRILLS[drill] : null, les = E.LESSONS[drill] || null;
  audio.unlock(); G.lab = null; G.record = false; G.key = 'free-' + Math.random().toString(36).slice(2, 8); G.pulse = false; $('pulseBox').hidden = true; G.fam = false; G.drills = false; G.holdoff = false; G.spotter = false;
  G.diff = 'easy'; S.hr = E.dailyDifficulty(G.diff).heartRate; $('hrN').textContent = S.hr; S.cycleS = E.breathCycleSeconds(E.RANGE.breath_cycle_s, shooterNow(), breathRng);
  G.assist = { count: true, call: true }; G.sizeDiff = 'hard'; G.course = E.dailyCourse(G.key, 'hard'); scene.setDifficulty('hard'); const light = qp.get('light') || themeForKey(G.key); scene.setTheme(light); scene.setGround(qp.get('ground') || groundForKey(G.key)); setCond(pracCond);
  const air = E.airDensity({ tempF: E.TRAJ.temp_f[light] ?? 80, altitudeFt: E.TRAJ.site.altitude_ft }), dir = Math.random() < 0.5 ? -1 : 1;
  const optic = les ? les.optic : drill === 'ukd' || drill === 'spot' || drill === 'ladder' ? 'chevron_bdc' : freeOptic;
  G.free = { distM: freeDist, wind: freeWind, air, shots: [], brief: null, optic, windObj: { baseMph: dir * E.FREE.wind_mph, gustMph: 3, periodS: 11, phase: 1 }, drill };
  const F0 = G.free;
  if (drill === 'kyl') Object.assign(F0, { distM: D.distance_m, wind: false, level: 0 });
  if (drill === 'ukd') { Object.assign(F0, { wind: false, hide: true, zoomDist: D.max_m, course: E.ukdCourse(G.key), idx: 0, used: 0, done: [] }); F0.distM = F0.course[0]; }
  if (drill === 'ladder') { const lad = E.ladderStart(); Object.assign(F0, { wind: false, lad, distM: lad.distanceM }); }
  if (drill === 'cold') Object.assign(F0, { distM: cold.distanceM, wind: true, windObj: { baseMph: cold.windMph, gustMph: 0, periodS: 10, phase: 0 }, coldKey: cold.key });
  if (les) Object.assign(F0, { wind: false, les, ls: E.lessonStart(), keepDist: freeDist, distM: les.steps[0].distance_m });
  if (drill === 'spot') { const setup = E.spotterSetup(G.key); Object.assign(F0, { distM: setup.distanceM, wind: false, setup, corr: { x: 0, y: 0 }, step: 1, spotShots: [], rng: E.createSeededRng(E.hashString(G.key) || 7), busy: false }); }
  $('menu').hidden = true; $('done').hidden = true; $('labDone').hidden = true; $('brief').hidden = true;
  app.classList.remove('menuing'); $('hud').hidden = false; $('coach').hidden = false; $('clockBar').hidden = true; $('quit').hidden = false; $('tally').hidden = true; $('freeBar').hidden = false;
  session++; tilt = null; S.later = []; S.pending = null; S.fx = []; S.smoke = []; G.shots = 0; G.log = []; S.lane = 'run';
  S.body = E.createBody({ baseBpm: S.hr, position: 'prone_supported', kit: 'full_kit', seed: 13 }); scene.resetNeighbours(); G.nbT0 = S.t;
  S.optic = G.free.optic; S.trigger = 'trig_milspec'; S.position = 'prone_supported'; rebuild();
  S.zero = E.perfectZero(stats, S.optic === 'chevron_bdc' ? 'meter_100' : S.optic === 'irons' ? E.RETICLES.irons.zero_scheme : 'combat_50_200');
  G.mode = 'fam'; G.famNext = null; G.famDown = new Map(); G.famShots = 0;
  let w = E.createWeapon({ mags: drill === 'kyl' ? [30] : drill === 'ukd' ? [D.targets * D.rounds] : drill === 'cold' ? [1] : drill === 'ladder' ? [D.distances_m.length * D.rounds] : les ? [E.lessonRounds(les) + 1] : E.FREE.mags.slice() }); w = E.weaponAct(w, 'insert').w; S.weapon = E.weaponAct(w, 'release').w;
  $('fbLess').hidden = $('fbMore').hidden = !!drill; $('fbDist').hidden = drill === 'ukd'; $('spotBar').hidden = drill !== 'spot';
  setPad(drill === 'spot' ? 'off' : 'trigger'); newTrack(); setFreeDist(G.free.distM, true);
  if (drill === 'kyl') setCoach(`${D.name}: plate 1.`, `Every hit, the plate is ${Math.round((1 - D.shrink) * 100)} percent smaller. One miss and you are done.`, '');
  if (drill === 'ukd') setCoach('Nobody tells you the range.', 'A silhouette is 19 in wide. The bar in the reticle that matches its width is your range. Three rounds each.', '');
  if (drill === 'ladder') setCoach(`${D.name}: ${G.free.distM} m.`, 'Five rungs out to 500 m, two rounds each. Hold off the 4x marks. A first-round hit pays double.', '');
  if (drill === 'cold') setCoach(`Cold bore: ${G.free.distM} m, one round.`, G.free.brief ? G.free.brief.lines.slice(0, 2).join(' ') : '', '');
  if (les) lessonSetStep(0);
  if (drill === 'spot') { S.aim = { x: G.famT[0].xMoa, y: G.famT[0].yMoa }; spotSync(); setCoach('You are the spotter.', 'Send a round, read the splash, call the correction, send again.', ''); }
}
function setFreeDist(d, first) {
  const F = G.free; if (!F || G.mode !== 'fam') return; d = Math.max(E.FREE.distances_m[0], Math.min(E.FREE.distances_m.at(-1), d)); F.distM = d; freeDist = d; store.set('ht_free_dist', d);
  const tg = freeTargetAt(d, F.drill === 'kyl' ? E.kylTarget(F.level) : null); G.famT = [tg]; G.famT0 = S.t; G.holesOn = new Map(); lane = { id: 'run', distanceYd: tg.distanceYd, plateRadiusIn: 1 };
  if (first) S.aim = { x: 4, y: tg.yMoa - 3 }; resize();
  const b = E.longShotBallistics({ distanceYd: tg.distanceYd, muzzleVelFps: stats.muzzleVelFps, air: F.air, windMph: F.wind ? F.windObj.baseMph : 0 });
  F.brief = E.freeBrief({ ballistics: b, zeroShiftY: E.zeroShiftMoa(S.zero, stats).y, distanceM: d, windMph: F.wind ? F.windObj.baseMph : 0, air: F.air });
  $('fbDist').textContent = `${d} m`; if (!F.drill) setCoach(F.brief.lines[0], F.brief.lines.slice(1, 3).join(' '), ''); updateHud();
}
$('fbLess').onclick = () => setFreeDist(G.free.distM - 50); $('fbMore').onclick = () => setFreeDist(G.free.distM + 50);
$('fbDone').onclick = () => (G.free && G.free.drill ? drillFinish() : showFreeResult());
for (const id of ['fbLess', 'fbMore', 'fbDone']) $(id).addEventListener('pointerdown', (e) => e.stopPropagation());
// ---------------------------------------------------------------- drills on the long range
// ---------------------------------------------------------------- lessons
// First shots and the lesson ladder, learned by doing. The engine (LESSONS, lessonStep) holds the steps, the
// pass standards, the round budget and the words for a round that did not count; the page only lights the controls and shows the call.
function firstLocks(step) { const c = step ? step.controls : ['trigger', 'breath', 'aim']; return { aim: !c.includes('aim'), breath: !c.includes('breath') }; }
function firstPanels(lock, lit) {
  $('thumbPan').classList.toggle('locked', !!(lock && lock.aim)); bBtn.classList.toggle('locked', !!(lock && lock.breath));
  for (const el of [$('thumbPan'), bBtn, trig]) el.classList.remove('lit');
  const el = lit === 'aim' ? $('thumbPan') : lit === 'breath' ? bBtn : lit === 'trigger' ? trig : null; if (el) { void el.offsetWidth; el.classList.add('lit'); }
}
function lessonSetStep(i) {
  const F = G.free, les = F && F.les, step = les && les.steps[i], prev = les && les.steps[i - 1]; if (!step) return;
  F.lock = firstLocks(step); setFreeDist(step.distance_m); freeDist = F.keepDist; store.set('ht_free_dist', F.keepDist);
  const tg = G.famT[0], off = step.start_off_moa; S.aim = off ? { x: tg.xMoa + off.x, y: tg.yMoa + off.y } : { x: tg.xMoa, y: tg.yMoa };
  const added = step.controls.find((c) => !(prev ? prev.controls : []).includes(c)) || null;
  whycam.hide(); firstPanels(F.lock, step.light || added); banner(`${i + 1} of ${les.steps.length} · ${step.name.toUpperCase()}`, 1300);
  setCoach(step.say, step.sub, ''); $('fbDist').textContent = `${step.name} · ${step.distance_m} m`; updateHud();
}
function startDrill(id) {
  if (id === 'cold') { const done = store.get('ht_cold', null); if (done && done.key === E.dailyKey()) { $('menu').hidden = true; showResult(done.res); return; } }
  startFree({ drill: id });
}
for (const id of ['goFirst', 'dFirst']) $(id).onclick = () => startDrill('first');
$('dReset').onclick = () => startDrill('reset');
$('skipFirst').onclick = () => { store.set('ht_first', { skipped: true, t: Date.now() }); syncFirstCard(); };
// The Lessons card marks what you have passed, best run kept on this phone.
function syncLessons() {
  const best = store.get('ht_lessons', {}) || {}, first = store.get('ht_first', null); if (first && first.passed) best.first = Math.max(best.first || 0, first.passed);
  for (const [btn, id] of [['dFirst', 'first'], ['dReset', 'reset']]) { const n = best[id] || 0, of = E.LESSONS[id].steps.length, el = $(btn).querySelector('small'); el.hidden = !n; el.textContent = n >= of ? 'Passed' : `${n} of ${of} steps passed`; $(btn).classList.toggle('passed', n >= of); }
}
syncLessons();
// The first shots card sits on the Daily tab only, until it is done or skipped.
const news = createNews({ $, store });
function syncFirstCard() { const f = store.get('ht_first', null); $('firstCard').hidden = !!f || $('mToday').hidden; news.sync(); }
for (const b of document.querySelectorAll('#menu .jump button')) b.addEventListener('click', () => setTimeout(syncFirstCard, 0));
for (const [btn, id] of [['dKyl', 'kyl'], ['dUkd', 'ukd'], ['dCold', 'cold'], ['dLad', 'ladder'], ['dSpot', 'spot']]) $(btn).onclick = () => startDrill(id);
const OPT_NAME = { red_dot: 'red dot', chevron_bdc: '4x chevron', irons: 'irons' };
// facts belong to the round that landed: a fast second shot must not be read in place of the first.
function drillAfterShot(hit, shot, facts) {
  const F = G.free; if (!F || !F.drill || G.mode !== 'fam') return; const D = E.DRILLS[F.drill];
  if (F.drill === 'kyl') {
    if (hit) { F.level++; const t = E.kylTarget(F.level); setFreeDist(F.distM); setCoach(`Plate ${F.level + 1}: ${t.widthIn} in wide.`, `${(t.halfWidthMoa * 2).toFixed(1)} MOA across at ${F.distM} m.`, 'good'); }
    else drillFinish();
  } else if (F.drill === 'ukd') {
    F.used++; if (hit || F.used >= D.rounds) { const d = F.course[F.idx]; F.done.push({ d, hit, rounds: F.used }); F.idx++; F.used = 0;
      if (F.idx >= D.targets) { setCoach(`That was ${d} m.`, hit ? 'Hit.' : 'No hit.', hit ? 'good' : 'bad'); later(drillFinish, FAST ? 100 : 1500); }
      else { G.mode = 'transition'; setPad('off'); setCoach(`That was ${d} m.`, `${hit ? 'Hit.' : 'No hit.'} Next target. Range it.`, hit ? 'good' : 'bad'); later(() => { G.mode = 'fam'; setPad('trigger'); F.distM = F.course[F.idx]; setFreeDist(F.distM); }, FAST ? 150 : 1700); } }
    updateHud();
  } else if (F.drill === 'ladder') {
    const prev = F.lad.distanceM; F.lad = E.ladderStep(F.lad, hit);
    if (F.lad.done) { const r = F.lad.rungs.at(-1); setCoach(`${prev} m: ${r.hit ? `hit, ${r.points} point${r.points === 1 ? '' : 's'}` : 'no hit'}.`, 'Top of the ladder.', r.hit ? 'good' : 'bad'); later(drillFinish, FAST ? 100 : 1500); }
    else if (F.lad.rungDone) { const r = F.lad.rungs.at(-1); G.mode = 'transition'; setPad('off'); setCoach(`${prev} m: ${r.hit ? `hit, ${r.points} point${r.points === 1 ? '' : 's'}` : 'no hit'}.`, `Up to ${F.lad.distanceM} m.`, r.hit ? 'good' : 'bad');
      later(() => { G.mode = 'fam'; setPad('trigger'); F.distM = F.lad.distanceM; setFreeDist(F.distM); }, FAST ? 150 : 1700); }
    else setCoach(`${prev} m: miss.`, 'One more round on this rung, for 1 point.', 'bad');
    updateHud();
  } else if (F.drill === 'cold') drillFinish();
  else if (F.les) {
    const step = F.les.steps[F.ls.idx], wasFirstHit = F.drill === 'first' && hit && !G.anyHit; if (hit) G.anyHit = true;
    const ls = F.ls = E.lessonStep(F.les, F.ls, { ...(facts || {}), hit }), r = ls.stepDone ? ls.steps.at(-1) : null;
    if (wasFirstHit) { banner('FIRST HIT', 1100); buzz(30); }
    if (ls.done) { setPad('off'); setCoach(r.passed ? `${r.name}: passed.` : `${r.name}: not yet.`, 'That is the lesson.', r.passed ? 'good' : 'mid'); later(drillFinish, FAST ? 100 : 1500); }
    else if (r) { G.mode = 'transition'; setPad('off'); if (r.passed) { buzz(20); if (!F.les.live) banner('NICE', 800); }
      setCoach(r.passed ? `${r.name}: passed.` : `${r.name}: we will come back to it.`, `Next: ${F.les.steps[ls.idx].name.toLowerCase()}.`, r.passed ? 'good' : 'mid');
      later(() => { G.mode = 'fam'; setPad('trigger'); newTrack(); lessonSetStep(ls.idx); }, FAST ? 150 : 1700); }
    else if (ls.note) setCoach(ls.note.head, ls.note.sub, ls.note.reason === 'opener' ? '' : 'mid');
    else if (ls.counted) setCoach(`${ls.good} of ${step.need}.`, step.need - ls.good === 1 ? 'One more like that.' : '', 'good');
    updateHud();
  }
}
function drillFinish() {
  const F = G.free; if (!F || !F.drill || G.mode === 'done') return; const D = E.DRILLS[F.drill], optName = OPT_NAME[F.optic];
  if (F.drill === 'kyl') { const last = E.kylTarget(Math.max(0, F.level - 1)), now = E.kylTarget(F.level), hits = F.shots.filter((q) => q.hit);
    showFreeResult({ kick: `${D.name} · ${F.distM} m · ${optName} · modeled`, head: F.level ? `Cleared ${F.level} plate${F.level === 1 ? '' : 's'}.` : 'Missed the first plate.',
      sides: [{ tag: `${F.distM} m`, name: `plate ${F.level + 1}`, target: slimTarget({ ...now, distanceM: F.distM }), shots: F.shots.slice(-3).map(({ x, y, hit: h }) => ({ x, y, hit: h })), group: slimGroup(E.labGroup(F.shots, F.distM)) }],
      lines: [F.level ? `Smallest plate you hit: ${last.widthIn} in wide, ${(last.halfWidthMoa * 2).toFixed(1)} MOA across.` : 'A full silhouette at 200 m is about 8 MOA across.', `The one that stopped you: ${now.widthIn} in wide, ${(now.halfWidthMoa * 2).toFixed(1)} MOA.`, `${hits.length} hits from ${F.shots.length} rounds.`],
      cav: 'Your limit today is the last plate you hit, not the one you missed.' }); }
  else if (F.drill === 'ukd') { const n = F.done.filter((q) => q.hit).length, first = F.done.filter((q) => q.hit && q.rounds === 1).length;
    if (!F.done.length) { showMenu(); return; }
    showFreeResult({ kick: `${D.name} · ${optName} · modeled`, head: `${n} of ${F.done.length} targets hit.`,
      lines: [...F.done.map((q) => `${q.d} m: ${q.hit ? `hit on round ${q.rounds}` : 'no hit'}.`), `${first} first-round hit${first === 1 ? '' : 's'}. A first-round hit means you read the range right.`],
      cav: 'The reticle bars are each the width of a silhouette at their range.' }); }
  else if (F.drill === 'ladder') { const rg = F.lad.rungs; if (!rg.length) { showMenu(); return; } const sc = E.scoreLadder(rg);
    showFreeResult({ kick: `${D.name} · ${optName} · modeled`, head: `${sc.points} of ${sc.max} points. ${sc.grade}.`,
      lines: [...rg.map((r) => `${r.distanceM} m: ${r.hit ? `hit on round ${r.rounds}, ${r.points} point${r.points === 1 ? '' : 's'}` : 'no hit'}.`), `${sc.first} first-round hit${sc.first === 1 ? '' : 's'}.`, sc.tip],
      cav: 'No wind, perfect zero, true-size silhouettes. The holds are on the 4x reticle.' }); }
  else if (F.drill === 'cold') { const q = F.shots[F.shots.length - 1], inPerMoa = 1.047 * (F.distM * 1.0936) / 100, wm = Math.abs(F.windObj.baseMph);
    if (!q) { showMenu(); return; } const miss = Math.hypot(q.x, q.y) * inPerMoa;
    showFreeResult({ kick: `${D.name} · ${new Date(F.coldKey + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${F.distM} m · modeled`, head: q.hit ? 'Cold bore hit.' : `Missed by ${miss.toFixed(0)} in.`,
      lines: [`${F.distM} m, ${wm} mph from the ${F.windObj.baseMph > 0 ? 'right' : 'left'}, ${optName}.`, ...(F.brief ? F.brief.lines.slice(0, 2) : []), q.hit ? `${miss.toFixed(0)} in from center.` : `The round landed ${Math.abs(q.y * inPerMoa).toFixed(0)} in ${q.y > 0 ? 'high' : 'low'} and ${Math.abs(q.x * inPerMoa).toFixed(0)} in ${q.x > 0 ? 'left' : 'right'}.`],
      cav: 'One round a day, the same shot for everyone. Come back tomorrow.' }); }
  else if (F.les) { const st = F.ls.steps; firstPanels(null, null); if (!st.length) { showMenu(); return; } const sm = E.lessonSummary(F.les, st);
    if (F.drill === 'first') store.set('ht_first', { done: true, passed: sm.passed, t: Date.now() });
    const best = store.get('ht_lessons', {}) || {}; best[F.drill] = Math.max(best[F.drill] || 0, sm.passed); store.set('ht_lessons', best); syncLessons();
    showFreeResult({ kick: `${F.les.name} · ${sm.passed} of ${sm.of} · modeled`, head: sm.head, lines: [...sm.lines, sm.next],
      cav: 'Practice only. Run it again any time from Drills.' }); }
  else if (F.drill === 'spot') { const n = F.spotShots.length, hitAt = F.spotShots.findIndex((q) => q.hit), first = F.spotShots[0], perfect = first ? E.spotterCall(first) : null;
    if (!n) { showMenu(); return; }
    showFreeResult({ kick: `${D.name} · ${F.distM} m · modeled`, head: hitAt >= 0 ? `On target in ${hitAt + 1} round${hitAt ? 's' : ''}.` : `No hit in ${n} rounds.`,
      sides: [{ tag: `${F.distM} m`, name: `${n} rounds`, target: slimTarget(F.setup.target), shots: F.spotShots.map(({ x, y, hit: h }) => ({ x, y, hit: h })), group: slimGroup(E.labGroup(F.spotShots.map((q) => ({ ...q, tape: null })), F.distM)) }],
      lines: [perfect ? `After the first splash the full correction was ${callWords(perfect)}.` : '', `Your last call: ${callWords(F.corr)}.`, 'Two rounds is the standard to beat: one to see it, one to hit.'].filter(Boolean),
      cav: 'The shooter holds about 0.8 MOA. The rest is your call.' }); }
}
// ---------------------------------------------------------------- spotter
const callWords = (c) => { const a = []; if (Math.abs(c.y) >= 0.25) a.push(`${Math.abs(c.y).toFixed(1)} MOA ${c.y > 0 ? 'up' : 'down'}`); if (Math.abs(c.x) >= 0.25) a.push(`${Math.abs(c.x).toFixed(1)} MOA ${c.x > 0 ? 'left' : 'right'}`); return a.length ? a.join(', ') : 'no change'; };
function spotCallText(short) { const F = G.free; if (!F || !F.corr) return ''; const t = callWords(F.corr); return short ? t.replace(/ MOA/g, '') : t; }
function spotSync() { const F = G.free; if (!F || F.drill !== 'spot') return; $('spCall').textContent = spotCallText(); [...$('spStep').children].forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.step) === F.step)); $('spSend').disabled = F.busy; updateHud(); }
$('spStep').innerHTML = E.DRILLS.spot.steps_moa.map((v) => `<button data-step="${v}">${v}</button>`).join('');
$('spStep').onclick = (e) => { const b = e.target.closest('[data-step]'); if (b && G.free) { G.free.step = Number(b.dataset.step); spotSync(); } };
for (const [id, dx, dy] of [['spUp', 0, 1], ['spDown', 0, -1], ['spLeft', 1, 0], ['spRight', -1, 0]]) $(id).onclick = () => { const F = G.free; if (!F || !F.corr) return; F.corr.x = Math.round((F.corr.x + dx * F.step) * 2) / 2; F.corr.y = Math.round((F.corr.y + dy * F.step) * 2) / 2; audio.tick(700, 0.03, 0.05); spotSync(); };
$('spBar0').addEventListener('pointerdown', (e) => e.stopPropagation());
$('spSend').onclick = () => {
  const F = G.free; if (!F || F.drill !== 'spot' || F.busy || G.mode !== 'fam') return; F.busy = true; const tg = G.famT[0], D = E.DRILLS.spot;
  const sh = E.spotterShot(F.setup, F.corr, F.rng), b = E.longShotBallistics({ distanceYd: tg.distanceYd, muzzleVelFps: stats.muzzleVelFps, air: F.air }); F.spotShots.push(sh);
  const ix = tg.xMoa + sh.x, iy = tg.yMoa + sh.y; audio.shot({ hit: sh.hit, delay: b.tofSec + tg.distanceYd * 3 / 1125, distM: tg.distanceM }); S.flash = 0.35;
  S.fx.push({ kind: 'trace', layer: 'front', long: true, mv: stats.muzzleVelFps, air: F.air, t0: S.t, dur: b.tofSec + 0.12, tof: b.tofSec, distM: tg.distanceM, ax: ix, ay: iy, ix, iy, alpha: 0.95 });
  const sess = session; spotSync();
  later(() => { if (sess !== session || !G.free) return;
    if (sh.hit) { const hl = G.holesOn.get(tg.id) || []; hl.push({ x: sh.x, y: sh.y }); G.holesOn.set(tg.id, hl); G.famDown.set(tg.id, S.t); S.fx.push({ kind: 'hitpuff', x: ix, y: iy, distM: tg.distanceM, t0: S.t, dur: 0.6 }); showCall('hit', 'HIT', `round ${F.spotShots.length}`); }
    else { S.fx.push(spawnDirt(ix, iy, tg.distanceM, 'back')); showCall('miss', 'SPLASH', missDir({ impactXMoa: sh.x, impactYMoa: sh.y }, tg)); setCoach('Read the splash.', 'Call the correction from where it landed to the middle of the target, then send it.', ''); }
    F.busy = false; spotSync(); if (sh.hit || F.spotShots.length >= D.rounds) later(drillFinish, FAST ? 100 : 1500); }, b.tofSec * 1000 + 60);
};
function showFreeResult(over) {
  const F = G.free; if (!F || G.mode === 'done') return; over = over && over.head ? over : null; if (F.drill && !over) { showMenu(); return; }
  const by = new Map(); for (const q of F.shots) { if (!by.has(q.distM)) by.set(q.distM, []); by.get(q.distM).push(q); }
  const top = [...by.entries()].sort((p, q) => q[1].length - p[1].length || q[0] - p[0]).slice(0, 2).sort((p, q) => p[0] - q[0]);
  if (!top.length && !over) { showMenu(); return; }
  const sides = top.map(([d, shots], i) => ({ tag: `${d} m`, name: `${shots.length} round${shots.length === 1 ? "" : "s"}`, target: slimTarget(E.freeTarget(d)), shots: shots.map(({ x, y, hit }) => ({ x, y, hit })), group: slimGroup(E.labGroup(shots, d)) }));
  const far = [...by.entries()].filter(([, v]) => v.some((q) => q.hit)).map(([d]) => d).sort((p, q) => q - p)[0], optName = { red_dot: 'red dot', chevron_bdc: '4x chevron', irons: 'irons' }[F.optic];
  const lines = [...by.entries()].sort((p, q) => p[0] - q[0]).map(([d, v]) => `${d} m: ${v.filter((q) => q.hit).length} of ${v.length} hits.`); lines.push(...(F.brief ? F.brief.lines.slice(2) : []));
  if (over) { const res = { type: 'free', t: Date.now(), cfg: { drill: F.drill }, kick: over.kick, head: over.head, sides: over.sides || sides, lines: over.lines, cav: over.cav || 'Modeled, not measured.' }; if (F.drill === 'cold') store.set('ht_cold', { key: F.coldKey, res }); corkAdd(res); endToResult(res); return; }
  const res = { type: 'free', t: Date.now(), cfg: { optic: F.optic, wind: F.wind, dist: F.distM }, kick: `Free play · ${optName} · ${F.wind ? `wind ${E.FREE.wind_mph} mph` : 'no wind'} · modeled`,
    head: far ? `Hits out to ${far} m.` : 'No hits yet. Check your hold.', sides, lines, cav: `Flown by the long-range model: ${E.TRAJ.bullet}, drop, time of flight and wind. No spin drift.` };
  corkAdd(res); endToResult(res);
}

// Familiarization: every emplacement comes up at once so you learn where your targets live, 50 to
// 300 m. Five rounds, nothing scored. Hit targets drop and come back up.
const FAM = { rounds: 5, seconds: 30 };
function startFam(next) {
  G.mode = 'fam'; tilt = null; S.lane = 'run'; S.position = 'prone_supported'; S.aim = { x: 0, y: 0 }; G.famNext = next; G.famT0 = S.t; G.famDown = new Map(); G.famShots = 0;
  G.famT = scene.emplacements.map((e) => ({ ...e, id: 'f' + e.id, emplacement: e.id, distanceYd: e.distanceM * 1.0936 }));
  let w = E.createWeapon({ mags: [FAM.rounds] }); w = E.weaponAct(w, 'insert').w; S.weapon = E.weaponAct(w, 'release').w;
  lane = { id: 'run', distanceYd: 164, plateRadiusIn: 1 }; resize(); setPad('trigger'); newTrack();
  $('famSkip').hidden = false;
  setCoach('Familiarization. Not scored.', `All your target positions are up, 50 to 300 m. ${FAM.rounds} rounds: try the far ones.`, '');
  later(endFam, (FAST ? 3 : FAM.seconds) * 1000);
}
function endFam() {
  if (G.mode !== 'fam') return;
  $('famSkip').hidden = true; G.mode = 'transition'; setPad('off'); say('Cease fire. Familiarization complete.', '', () => G.famNext && G.famNext());
}
$('famSkip').onclick = endFam;
function cease() {
  if (G.mode !== 'run') return;
  G.mode = 'cease'; G.ceaseAt = S.t; tower.clear(); say('Cease fire. Cease fire.', 'Stop. Any round now costs you.');
  later(() => { say('Unload and show clear.', 'Mag out, bolt back, show the chamber.'); startUnload(); }, FAST ? 10 : 900);
}
// Unload and show clear: magazine out, lock the bolt back, show the empty chamber. Skip it or run
// out the clock and it costs points.
function startUnload() {
  G.unloadT0 = S.t; G.notCleared = false;
  const list = E.WEAPON.unload_show_clear.filter((s) => !(s === 'drop' && S.weapon && S.weapon.magIn == null));
  setPad('unload', list); setCoach('Unload and show clear.', `Mag out, lock the bolt back, show it clear. ${E.DAILY.clear_s} seconds.`, 'mid');
  later(() => { if (G.mode === 'cease' && padMode === 'unload') { G.notCleared = true; clearCard(null, 'bad'); showCall('pen', 'NOT CLEARED', `minus ${E.DAILY.penalties.not_cleared}`); setCoach('Not cleared.', `Minus ${E.DAILY.penalties.not_cleared}. Always unload and show clear.`, 'bad'); setPad('off'); later(finish, 900); } }, E.DAILY.clear_s * 1000);
}
// The pile on the results. The marks are the engine's: one case for every target it scored.
const brassArt = loadBrass('./studio/'), brassPile = mountBrass({ box: $('dBrass'), art: loadBrass('./studio/'), audio, buzz });
function finish() {
  setTimeout(() => { $('clear').hidden = true; }, FAST ? 0 : 1200); whycam.hide();
  if (G.mode === 'done') return; G.mode = 'done'; banner(''); setPad('off'); setTimeout(() => { $('hud').hidden = true; $('tally').hidden = true; $('clockBar').hidden = true; $('radio').classList.remove('on'); $('quit').hidden = true; }, FAST ? 0 : 400);
  const r = E.scoreDailyRun(G.course, G.hits, G.shots, { crossLane: G.crossLane, afterCeaseFire: G.afterCease, notCleared: G.notCleared }), code = E.runCode(G.key, G.name, r.score, r.hits);
  const marks = G.course.events.flatMap((e) => e.targets.map((t) => (G.scored.has(t.id) ? (G.zoneOf.get(t.id) === 'edge' ? 2 : 1) : 0)));
  const reloadAvg = G.reloads.length ? G.reloads.reduce((a, b) => a + b, 0) / G.reloads.length : null, iaAvg = G.ia.length ? G.ia.reduce((a, b) => a + b, 0) / G.ia.length : null;
  const band = E.rateQual(r.hits);
  const pbKey = G.record ? 'ht_pb_record' : `ht_pb_${G.diff}_${S.optic}`, pb = store.get(pbKey, 0), newPb = r.score > pb; if (newPb) store.set(pbKey, r.score);
  G.result = { ...r, code, marks, reloadAvg, iaAvg, band, newPb, pb };
  field.complete(G.record ? 'Record run' : 'Practice', 'Score ' + r.score + ' · ' + r.hits + '/' + r.of + ' hits', scene.theme.name);
  if (G.record) { const s = recordDays(); s.add(G.key); store.set('ht_streak_days_v1', [...s].sort().slice(-400));
    const b = store.get('ht_board_v1', []); b.push({ key: G.key, name: G.name, score: r.score, hits: r.hits, code }); store.set('ht_board_v1', b.slice(-80)); }
  $('dKind').textContent = G.record ? `Record run ${G.key} ${G.name}` : `Practice run ${G.name}`; $('dScore').textContent = r.score; $('dCode').textContent = code;
  $('dLine').textContent = `${r.hits}/${r.of} hits, ${r.centerHits} center, ${r.edgeHits} edge`;
  // Hits by distance, one column per range, in the same colors as the plot below. Counts come from the engine's score.
  { const col = { 50: '#9fd8ff', 100: '#8fd694', 150: '#e8e07a', 200: '#f2a93b', 250: '#f07b4f', 300: '#e2553f' };
    $('dStats').innerHTML = '<div class="lab" style="margin:0 0 8px">Hits by distance</div><div class="dist">' + r.byDistance.map((d) => {
      const f = d.targets ? d.hits / d.targets : 0;
      return `<div><span class="bar"><span style="height:${Math.round(f * 100)}%;background:${col[d.distanceM] || '#ddd'}"></span></span><b>${d.hits}<small>/${d.targets}</small></b><i>${d.distanceM} m</i></div>`; }).join('') + '</div>'
      + `<div class="dmini"><span>Groups <b>${r.pairsCleared + r.triplesCleared}</b></span><span>Reload <b>${reloadAvg != null ? reloadAvg.toFixed(1) + ' s' : '-'}</b></span><span>Malfunction <b>${iaAvg != null ? iaAvg.toFixed(1) + ' s' : '-'}</b></span><span>Safety <b class="${r.penalty ? 'bad' : 'ok'}">${r.penalty ? 'minus ' + r.penalty : 'clean'}</b></span></div>`; }
  $('dDebrief').innerHTML = debrief(r, reloadAvg, iaAvg).map((t, i, a) => {
    const nco = i === a.length - 1 && /^Range NCO:/.test(t);
    return nco ? `<p class="nco"><span>Range NCO</span>${t.replace(/^Range NCO:\s*(.)/, (m, c) => c.toUpperCase())}</p>` : `<p class="${i === 0 ? 'head' : ''}">${t}</p>`; }).join('');
  drawResultCard($('dCard'), { E, G, S, r, code, marks, streak: streak(E.dailyKey()), challenge: CHALLENGE, reloadAvg, iaAvg, scene, band, newPb });
  drawPlot($('dPlot'), G.plot); brassPile.show(marks);
  { const ex = S.zero ? S.zero.errorXMoa + S.zero.clicksX * S.zero.clickMoa : 0, ey = S.zero ? S.zero.errorYMoa + S.zero.clicksY * S.zero.clickMoa : 0;
    G.coach = renderCoach($('dCoach'), { E, log: G.log || [], ctx: { baseBpm: G.realBpm || S.hr, zeroErrXMoa: G.holdoff ? 0 : ex, zeroErrYMoa: G.holdoff ? 0 : ey, hand: lefty ? 'left' : 'right', optic: S.optic, difficulty: G.diff }, result: r, cap, name: G.name }); }
  boardHtml($('dBoard'), E.dailyKey(), G.record ? code : null);
  $('dShare').textContent = 'Share result'; $('dChallengeBtn').textContent = r.score > 0 ? `Send your grid and a "beat ${r.score}" link` : ''; $('dChallengeBtn').hidden = !(r.score > 0);
  if (G.walkedIn && !G.record) { G.walkedIn = false; const s = session; setTimeout(async () => { if (s !== session) return; await rideout.play({ rounds: G.shots, beats: dayBeats(), light: zTheme(), rain: G.cond === 'rain' }); if (s === session) $('done').hidden = false; }, FAST ? 0 : 900); return; }
  setTimeout(() => { $('done').hidden = false; }, FAST ? 0 : 400);
}
// Where your rounds went: every round at a target, laid on one silhouette, the mean point of impact marked.
function drawPlot(cv, shots) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
  const tw = W * 0.34, th = H * 0.78, x0 = W / 2, y0 = H * 0.1, P = (fx, fy) => [x0 - fx * tw, y0 + fy * th];
  g.fillStyle = '#2f3a24'; g.beginPath(); E.SILHOUETTES.full.forEach(([fx, fy], i) => { const [a, b] = P(fx, fy); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(220,226,190,0.25)'; g.lineWidth = 2; g.stroke();
  const [cx0, cy0] = P(0, 0.5); g.strokeStyle = 'rgba(220,226,190,0.2)'; g.beginPath(); g.moveTo(cx0 - 14, cy0); g.lineTo(cx0 + 14, cy0); g.moveTo(cx0, cy0 - 14); g.lineTo(cx0, cy0 + 14); g.stroke();
  const col = { 50: '#9fd8ff', 100: '#8fd694', 150: '#e8e07a', 200: '#f2a93b', 250: '#f07b4f', 300: '#e2553f' };
  let mx = 0, my = 0, n = 0;
  for (const s of shots) { const fx = Math.max(-1.6, Math.min(1.6, s.fx)), fy = Math.max(-0.3, Math.min(1.3, s.fy)), [a, b] = P(fx, fy);
    g.fillStyle = col[s.m] || '#fff'; g.globalAlpha = s.hit ? 0.95 : 0.55; g.beginPath(); g.arc(a, b, s.hit ? 6 : 5, 0, 6.283); g.fill(); if (!s.hit) { g.strokeStyle = col[s.m]; g.lineWidth = 2; g.stroke(); }
    mx += s.fx; my += s.fy; n++; }
  g.globalAlpha = 1;
  if (n) { const [a, b] = P(mx / n, my / n); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(a - 10, b - 10); g.lineTo(a + 10, b + 10); g.moveTo(a + 10, b - 10); g.lineTo(a - 10, b + 10); g.stroke(); }
  g.font = '700 22px "Barlow Condensed", sans-serif'; g.textAlign = 'left'; let lx = 20;
  for (const m of [50, 100, 150, 200, 250, 300]) { g.fillStyle = col[m]; g.beginPath(); g.arc(lx + 6, H - 18, 6, 0, 6.283); g.fill(); g.fillStyle = '#a9a690'; g.fillText(String(m), lx + 16, H - 10); lx += 76; }
  if (n) { const dx = mx / n, dy = 0.5 - my / n; $('dPlotNote').textContent = Math.abs(dx) < 0.12 && Math.abs(dy) < 0.08 ? 'Your rounds centered well. White X is your average.' : `Your average landed ${Math.abs(dy) >= 0.08 ? (dy < 0 ? 'low' : 'high') : ''}${Math.abs(dy) >= 0.08 && Math.abs(dx) >= 0.12 ? ' and ' : ''}${Math.abs(dx) >= 0.12 ? (dx > 0 ? 'left' : 'right') : ''} of center (white X). ${dy < -0.08 ? 'Most shooters drift low out far: hold higher at 250 and 300.' : ''}`; }
}
function debrief(r, rl, ia) {
  const far = r.byDistance.filter((d) => d.distanceM >= 250), farHit = far.reduce((a, d) => a + d.hits, 0), farN = far.reduce((a, d) => a + d.targets, 0);
  const parts = [];
  if (G.result && G.result.newPb && G.result.pb) parts.push(`<b>New personal best</b>, up from ${G.result.pb}.`);
  if (r.hits >= 36) parts.push('<b>Clean line.</b> You hit almost everything they put up.'); else if (r.hits >= 30) parts.push('<b>Solid.</b> A few got away.'); else if (r.hits >= 23) parts.push('<b>You got through it.</b> The misses cost more than the edges.'); else parts.push('<b>Rough day on the line.</b> Slow down and press in the pause.');
  if (farN && farHit < farN * 0.7) parts.push(`Out at 250 and 300 m you hit ${farHit} of ${farN}. The round drops there: hold a little high.`);
  if (r.edgeHits > r.centerHits) parts.push('More edge than center: settle the dot before you press.');
  if (rl != null) parts.push(rl < 3 ? `Reloads averaged ${rl.toFixed(1)} s. Fast.` : `Reloads averaged ${rl.toFixed(1)} s. Drop, insert, release: one motion each.`);
  if (ia != null) parts.push(ia < 2.5 ? `You cleared the malfunction in ${ia.toFixed(1)} s.` : `The malfunction took ${ia.toFixed(1)} s. Tap, rack, back on target.`);
  if (G.windCost) parts.push(`The wind cost you ${G.windCost} target${G.windCost > 1 ? 's' : ''}: without it, ${G.windCost > 1 ? 'they' : 'it'} would have hit. Watch the flags and hold into it.`);
  { const rows = Object.entries(G.byPos || {}).filter(([, b]) => b.shots >= 3).map(([p, b]) => ({ p, rate: b.hits / b.shots, b })).sort((a, b) => b.rate - a.rate);
    if (rows.length >= 2 && rows[0].rate - rows[rows.length - 1].rate >= 0.15) parts.push(`Best position: ${POS_NAME[rows[0].p]} (${rows[0].b.hits}/${rows[0].b.shots}). Toughest: ${POS_NAME[rows[rows.length - 1].p]} (${rows[rows.length - 1].b.hits}/${rows[rows.length - 1].b.shots}).`); }
  // The truth about the zero: where it actually left the rounds, in inches at 300 m.
  if (S.zero && !G.holdoff) { const ex = S.zero.errorXMoa + S.zero.clicksX * S.zero.clickMoa, ey = S.zero.errorYMoa + S.zero.clicksY * S.zero.clickMoa, e = Math.hypot(ex, ey);
    if (e >= 1.5) parts.push(`<b>Your zero was off ${e.toFixed(1)} MOA</b>, ${Math.abs(ey) >= 0.75 ? (ey > 0 ? 'high' : 'low') : ''}${Math.abs(ey) >= 0.75 && Math.abs(ex) >= 0.75 ? ' and ' : ''}${Math.abs(ex) >= 0.75 ? (ex > 0 ? 'left' : 'right') : ''}: about ${Math.round(e * 3.44)} in at 300 m. Every round carried that. Next time walk the group onto the mark before you trust it.`);
    else parts.push(`Your zero held: within ${e.toFixed(1)} MOA.`); }
  if (r.penalty) parts.push(`<b>Safety: minus ${r.penalty}.</b> ${r.notCleared ? 'You did not unload and show clear. ' : ''}Stay between your stakes, stop on cease fire, and clear your weapon.`);
  parts.push(E.debriefCloser(r.hits, G.key));
  return parts;
}

// ---------------------------------------------------------------- HUD
// Reuse text nodes. Most of these values stay fixed for hundreds of animation frames.
function setHudText(id, value) {
  const element = $(id);
  const text = String(value);
  if (element.textContent !== text) element.textContent = text;
}
function updateTally() {
  const el = $('tally'), c = G.course; if (!c || (G.mode !== 'run' && G.mode !== 'cease')) { if (!el.hidden) el.hidden = true; return; } if (el.hidden) el.hidden = false;
  if (el.childElementCount !== 40) el.innerHTML = '<i></i>'.repeat(40);
  const rt = S.t - G.t0; let k = 0;
  for (const e of c.events) for (const t of e.targets) { const i = el.children[k++]; if (!i) continue; const z = G.zoneOf.get(t.id);
    const cls = z ? (z === 'edge' ? 'e' : 'c') : rt > e.downS ? 'm' : rt >= e.upS ? 'now' : ''; if (i.className !== cls) i.className = cls; }
}
function updateHud() {
  updateTally();
  if (G.free && G.free.drill && (G.mode === 'fam' || G.mode === 'transition')) { const F = G.free, D = E.DRILLS[F.drill]; setHudText('hWind', F.wind ? `WIND ${windNow() > 0 ? '←' : '→'} ${Math.abs(windNow()).toFixed(0)} MPH` : '');
    if (F.les) { const ls = F.ls, of = F.les.steps.length, st = F.les.steps[Math.min(ls.idx, of - 1)]; setHudText('hPhase', `${F.les.name} · ${Math.min(ls.idx + 1, of)} of ${of} · ${st.name}`);
      setHudText('hScore', ls.done ? ls.steps.at(-1).good : ls.good); setHudText('hSub', `of ${st.need} to pass`); setHudText('hClockLab', 'Rounds'); setHudText('hClock', ls.done ? 0 : st.rounds - ls.used); }
    else if (F.drill === 'kyl') { setHudText('hPhase', `${D.name} · ${F.distM} m`); setHudText('hScore', F.level); setHudText('hSub', 'plates cleared'); setHudText('hClockLab', 'Plate'); setHudText('hClock', `${G.famT[0].widthIn} in`); }
    else if (F.drill === 'ukd') { setHudText('hPhase', `${D.name} · target ${Math.min(F.idx + 1, D.targets)} of ${D.targets}`); setHudText('hScore', F.done.filter((q) => q.hit).length); setHudText('hSub', 'hits'); setHudText('hClockLab', 'Rounds'); setHudText('hClock', D.rounds - F.used); }
    else if (F.drill === 'ladder') { const L = F.lad; setHudText('hPhase', `${D.name} · ${F.distM} m`); setHudText('hScore', E.scoreLadder(L.rungs).points); setHudText('hSub', `of ${D.distances_m.length * D.points[0]} points`); setHudText('hClockLab', 'Rounds'); setHudText('hClock', L.done ? 0 : D.rounds - L.used); }
    else if (F.drill === 'cold') { setHudText('hPhase', `${D.name} · ${F.distM} m`); setHudText('hScore', '1'); setHudText('hSub', 'round. no sighters'); setHudText('hClockLab', 'Hold'); setHudText('hClock', F.brief ? (F.brief.holdMoa > 0 ? '+' : '') + F.brief.holdMoa.toFixed(1) : '0'); }
    else { setHudText('hPhase', `${D.name} · ${F.distM} m`); setHudText('hScore', F.spotShots.length); setHudText('hSub', `of ${D.rounds} rounds`); setHudText('hClockLab', 'Call'); setHudText('hClock', spotCallText(true)); }
    return; }
  if (G.free && G.mode === 'fam') { const F = G.free, n = F.shots.filter((q) => q.distM === F.distM); setHudText('hPhase', `Free play · ${F.distM} m`); setHudText('hScore', `${n.filter((q) => q.hit).length}/${n.length}`); setHudText('hSub', 'hits at this range');
    setHudText('hClockLab', 'Hold'); setHudText('hClock', F.brief ? (F.brief.holdMoa > 0 ? '+' : '') + F.brief.holdMoa.toFixed(1) : '0'); const wm = windNow(); setHudText('hWind', !F.wind ? 'NO WIND' : `WIND ${wm > 0 ? '←' : '→'} ${Math.abs(wm).toFixed(0)} MPH`); return; }
  if (G.lab && (G.mode === 'fam' || G.mode === 'transition')) { const L = G.lab; setHudText('hPhase', `Lab · String ${L.step ? 'B' : 'A'} · ${L.opts[L.step].name}`); setHudText('hScore', 'Not scored'); setHudText('hSub', `${Math.max(0, E.LAB.rounds - (G.famShots || 0))} rounds left`);
    setHudText('hClockLab', 'Range'); setHudText('hClock', L.distM); setHudText('hWind', ''); return; }
  if (G.mode === 'fam') { setHudText('hPhase', `Lane ${E.DAILY.lane_number} · Familiarization`); setHudText('hScore', 'Not scored'); setHudText('hSub', `${Math.max(0, FAM.rounds - (G.famShots || 0))} rounds left`);
    setHudText('hClockLab', 'Time'); setHudText('hClock', Math.ceil(Math.max(0, FAM.seconds - (S.t - G.famT0)))); return; }
  const zero = G.mode === 'zero' || (G.loadFor === 'zero' && G.mode !== 'run');
  setHudText('hPhase', `Lane ${E.DAILY.lane_number} · ${zero ? 'Zero' : POS_NAME[S.position] || 'Qualify'}`);
  if (zero) { const left = G.mode === 'zero' ? Math.max(0, DZ.seconds - (S.t - G.zeroT0)) : DZ.seconds; setHudText('hScore', `Group ${Math.min(S.groupNo, DZ.groups)}/${DZ.groups}`); setHudText('hSub', `${S.group.length}/${DZ.rounds_per_group} rounds`);
    setHudText('hClock', Math.ceil(left)); $('clockFill').style.width = (100 * left / DZ.seconds) + '%'; }
  else { const rt = G.mode === 'run' || G.mode === 'cease' ? S.t - G.t0 : 0, dur = G.course ? G.course.durationS : 1, left = Math.max(0, dur - rt);
    setHudText('hScore', G.score); setHudText('hSub', `${G.scored.size}/40 hits`); setHudText('hClock', Math.ceil(left)); $('clockFill').style.width = (100 * left / dur) + '%'; }
  { const wm = G.course && !G.record && (G.mode === 'run' || G.mode === 'ready') ? windNow() : null; setHudText('hWind', wm == null ? '' : Math.abs(wm) < 1 ? 'WIND CALM' : `WIND ${wm > 0 ? '←' : '→'} ${Math.abs(wm).toFixed(0)} MPH`); }
  const w = S.weapon; if (w) { const ms = w.mags.map((m, i) => `<i class="${m.used && i !== w.magIn ? 'used' : i === w.magIn ? 'in' : ''}"></i>`).join('') + (w.mags.length > 1 ? `<b class="mlab">${w.magIn != null ? `MAG ${w.magIn + 1}/${w.mags.length}` : 'NO MAG'}${G.assist && G.assist.count && G.mode === 'run' && w.magIn != null ? ` · ${w.mags[w.magIn].rounds + (w.chamber && w.chamber !== 'empty' ? 1 : 0)} RDS` : ''}</b>` : ''); if ($('mags').innerHTML !== ms) $('mags').innerHTML = ms; }
}

// ---------------------------------------------------------------- frame
let last = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; S.t += dt;
  // Only the photographic menu is visible here. Its own clock sleeps when covered.
  if (G.mode === 'menu') {
    if (audio.unlocked && now >= (S.menuWindAt || 0)) { if(document.documentElement.dataset.club) audio.quietMenu(); else audio.wind(1.5); S.menuWindAt = now + 1000; }
    requestAnimationFrame(frame); return;
  }
  // The body (engine): heart, lungs and air. Position changes and stoppages raise the heart rate,
  // steady breathing brings it down, and a held breath runs out.
  if(drag.active && !live() && G.mode!=='load' && G.mode!=='ready')drag.cancel();
  const b = S.breath; aimEase(dt);
  // Dragging on the range: while the rifle is moving you breathe; stop, and you hold.
  if (drag.active && !leftOnPad) b.holding = S.t - lastMoveT > 0.18;
  if (!S.body) S.body = E.createBody({ baseBpm: S.hr, position: S.position, kit: 'full_kit', seed: 4242 });
  E.bodyStep(S.body, dt, { holding: b.holding && (live() || G.mode === 'load'), position: S.position, measuredBpm: G.pulse ? pulse.liveBpm() : null });
  // Stress and tired arms: hearing dulls with a pounding heart, and the coach says once when the arms go.
  if (S.bv) { if (Math.abs((S.muff || 0) - (S.bv.stress01 || 0)) > 0.04) { S.muff = S.bv.stress01 || 0; audio.muffle(S.muff * 0.85); }
    if (S.bv.fatigue > 0.65 && !S.tiredSaid && live()) { S.tiredSaid = true; setCoach('Your arms are tiring.', 'The wobble is growing. A supported position rests them.', 'mid'); } else if (S.bv.fatigue < 0.3) S.tiredSaid = false; }
  const bv = S.bv = E.bodyView(S.body), canHold = bv.holding;
  tiltStep(dt);
  b.exhausted = bv.gasp; b.holdElapsed = bv.holdS; S.phase = bv.breathPhase;
  if (live()) { const n = Math.round(bv.bpm) + (bv.measured ? ' LIVE' : G.realBpm ? ' YOU' : ''); if (S.hrShown !== n) { S.hrShown = n; $('hrN').textContent = n; } }
  S.nudge += ((tp ? Math.max(-1, Math.min(1, (tp.cx || 0) / E.PRESS.full_drift)) * stats.triggerDisturbanceMoa * 0.5 : 0) - S.nudge) * Math.min(1, dt * 18);
  const bs = E.breathState(S.phase);
  { const pb = E.pulseState(shooterNow(), S.t); S.pulseBeat = pb; if (live() && pb.beatIndex !== S.beatIdx && pb.beat01 > 0.5) { S.beatIdx = pb.beatIndex; audio.heartbeat(S.bv ? S.bv.bpm : S.hr, canHold); } }
  { const k = S.kick, n = 4, h = dt / n, kd = S.kickDyn || { stiffness: 150, damping: 15 }; for (let i = 0; i < n; i++) { k.vx += (-kd.stiffness * k.x - kd.damping * k.vx) * h; k.vy += (-kd.stiffness * k.y - kd.damping * k.vy) * h; k.x += k.vx * h; k.y += k.vy * h; } }
  S.flash = Math.max(0, S.flash - dt * 9); if (S.blind > 0) S.blind = Math.max(0, S.blind - dt / 1.6); S.heat = E.decayBarrelHeat(S.heat, dt);
  { const p = sightNoKick(); S.buf.push({ t: S.t, x: p.x, y: p.y }); while (S.buf.length && S.buf[0].t < S.t - E.TAPE.window_s) S.buf.shift(); }
  while (S.later.length && S.later[0].at <= S.t) S.later.shift().fn();
  bBtn.classList.toggle('on', canHold); bBtn.classList.toggle('gasp', b.exhausted > 0.01); bBtn.classList.toggle('pause', bs.inPause && b.exhausted <= 0.01);
  $('lung').style.height = Math.round(bs.lungFill * 100) + '%';
  // Air: while you hold, the bar shows what is left of the steady window and turns red as the air runs out.
  { const air = $('air'); if (air) { const left = canHold ? Math.max(0, 1 - bv.debt) : 1 - bv.debt; air.style.height = Math.round(left * 100) + '%'; const tint = bv.debt > 0.55 ? 'low' : bv.debt > 0.25 ? 'mid' : ''; if (air.className !== tint) air.className = tint; }
    const up = bv.bpm - S.hr, hr = $('hr'), state = up > 12 ? 'hi' : up > 5 ? 'up' : '';
    if (hr.className !== state) {
      hr.className = state;
      hr.title = up > 5 ? 'Heart rate up from moving. Breathe steady to bring it down.' : '';
    }
  }
  // During setup, use a neutral label. This is presentation only.
  const passive = padMode !== 'trigger' || !live();
  bBtn.classList.toggle('passive', passive);
  setHudText('bLabel', passive ? 'Breath' : b.exhausted > 0.01 ? 'Out of air' : canHold ? (bs.inPause || bs.lungFill < 0.3 ? (bv.holdLeftS > 0 ? 'Holding' : 'Shaking') : bs.inhaling ? 'Lungs full' : 'Half breath') : bs.inPause ? 'Pause' : bs.inhaling ? 'Breathe in' : 'Breathe out');
  setHudText('bSub', passive ? '' : canHold ? (bv.holdLeftS > 0 ? `${bv.holdLeftS.toFixed(1)} s steady` : 'shaking: breathe') : bs.inPause ? 'press now' : 'drag to aim');
  if (tp && padMode === 'trigger') { const p = pressProgress();
    // A press from the reset starts when the finger starts back, not while it rests at the reset.
    if (tp.fromReset && p.y <= (tp.minY ?? p.y) + 0.008) { tp.minY = Math.min(tp.minY ?? p.y, p.y); tp.samples = []; tp.t0 = performance.now(); }
    if (tp.moved || !tp.samples.length) { tp.samples.push({ t: (performance.now() - tp.t0) / 1000, y: p.y, x: p.x }); tp.moved = false; } tp.cx = p.x; setKnob(p.y, p.xPx, p.squash); audio.takeup(Math.abs(p.y - (tp.ly ?? p.y)) / Math.max(1e-3, dt)); tp.ly = p.y;
    if (p.y >= S.track.breakAt) fire(tp.samples); } else audio.takeup(0);
  // Riding the reset: after the shot, ease the trigger forward only until it clicks, then press again from there.
  if (S.held && padMode === 'trigger') { const p = pressProgress(S.held); setKnob(Math.min(S.feel.overtravelTo, Math.max(p.y, 0)), p.xPx, 0);
    if (!S.held.reset && S.held.moved && p.y <= S.feel.resetAt) { S.held.reset = true; audio.trigReset(); buzz(12); if (S.brk && S.brk.released == null) S.brk.released = S.t;
      if (S.ft && !S.ft.done) finishFollowThrough((performance.now() - S.ft.t0) / 1000);
      if (live() && !S.pending) { tp = { ...S.held, t0: performance.now(), samples: [], minY: null, fromReset: true, walled: true, through: true, moved: true, grit: null, ly: null }; S.held = null; S.mustLift = false; trig.classList.remove('hold'); trig.classList.add('live'); } } }
  else if (S.held) S.held = null;
  gpPoll(dt); drawKnob(dt);
  // Look inside: only where the press itself is the lesson (First shots step one, and Ride the reset).
  { const F = G.free, on = G.mode === 'fam' && !G.record && !!(F && F.les && F.ls && padMode === 'trigger' && (F.drill === 'reset' || (F.drill === 'first' && F.ls.idx === 0))); cutaway.frame(dt, { on, y: K.y, feel: S.feel, shots: G.shots || 0, reset: !S.held || !!S.held.reset }); }
  if (S.ft && !S.ft.done && (now - S.ft.t0) / 1000 >= E.PRESS.follow_through_s) { finishFollowThrough(E.PRESS.follow_through_s); if (padMode === 'trigger') $('knob').textContent = 'RESET'; }
  gameTick(); fpFrame(dt); draw(); requestAnimationFrame(frame);
}
function gameTick() {
  if (bannerT && performance.now() > bannerT) banner('');
  if (radioT && performance.now() > radioT && tower.idle) { $('radio').classList.remove('on'); radioT = 0; }
  // Other lanes are shooting the whole time you are on the line.
  if ((S.windTick = (S.windTick || 0) + 1) % 15 === 0) audio.wind(G.mode === 'menu' || G.mode === 'done' ? 1.5 : windNow());
  if (G.mode !== 'menu' && G.mode !== 'done') scene.neighbourTick(S.t - G.nbT0, (s) => { if (S.walk) return; audio.neighbourShot(s.pan, s.lane); if (Math.abs(s.lane) === 1) S.nbFlash.push({ side: Math.sign(s.lane), t0: S.t }); });
  walkTick(Math.min(FAST ? 0.4 : 0.05, S.t - (S.walkT || S.t))); S.walkT = S.t;
  if (G.mode === 'zero') { const left = DZ.seconds - (S.t - G.zeroT0); G.zw ||= {}; for (const k of [30, 10]) if (left <= k && G.zw.t0 === G.zeroT0 && !G.zw[k]) { G.zw[k] = 1; banner(`${k} SECONDS`, 900); audio.tick(1200, 0.05, 0.1); } if (G.zw.t0 !== G.zeroT0) G.zw = { t0: G.zeroT0 }; }
  if (G.mode === 'zero' && S.t - G.zeroT0 >= DZ.seconds) { if (S.pending) lockDials(S.pending.a); setCoach('Time.', 'Your zero is what it is.', 'mid'); endZero(); }
  if (G.mode === 'run' && !G.openDone && G.course.opening) { const e0 = G.course.events[G.course.opening.eventIndex], rt0 = S.t - G.t0;
    if (rt0 > e0.downS || e0.targets.every((t) => G.scored.has(t.id))) { G.openDone = true; later(() => setPosition(G.course.positions[0]), G.scored.has(e0.targets[0].id) ? 500 : 0); } }
  if (G.mode === 'run') { const rt = S.t - G.t0, c = G.course;
    if (rt < E.DAILY.lead_in_s) banner(String(Math.ceil(E.DAILY.lead_in_s - rt)), 300);
    const ev = c.events.find((e) => rt >= e.upS && rt <= e.downS);
    if (ev && ev.index !== G.lastEv) { G.lastEv = ev.index; audio.tick(1300, 0.03, 0.05); if (ev.size > 1) banner(ev.size === 3 ? 'TRIPLE · 2x' : 'PAIR · 1.5x', 900); }
    const outOf = padMode === 'empty' || E.weaponStatus(S.weapon).outOfAmmo;
    if (rt > c.durationS + 1 || (outOf && S.t - G.lastShotT > 1.3)) cease(); }
  if (live() || G.mode === 'load' || G.mode === 'ready') updateHud();
}

// ---------------------------------------------------------------- drawing
// The range stands still and the sight moves across it, so every target position stays in view. The view
// only slides when the optic would run off the edge of the screen (free play keeps its big tube centered).
function camPan(w, h) {
  if (G.free) return S.aim.x;
  const edge = S.optic === 'chevron_bdc' ? Math.min(w, h) * 0.27 * 1.12 + 10 : Math.min(w, h) * 0.2 + 18, L = Math.max(0, (w / 2 - edge) / ppm);
  return Math.max(S.aim.x - L, Math.min(S.aim.x + L, 0));
}
function draw() {
  const w = scope.clientWidth, h = scope.clientHeight, scx = w / 2, scy = h / 2;
  let cx = scx, cy = scy;
  const F = E.DAILY.lane_limit_moa + 40;
  if (G.mode === 'menu') S.aim.x = Math.sin(S.t * 0.07) * 110, S.aim.y = 4;
  if (isRun()) cx += camPan(w, h) * ppm;
  ctx.clearRect(0, 0, w, h);
  ctx.save(); if (S.flash > 0) ctx.translate((Math.random() - 0.5) * 6 * S.flash, (Math.random() - 0.5) * 6 * S.flash);
  // Turning the dials you are off the sights and reading the paper: no optic in the way, the mark in the clear above the card.
  const dialing = isZero() && !!S.pending && !$('turrets').hidden;
  if (S.walk && S.walk.phase !== 'ask' && inPlace()) { drawWalk(w, h); ctx.restore(); return finishDraw(w, h); }
  if (isZero()) { ppm = zeroPpm(w, h, dialing); const top = $('coach').offsetTop, clear = w > h ? 26 : Math.min(84, top * 0.45), want = dialing ? Math.min(0, (clear + top) / 2 + E.zeroTargetMarkMoa(S.zero, stats).y * ppm - scy) : 0;
    S.lift = Math.abs(want - (S.lift || 0)) < 0.5 ? want : (S.lift || 0) + (want - (S.lift || 0)) * 0.22; cy += S.lift; if (inPlace()) cy -= Math.max(0, 1 - (S.zk || 0)) * h * (w > h ? 0.05 : 0.13); drawPaper(w, h, cx, cy); }
  else drawRange(w, h, cx, cy);
  S.fx = S.fx.filter((f) => S.t - f.t0 < (f.dur || 0.7));
  drawFx(w, h, cx, cy, 'front');
  if (G.mode !== 'menu') {
    const s = sightOffset(), rx = cx - (s.x + S.nudge) * ppm, ry = cy - s.y * ppm;
    if (dialing) { ctx.restore(); return finishDraw(w, h); }
    // Not behind the sight yet: no optic, and it comes up as you settle in.
    const zk = inPlace() && S.zk != null ? Math.min(1, S.zk) : 1; if (zk < 0.55 && !(fpv.k > 0)) { ctx.restore(); return finishDraw(w, h); }
    drawMuzzle(w, h, scx, scy);
    // Eyes coming off the sights: the optic drops away with the rifle, and the first person view takes over.
    const fk = fpv.k; if (fk > 0.26) { ctx.restore(); drawHandsFx(w, h, true); return finishDraw(w, h); } if (fk > 0) { ctx.save(); ctx.globalAlpha = 1 - fk / 0.26; ctx.translate(0, fk * h * 0.7); }
    if (zk < 1) { ctx.save(); const u = (zk - 0.55) / 0.45; ctx.globalAlpha *= Math.max(0, u); ctx.translate(0, (1 - u) * h * 0.22); }
    if (isRun() && S.optic === 'chevron_bdc') drawFourPower(w, h, cx, cy, rx, ry, s);
    else if (S.optic === 'chevron_bdc') drawChevronOptic(w, h, scx, scy, rx, ry);
    else if (S.optic === 'irons') drawIrons(w, h, scx, scy, rx, ry);
    else drawRedDot(w, h, scx, scy, rx, ry);
    if (zk < 1) ctx.restore();
    if (isRun()) drawBarrelHeat(w, h, rx, ry);
    if (fk > 0) ctx.restore();
  }
  ctx.restore();
  if (G.mode !== 'menu') drawHandsFx(w, h, fpv.k > 0);
  finishDraw(w, h);
}
function finishDraw(w, h) {
  if (!isZero()) scene.drawGrade(ctx, { w, h }, S.t);
  // Out of air: the view closes in and dims (a held breath past its steady window).
  if (S.bv && S.bv.vision > 0.01 && G.mode !== 'menu') { const v = S.bv.vision, r0 = Math.min(w, h) * (0.62 - 0.32 * v), g = ctx.createRadialGradient(w / 2, h * 0.45, r0, w / 2, h * 0.45, Math.max(w, h) * 0.8);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${(0.85 * v).toFixed(3)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
  if (S.flash > 0) { ctx.fillStyle = `rgba(255,236,200,${0.22 * S.flash})`; ctx.fillRect(0, 0, w, h); }
}
// On the title screen your lane runs a slow demo: a target comes up, gets hit, goes down.
function menuTargets() {
  const em = scene.emplacements, cyc = 3.2, i = Math.floor(S.t / cyc), u = S.t - i * cyc, e = em[(((i * 7) % em.length) + em.length) % em.length];
  const st = { up01: u / 0.25, fall01: u > 2.3 ? Math.min(1, (u - 2.3) / 0.22) : 0, twitch: u > 2.2 && u < 2.3 ? Math.sin((u - 2.2) * 115) : 0, flash: u > 2.2 && u < 2.35 ? 1 : 0 };
  return [{ tg: { ...e, yMoa: e.yMoa }, st }];
}
function ownTargets(rt) {
  if (G.mode === 'menu') return menuTargets();
  if (G.mode === 'fam' || (G.mode === 'transition' && G.famT && S.lane === 'run' && S.t - G.famT0 < FAM.seconds + 8)) {
    const u = S.t - G.famT0, endAt = G.mode === 'fam' ? 1e9 : (G.famEnd ||= S.t);
    if (G.mode === 'fam') G.famEnd = 0;
    return G.famT.map((t, i) => { const dn = G.famDown.get(t.id), dh = dn != null ? S.t - dn : -1;
      const st = { up01: (u - i * 0.04) / 0.25, fall01: 0, twitch: dh >= 0 && dh < 0.09 ? Math.sin(dh * 115) : 0, flash: dh >= 0 ? Math.max(0, 1 - dh / 0.12) : 0, holes: one() ? G.holesOn.get(t.id) : undefined };
      if (dh >= 0 && dh < 1.8 && !one()) st.fall01 = dh > 0.09 ? Math.min(1, (dh - 0.09) / 0.22) * (dh > 1.5 ? 1 - (dh - 1.5) / 0.3 : 1) : 0;
      if (G.mode !== 'fam') st.fall01 = Math.max(st.fall01, Math.min(1, (S.t - endAt) / 0.3));
      return { tg: t, st }; }); }
  const out = []; if (!G.course || (G.mode !== 'run' && G.mode !== 'cease')) return out;
  for (const e of G.course.events) { if (rt < e.upS || rt > e.downS + 0.45) continue;
    for (const t of e.targets) { const dn = G.down.get(t.id), dtHit = dn != null ? S.t - dn : -1;
      const st = { up01: (rt - e.upS) / 0.22, fall01: 0, twitch: 0, flash: 0, holes: G.holesOn.get(t.id) };
      if (dn != null) { st.twitch = dtHit < 0.09 ? Math.sin(dtHit * 115) * (1 - dtHit / 0.09) : 0; st.flash = Math.max(0, 1 - dtHit / 0.12); st.fall01 = dtHit > 0.09 ? Math.min(1, (dtHit - 0.09) / 0.22) : 0; }
      else if (rt > e.downS) st.fall01 = Math.min(1, (rt - e.downS) / 0.3);
      out.push({ tg: t, st, centerR: E.dailyCenterRadiusMoa(t, G.diff) }); } }
  return out;
}
function drawRange(w, h, cx, cy) {
  const v = { w, h, cx, cy, ppm }, rt = G.mode === 'run' || G.mode === 'cease' ? S.t - G.t0 : -1, nbt = S.t - (G.nbT0 || 0);
  scene.setWind(G.mode === 'menu' || G.mode === 'done' ? 0 : windNow());
  scene.blitWorld(ctx, v, maxPanPx, dpr, S.t);
  scene.drawCloudShadows(ctx, v, S.t);
  drawFx(w, h, cx, cy, 'back');
  scene.drawLife(ctx, v, S.t, G.course ? windNow() : 2);
  scene.drawFlags(ctx, v, G.course ? windNow() : 4 * Math.sin(S.t * 0.2), S.t); scene.drawWind(ctx, v, S.t);
  scene.drawTargets(ctx, v, ownTargets(rt), G.mode === 'menu' ? S.t : nbt);
  if (G.mode === 'fam' && G.famT) { ctx.font = `700 ${Math.max(10, Math.min(14, ppm * 3))}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center';
    // Nearest first: a label sits at its target's feet, or over its head if that spot is taken, or not at all. Never on top of another.
    const put = []; for (const t of [...G.famT].sort((a, b) => a.distanceM - b.distanceM)) { const x = cx - t.xMoa * ppm, lb = G.free && G.free.hide ? '? m' : t.distanceM + ' m', half = ctx.measureText(lb).width / 2 + 3; if (x < half || x > w - half) continue;
      const free = (q) => put.every((o) => Math.abs(o.x - x) > o.half + half || Math.abs(o.y - q) > 14), y = [cy - t.groundYMoa * ppm + 12, cy - (t.yMoa + t.halfHeightMoa) * ppm - 5].find(free); if (y == null) continue; put.push({ x, y, half }); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(lb, x + 1, y + 1); ctx.fillStyle = '#f1ebdb'; ctx.fillText(lb, x, y); }
    ctx.textAlign = 'start'; }
  drawSmoke(w, h);
  scene.drawForeground(ctx, v, cx - w / 2, G.mode === 'menu' ? 'standing_supported' : fpv.wall > 0.02 ? 'none' : S.position);
  if (G.mode !== 'menu') { drawConditions(w, h); if (G.cond === 'night') drawFx(w, h, cx, cy, 'tracer'); }
}
// The 4x: both eyes open. The wide eye keeps the range; the tube rides on the aim point.
function drawFourPower(w, h, cx, cy, rx, ry, s) {
  S.aimVel = (S.aimVel || 0) * 0.86;
  // Free play: a wider tube, and past 400 m the picture zooms out just enough that the hold mark for that range is in view.
  const HR = Math.min(w, h) * (G.free ? 0.38 : 0.27), p1 = ppm, mag0 = E.RETICLES.chevron_bdc.magnification, rt = S.t - G.t0, nbt = S.t - (G.nbT0 || 0);
  let mag = mag0; if (G.free) { const mk = E.RETICLES.chevron_bdc.marks, d = G.free.zoomDist || G.free.distM, i = Math.max(1, mk.findIndex((q) => q.m >= d)), a0 = mk[i - 1], b0 = mk[i] || a0, need = a0.drop + (b0.drop - a0.drop) * (b0.m === a0.m ? 0 : (d - a0.m) / (b0.m - a0.m)); mag = Math.max(1.4, Math.min(mag0, HR / ((need + 7) * p1))); G.free.zoom = mag; }
  ctx.save(); ctx.beginPath(); ctx.arc(rx, ry, HR, 0, 6.283); ctx.clip();
  ppm = p1 * mag;   // the glass is always solid: a real 4x does not fade when you move it
  const mcx = rx + (s.x + S.nudge) * ppm, mcy = ry + s.y * ppm, v4 = { w, h, cx: mcx, cy: mcy, ppm };
  scene.blitWindow(ctx, v4, { x: rx - HR, y: ry - HR, w: HR * 2, h: HR * 2 }, dpr, 70, S.t); scene.drawCloudShadows(ctx, v4, S.t); scene.drawFlags(ctx, v4, windNow(), S.t); scene.drawWind(ctx, v4, S.t); drawFx(w, h, mcx, mcy, 'back'); scene.drawTargets(ctx, v4, ownTargets(rt), nbt); drawFx(w, h, mcx, mcy, 'front'); drawConditions(w, h); if (G.cond === 'night') drawFx(w, h, mcx, mcy, 'tracer');
  ppm = p1; ctx.globalAlpha = 1; ppm = p1 * mag; SCOPE.on = true; SCOPE.hr = HR; drawChevronOptic(w, h, rx, ry, rx, ry); SCOPE.on = false; ppm = p1;
  ctx.restore();
  ctx.lineWidth = HR * 0.12; ctx.strokeStyle = 'rgba(8,9,7,0.94)'; ctx.beginPath(); ctx.arc(rx, ry, HR + HR * 0.06, 0, 6.283); ctx.stroke();
  ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(rx, ry, HR + HR * 0.115, -2.4, -0.9); ctx.stroke();
}
// The sheet itself, at any size: the page's own paper, holes and marks.
function drawSheet(cx, cy, w, h, flat) { drawPaper(w, h, cx, cy, flat ? 'flat' : 'sheet'); }
function drawPaper(w, h, cx, cy, only = '') {
  const hw = E.ZERO.paper_half_width_moa * ppm, hh = E.ZERO.paper_half_height_moa * ppm, mark = E.zeroTargetMarkMoa(S.zero, stats);
  if (only) { paper(only === 'flat'); return; }
  if (inPlace()) {
    // The real lane behind the paper, true to scale. A breath lifts your eye a few millimeters, so near grass slides against far dirt.
    const lung = E.breathState(S.phase).lungFill, k = S.zk == null ? 1 : S.zk, o = { shift: cy - h / 2, back: Math.max(0, 1 - k * 1.25), headX: Math.sin(S.t * 0.41) * 0.0035 - S.kick.x * 0.0008, headY: (lung - 0.5) * 0.007 + S.kick.y * 0.0008, wind: windNow(), t: S.t };
    if (S.optic === 'chevron_bdc' && k > 0.55 && !(S.pending && !$('turrets').hidden)) {
      // 4x: the glass is magnified, the world around it is not. Both eyes open.
      zlane.around(ctx, w, h, { ...o, ppm: ppm / 4 }); ctx.fillStyle = 'rgba(8,10,8,.30)'; ctx.fillRect(0, 0, w, h); const q = sightOffset(), HR = Math.min(w, h) * ZHR, hx = cx - (q.x + S.nudge) * ppm * 0.3, hy = cy - q.y * ppm * 0.3 + (k < 1 ? (1 - (k - 0.55) / 0.45) * h * 0.22 : 0);
      ctx.save(); ctx.beginPath(); ctx.arc(hx, hy, HR, 0, 6.283); ctx.clip(); zlane.draw(ctx, w, h, { ...o, ppm }); paper(false); ctx.restore(); return; }
    zlane.draw(ctx, w, h, { ...o, ppm }); paper(false); if (k > 0.8) nearGrass(w, h, o); return;
  }
  // The 25 m paper on its frame, the range behind it: berms, the backstop, the hills.
  scene.blitWorld(ctx, { w, h, cx, cy: cy - 6 * ppm, ppm: ppm * 0.42 }, 40, dpr);
  { const g = ctx.createLinearGradient(0, cy + hh, 0, h); g.addColorStop(0, 'rgba(70,52,30,0)'); g.addColorStop(1, 'rgba(60,44,26,0.55)'); ctx.fillStyle = g; ctx.fillRect(0, cy + hh, w, h - cy - hh); }
  const post = (x) => { const pg = ctx.createLinearGradient(x, 0, x + 12, 0); pg.addColorStop(0, '#4a3a24'); pg.addColorStop(0.5, '#7a6240'); pg.addColorStop(1, '#3e301d'); ctx.fillStyle = pg; ctx.fillRect(x, cy - hh - 30, 12, h); };
  post(cx - hw - 26); post(cx + hw + 14);
  paper(true);
  function paper(flat) {
  if (ppm < 3) { ctx.fillStyle = '#efeadb'; ctx.fillRect(cx - hw, cy - hh, hw * 2, hh * 2); ctx.fillStyle = '#1b1c1c'; ctx.fillRect(cx - 2.8 * ppm, cy - 5.6 * ppm, 5.6 * ppm, 11.2 * ppm); return; }
  if (flat) { ctx.fillStyle = '#8a7656'; ctx.fillRect(cx - hw - 30, cy - hh - 18, hw * 2 + 60, hh * 2 + 36); ctx.strokeStyle = 'rgba(40,30,16,0.6)'; ctx.lineWidth = 2; ctx.strokeRect(cx - hw - 30, cy - hh - 18, hw * 2 + 60, hh * 2 + 36); }
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(cx - hw + (flat ? 6 : 0.35 * ppm), cy - hh + (flat ? 8 : 0.5 * ppm), hw * 2, hh * 2);
  ctx.fillStyle = '#f1eee2'; ctx.fillRect(cx - hw, cy - hh, hw * 2, hh * 2);
  ctx.save(); ctx.beginPath(); ctx.rect(cx - hw, cy - hh, hw * 2, hh * 2); ctx.clip();
  for (let i = -20; i <= 20; i++) { ctx.strokeStyle = i % 5 === 0 ? '#9c9a8c' : '#d2cfbf'; ctx.lineWidth = i === 0 ? 1.4 : 0.7;
    ctx.beginPath(); ctx.moveTo(cx + i * ppm, cy - hh); ctx.lineTo(cx + i * ppm, cy + hh); ctx.moveTo(cx - hw, cy + i * ppm); ctx.lineTo(cx + hw, cy + i * ppm); ctx.stroke(); }
  ctx.fillStyle = '#6f6d62'; ctx.font = `600 ${Math.max(8, ppm * 0.85)}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = -14; i <= 14; i += 2) { if (!i) continue; ctx.fillText(Math.abs(i), cx + i * ppm, cy - hh + ppm * 0.7); ctx.fillText(Math.abs(i), cx - hw + ppm * 0.7, cy + i * ppm); }
  ctx.fillText('UP', cx, cy - hh + ppm * 1.9); ctx.fillText('DOWN', cx, cy + hh - ppm * 0.8); ctx.fillText('L', cx - hw + ppm * 1.9, cy); ctx.fillText('R', cx + hw - ppm * 0.8, cy);
  ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#17181a'; ctx.beginPath(); const sw2 = 2.8 * ppm, sh = 5.6 * ppm, nk = 1.1 * ppm;
  ctx.moveTo(cx - sw2, cy + sh); ctx.lineTo(cx - sw2, cy - sh * 0.45); ctx.lineTo(cx - nk, cy - sh * 0.62); ctx.lineTo(cx - nk, cy - sh); ctx.lineTo(cx + nk, cy - sh); ctx.lineTo(cx + nk, cy - sh * 0.62);
  ctx.lineTo(cx + sw2, cy - sh * 0.45); ctx.lineTo(cx + sw2, cy + sh); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f1eee2'; ctx.beginPath(); ctx.moveTo(cx, cy - 1.9 * ppm); ctx.lineTo(cx + 1.9 * ppm, cy); ctx.lineTo(cx, cy + 1.9 * ppm); ctx.lineTo(cx - 1.9 * ppm, cy); ctx.closePath(); ctx.fill();
  const mx = cx - mark.x * ppm, my = cy - mark.y * ppm;
  ctx.setLineDash([5, 4]); ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#27a35c'; ctx.beginPath(); ctx.arc(mx, my, E.ZERO.inner_ring_moa / 2 * ppm, 0, 6.283); ctx.stroke();
  ctx.strokeStyle = '#d9822b'; ctx.beginPath(); ctx.arc(mx, my, E.ZERO.outer_ring_moa / 2 * ppm, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#27a35c'; ctx.font = `600 ${Math.max(9, ppm * 0.9)}px "Barlow Condensed", sans-serif`; if (S.walk && S.walk.phase !== 'ask') { ctx.textAlign = 'center'; ctx.fillText('GROUP', mx, my); ctx.fillText('HERE', mx, my + ppm * 0.9); ctx.textAlign = 'start'; } else ctx.fillText('GROUP HERE', mx + E.ZERO.outer_ring_moa / 2 * ppm + 4, my + 3);
  ctx.restore();
  // Up close they are torn holes in real paper, not dots.
  if (S.walk && ppm > 7 && holeArt.naturalWidth) S.holes.forEach((o, i) => { const s = 2.5 * ppm, x = cx - o.x * ppm, y = cy - o.y * ppm; ctx.save(); ctx.translate(x, y); ctx.rotate(i * 2.4); if (o.g !== S.groupNo) ctx.globalAlpha = 0.5; ctx.drawImage(holeArt, (i % 4) * 160, 0, 160, 160, -s / 2, -s / 2, s, s); ctx.restore(); });
  else for (const o of S.holes) { const cur = o.g === S.groupNo; ctx.fillStyle = cur ? '#2a2620' : 'rgba(40,60,120,.55)'; ctx.beginPath(); ctx.arc(cx - o.x * ppm, cy - o.y * ppm, Math.max(3, 0.32 * ppm), 0, 6.283); ctx.fill();
    if (cur) { ctx.strokeStyle = 'rgba(180,140,60,0.8)'; ctx.lineWidth = 1; ctx.stroke(); } }
  if (S.pending && S.pending.a.readable) { const a = S.pending.a, gx = cx - a.centerXMoa * ppm, gy = cy - a.centerYMoa * ppm;
    ctx.strokeStyle = '#d23a2e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(gx, gy, Math.max(8, a.groupMoa / 2 * ppm + 4), 0, 6.283); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(gx - 5, gy - 5); ctx.lineTo(gx + 5, gy + 5); ctx.moveTo(gx + 5, gy - 5); ctx.lineTo(gx - 5, gy + 5); ctx.stroke();
    // The dials are turned: where the engine says this same group would print.
    const d = S.dial; if (d && turrets.turned) { const px = cx - d.centerXMoa * ppm, py = cy - d.centerYMoa * ppm, col = d.onMark ? '#1f9d55' : '#c76a12';
      ctx.strokeStyle = col; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(px, py); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = col;
      for (const o of S.group) { ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(px + (a.centerXMoa - o.impactXMoa) * ppm, py + (a.centerYMoa - o.impactYMoa) * ppm, Math.max(3, 0.32 * ppm), 0, 6.283); ctx.fill(); }
      ctx.globalAlpha = 1; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(px, py, Math.max(8, a.groupMoa / 2 * ppm + 4), 0, 6.283); ctx.stroke(); } }
  // Paper flutters on the frame.
  if (!S.walk) { const fl = Math.sin(S.t * 2.3) * 0.6; ctx.fillStyle = 'rgba(0,0,0,0.05)'; ctx.fillRect(cx - hw, cy - hh, hw * 2 * (0.5 + fl * 0.02), hh * 2); }
  if (!flat) { const L = { dusk: 'rgba(255,190,110,.16)', dawn: 'rgba(120,110,140,.30)', overcast: 'rgba(90,100,112,.18)' }[zTheme()]; if (L) { ctx.fillStyle = L; ctx.fillRect(cx - hw, cy - hh, hw * 2, hh * 2); } ctx.fillStyle = '#3a3a38'; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillRect(cx + a * (hw - 1.1 * ppm) - 0.5 * ppm, cy + b * (hh - 0.8 * ppm), ppm, 0.22 * ppm); }
  }
}
const ZHR = 0.375;   // the 4x glass at the zero, small enough to leave the lane around it in view
const zTheme = () => String(scene.theme.name || 'midday').toLowerCase();
// The blades an arm's length from your eye: too close to focus on, so they are only soft shapes at the edges.
let nearCv = null;
function nearGrass(w, h, o) {
  if (!nearCv) { nearCv = document.createElement('canvas'); nearCv.width = 56; nearCv.height = 80; const g = nearCv.getContext('2d'); g.lineCap = 'round'; for (const [x, y, dx, t, c] of [[3, 44, 5, 3, '120,104,60'], [9, 56, -5, 2.4, '150,130,78'], [15, 66, 4, 2, '104,92,54'], [51, 48, -4, 3, '132,114,66'], [45, 60, 6, 2.2, '110,96,56'], [40, 69, -4, 1.8, '150,132,82']]) { g.strokeStyle = `rgba(${c},.55)`; g.lineWidth = t; g.beginPath(); g.moveTo(x, 84); g.quadraticCurveTo(x, (84 + y) / 2, x + dx, y); g.stroke(); } }
  ctx.save(); ctx.globalAlpha *= 0.8; ctx.imageSmoothingQuality = 'high'; const sx = -o.headX * 9000 + Math.sin(S.t * 1.3) * 5, sy = o.headY * 7000; ctx.drawImage(nearCv, -w * 0.08 + sx, h * 0.02 + sy, w * 1.16, h * 1.06); ctx.restore();
}
function drawFx(w, h, cx, cy, layer) {
  for (const f of S.fx) {
    if ((f.layer || 'front') !== layer) continue;
    const dur = f.dur || 0.7, a = Math.max(0, Math.min(1, (S.t - f.t0) / dur)), fx = cx - f.x * ppm, fy = cy - f.y * ppm;
    if (f.kind === 'brass') { if (layer !== 'front' || ppm > 4) continue;
      // Out of the port to the right, an arc, then the ground: it lands, skips and lies still.
      const el = S.t - f.t0, gY = h * (f.floor - 0.14), x0 = w * 0.6, y0 = h * 0.66, VX = w * 0.7 * f.vx, VY = h * 0.75 * f.vy, GR = h * 3.2;
      let t1 = el, bx, by, rot = f.tumble + el * f.spin; const tLand = (VY + Math.sqrt(VY * VY + 2 * GR * Math.max(1, gY - y0))) / GR;
      if (t1 <= tLand) { bx = x0 + VX * t1; by = y0 - VY * t1 + GR * t1 * t1 / 2; }
      else { if (!f.clinked) { f.clinked = 1; audio.brass && audio.brass(f.tone); }
        const t2 = t1 - tLand, vy2 = (GR * tLand - VY) * f.rest, tB = 2 * vy2 / GR; bx = x0 + VX * tLand + VX * f.skid * Math.min(t2, tB * 1.6);
        if (t2 < tB) { by = gY - (vy2 * t2 - GR * t2 * t2 / 2); if (f.clinked < 2 && t2 > tB * 0.98) f.clinked = 2; } else { by = gY; rot = f.tumble + (tLand + tB) * f.spin + 0.2; if (f.clinked < 2) { f.clinked = 2; audio.brass && audio.brass(f.tone, 0.5); } } }
      bx += f.fwd * w * 0.25 * Math.min(1, el * 2); const sc = 1 - f.fwd * 0.5 * Math.min(1, el * 2), fade = el > f.dur - 0.3 ? Math.max(0, (f.dur - el) / 0.3) : 1;
      if (bx > w + 20) continue;
      if (brassArt.sooty.naturalWidth) { ctx.globalAlpha = fade; drawTumble(ctx, brassArt.sooty, bx, by, rot, f.len * 2.3 * sc); ctx.globalAlpha = 1; continue; }
      ctx.save(); ctx.globalAlpha = fade; ctx.translate(bx, by); ctx.rotate(rot); ctx.scale(sc, sc); const L = f.len * 1.25, bg = ctx.createLinearGradient(0, -3.2, 0, 3.2); bg.addColorStop(0, '#f6dc8c'); bg.addColorStop(0.45, '#c9a046'); bg.addColorStop(1, '#7a5c22');
      ctx.fillStyle = bg; ctx.fillRect(-L / 2, -3.2, L, 6.4); ctx.fillStyle = '#5a4520'; ctx.fillRect(L / 2 - 2.6, -3.2, 2.6, 6.4); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-L / 2 + 1, -2.3, L - 5, 1.1); ctx.restore(); continue; }
    if (f.kind === 'scar') { const sc = (0.38 + 0.95 * f.near) * Math.max(0.85, ppm / 2.3), al = 0.55 * Math.min(1, (f.dur - (S.t - f.t0)) / 6);
      ctx.fillStyle = `rgba(52,38,24,${Math.max(0, al).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(fx, fy + 1, 3.2 * sc, 1.5 * sc, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = `rgba(214,190,145,${Math.max(0, al * 0.5).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(fx, fy + 2.2 * sc, 5 * sc, 1.2 * sc, 0, 0, 6.283); ctx.fill(); continue; }
    if (f.kind === 'mdust') { if (layer !== 'front' || ppm > 4) continue;
      // Prone: the blast lifts the dust in front of the muzzle and it hangs across the bottom of the picture.
      const fade = Math.pow(1 - a, 1.3) * Math.min(1, a * 9), mx = w * (0.5 + f.sx * 0.06) - f.wind * a * w * 0.22, my = h * 0.76;
      for (const [ox, oy, rs] of [[-0.3, 0, 1], [0.28, 0.05, 0.9], [0, 0.22, 1.15], [-0.5, 0.12, 0.7], [0.52, 0.16, 0.75]]) { const rad = (w * 0.16 + a * w * 0.3) * rs * f.big, px = mx + ox * w * 0.3 * (0.6 + a), py = my - (oy * h * 0.22 + a * h * 0.13);
        const dg = ctx.createRadialGradient(px, py, 0, px, py, rad); dg.addColorStop(0, `rgba(205,182,140,${(0.4 * fade).toFixed(3)})`); dg.addColorStop(1, 'rgba(205,182,140,0)'); ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(px, py, rad, 0, 6.283); ctx.fill(); }
      continue; }
    if (f.kind === 'dirt') {
      const sc = (0.38 + 0.95 * f.near) * Math.max(0.85, ppm / 2.3), fade = Math.pow(1 - a, 1.2);
      // Clods thrown up and falling back.
      for (const p of f.parts) { const tt = a * f.dur, px = fx - p.vx * tt * 9 * sc, py = fy - (p.vy * tt - 4.9 * tt * tt) * 9 * sc; if (py > fy + 2) continue;
        ctx.fillStyle = `rgba(92,70,42,${(0.9 * fade).toFixed(3)})`; ctx.beginPath(); ctx.arc(px, py, p.r * sc * 1.3, 0, 6.283); ctx.fill(); }
      if (f.slam) { const ww = (f.w || 5) * ppm; for (let i = -2; i <= 2; i++) { const px = fx + i * ww * 0.45, rad = (4 + a * 16) * sc, dg = ctx.createRadialGradient(px, fy - a * 6 * sc, 0, px, fy - a * 6 * sc, rad); dg.addColorStop(0, `rgba(214,190,145,${(0.5 * fade).toFixed(3)})`); dg.addColorStop(1, 'rgba(214,190,145,0)'); ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(px, fy - a * 6 * sc, rad, 0, 6.283); ctx.fill(); } continue; }
      const rise = (1 - Math.pow(1 - a, 2.4)) * 30 * sc, dx = a * 22 * sc * f.drift;
      if (a < 0.3) { const sp = 1 - a / 0.3; ctx.fillStyle = `rgba(150,120,78,${(0.75 * sp).toFixed(3)})`; ctx.beginPath(); ctx.moveTo(fx - 5 * sc, fy + 2 * sc); ctx.lineTo(fx + dx * 0.25, fy - rise * 1.4 - 8 * sc); ctx.lineTo(fx + 5 * sc, fy + 2 * sc); ctx.closePath(); ctx.fill(); }
      for (const [ox, oy, rs] of [[-0.35, 0.2, 0.72], [0.05, 0.55, 0.95], [0.42, 0.35, 0.68], [0.18, 0.92, 0.58], [-0.1, 1.2, 0.5]]) {
        const px = fx + ox * 15 * sc + dx * (0.5 + oy * 0.6), py = fy - rise * (0.45 + oy * 0.65), rad = (3.5 + a * 18) * sc * rs;
        const dg = ctx.createRadialGradient(px, py, 0, px, py, rad); dg.addColorStop(0, `rgba(214,190,145,${(0.8 * fade).toFixed(3)})`); dg.addColorStop(1, 'rgba(214,190,145,0)');
        ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(px, py, rad * 1.25, 0, 6.283); ctx.fill(); }
    } else if (f.kind === 'hitpuff') {
      const sc = (0.5 + 0.55 * Math.max(0, (300 - (f.distM || 150)) / 250)) * Math.max(0.85, ppm / 2.3), fade = Math.pow(1 - a, 1.4);
      for (let i = 0; i < 6; i++) { const an = i * 1.05 + 0.3, r = a * 14 * sc; ctx.fillStyle = `rgba(60,72,42,${(0.85 * fade).toFixed(3)})`; ctx.fillRect(fx + Math.cos(an) * r, fy - Math.sin(an) * r * 0.8 + a * a * 10 * sc, 1.6 * sc, 1.6 * sc); }
      const pg = ctx.createRadialGradient(fx, fy, 0, fx, fy, (3 + a * 12) * sc); pg.addColorStop(0, `rgba(230,214,176,${(0.7 * fade).toFixed(3)})`); pg.addColorStop(1, 'rgba(230,214,176,0)');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(fx + a * 6 * sc, fy - a * 6 * sc, (3 + a * 12) * sc, 0, 6.283); ctx.fill();
    } else if (f.kind === 'flashring') {
      const sc = Math.max(0.85, ppm / 2.3) * (0.6 + 0.6 * Math.max(0, (300 - (f.distM || 150)) / 250)), r = (2 + a * 10) * sc;
      ctx.strokeStyle = `rgba(255,246,214,${(0.9 * (1 - a)).toFixed(3)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(fx, fy, r, 0, 6.283); ctx.stroke();
      ctx.fillStyle = `rgba(255,250,230,${(0.8 * (1 - a)).toFixed(3)})`; ctx.beginPath(); ctx.arc(fx, fy, Math.max(1.2, 1.4 * sc * (1 - a)), 0, 6.283); ctx.fill();
    } else if (f.kind === 'trace') {
      // Bullet trace: the shock wake you see riding to the target. It comes up from under the
      // sight (the bore sits 2.6 in below it), crosses the line near 45 m, bends with the wind and
      // drops into the impact. Seen best through magnification, faint through a red dot.
      const el = S.t - f.t0, u = Math.min(1, el / f.tof), D = f.distM, fadeOut = el > f.tof ? 1 - (el - f.tof) / 0.12 : 1;
      if (fadeOut <= 0) continue;
      const lead = D * Math.pow(u, 0.92), tail = Math.max(35, lead - Math.max(45, D * 0.35));
      if (lead < 40) continue;
      const hAt = (r) => (f.long ? E.longRangeBallistics(r * 1.0936, f.mv, f.air || undefined).dropInches : -2.6 + 0.0708 * r - 0.000289 * r * r);
      const pt = (r) => { const k = r / D, hIn = hAt(r), arc = hIn / (0.01145 * r), arcD = hAt(D) / (0.01145 * D);
        const mx = f.ax + (f.ix - f.ax) * Math.pow(k, 1.5), my = f.ay + arc + (f.iy - f.ay - arcD) * k; return [cx - mx * ppm, cy - my * ppm]; };
      const N = 14, zoom = Math.max(0.85, ppm / 2.3);
      ctx.save(); ctx.lineCap = 'round';
      for (let i = 0; i < N; i++) { const r0 = tail + (lead - tail) * i / N, r1 = tail + (lead - tail) * (i + 1) / N, [x0, y0] = pt(r0), [x1, y1] = pt(r1);
        const age = (i + 1) / N, wPx = Math.max(1.2, (60 / r1) * 3.2 * zoom), al = f.alpha * fadeOut * age * age * (0.55 + 0.45 * Math.sin(el * 90 + i * 1.7));
        if (f.tracer) { const ta = fadeOut * age; ctx.strokeStyle = `rgba(255,70,30,${(ta * 0.5).toFixed(3)})`; ctx.lineWidth = wPx * 2.6; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.strokeStyle = `rgba(255,225,170,${ta.toFixed(3)})`; ctx.lineWidth = wPx; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); continue; }
        ctx.strokeStyle = `rgba(20,24,22,${(al * 0.35).toFixed(3)})`; ctx.lineWidth = wPx * 1.9; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.strokeStyle = `rgba(236,232,214,${(al * 0.55).toFixed(3)})`; ctx.lineWidth = wPx * 0.8; ctx.beginPath(); ctx.moveTo(x0 + wPx * 0.3, y0 - wPx * 0.3); ctx.lineTo(x1 + wPx * 0.3, y1 - wPx * 0.3); ctx.stroke(); }
      ctx.restore();
    } else if (f.kind === 'punch') { ctx.strokeStyle = `rgba(20,20,20,${0.8 * (1 - a)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(fx, fy, 4 + a * 12, 0, 6.283); ctx.stroke(); }
  }
}
// What your hands are doing, at the bottom of the view: the magazine falling out, a fresh one going in,
// a round flying out of the ejection port, and the shooters beside you firing at the edge of your eye.
function drawMag(x, y, rot, sc) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
  const g = ctx.createLinearGradient(-22, 0, 22, 0); g.addColorStop(0, '#1b1d1a'); g.addColorStop(0.5, '#3b3f39'); g.addColorStop(1, '#151714');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-20, -60); ctx.lineTo(18, -60); ctx.quadraticCurveTo(26, 0, 30, 58); ctx.lineTo(-10, 66); ctx.quadraticCurveTo(-16, 0, -20, -60); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-14 + i * 2, -40 + i * 26); ctx.lineTo(14 + i * 3, -40 + i * 26); ctx.stroke(); }
  ctx.fillStyle = '#c9a24a'; ctx.fillRect(-12, -70, 22, 10); ctx.fillStyle = '#b06a34'; ctx.beginPath(); ctx.moveTo(10, -70); ctx.lineTo(18, -65); ctx.lineTo(10, -60); ctx.fill();
  ctx.restore();
}
function drawHandsFx(w, h, inHand = false) {
  if (inHand) S.hfx.length = 0;   // the first person view shows the real thing
  S.hfx = S.hfx.filter((f) => S.t - f.t0 < 0.9); S.nbFlash = S.nbFlash.filter((f) => S.t - f.t0 < 0.9);
  for (const f of S.hfx) { const a = (S.t - f.t0);
    if (f.kind === 'magdrop') { const y = h * 0.86 + 60 * a + 900 * a * a; drawMag(w * 0.44 - a * 40, y, 0.25 + a * 2.2, 1.1); }
    else if (f.kind === 'magin') { const u = Math.min(1, a / 0.22), y = h + 90 - u * 120 + (u >= 1 ? (a - 0.22) * 400 : 0); if (a < 0.5) drawMag(w * 0.44, y, 0.05, 1.1);
      if (u >= 1 && a < 0.3) { ctx.fillStyle = f.seated ? 'rgba(143,214,148,0.9)' : 'rgba(242,169,59,0.9)'; ctx.font = '800 15px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(f.seated ? 'CLICK' : 'NOT LOCKED', w * 0.44, h - 50); ctx.textAlign = 'start'; } }
    else if (f.kind === 'eject') { if (a > 0.7) continue; const x = w * 0.62 + a * w * 0.5, y = h * 0.8 - Math.sin(a / 0.7 * Math.PI) * h * 0.22;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a * 14); ctx.fillStyle = '#e2bd62'; ctx.fillRect(-9, -3, 14, 6); if (f.live) { ctx.fillStyle = '#b8743c'; ctx.beginPath(); ctx.moveTo(5, -3); ctx.lineTo(12, 0); ctx.lineTo(5, 3); ctx.fill(); } ctx.restore(); }
    else if (f.kind === 'tapfx') { if (a > 0.25) continue; ctx.strokeStyle = `rgba(255,230,180,${0.6 * (1 - a / 0.25)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(w * 0.44, h - 30, 20 + a * 140, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
  }
  for (const f of S.nbFlash) { const a = (S.t - f.t0) / 0.9, x = f.side > 0 ? -10 : w + 10, y = h * 0.82;
    if (a < 0.08) { const k = 1 - a / 0.08, g = ctx.createRadialGradient(x, y, 0, x, y, 90); g.addColorStop(0, `rgba(255,236,190,${0.55 * k})`); g.addColorStop(1, 'rgba(255,170,80,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 90, 0, 6.283); ctx.fill(); }
    const g2 = ctx.createRadialGradient(x - f.side * a * 60, y - a * 80, 0, x - f.side * a * 60, y - a * 80, 30 + a * 70); g2.addColorStop(0, `rgba(205,196,182,${0.18 * (1 - a)})`); g2.addColorStop(1, 'rgba(205,196,182,0)');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(x - f.side * a * 60, y - a * 80, 30 + a * 70, 0, 6.283); ctx.fill(); }
}
// Muzzle flash and the puff of smoke that hangs in the low sun.
function drawMuzzle(w, h, scx, scy) {
  if (S.flash > 0.55) { const k = (S.flash - 0.55) / 0.45, mx = scx, my = scy + Math.min(w, h) * 0.34;
    const g = ctx.createRadialGradient(mx, my, 0, mx, my, 120 * k + 30); g.addColorStop(0, `rgba(255,250,220,${0.95 * k})`); g.addColorStop(0.25, `rgba(255,190,90,${0.7 * k})`); g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, 120 * k + 30, 0, 6.283); ctx.fill();
    ctx.strokeStyle = `rgba(255,230,170,${0.8 * k})`; ctx.lineWidth = 2; for (let i = 0; i < 6; i++) { const an = -Math.PI / 2 + (i - 2.5) * 0.45; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(an) * 90 * k, my + Math.sin(an) * 70 * k); ctx.stroke(); } }
}
function drawSmoke(w, h) {
  S.smoke = S.smoke.filter((p) => S.t - p.t0 < 1.8);
  for (const p of S.smoke) { const a = (S.t - p.t0) / 1.8, x = w * (0.5 + p.x * 0.1) + a * w * 0.18, y = h * 0.78 - a * h * 0.3, r = 18 + a * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(210,200,185,${0.22 * (1 - a)})`); g.addColorStop(1, 'rgba(210,200,185,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill(); }
}
// Night, dust and rain, laid over the range. The engine still decides every shot; this is what you can see.
const RAIN = Array.from({ length: 70 }, (_, i) => ({ x: (i * 0.6180339) % 1, s: 0.7 + ((i * 0.37) % 1) * 0.6, p: (i * 0.2718) % 1 }));
const DROPS = Array.from({ length: 9 }, (_, i) => ({ x: 0.2 + ((i * 0.6180339) % 1) * 0.6, y: 0.18 + ((i * 0.4142) % 1) * 0.5, r: 5 + ((i * 0.733) % 1) * 9, v: 0.004 + ((i * 0.31) % 1) * 0.01 }));
function drawConditions(w, h) {
  const c = G.cond; if (!c || c === 'clear') return;
  if (c === 'night') {
    // Dark, with a little moon. The muzzle flash lights the lane for an instant, then your night vision is gone for a second or two.
    const lit = Math.pow(S.flash, 0.6), al = Math.min(0.96, 0.84 - 0.62 * lit + 0.1 * (S.blind || 0) * (1 - lit));
    ctx.fillStyle = `rgba(3,6,16,${al.toFixed(3)})`; ctx.fillRect(0, 0, w, h);
    if (S.blind > 0.02) { const g = ctx.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h * 0.5, Math.min(w, h) * 0.5); g.addColorStop(0, `rgba(120,255,170,${(0.1 * S.blind).toFixed(3)})`); g.addColorStop(1, 'rgba(120,255,170,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
  } else if (c === 'dust') {
    const wn = windNow(), dir = wn >= 0 ? -1 : 1, sp = 0.05 + Math.abs(wn) / 160;
    ctx.fillStyle = 'rgba(196,164,112,0.2)'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { const u = (((S.t * sp * (0.7 + i * 0.25) + i * 0.31) % 1.6) - 0.3), x = dir > 0 ? u * w : (1 - u) * w, y = h * (0.3 + i * 0.16), rx = w * (0.5 + i * 0.1), ry = h * (0.16 + i * 0.03);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rx); g.addColorStop(0, `rgba(206,176,124,${0.2 + 0.05 * Math.sin(S.t * 0.7 + i)})`); g.addColorStop(1, 'rgba(206,176,124,0)');
      ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rx, 0, 6.283); ctx.fill(); ctx.restore(); }
  } else if (c === 'rain') {
    const wn = windNow(), slant = -wn * 1.4; ctx.fillStyle = 'rgba(40,52,66,0.2)'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(215,225,235,0.3)'; ctx.lineWidth = 1; ctx.beginPath();
    for (const r of RAIN) { const y = (((S.t * 1.7 * r.s + r.p) % 1)) * (h + 40) - 20, x = r.x * (w + 60) - 30 + slant * (y / h) * 6, L = 13 * r.s; ctx.moveTo(x, y); ctx.lineTo(x + slant * 0.55, y + L); }
    ctx.stroke();
    // Water on the glass: beads that creep down and smear what is behind them.
    for (const d of DROPS) { const y = ((d.y + S.t * d.v) % 0.75) * h, x = d.x * w, g = ctx.createRadialGradient(x - d.r * 0.3, y - d.r * 0.3, 0, x, y, d.r); g.addColorStop(0, 'rgba(235,242,250,0.34)'); g.addColorStop(0.7, 'rgba(160,175,190,0.14)'); g.addColorStop(1, 'rgba(20,28,36,0.22)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, d.r * 0.85, d.r, 0, 0, 6.283); ctx.fill(); }
  }
}
// A hot barrel: after a fast string, heat rises off it through the bottom of the sight picture. The engine
// is already opening the group with the same number (barrelHeat); this is what tells you why.
function drawBarrelHeat(w, h, scx, scy) {
  const k = Math.max(0, Math.min(1, (S.heat - 0.2) / 0.6)); if (k <= 0.01) return; const R = Math.min(w, h) * 0.3, t = S.t;
  ctx.save(); ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const bx = scx + (i - 4) * R * 0.16, ph = i * 1.9;
    for (const [col, off] of [['255,255,255', 0], ['40,36,30', 2.2]]) { ctx.strokeStyle = `rgba(${col},${(0.085 * k).toFixed(3)})`; ctx.lineWidth = 2.4; ctx.beginPath();
      for (let j = 0; j <= 10; j++) { const u = j / 10, y = scy + R * (0.95 - u * 0.95), x = bx + off + Math.sin(u * 7 + t * 5.5 + ph) * (3 + u * 9) * k + Math.sin(u * 17 - t * 9 + ph) * 2 * k; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke(); } }
  ctx.restore();
}
// Breath pause ring around the aiming mark.
function drawPauseRing(rx, ry, baseR) {
  const bs = E.breathState(S.phase), gasp = S.breath.exhausted > 0.01, r = baseR + 3.6 + bs.lungFill * 15;
  ctx.lineWidth = bs.inPause && !gasp ? 1.9 : 1.25; ctx.strokeStyle = gasp ? 'rgba(239,106,91,0.68)' : bs.inPause ? 'rgba(143,214,148,0.9)' : 'rgba(233,230,216,0.34)';
  ctx.beginPath(); ctx.arc(rx, ry, r, 0, 6.283); ctx.stroke();
}
const pulseTick = () => (S.pulseBeat ? S.pulseBeat.beat01 : 0) * (0.45 + 0.55 * Math.min(1, Math.max(0, (S.hr - 70) / 45)));
function drawRedDot(w, h, cx, cy, rx, ry) {
  // Both eyes open: the tube is a slim ring you half see through, and the whole range stays in view around it.
  const HR = Math.min(w, h) * 0.2, hx = rx - (rx - cx) * 0.05, hy = ry - (ry - cy) * 0.05;
  const gl = ctx.createRadialGradient(hx - HR * 0.4, hy - HR * 0.5, 0, hx, hy, HR); gl.addColorStop(0, 'rgba(160,210,230,0.07)'); gl.addColorStop(1, 'rgba(120,175,195,0.02)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(hx, hy, HR, 0, 6.283); ctx.fill();
  { const eg = ctx.createRadialGradient(hx, hy, HR * 0.72, hx, hy, HR); eg.addColorStop(0, 'rgba(0,0,0,0)'); eg.addColorStop(0.8, 'rgba(0,0,0,0.05)'); eg.addColorStop(1, 'rgba(0,0,0,0.22)'); ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(hx, hy, HR, 0, 6.283); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(hx, hy, HR, 0, 6.283); ctx.clip(); const cg = ctx.createLinearGradient(hx - HR, hy - HR, hx, hy - HR * 0.3); cg.addColorStop(0, 'rgba(190,120,255,0.10)'); cg.addColorStop(0.5, 'rgba(120,255,200,0.05)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = cg; ctx.lineWidth = HR * 0.22; ctx.beginPath(); ctx.arc(hx + HR * 0.12, hy + HR * 0.16, HR * 0.98, 3.5, 4.9); ctx.stroke(); ctx.restore(); }
  ctx.save(); ctx.beginPath(); ctx.arc(hx, hy, HR, 0, 6.283); ctx.clip(); ctx.fillStyle = 'rgba(14,15,13,0.34)';
  ctx.beginPath(); ctx.moveTo(hx - HR * 0.3, hy + HR); ctx.lineTo(hx - HR * 0.16, hy + HR * 0.72); ctx.lineTo(hx - HR * 0.15, hy + HR * 0.5); ctx.lineTo(hx - HR * 0.1, hy + HR * 0.5); ctx.lineTo(hx - HR * 0.085, hy + HR * 0.7);
  ctx.lineTo(hx - HR * 0.022, hy + HR * 0.7); ctx.lineTo(hx - HR * 0.018, hy + HR * 0.52); ctx.lineTo(hx + HR * 0.018, hy + HR * 0.52); ctx.lineTo(hx + HR * 0.022, hy + HR * 0.7);
  ctx.lineTo(hx + HR * 0.085, hy + HR * 0.7); ctx.lineTo(hx + HR * 0.1, hy + HR * 0.5); ctx.lineTo(hx + HR * 0.15, hy + HR * 0.5); ctx.lineTo(hx + HR * 0.16, hy + HR * 0.72); ctx.lineTo(hx + HR * 0.3, hy + HR); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.lineWidth = HR * 0.13; const rg = ctx.createLinearGradient(hx - HR, hy - HR, hx + HR, hy + HR); rg.addColorStop(0, 'rgba(42,44,39,0.8)'); rg.addColorStop(0.5, 'rgba(11,12,10,0.8)'); rg.addColorStop(1, 'rgba(26,27,24,0.8)'); ctx.strokeStyle = rg; ctx.beginPath(); ctx.arc(hx, hy, HR * 1.065, 0, 6.283); ctx.stroke();
  ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(74,78,69,0.8)'; ctx.beginPath(); ctx.arc(hx, hy, HR, 0, 6.283); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.beginPath(); ctx.arc(hx, hy, HR * 1.12, -2.6, -1.2); ctx.stroke();
  drawRifleTop(hx, hy, HR, h);
  const pt = pulseTick(), baseR = Math.max(1.8, E.RETICLES.red_dot.dot_moa / 2 * ppm), dotR = baseR * (1 + pt * 0.42), ryT = ry - pt * 1.3;
  drawPauseRing(rx, ryT, baseR);
  const halo = ctx.createRadialGradient(rx, ryT, dotR * 0.7, rx, ryT, dotR * (1.8 + pt * 0.5)); halo.addColorStop(0, `rgba(255,60,40,${(0.45 + pt * 0.35).toFixed(2)})`); halo.addColorStop(1, 'rgba(255,60,40,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(rx, ryT, dotR * (1.8 + pt * 0.5), 0, 6.283); ctx.fill();
  ctx.fillStyle = pt > 0.25 ? '#ff5947' : '#ff3323'; ctx.beginPath(); ctx.arc(rx, ryT, dotR, 0, 6.283); ctx.fill();
}
// The top of the rifle under the optic: the mount, the rail running back to you, the charging handle.
function drawRifleTop(hx, hy, HR, h, mount = true) {
  const y0 = hy + HR * 1.12, top = HR * 0.26, bot = HR * 0.62;
  let g = ctx.createLinearGradient(hx - bot, 0, hx + bot, 0); g.addColorStop(0, '#15171a'); g.addColorStop(0.35, '#2a2e33'); g.addColorStop(0.5, '#3a3f45'); g.addColorStop(0.65, '#262a2e'); g.addColorStop(1, '#101214');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(hx - top, y0); ctx.lineTo(hx + top, y0); ctx.lineTo(hx + bot, h); ctx.lineTo(hx - bot, h); ctx.closePath(); ctx.fill();
  // Picatinny slots, wider as they come toward you.
  for (let i = 0; i < 14; i++) { const u = i / 14, y = y0 + (h - y0) * Math.pow(u, 1.3), wd = top + (bot - top) * Math.pow(u, 1.3); if (y > h) break;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(hx - wd * 0.7, y, wd * 1.4, Math.max(1, 2 + u * 7)); ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(hx - wd * 0.7, y - 1, wd * 1.4, 1); }
  if (!mount) return;
  // Optic mount: a block under the tube with two cross bolts.
  g = ctx.createLinearGradient(0, hy + HR * 0.95, 0, y0 + HR * 0.12); g.addColorStop(0, '#2c3035'); g.addColorStop(1, '#121417');
  ctx.fillStyle = g; ctx.fillRect(hx - HR * 0.34, hy + HR * 0.98, HR * 0.68, HR * 0.24);
  ctx.fillStyle = '#4a5058'; for (const sx of [-0.2, 0.2]) { ctx.beginPath(); ctx.arc(hx + sx * HR, hy + HR * 1.1, HR * 0.035, 0, 6.283); ctx.fill(); }
  // Charging handle latch peeking out on the left, close to your face.
  ctx.fillStyle = '#1a1c1f'; ctx.fillRect(hx - bot * 1.05, h - HR * 0.18, bot * 0.5, HR * 0.1);
}
// Iron sights: the rear aperture a soft ring close to your eye, the front post sharp, the target beyond it.
// The top of the post is the aim point. The post is drawn at its real width (RETICLES.irons).
function drawIrons(w, h, cx, cy, rx, ry) {
  // Both eyes open: the rear aperture is a soft ghost ring close to your eye, not a tunnel. The range stays in view.
  const pt = pulseTick(), ryT = ry - pt * 1.3, R = Math.min(w, h) * 0.21, ax = rx - (rx - cx) * 0.08, ay = ry - (ry - cy) * 0.08;
  { const g = ctx.createRadialGradient(ax, ay, R * 0.8, ax, ay, R * 1.3); g.addColorStop(0, 'rgba(12,13,11,0)'); g.addColorStop(0.3, 'rgba(12,13,11,0.42)'); g.addColorStop(0.62, 'rgba(12,13,11,0.42)'); g.addColorStop(1, 'rgba(12,13,11,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ax, ay, R * 1.3, 0, 6.283); ctx.fill(); }
  // Front sight: a sharp post between two ears on a small block, a narrow neck, then the rail running back to you.
  const pw = Math.max(3, E.RETICLES.irons.post_width_moa * ppm * 0.5), gap = pw * 2.2, ear = pw * 0.75, yb = ryT + pw * 4.2, yn = ryT + R * 1.12;
  drawRifleTop(rx, ryT, R, h, false);
  const mg = ctx.createLinearGradient(rx - gap - ear * 2, 0, rx + gap + ear * 2, 0); mg.addColorStop(0, '#0c0d0e'); mg.addColorStop(0.45, '#25282b'); mg.addColorStop(0.55, '#2b2e32'); mg.addColorStop(1, '#0a0b0c');
  ctx.fillStyle = mg;
  ctx.beginPath(); ctx.moveTo(rx - pw * 1.5, yb + pw * 2); ctx.lineTo(rx + pw * 1.5, yb + pw * 2); ctx.lineTo(rx + R * 0.26, yn + 1); ctx.lineTo(rx - R * 0.26, yn + 1); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(rx - gap - ear * 1.6, yb); ctx.lineTo(rx + gap + ear * 1.6, yb); ctx.lineTo(rx + gap + ear * 1.2, yb + pw * 2.2); ctx.lineTo(rx - gap - ear * 1.2, yb + pw * 2.2); ctx.closePath(); ctx.fill();
  for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(rx + sg * gap, ryT - pw * 0.45); ctx.quadraticCurveTo(rx + sg * (gap + ear * 0.6), ryT - pw * 0.8, rx + sg * (gap + ear), ryT - pw * 0.2); ctx.lineTo(rx + sg * (gap + ear * 1.6), yb + 1); ctx.lineTo(rx + sg * (gap - ear * 0.1), yb + 1); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = '#0b0c0b'; ctx.beginPath(); ctx.moveTo(rx - pw / 2, ryT); ctx.lineTo(rx + pw / 2, ryT); ctx.lineTo(rx + pw * 0.58, yb + 1); ctx.lineTo(rx - pw * 0.58, yb + 1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(rx - pw / 2, ryT, pw, 1);
  drawPauseRing(rx, ryT - 2, 2);
}
const SCOPE = { on: false, hr: 0 };
function drawChevronOptic(w, h, cx, cy, rx, ry) {
  const R = E.RETICLES.chevron_bdc, HR = SCOPE.on ? SCOPE.hr : Math.min(w, h) * (inPlace() ? ZHR : 0.43), hx = cx + (rx - cx) * 0.3, hy = cy + (ry - cy) * 0.3;
  if (!SCOPE.on && inPlace()) { ctx.lineWidth = HR * 0.13; const rg = ctx.createLinearGradient(hx - HR, hy - HR, hx + HR, hy + HR); rg.addColorStop(0, '#3a3e38'); rg.addColorStop(0.45, '#0c0d0b'); rg.addColorStop(1, '#24271f'); ctx.strokeStyle = rg; ctx.beginPath(); ctx.arc(hx, hy, HR * 1.065, 0, 6.283); ctx.stroke(); drawRifleTop(hx, hy + HR * 0.06, HR, h); }
  else if (!SCOPE.on) { const big = Math.max(w, h) * 2.4; ctx.lineWidth = big; ctx.strokeStyle = '#050605'; ctx.beginPath(); ctx.arc(hx, hy, HR + big / 2, 0, 6.283); ctx.stroke(); }
  const kx = S.kick.x + S.nudge, ky = S.kick.y, sh = Math.min(1, Math.hypot(kx, ky) / 6);
  if (sh > 0.02) { const g = ctx.createRadialGradient(hx + kx * 9, hy - ky * 9, HR * (1 - 0.55 * sh), hx, hy, HR * 1.02); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.95)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hx, hy, HR, 0, 6.283); ctx.fill(); }
  ctx.lineWidth = 3; ctx.strokeStyle = '#1b1d19'; ctx.beginPath(); ctx.arc(hx, hy, HR, 0, 6.283); ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(hx, hy, HR - 1, 0, 6.283); ctx.clip();
  const pt = pulseTick(), ryT = ry - pt * 1.3;
  drawPauseRing(rx, ryT, Math.max(3, 0.7 * ppm));
  const P = (x, y) => [rx + x * ppm, ryT + y * ppm], base = R.chevron_base_moa / 2, leg = R.chevron_leg_moa, in200 = R.marks[1].drop, bot = R.marks[2].drop - 0.5;
  const poly = [[0, 0], [base, bot], [base - leg * 1.25, bot], [0, in200], [-(base - leg * 1.25), bot], [-base, bot]];
  ctx.shadowColor = `rgba(255,60,40,${(0.7 + pt * 0.3).toFixed(2)})`; ctx.shadowBlur = 6 + pt * 5; ctx.fillStyle = pt > 0.25 ? '#ff5c48' : '#ff3a26'; ctx.beginPath(); poly.forEach(([x, y], i) => { const [X, Y] = P(x, y); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = '#0c0d0b'; ctx.fillStyle = '#0c0d0b'; ctx.lineWidth = Math.max(1.2, 0.18 * ppm); const lastM = R.marks[R.marks.length - 1];
  ctx.beginPath(); ctx.moveTo(...P(0, R.marks[2].drop)); ctx.lineTo(...P(0, lastM.drop + 4)); ctx.stroke();
  // The lit tip of the post: the 300 m aim point, centered under the chevron and level with its base.
  // It is also what you put on the diamond at 25 m.
  { const tw = Math.max(1.6, 0.26 * ppm); ctx.save(); ctx.shadowColor = 'rgba(255,60,40,0.8)'; ctx.shadowBlur = 5; ctx.fillStyle = '#ff3a26';
    const [tx, ty] = P(0, R.marks[2].drop), [, by] = P(0, R.marks[2].drop + 1.6);
    ctx.beginPath(); ctx.moveTo(tx, ty - tw * 0.4); ctx.lineTo(tx + tw / 2, ty + tw * 0.6); ctx.lineTo(tx + tw / 2, by); ctx.lineTo(tx - tw / 2, by); ctx.lineTo(tx - tw / 2, ty + tw * 0.6); ctx.closePath(); ctx.fill(); ctx.restore(); }
  ctx.font = `600 ${Math.max(9, ppm * 1.1)}px "Barlow Condensed", sans-serif`;
  for (const m of R.marks) if (m.width > 0) { ctx.beginPath(); ctx.moveTo(...P(-m.width / 2, m.drop)); ctx.lineTo(...P(m.width / 2, m.drop)); ctx.stroke(); if ((m.m / 100) % 2 === 0) { const [X, Y] = P(m.width / 2 + 0.6, m.drop); ctx.fillText(String(m.m / 100), X, Y + 4); } }
  ctx.restore();
}

// ---------------------------------------------------------------- share
function challengeUrl(score, name) { const u = new URL(location.href); u.search = ''; u.searchParams.set('beat', String(score)); u.searchParams.set('by', name); return u.toString(); }
$('dShare').onclick = async () => {
  const r = G.result; if (!r) return;
  const cv = $('dCard'), fname = `holdtrace-${G.record ? G.key : 'practice'}-${r.code}.png`, url = challengeUrl(r.score, G.name);
  const blob = await new Promise((res) => cv.toBlob(res, 'image/png')); if (!blob) return;
  const file = new File([blob], fname, { type: 'image/png' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Holdtrace', text: `Beat ${G.name}: ${r.score}`, url }); $('dShare').textContent = 'Shared'; return; } } catch (err) { if (err && err.name === 'AbortError') return; }
  try { const dl = await cap('downloads'); if (dl) { await dl.save({ filename: fname, data: blob }); $('dShare').textContent = 'Saved'; return; } } catch (_) {}
  const a = document.createElement('a'), obj = URL.createObjectURL(blob); a.href = obj; a.download = fname; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(obj), 3000);
  $('dShare').textContent = 'Saved picture';
};
$('dChallengeBtn').onclick = async () => {
  const r = G.result; if (!r) return; const url = challengeUrl(r.score, G.name), title = `Beat ${G.name}: ${r.score}`;
  const grid = E.shareGrid(G.course, G.hits, { key: G.record ? G.key : E.dailyKey(), score: r.score, record: !!G.record }).text;
  try { if (navigator.share) { await navigator.share({ title, text: `${grid}\n${title}`, url }); $('dChallengeBtn').textContent = 'Challenge sent'; return; } } catch (err) { if (err && err.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${grid}\n${title}\n${url}`); $('dChallengeBtn').textContent = 'Grid and link copied'; } catch (_) { $('dChallengeBtn').textContent = url; }
};

// ---------------------------------------------------------------- boot
rebuild(); showMenu(); requestAnimationFrame(frame);

// Test hooks (tools/holdtrace/robot.py).
window.__LAB = { zlane, cutaway, get ppm() { return ppm; }, brassPile, S, E, G, fpv, rangeday, rideout, dayBeats, startRangeDay, readGroup, offerWalk, setPad, setPosition, startLab, startDrill, startFree, setFreeDist, showFreeResult, whycam, startUnload, reachForMag, pulse, upTargets, get stats() { return stats; }, windNow, startGame, startRun: () => { if (G.mode === 'zero') { S.pending = null; endZero(); } }, finish, doStep, classify, get padMode() { return padMode; }, get steps() { return steps.slice(stepIdx); },
  audio, info: () => ({ ppm, needPx: Math.ceil(slideNeed() * S.track.lengthPx * 0.48), inPause: E.breathState(S.phase).inPause, lastPress, pending: S.pending ? S.pending.c.call : null,
    rounds: S.zero ? S.zero.roundsFired : 0, kick: Math.hypot(S.kick.x, S.kick.y), shots: G.shots, group: S.group.length, mode: G.mode, pad: padMode }) };
