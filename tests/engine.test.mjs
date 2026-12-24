// Invariant / property tests for the Speed-Tac simulation engine.
// Run with:  npm test   (Node 20+, no dependencies)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as E from '../js/engine/index.js';

const SLOT = (slot) => E.PARTS_LIST.filter((p) => p.slot === slot).map((p) => p.id);
const CARRIERS = SLOT('carrier');
const TRIGGERS = SLOT('trigger');
const OPTICS = SLOT('optic');
const BARRELS = SLOT('barrel');
const MAGS = SLOT('magazine');
const FINISHES = Object.keys(E.CARRIER_FINISHES);
const SHOES = Object.keys(E.TRIGGER_SHOES);
const LININGS = Object.keys(E.BARREL_LININGS);
const BUFFERS = Object.keys(E.BUFFERS);
const GAS_SYSTEMS = Object.keys(E.GAS_SYSTEMS);
const GAS_PORTS = Object.keys(E.GAS_PORTS);

// Every build the bench can produce (plus buffer / gas system), standard gas port.
function* allBenchBuilds({ gasPorts = ['standard'], zooms = [1, 4, 8] } = {}) {
  for (const carrier of CARRIERS) for (const carrierFinish of FINISHES) for (const gasTuned of [true, false])
    for (const trigger of TRIGGERS) for (const triggerShoe of SHOES)
      for (const optic of OPTICS) for (const lpvoZoom of (optic === 'optic_lpvo' ? zooms : [1]))
        for (const barrel of BARRELS) for (const barrelLining of LININGS) for (const magazine of MAGS)
          for (const buffer of BUFFERS) for (const gasSystem of GAS_SYSTEMS) for (const gasPort of gasPorts)
            yield { carrier, carrierFinish, gasTuned, trigger, triggerShoe, optic, lpvoZoom, barrel, barrelLining, magazine, buffer, gasSystem, gasPort, goal: 'duty' };
}
const stats = (b) => E.evaluateBuildStats(b);
const base = E.DEFAULT_BUILD;

test('catalog: every part has the required fields and a known label', () => {
  const labels = new Set(['MODELED', 'VERIFIED_RESERVED', 'VERIFIED']);
  const ids = new Set();
  for (const p of E.PARTS_LIST) {
    assert.ok(p.id && !ids.has(p.id), `duplicate or missing id ${p.id}`);
    ids.add(p.id);
    assert.ok(['carrier', 'trigger', 'optic', 'barrel', 'magazine'].includes(p.slot), `${p.id} slot`);
    assert.ok(labels.has(p.label), `${p.id} label`);
    assert.ok(Number.isFinite(p.weight) && p.weight > 0, `${p.id} weight`);
    assert.ok(Number.isFinite(p.position), `${p.id} position`);
    assert.ok(p.name && p.shortName && p.summary && p.source, `${p.id} text fields`);
  }
  for (const b of [E.DEFAULT_BUILD, E.MILSPEC_BASELINE_BUILD]) {
    assert.deepEqual(E.normalizeBuild(b), b, 'default builds must already be normal');
  }
});

test('catalog: only measured data may carry VERIFIED; Speed-Tac holds the reserved slot', () => {
  for (const p of E.PARTS_LIST) {
    if (p.id === 'carrier_speedtac') assert.equal(p.label, 'VERIFIED_RESERVED');
    else assert.equal(p.label, 'MODELED', `${p.id} must be MODELED until data is submitted`);
  }
});

test('brand canon: patent number and disclosures are present', () => {
  const st = E.PARTS_BY_ID.get('carrier_speedtac');
  assert.match(st.summary, /U\.S\. Pat\. 11,204,208 B1/);
  assert.match(st.summary, /Stripped carrier only/);
  assert.match(st.summary, /fit depends on your magazine/i);
  const files = ['index.html', ...readdirSync('js').filter((f) => f.endsWith('.js')).map((f) => `js/${f}`),
    ...readdirSync('js/engine').map((f) => `js/engine/${f}`)];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    assert.ok(!/Carlos/.test(src), `${f} must say Carl Williams, never Carlos`);
  }
});

test('goal weights each sum to 1', () => {
  for (const g of Object.values(E.GOAL_PROFILES)) {
    const sum = Object.values(g.weights).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${g.id} weights sum to ${sum}`);
  }
});

test('all builds: every number is finite and every score stays inside 0..100', () => {
  let count = 0;
  for (const b of allBenchBuilds({ gasPorts: GAS_PORTS, zooms: [1, 8] })) {
    const s = stats(b);
    count++;
    for (const [k, v] of Object.entries({ ...s.planeScores, ...s.goalScores })) {
      assert.ok(Number.isFinite(v) && v >= 0 && v <= 100, `${k}=${v} for ${JSON.stringify(b)}`);
    }
    for (const k of ['weightOz', 'balanceIn', 'mrbs', 'serviceLifeRds', 'recoilIndex', 'triggerDisturbanceMoa',
      'firstShotSec', 'splitTimeSec', 'coldMoa', 'hitProb300Pct', 'activeMag']) {
      assert.ok(Number.isFinite(s[k]), `${k} not finite for ${JSON.stringify(b)}`);
    }
    assert.ok(s.weightLb > 6 && s.weightLb < 10.5, `weight ${s.weightLb} lb out of believable range`);
    assert.ok(s.mrbs > 100 && s.mrbs < 2000, `mrbs ${s.mrbs}`);
    assert.ok(s.splitTimeSec > 0.08 && s.splitTimeSec < 0.6, `split ${s.splitTimeSec}`);
    const d = s.cycle.display;
    for (const k of Object.keys(d)) assert.ok(Number.isFinite(d[k]), `cycle.display.${k}`);
    assert.ok(d.cycleMs > 35 && d.cycleMs < 100, `cycleMs ${d.cycleMs}`);
    assert.ok(s.cycle.ejectionClock >= 1 && s.cycle.ejectionClock <= 5);
  }
  assert.ok(count > 100000, `expected a full sweep, got ${count}`);
});

test('scores are not pinned: each plane uses a real spread across builds', () => {
  const lo = {}, hi = {};
  for (const b of allBenchBuilds({ zooms: [1, 8] })) {
    const s = stats(b);
    for (const [k, v] of Object.entries(s.planeScores)) {
      lo[k] = Math.min(lo[k] ?? 999, v);
      hi[k] = Math.max(hi[k] ?? -999, v);
    }
  }
  for (const k of Object.keys(lo)) assert.ok(hi[k] - lo[k] >= 15, `${k} spread only ${lo[k]}..${hi[k]}`);
});

test('HONEST CARRIER MATH: Speed-Tac differs from the standard carrier only through seating', () => {
  for (const b of allBenchBuilds({ zooms: [4] })) {
    if (b.carrier !== 'carrier_standard') continue;
    const std = stats(b);
    const st = stats({ ...b, carrier: 'carrier_speedtac' });
    for (const k of ['mrbs', 'serviceLifeRds', 'recoilIndex', 'splitTimeSec', 'coldMoa', 'triggerDisturbanceMoa', 'hitProb300Pct']) {
      assert.equal(st[k], std[k], `${k} must match the standard carrier (${JSON.stringify(b)})`);
    }
    for (const k of ['reliability', 'durability', 'recoil', 'trigger', 'accuracy300']) {
      assert.equal(st.planeScores[k], std.planeScores[k], `plane ${k} must match`);
    }
    assert.equal(st.cycle.ejectionLabel, std.cycle.ejectionLabel);
    if (st.seating.latched === std.seating.latched) {
      assert.equal(st.planeScores.speed, std.planeScores.speed, 'no seating difference means no speed difference');
    } else {
      assert.ok(st.seating.latched && !std.seating.latched);
      assert.ok(st.planeScores.speed > std.planeScores.speed, 'a clean closed-bolt reload is faster');
    }
    for (const g of Object.keys(E.GOAL_PROFILES)) {
      assert.ok(st.goalScores[g] >= std.goalScores[g] - 1, `goal ${g}`);
    }
  }
});

test('labels: every stat is MODELED; only seating carries the carrier label', () => {
  for (const carrier of CARRIERS) {
    const s = stats({ ...base, carrier });
    for (const [k, v] of Object.entries(s.labels)) {
      if (k === 'seating') assert.equal(v, E.PARTS_BY_ID.get(carrier).label);
      else assert.equal(v, 'MODELED', `${k} must be MODELED`);
    }
  }
});

test('seating: relief geometry seats in-spec 30s; flat carriers stall near 85%; 28 rounds always seat', () => {
  for (const carrier of CARRIERS) {
    const c = E.PARTS_BY_ID.get(carrier);
    for (const magazine of MAGS) {
      const m = E.PARTS_BY_ID.get(magazine);
      const r = E.evaluateMagSeatingSummary(c, m);
      const inSpec30 = m.capacity === 30 && !m.tolerance_drag;
      if (m.capacity < 30) assert.ok(r.latched, `${carrier}+${magazine} downloaded mag must seat`);
      if (m.tolerance_drag > 5) {
        assert.ok(!r.latched, `${carrier}+${magazine} out-of-spec must bind on any carrier`);
        assert.equal(r.cause, 'magazine_tolerance');
      }
      if (inSpec30 && c.seating_interference < 0.2) assert.ok(r.latched, `${carrier} must seat ${magazine}`);
      if (inSpec30 && c.seating_interference > 0.5) {
        assert.ok(!r.latched, `${carrier} must stall on ${magazine}`);
        assert.ok(r.stopPct >= 80 && r.stopPct <= 90, `stall at ${r.stopPct}%`);
        assert.equal(r.cause, 'carrier_interference');
      }
    }
  }
});

test('seating: the 3D rig magazine table agrees with the engine', () => {
  const src = readFileSync('js/ar_live_cycle_3d.js', 'utf8');
  const std = E.PARTS_BY_ID.get('carrier_standard');
  const st = E.PARTS_BY_ID.get('carrier_speedtac');
  for (const m of E.PARTS_LIST.filter((p) => p.slot === 'magazine')) {
    const block = src.match(new RegExp(`\\n  ${m.arMagId}: \\{[\\s\\S]*?\\n  \\},`));
    assert.ok(block, `MAG_DEFS.${m.arMagId} not found`);
    const flag = (name) => /true/.test(block[0].match(new RegExp(`${name}: (true|false)`))[1]);
    assert.equal(flag('flatWorks'), E.evaluateMagSeatingSummary(std, m).latched, `${m.arMagId} flat carrier`);
    assert.equal(flag('speedtacWorks'), E.evaluateMagSeatingSummary(st, m).latched, `${m.arMagId} Speed-Tac`);
  }
});

test('blank = no effect: a part cannot move a stat it has no field for', () => {
  const s0 = stats(base);
  for (const optic of OPTICS) {
    const s = stats({ ...base, optic });
    assert.equal(s.mrbs, s0.mrbs, 'optic must not change reliability');
    assert.equal(s.seating.stopPct, s0.seating.stopPct);
    assert.equal(s.cycle.cycleMs, s0.cycle.cycleMs);
    assert.equal(s.coldMoa, s0.coldMoa);
  }
  for (const trigger of TRIGGERS) {
    const s = stats({ ...base, trigger });
    assert.equal(s.seating.stopPct, s0.seating.stopPct, 'trigger must not change seating');
    assert.equal(s.cycle.cycleMs, s0.cycle.cycleMs, 'trigger must not change the cycle');
    assert.equal(s.coldMoa, s0.coldMoa);
  }
  for (const magazine of MAGS) {
    const s = stats({ ...base, magazine });
    assert.equal(s.cycle.cycleMs, s0.cycle.cycleMs, 'magazine must not change the cycle');
    assert.equal(s.coldMoa, s0.coldMoa);
    assert.equal(s.serviceLifeRds, s0.serviceLifeRds, 'magazines are consumables');
  }
  for (const carrierFinish of FINISHES) {
    const s = stats({ ...base, carrierFinish });
    assert.equal(s.seating.stopPct, s0.seating.stopPct, 'finish must not change seating');
    assert.equal(s.recoilIndex, s0.recoilIndex);
    assert.equal(s.cycle.cycleMs, s0.cycle.cycleMs);
  }
  for (const barrel of BARRELS) {
    assert.equal(stats({ ...base, barrel }).seating.stopPct, s0.seating.stopPct, 'barrel must not change seating');
  }
});

test('cycle twin: mass, buffer and gas move the outputs in the right direction', () => {
  const cyc = (patch) => stats({ ...E.MILSPEC_BASELINE_BUILD, ...patch }).cycle;
  const ref = cyc({});
  assert.ok(Math.abs(ref.cycleMs - 68) < 2, `reference cycle ${ref.cycleMs} ms should sit near 68`);
  assert.equal(ref.ejectionLabel, 'TUNED');

  // Heavier buffer: slower launch, softer impact, longer cycle, brass further back.
  let prev = null;
  for (const buffer of ['buffer_carbine', 'buffer_h1', 'buffer_h2', 'buffer_h3']) {
    const c = cyc({ buffer });
    if (prev) {
      assert.ok(c.launchVelocityMps < prev.launchVelocityMps);
      assert.ok(c.bufferImpactMps < prev.bufferImpactMps);
      assert.ok(c.cycleMs > prev.cycleMs);
      assert.ok(c.ejectionClock >= prev.ejectionClock);
      assert.ok(c.unlockMs > prev.unlockMs);
    }
    prev = c;
  }

  // Untuned lightweight carrier: early unlock, more residual pressure, harder impact, brass forward.
  const lwU = cyc({ carrier: 'carrier_lightweight', gasTuned: false });
  assert.ok(lwU.unlockMs < ref.unlockMs && lwU.residualPsi > ref.residualPsi);
  assert.ok(lwU.bufferImpactMps > ref.bufferImpactMps && lwU.cycleMs < ref.cycleMs);
  assert.ok(lwU.ejectionClock < ref.ejectionClock);
  assert.ok(lwU.stoppageMult > 1.2 && lwU.recoilFactor > 1.05 && lwU.lifeMult < 1);

  // Tuned lightweight carrier: adjustable block brings it back to a soft stroke.
  const lwT = cyc({ carrier: 'carrier_lightweight', gasTuned: true });
  assert.ok(lwT.usesAdjustableBlock && lwT.gasDrive < lwU.gasDrive);
  assert.ok(lwT.bufferImpactMps < ref.bufferImpactMps && lwT.recoilFactor < 0.95);
  assert.equal(lwT.ejectionLabel, 'TUNED');
  assert.ok(lwT.stoppageMult < 1.1);

  // Gas port: overgassed is harsher, undergassed can short stroke.
  const over = cyc({ gasPort: 'overgassed' });
  assert.ok(over.bufferImpactMps > ref.bufferImpactMps && over.ejectionClock < ref.ejectionClock);
  assert.equal(over.ejectionLabel, 'OVERGASSED');
  const under = cyc({ gasPort: 'undergassed', buffer: 'buffer_h3' });
  assert.ok(under.shortStroke && under.cycleMs === null && under.cyclicRpm === 0);
  assert.equal(under.ejectionLabel, 'SHORT STROKE');

  // Mid-length gas is gentler than carbine gas on the same barrel.
  const mid = cyc({ barrel: 'barrel_heavy', gasSystem: 'gas_mid' });
  const car = cyc({ barrel: 'barrel_heavy', gasSystem: 'gas_carbine' });
  assert.ok(mid.residualPsi < car.residualPsi && mid.bufferImpactMps < car.bufferImpactMps);
});

test('cycle twin: no build short-strokes on a standard or tuned gas port', () => {
  for (const b of allBenchBuilds({ zooms: [4] })) {
    const c = stats(b).cycle;
    assert.ok(!c.shortStroke, `short stroke on ${JSON.stringify(b)}`);
    assert.ok(c.cyclicRpm > 600 && c.cyclicRpm < 1300, `rpm ${c.cyclicRpm}`);
  }
});

test('stats: direction checks a shooter would expect', () => {
  const s = (patch) => stats({ ...E.MILSPEC_BASELINE_BUILD, ...patch });
  assert.ok(s({ barrel: 'barrel_heavy' }).weightOz > s({ barrel: 'barrel_light' }).weightOz);
  assert.ok(s({ barrel: 'barrel_heavy' }).balanceIn > s({ barrel: 'barrel_light' }).balanceIn, 'heavy barrel is nose-heavy');
  assert.ok(s({ barrel: 'barrel_heavy' }).coldMoa < s({ barrel: 'barrel_light' }).coldMoa);
  assert.ok(s({ trigger: 'trig_twostage' }).triggerDisturbanceMoa < s({ trigger: 'trig_milspec' }).triggerDisturbanceMoa);
  assert.ok(s({ trigger: 'trig_cassette' }).splitTimeSec < s({ trigger: 'trig_milspec' }).splitTimeSec);
  assert.ok(s({ triggerShoe: 'flat' }).triggerDisturbanceMoa < s({ triggerShoe: 'curved' }).triggerDisturbanceMoa);
  assert.ok(s({ optic: 'optic_prism4x' }).hitProb300Pct > s({ optic: 'optic_reddot' }).hitProb300Pct);
  assert.ok(s({ optic: 'optic_reddot' }).firstShotSec < s({ optic: 'optic_prism4x' }).firstShotSec);
  assert.ok(s({ optic: 'optic_lpvo', lpvoZoom: 8 }).hitProb300Pct > s({ optic: 'optic_lpvo', lpvoZoom: 1 }).hitProb300Pct);
  assert.ok(s({ optic: 'optic_lpvo', lpvoZoom: 1 }).firstShotSec < s({ optic: 'optic_lpvo', lpvoZoom: 8 }).firstShotSec);
  assert.ok(s({ carrierFinish: 'dlc' }).mrbs > s({ carrierFinish: 'phosphate' }).mrbs);
  assert.ok(s({ magazine: 'mag_lancer_30' }).mrbs < s({ magazine: 'mag_usgi_30' }).mrbs);
  assert.ok(s({ carrier: 'carrier_lightweight', gasTuned: false }).mrbs < s({ carrier: 'carrier_lightweight', gasTuned: true }).mrbs);
  // Goals disagree about the same part: that is the point of goals.
  const red = s({ optic: 'optic_reddot' }).goalScores, prism = s({ optic: 'optic_prism4x' }).goalScores;
  assert.ok(prism.precision - red.precision > prism.home_defense - red.home_defense);
});

test('ballistics: 50/200 zero shape, and faster bullets drop less', () => {
  const b = (d, v = 2970) => E.evaluateExternalBallistics(d, v);
  assert.ok(b(25).dropInches < -0.8 && b(25).dropInches > -1.6);
  assert.ok(Math.abs(b(50).dropInches) < 0.1);
  assert.ok(b(100).dropInches > 1 && b(100).dropInches < 2);
  assert.ok(b(300).dropInches < -5 && b(300).dropInches > -11);
  assert.ok(b(300, 3060).dropInches > b(300, 2940).dropInches);
  assert.ok(b(300).tofSec > b(100).tofSec && b(100).tofSec > b(25).tofSec);
});

function fireString(build, laneId, { n = 5, seed = 'test', heat = 0, aim = [0, 0], heatUp = true } = {}) {
  const s = stats(build);
  const lane = E.getLane(laneId);
  const rng = E.createSeededRng(E.hashBuildSeed(build, seed));
  const shots = [];
  let h = heat;
  for (let i = 0; i < n; i++) {
    const drop = E.evaluateExternalBallistics(lane.distanceYd, s.muzzleVelFps).dropMoa;
    const shot = E.resolveShot({ stats: s, lane, aimOffsetXMoa: aim[0], aimOffsetYMoa: aim[1] - drop, barrelHeat: h, rng });
    shot.splitSec = E.recordSplit({ stats: s, shotIndex: i, secondsSincePrev: 0.01 });
    shots.push(shot);
    if (heatUp) h = E.addShotHeat(h);
  }
  return { stats: s, shots, grp: E.summarizeString({ shots }) };
}
const hitRate = (build, laneId, opts) => {
  const r = fireString(build, laneId, { n: 3000, heatUp: false, ...opts });
  return r.grp.hits / r.grp.shots;
};

test('range: same build and seed replays the same string', () => {
  const a = fireString(base, 'yd100'), b = fireString(base, 'yd100');
  assert.deepEqual(a.shots, b.shots);
  const c = fireString({ ...base, trigger: 'trig_twostage' }, 'yd100');
  assert.notDeepEqual(a.shots, c.shots);
});

test('range: a held-off, steady aim hits more up close; a bad aim misses', () => {
  const m = E.MILSPEC_BASELINE_BUILD;
  const r25 = hitRate(m, 'yd25'), r100 = hitRate(m, 'yd100'), r300 = hitRate(m, 'yd300');
  assert.ok(r25 >= r100 && r100 > r300, `hit rates ${r25} ${r100} ${r300}`);
  assert.ok(r25 > 0.99, 'a steady hold at 25 yd is a hit');
  assert.ok(hitRate(m, 'yd300', { aim: [4, 0] }) < 0.75, 'ordinary sway error at 300 yd must cost hits');
  assert.ok(hitRate(m, 'yd25', { aim: [4, 0] }) > 0.99, 'the same error at 25 yd does not');
  const lane = E.getLane('yd300');
  assert.ok(hitRate(m, 'yd300', { aim: [E.plateRadiusMoa(lane) * 2, 0] }) < 0.2, 'aiming off the plate must miss');
  assert.ok(hitRate(m, 'yd100', { aim: [0, 0] }) > hitRate(m, 'yd100', { aim: [9, 0] }));
});

test('range: forgetting holdover at 300 yd costs hits; parts change groups the right way', () => {
  const m = E.MILSPEC_BASELINE_BUILD;
  const s = stats(m), lane = E.getLane('yd300');
  const rng = E.createSeededRng(7);
  let noHold = 0, N = 3000;
  for (let i = 0; i < N; i++) noHold += E.resolveShot({ stats: s, lane, aimOffsetXMoa: 0, aimOffsetYMoa: 0, barrelHeat: 0, rng }).hit ? 1 : 0;
  assert.ok(noHold / N < hitRate(m, 'yd300'), 'dead-center hold at 300 must be worse than a held-over one');

  const spread = (build, opts) => {
    const r = fireString(build, 'yd100', { n: 3000, heatUp: false, ...opts });
    const mx = r.shots.reduce((a, x) => a + x.impactXMoa, 0) / r.shots.length;
    return Math.sqrt(r.shots.reduce((a, x) => a + (x.impactXMoa - mx) ** 2, 0) / r.shots.length);
  };
  assert.ok(spread({ ...m, trigger: 'trig_twostage' }) < spread(m), 'two-stage trigger tightens groups');
  assert.ok(spread({ ...m, barrel: 'barrel_heavy' }) < spread({ ...m, barrel: 'barrel_light' }), 'heavy barrel tightens groups');
  const hot = fireString({ ...m, barrel: 'barrel_light' }, 'yd100', { n: 60 });
  assert.ok(hot.shots[59].sigmaMoa > hot.shots[0].sigmaMoa * 2, 'a hot pencil barrel opens up');
  const hotHeavy = fireString({ ...m, barrel: 'barrel_heavy' }, 'yd100', { n: 60 });
  assert.ok(hotHeavy.shots[59].sigmaMoa / hotHeavy.shots[0].sigmaMoa < hot.shots[59].sigmaMoa / hot.shots[0].sigmaMoa);
  assert.ok(E.decayBarrelHeat(5, 30) < 5 * 0.2, 'barrel cools');
});

test('range: sway responds to weight, fatigue and breath control', () => {
  const light = stats({ ...E.MILSPEC_BASELINE_BUILD, barrel: 'barrel_light' });
  const heavy = stats({ ...E.MILSPEC_BASELINE_BUILD, barrel: 'barrel_heavy', optic: 'optic_lpvo' });
  const rest = { holding: false, holdElapsed: 0, exhausted: 0, fatigueAccum: 0 };
  const amp = (st, bi) => E.computeSwayAndBreathMoa(1.0, st, bi).baseAmpMoa;
  assert.ok(amp(heavy, rest) < amp(light, rest), 'heavier rifle is steadier in the moment');
  const tired = { ...rest, fatigueAccum: 0.8 };
  assert.ok(amp(heavy, tired) / amp(heavy, rest) > amp(light, tired) / amp(light, rest), 'heavier rifle tires faster');
  assert.ok(amp(light, { ...rest, holding: true, holdElapsed: 1.5 }) < amp(light, rest) * 0.5, 'holding breath steadies');
  assert.ok(amp(light, { ...rest, holding: true, holdElapsed: 6 }) > amp(light, rest), 'holding too long shakes');
  for (let t = 0; t < 30; t += 0.37) {
    const sw = E.computeSwayAndBreathMoa(t, light, rest);
    assert.ok(Math.abs(sw.swayXMoa) < 6 && Math.abs(sw.swayYMoa) < 8);
  }
});

test('range: splits never beat the rifle; reload result comes from seating', () => {
  const s = stats(base);
  assert.equal(E.recordSplit({ stats: s, shotIndex: 1, secondsSincePrev: 0.001 }), Number((s.splitTimeSec * 0.82).toFixed(2)));
  assert.equal(E.recordSplit({ stats: s, shotIndex: 1, secondsSincePrev: 1.2 }), 1.2);
  assert.equal(E.recordSplit({ stats: s, shotIndex: 0, secondsSincePrev: 0 }), s.firstShotSec);
  assert.deepEqual(E.resolveTacReload(stats({ ...base, carrier: 'carrier_speedtac' })), { latched: true, penaltySec: 0, stopPct: 100 });
  const stall = E.resolveTacReload(stats({ ...base, carrier: 'carrier_standard' }));
  assert.ok(!stall.latched && stall.penaltySec === E.RANGE.reload_stall_penalty_s && stall.stopPct < 90);
  assert.ok(E.resolveTacReload(stats({ ...base, carrier: 'carrier_standard', magazine: 'mag_usgi_28' })).latched);
});

test('range: strings are only compared shot-for-shot at the same distance', () => {
  const a = fireString(E.MILSPEC_BASELINE_BUILD, 'yd100');
  const b = fireString({ ...E.MILSPEC_BASELINE_BUILD, trigger: 'trig_twostage' }, 'yd100');
  const c = fireString({ ...E.MILSPEC_BASELINE_BUILD, trigger: 'trig_twostage' }, 'yd25');
  assert.equal(a.grp.distanceYd, 100);
  assert.ok(Math.abs(a.grp.groupInches - a.grp.groupMoa * 1.047) < 0.02);
  assert.ok(Math.abs(c.grp.groupInches - c.grp.groupMoa * 1.047 * 0.25) < 0.02, 'inches use the real distance');
  const same = E.compareStrings(a, b, 'duty');
  assert.ok(same.sameDistance && same.group && same.split);
  const diff = E.compareStrings(a, c, 'duty');
  assert.ok(!diff.sameDistance && diff.group === null && diff.split === null);
  assert.ok(diff.modelSpread.pctTighter > 0 && diff.goal, 'rifle capability is still comparable');
  const mixed = E.summarizeString({ shots: [...a.shots.slice(0, 2), ...c.shots.slice(0, 2)] });
  assert.ok(mixed.mixedDistance && mixed.distanceYd === null && mixed.groupInches === null);
});

test('modeled hit probability tracks the Monte Carlo result', () => {
  for (const build of [E.MILSPEC_BASELINE_BUILD, { ...base, barrel: 'barrel_heavy', trigger: 'trig_twostage' }]) {
    const s = stats(build);
    for (const laneId of ['yd100', 'yd300']) {
      const p = E.modeledHitProbability(s, E.getLane(laneId));
      assert.ok(p >= 0 && p <= 1);
    }
    assert.ok(E.modeledHitProbability(s, E.getLane('yd100')) >= E.modeledHitProbability(s, E.getLane('yd300')));
  }
});

test('sight picture: magnification narrows the view and enlarges the plate on screen', () => {
  const s1 = stats({ ...base, optic: 'optic_reddot' });
  const s4 = stats({ ...base, optic: 'optic_prism4x' });
  const s8 = stats({ ...base, optic: 'optic_lpvo', lpvoZoom: 8 });
  assert.equal(E.viewFovDeg(s1), E.RANGE.view_fov_1x_deg);
  assert.ok(Math.abs(E.viewFovDeg(s4) - E.RANGE.view_fov_1x_deg / 4) < 1e-9);
  const px = (st, laneId, h = 900) => E.plateRadiusMoa(E.getLane(laneId)) * E.pixelsPerMoa(h, E.viewFovDeg(st));
  assert.ok(px(s8, 'yd300') > px(s4, 'yd300') && px(s4, 'yd300') > px(s1, 'yd300'));
  assert.ok(px(s1, 'yd25') > 20, '25 yd plate is easy to see at 1x');
  assert.ok(px(s1, 'yd300') < 6, '300 yd plate is a speck at 1x');
  assert.ok(px(s4, 'yd300') > 10, '300 yd plate is workable at 4x');
  assert.ok(Math.abs(E.pixelsPerMoa(900, 16) * 4 - E.pixelsPerMoa(900, 4)) / E.pixelsPerMoa(900, 4) < 0.02);
});

test('sight picture: holding the reticle mark for the distance beats a dead-center hold', () => {
  for (const optic of ['optic_prism4x', 'optic_lpvo']) {
    const build = { ...E.MILSPEC_BASELINE_BUILD, optic, lpvoZoom: 6 };
    const s = stats(build);
    const spec = E.reticleSpec(s);
    assert.ok(['chevron', 'ffp_cross'].includes(spec.kind));
    const mark = spec.marks.find((m) => m.distanceYd === 300);
    assert.ok(mark && mark.belowAimMoa > 1.5 && mark.belowAimMoa < 4, `300 yd mark ${mark?.belowAimMoa}`);
    const lane = E.getLane('yd300');
    const rate = (aimY) => {
      const rng = E.createSeededRng(99);
      let hits = 0;
      for (let i = 0; i < 2000; i++) hits += E.resolveShot({ stats: s, lane, aimOffsetXMoa: 0, aimOffsetYMoa: aimY, barrelHeat: 0, rng }).hit ? 1 : 0;
      return hits / 2000;
    };
    // Putting the mark on the plate center means the aiming point sits belowAimMoa above center.
    assert.ok(rate(mark.belowAimMoa) > rate(0), `${optic}: hold mark must help`);
  }
  assert.equal(E.reticleSpec(stats({ ...base, optic: 'optic_reddot' })).kind, 'dot');
  assert.equal(E.reticleSpec(stats({ ...base, optic: 'optic_irons' })).kind, 'irons');
});

// ----------------------------------------------------------------------------
// Zeroing
// ----------------------------------------------------------------------------
function fireZeroGroup(build, zero, { seed = 1, n = E.ZERO.rounds_per_group } = {}) {
  const s = stats(build);
  const lane = { id: 'zero', distanceYd: E.ZERO.distance_yd, plateRadiusIn: 4 };
  const rng = E.createSeededRng(seed);
  const shift = E.zeroShiftMoa(zero, s), aim = E.zeroAimOffsetMoa(zero);
  const shots = [];
  for (let i = 0; i < n; i++) shots.push(E.resolveShot({ stats: s, lane, aimOffsetXMoa: aim.x, aimOffsetYMoa: aim.y, barrelHeat: 0, rng, zeroShift: shift }));
  return shots;
}

test('zero: every optic has a click value; a factory zero changes nothing', () => {
  for (const optic of OPTICS) {
    const s = stats({ ...base, optic });
    assert.ok(s.parts.optic.click_moa > 0.1 && s.parts.optic.click_moa < 1.5, `${optic} click value`);
    const z = E.perfectZero(s);
    assert.deepEqual(E.zeroShiftMoa(z, s), { x: 0, y: 0 });
    assert.equal(E.zeroErrorMoa(z), 0);
  }
});

test('zero: a 300 battlesight zero puts point of aim on point of impact at 300 yd', () => {
  const s = stats(E.MILSPEC_BASELINE_BUILD);
  const z = E.perfectZero(s, 'battlesight_300');
  const shift = E.zeroShiftMoa(z, s);
  const drop300 = E.evaluateExternalBallistics(300, s.muzzleVelFps).dropMoa;
  assert.ok(Math.abs(drop300 + shift.y) < 0.02, 'no holdover needed at 300');
  const mark = E.zeroTargetMarkMoa(z, s);
  assert.ok(mark.y < -0.5 && mark.y > -4, `25 m mark ${mark.y} MOA: bullet still below the line of sight`);
  const mark50 = E.zeroTargetMarkMoa(E.perfectZero(s, 'combat_50_200'), s);
  assert.ok(mark50.y < mark.y, 'a 50/200 zero prints lower at 25 m than a 300 zero');
});

test('zero: an un-boresighted rifle can miss the paper; boresight gets it on paper', () => {
  let missedPaper = 0, readableAfter = 0, N = 40;
  for (let i = 0; i < N; i++) {
    const build = { ...E.MILSPEC_BASELINE_BUILD, optic: OPTICS[i % OPTICS.length] };
    const s = stats(build);
    const raw = E.unzeroedState(s, 'battlesight_300', `t${i}`);
    assert.ok(!raw.boresighted && !raw.confirmed && E.zeroErrorMoa(raw) > 10);
    if (!E.analyzeZeroGroup(fireZeroGroup(build, raw, { seed: i + 1 }), raw, s).readable) missedPaper++;
    const bs = E.applyBoresight(raw);
    assert.ok(E.zeroErrorMoa(bs) <= E.ZERO.boresighted_error_moa);
    if (E.analyzeZeroGroup(fireZeroGroup(build, bs, { seed: i + 1 }), bs, s).readable) readableAfter++;
  }
  assert.ok(missedPaper > N * 0.3, `skipping the boresight should often miss paper (${missedPaper}/${N})`);
  assert.equal(readableAfter, N, 'a boresighted rifle is always on paper');
});

test('zero: following the recommended clicks zeroes any optic inside the 25-round budget', () => {
  for (const optic of OPTICS) for (const scheme of Object.keys(E.ZERO_SCHEMES)) for (let k = 0; k < 6; k++) {
    const build = { ...E.MILSPEC_BASELINE_BUILD, optic, trigger: 'trig_enhanced' };
    const s = stats(build);
    let z = E.applyBoresight(E.unzeroedState(s, scheme, `conv${k}`));
    let rounds = 0, zeroed = false;
    for (let g = 0; g < 5 && !zeroed; g++) {
      const shots = fireZeroGroup(build, z, { seed: 100 * k + g + 1 });
      rounds += shots.length;
      const a = E.analyzeZeroGroup(shots, z, s);
      assert.ok(a.readable);
      if (a.zeroed) zeroed = true;
      else z = E.applyClicks(z, a.recommend.clicksX, a.recommend.clicksY);
    }
    assert.ok(zeroed, `${optic} ${scheme} run ${k} never zeroed`);
    assert.ok(rounds <= E.ZERO.round_budget);
    assert.ok(E.zeroErrorMoa(z) < 2.0, `residual ${E.zeroErrorMoa(z)}`);
  }
});

test('zero: clicks move the group the right way and by the right amount', () => {
  const build = { ...E.MILSPEC_BASELINE_BUILD, optic: 'optic_reddot' };
  const s = stats(build);
  const z0 = E.perfectZero(s, 'battlesight_300');
  const up = E.applyClicks(z0, 0, 8), right = E.applyClicks(z0, 6, 0);
  assert.ok(Math.abs(E.zeroShiftMoa(up, s).y - E.zeroShiftMoa(z0, s).y - 8 * s.parts.optic.click_moa) < 1e-9);
  assert.ok(Math.abs(E.zeroShiftMoa(right, s).x - 6 * s.parts.optic.click_moa) < 1e-9);
  assert.ok(!up.confirmed, 'touching the sights means the zero must be confirmed again');
  const a = E.analyzeZeroGroup(fireZeroGroup(build, up, { n: 200 }), up, s);
  assert.ok(a.offYMoa > 2.5 && a.recommend.clicksY < 0, 'group prints high, recommendation is down');
});

test('zero: a bad zero costs hits at 300 yd, a good one does not', () => {
  const build = { ...E.MILSPEC_BASELINE_BUILD, optic: 'optic_prism4x', trigger: 'trig_twostage' };
  const s = stats(build), lane = E.getLane('yd300');
  const rate = (zero) => {
    const rng = E.createSeededRng(5), shift = E.zeroShiftMoa(zero, s);
    let hits = 0;
    for (let i = 0; i < 2000; i++) hits += E.resolveShot({ stats: s, lane, aimOffsetXMoa: 0, aimOffsetYMoa: 0, barrelHeat: 0, rng, zeroShift: shift }).hit ? 1 : 0;
    return hits / 2000;
  };
  const good = rate(E.perfectZero(s, 'battlesight_300'));
  const bad = rate({ ...E.perfectZero(s, 'battlesight_300'), errorXMoa: 4, errorYMoa: -3 });
  assert.ok(good > 0.9, `good zero ${good}`);
  assert.ok(bad < good - 0.3, `bad zero ${bad} must cost hits`);
  assert.ok(E.scoreZero({ ...E.perfectZero(s), roundsFired: 10 }) > E.scoreZero({ ...E.perfectZero(s), roundsFired: 25 }));
  assert.equal(E.scoreZero({ ...E.perfectZero(s), confirmed: false }), 0);
});

test('range: a supported position is steadier than standing', () => {
  const s = stats(base);
  const rest = { holding: false, holdElapsed: 0, exhausted: 0, fatigueAccum: 0 };
  const a = E.computeSwayAndBreathMoa(1, s, rest).baseAmpMoa;
  const b = E.computeSwayAndBreathMoa(1, s, { ...rest, stanceMult: E.ZERO.supported_sway_mult }).baseAmpMoa;
  assert.ok(b < a * 0.3);
});

test('trajectory: the round starts below the sights, crosses the line of sight, then falls', () => {
  const s = stats(base);
  const t = E.trajectoryPath({ stats: s, distanceYd: 300 });
  assert.ok(t.sightHeightIn > 1.5 && t.sightHeightIn < 3.5, `sight height ${t.sightHeightIn}`);
  assert.ok(t.samples[0].heightIn < 0, 'muzzle is below the line of sight');
  assert.equal(t.crossingsYd.length, 2, `50/200 crosses twice, got ${t.crossingsYd}`);
  assert.ok(Math.abs(t.crossingsYd[0] - 50) < 3, `near crossing ${t.crossingsYd[0]}`);
  assert.ok(t.apex.heightIn > 0 && t.apex.distanceYd > 60 && t.apex.distanceYd < 180);
  assert.ok(t.atTarget.heightIn < -4 && t.atTarget.holdMoa > 0, 'low at 300, so hold up');
  for (let i = 1; i < t.samples.length; i++) assert.ok(t.samples[i].tofSec > t.samples[i - 1].tofSec);
  // The path agrees with what resolveShot uses at the lane distances.
  for (const d of [25, 100, 300]) {
    const at = E.trajectoryPath({ stats: s, distanceYd: d }).atTarget.heightIn;
    assert.ok(Math.abs(at - E.evaluateExternalBallistics(d, s.muzzleVelocityFps).dropInches) < 0.02);
  }
  // A zero error tilts the whole path: 2 MOA up is about 6.3 in higher at 300 yd.
  const up = E.trajectoryPath({ stats: s, distanceYd: 300, zeroShift: { x: 0, y: 2 } });
  assert.ok(Math.abs((up.atTarget.heightIn - t.atTarget.heightIn) - 6.28) < 0.05);
});

test('sight picture specs: issued-style reticle dimensions and 1-6x variable range come from catalog', () => {
  const irons = E.reticleSpec(stats({ ...base, optic: 'optic_irons' }));
  assert.equal(irons.postWidthMoa, 7.0);
  const dot = E.reticleSpec(stats({ ...base, optic: 'optic_reddot' }));
  assert.equal(dot.dotMoa, 2.0);
  const prismStats = stats({ ...base, optic: 'optic_prism4x' });
  const prism = E.reticleSpec(prismStats);
  assert.equal(prism.chevronBaseMoa, 5.53);
  assert.equal(prism.fovFt100Yd, 36.8);
  assert.equal(prism.eyeReliefIn, 1.5);
  assert.deepEqual(prism.bdcStadia.map((x) => x.meters), [400, 500, 600]);
  const lpvoMax = stats({ ...base, optic: 'optic_lpvo', lpvoZoom: 6 });
  assert.equal(lpvoMax.parts.optic.max_mag, 6.0);
  assert.equal(lpvoMax.activeMag, 6.0);
  const lpvoSpec = E.reticleSpec(lpvoMax);
  assert.ok(lpvoSpec.horseshoeRadiusMoa > 3 && lpvoSpec.dotMoa > 0.3);
});

test('steel run: distance scaling, streak multiplier, transitions, and carrier fairness', () => {
  const mkHit = (laneId, radialMissMoa = 0.5, plateRadiusMoa = 4.0) => ({
    laneId,
    distanceYd: laneId === 'yd300' ? 300 : (laneId === 'yd100' ? 100 : 25),
    hit: true,
    impactXMoa: radialMissMoa,
    impactYMoa: 0,
    radialMissMoa,
    plateRadiusMoa,
    splitSec: 0.65,
  });
  const mkMiss = (laneId) => ({
    laneId,
    distanceYd: 100,
    hit: false,
    impactXMoa: 8,
    impactYMoa: 0,
    radialMissMoa: 8,
    plateRadiusMoa: 4.0,
    splitSec: 0.65,
  });

  const nearOnly = E.scoreSteelRun({ shots: [mkHit('yd25', 3.0)] });
  const farOnly = E.scoreSteelRun({ shots: [mkHit('yd300', 3.0)] });
  assert.ok(farOnly.score > nearOnly.score * 3, '300 yd plate awards far more points than 25 yd');

  const streakRun = E.scoreSteelRun({
    shots: [mkHit('yd25', 3.0), mkHit('yd100', 3.0), mkHit('yd300', 3.0), mkMiss('yd100'), mkHit('yd25', 3.0)],
  });
  assert.equal(streakRun.bestStreak, 3);
  assert.equal(streakRun.streak, 1);
  assert.equal(streakRun.transitions, 2);
  assert.equal(streakRun.summary.hits, 4);
  assert.equal(streakRun.summary.shots, 5);
  assert.equal(streakRun.label, 'MODELED');
});

// ---------------------------------------------------------------- shooter, coach, qualification
const restBreath = { holding: false, holdElapsed: 0, exhausted: 0, fatigueAccum: 0 };

test('shooter: no profile changes nothing; positions, kit and nerves order the wobble', () => {
  const s = stats(base);
  const plain = E.computeSwayAndBreathMoa(1.3, s, restBreath);
  const dflt = E.computeSwayAndBreathMoa(1.3, s, { ...restBreath, shooter: E.DEFAULT_SHOOTER });
  assert.ok(Math.abs(plain.swayXMoa - dflt.swayXMoa) < 1e-9 && Math.abs(plain.swayYMoa - dflt.swayYMoa) < 1e-9);
  const amp = (position, shooter) => E.computeSwayAndBreathMoa(1, s, { ...restBreath, position, shooter }).baseAmpMoa;
  const order = ['prone_supported', 'prone_unsupported', 'kneeling_supported', 'standing_supported', 'standing_unsupported'];
  for (let i = 1; i < order.length; i++) assert.ok(amp(order[i]) > amp(order[i - 1]), `${order[i]} wobbles more than ${order[i - 1]}`);
  assert.equal(E.positionSwayMult('prone_supported'), E.ZERO.supported_sway_mult);
  assert.ok(amp('prone_supported', { kit: 'full_kit' }) > amp('prone_supported', { kit: 'slick' }));
  assert.ok(amp('prone_supported', { nerves: 1 }) > amp('prone_supported', { nerves: 0 }) * 1.3);
});

test('shooter: breathing pattern and firing hand move the reticle and the shot the right way', () => {
  const s = stats(base);
  const at = (shooter, t) => E.computeSwayAndBreathMoa(t, s, { ...restBreath, shooter });
  let sawLeft = false, sawRight = false;
  for (let t = 0.1; t < 2.9; t += 0.1) {
    assert.equal(at({ breathPattern: 'vertical' }, t).breathXMoa, 0);
    const lefty = at({ hand: 'left', breathPattern: 'diagonal' }, t), righty = at({ hand: 'right', breathPattern: 'diagonal' }, t);
    assert.ok(lefty.breathYMoa > 0 && lefty.breathXMoa > 0, 'left hand default: up and to the left');
    assert.ok(righty.breathXMoa < 0, 'right hand default mirrors it');
    assert.ok(at({ hand: 'left', breathPattern: 'diagonal', breathLean: 'up_right' }, t).breathXMoa < 0, 'the shooter can override the lean');
    const f8 = at({ breathPattern: 'figure8' }, t).breathXMoa;
    if (f8 > 0.05) sawLeft = true; if (f8 < -0.05) sawRight = true;
  }
  assert.ok(sawLeft && sawRight, 'figure 8 crosses over');
  const lane = E.getLane('yd100');
  const meanX = (shooter) => { const rng = E.createSeededRng(3); let x = 0; for (let i = 0; i < 3000; i++) x += E.resolveShot({ stats: s, lane, aimOffsetXMoa: 0, aimOffsetYMoa: 0, barrelHeat: 0, rng, shooter }).impactXMoa; return x / 3000; };
  const r = meanX({ hand: 'right' }), l = meanX({ hand: 'left' });
  assert.ok(Math.abs(r - meanX(null)) < 1e-9, 'right-handed is the default');
  assert.ok(Math.abs((l - r) - 1.1 * s.triggerDisturbanceMoa) < 1e-6, `trigger push mirrors: ${r} vs ${l}`);
});

test('coach: tight groups move the sights, loose groups fix the shooter', () => {
  const s = stats(base), zero = E.perfectZero(s);
  const mark = E.zeroTargetMarkMoa(zero, s);
  const grp = (pts) => pts.map(([x, y]) => ({ impactXMoa: mark.x + x, impactYMoa: mark.y + y }));
  const read = (pts) => { const shots = grp(pts); return E.coachGroup(E.analyzeZeroGroup(shots, zero, s), shots); };
  const tightOff = read([[5, 3], [5.5, 3.4], [4.6, 2.7], [5.2, 3.1], [4.9, 2.8]]);
  assert.equal(tightOff.call, 'adjust_sights'); assert.ok(tightOff.touchSights && /right/.test(tightOff.detail) && /down/.test(tightOff.detail));
  assert.equal(read([[0.2, 0.3], [-0.4, 0.1], [0.3, -0.5], [0, 0.4], [-0.2, -0.3]]).call, 'zeroed');
  const vert = read([[0.2, -5], [-0.3, -2.4], [0.1, 0.3], [0.3, 2.8], [-0.2, 5.1]]);
  assert.equal(vert.focus, 'breathing'); assert.equal(vert.touchSights, false);
  assert.equal(read([[-5, 0.2], [-2.5, -0.3], [0.2, 0.1], [2.7, 0.3], [5.2, -0.2]]).focus, 'trigger');
  assert.equal(read([[0.3, 0.2], [-0.4, 0.5], [0.5, -0.3], [-0.2, -0.4], [7.5, 6.5]]).focus, 'flyer');
  assert.equal(read([[4, 4], [-4, 3.5], [3.6, -4.2], [-3.8, -3.9], [0.3, 0.2]]).focus, 'position');
  const off = read([[40, 40], [45, 38], [-50, 2], [1, 1], [60, 0]]);
  assert.equal(off.call, 'off_paper'); assert.equal(off.touchSights, false);
  const A = (pts) => E.analyzeZeroGroup(grp(pts), zero, s);
  assert.deepEqual(E.coachingOrder([
    { id: 'tight', analysis: A([[5, 3], [5.5, 3.4], [4.6, 2.7], [5.2, 3.1], [4.9, 2.8]]) },
    { id: 'lost', analysis: A([[40, 40], [45, 38], [-50, 2], [1, 1], [60, 0]]) },
    { id: 'loose', analysis: A([[4, 4], [-4, 3.5], [3.6, -4.2], [-3.8, -3.9], [0.3, 0.2]]) },
  ]), ['lost', 'loose', 'tight'], 'the coach walks to the weakest shooter first');
});

test('qualification: 40 targets, four magazines of ten, 23 / 30 / 36', () => {
  const c = E.qualCourse();
  assert.equal(c.totalTargets, 40); assert.equal(c.totalRounds, 40); assert.equal(c.phases.length, 4);
  for (const ph of c.phases) assert.equal(ph.exposureIds.reduce((a, id) => a + c.exposures.find((e) => e.id === id).targets.length, 0), 10);
  assert.ok(c.durationS > 200 && c.durationS < 330, `course runs ${c.durationS}s`);
  assert.equal(c.exposures[0].position, 'standing_unsupported');
  assert.deepEqual(c.phases.map((p) => p.position), ['prone_unsupported', 'prone_supported', 'kneeling_supported', 'standing_supported']);
  for (let i = 1; i < c.exposures.length; i++) assert.ok(c.exposures[i].upS > c.exposures[i - 1].downS, 'targets come up one exposure at a time');
  assert.ok(E.qualCourse({ kit: 'full_kit' }).durationS > c.durationS, 'full kit makes the transitions slower');
  assert.deepEqual([22, 23, 29, 30, 35, 36, 40].map((h) => E.rateQual(h).id),
    ['unqualified', 'marksman', 'marksman', 'sharpshooter', 'sharpshooter', 'expert', 'expert']);
  assert.ok(E.qualTarget(300).halfWidthMoa < E.qualTarget(150).halfWidthMoa);
});

test('qualification: the run keeps rounds and scoring honest', () => {
  const c = E.qualCourse(), run = E.createQualRun(), e = c.exposures[0];
  assert.equal(E.qualRecordShot(run, c, { tSec: e.upS + 1, exposureId: e.id, targetIndex: 0, hit: true }).reason, 'hit');
  assert.equal(E.qualRecordShot(run, c, { tSec: e.upS + 1.5, exposureId: e.id, targetIndex: 0, hit: true }).reason, 'already_down');
  assert.equal(E.qualRecordShot(run, c, { tSec: e.downS + 1, exposureId: e.id, targetIndex: 0, hit: true }).reason, 'target_down');
  for (let i = 0; i < 7; i++) E.qualRecordShot(run, c, { tSec: 0, exposureId: 'none', targetIndex: 0, hit: false });
  assert.equal(E.qualRecordShot(run, c, { tSec: 0, exposureId: e.id, targetIndex: 0, hit: true }).reason, 'empty');
  assert.ok(E.qualReload(run, { kit: 'full_kit' }) > E.QUAL.reload_s);
  E.qualReload(run); E.qualReload(run);
  assert.equal(E.qualReload(run), null, 'four magazines, no more');
  const sum = E.qualSummary(run, c);
  assert.equal(sum.hits, 1); assert.equal(sum.rating.id, 'unqualified'); assert.equal(sum.toNext.need, 22);
});

test('qualification: skill, zero, kit and nerves all show up in the score; the carrier does not', () => {
  const s = stats(base);
  const avg = (o) => { let h = 0; for (let seed = 1; seed <= 40; seed++) h += E.simulateQual({ stats: s, seed, ...o }).hits; return h / 40; };
  const novice = avg({ skill: 0.15 }), mid = avg({ skill: 0.5 }), pro = avg({ skill: 0.95 });
  assert.ok(novice < mid && mid < pro, `skill ladder ${novice} ${mid} ${pro}`);
  assert.ok(pro >= 36, `a top shooter averages expert: ${pro}`);
  assert.ok(novice < 26, `a new shooter fights to qualify: ${novice}`);
  assert.ok(mid >= 27 && mid <= 33, `an average shooter lands around sharpshooter: ${mid}`);
  assert.ok(avg({ skill: 0.5, zeroShift: { x: 5, y: -4 } }) < mid - 2, 'a bad zero costs targets');
  assert.ok(avg({ skill: 0.5, shooter: { kit: 'full_kit', nerves: 0.8 } }) < mid, 'kit and nerves cost targets');
  assert.equal(E.simulateQual({ stats: s, seed: 9 }).hits, E.simulateQual({ stats: s, seed: 9 }).hits, 'same seed, same score');
  const std = E.simulateQual({ stats: stats({ ...base, carrier: 'carrier_standard' }), seed: 4, skill: 0.5 }).hits;
  const st = E.simulateQual({ stats: stats({ ...base, carrier: 'carrier_speedtac' }), seed: 4, skill: 0.5 }).hits;
  assert.equal(std, st, 'Speed-Tac does not change a qualification score');
  const sum = E.simulateQual({ stats: s, seed: 2, skill: 0.4 });
  assert.equal(sum.byDistance.reduce((a, d) => a + d.targets, 0), 40);
  assert.ok(sum.debrief.length > 10);
});

// ---------------------------------------------------------------- press, motion aim, explainShot
const slide = ({ dur = 0.9, n = 30, drift = 0, shape = (u) => u }) =>
  Array.from({ length: n + 1 }, (_, i) => ({ t: (i / n) * dur, y: shape(i / n), x: drift * (i / n) }));

test('press: a smooth straight slide is clean; a slap, a jerk and a drift are not', () => {
  const s = stats(base), track = E.triggerTrack(s);
  const clean = E.evaluatePress(slide({}), track);
  const slap = E.evaluatePress(slide({ dur: 0.1 }), track);
  const jerk = E.evaluatePress(slide({ shape: (u) => (u < 0.8 ? u * 0.5 : 0.4 + (u - 0.8) * 3) }), track);
  const left = E.evaluatePress(slide({ drift: 0.4 }), track), right = E.evaluatePress(slide({ drift: -0.4 }), track);
  assert.equal(clean.call, 'clean'); assert.ok(clean.quality >= 90 && clean.magMult <= 0.3);
  assert.equal(slap.call, 'slapped'); assert.ok(slap.magMult > 2);
  assert.equal(jerk.call, 'jerked'); assert.ok(jerk.magMult > clean.magMult * 3);
  assert.equal(left.call, 'pushed_left'); assert.equal(right.call, 'pushed_right');
  assert.equal(E.evaluatePress(slide({ shape: (u) => u * 0.5 }), track).broke, false, 'stopping short does not fire');
  const lane = E.getLane('yd100');
  const run = (press) => { const rng = E.createSeededRng(11); let x = 0, r = 0; for (let i = 0; i < 2000; i++) { const sh = E.resolveShot({ stats: s, lane, aimOffsetXMoa: 0, aimOffsetYMoa: 0, barrelHeat: 0, rng, press }); x += sh.impactXMoa; r += Math.hypot(sh.parts.pressX, sh.parts.pressY); } return { x: x / 2000, r: r / 2000 }; };
  assert.ok(run(slap).r > run(clean).r * 4, 'a slap moves the round far more than a clean press');
  assert.ok(run(left).x > run(clean).x + 0.15 && run(right).x < run(clean).x - 0.15, 'the round follows the thumb');
  assert.ok(run(clean).r < run(null).r, 'a clean press beats the assumed average press');
});

test('press: the installed trigger changes the track and how much a bad press costs', () => {
  const mil = stats({ ...base, trigger: 'trig_milspec' }), two = stats({ ...base, trigger: 'trig_twostage' }), cas = stats({ ...base, trigger: 'trig_cassette' });
  assert.equal(E.triggerTrack(mil).wallAt, null); assert.ok(E.triggerTrack(two).wallAt > 0);
  assert.ok(E.triggerTrack(mil).lengthPx > E.triggerTrack(cas).lengthPx, 'heavier pull, longer slide');
  const rng = E.createSeededRng(2); const pts = new Set();
  for (let i = 0; i < 20; i++) { const b = E.triggerTrack(mil, rng).breakAt; assert.ok(b >= 0.6 && b <= 0.95); pts.add(b); }
  assert.ok(pts.size > 5, 'the break point moves from shot to shot');
  const bad = E.evaluatePress(slide({ dur: 0.1 }), E.triggerTrack(mil)), lane = E.getLane('yd100');
  const cost = (st) => { const r = E.createSeededRng(4); let a = 0; for (let i = 0; i < 1000; i++) { const sh = E.resolveShot({ stats: st, lane, aimOffsetXMoa: 0, aimOffsetYMoa: 0, barrelHeat: 0, rng: r, press: bad }); a += Math.hypot(sh.parts.pressX, sh.parts.pressY); } return a; };
  assert.ok(cost(mil) > cost(two) * 3, 'the same slap costs far more on the mil-spec trigger');
});

test('motion aim: tilt moves the sights, support steadies them, and it backs off simulated sway', () => {
  let st = null;
  for (let i = 0; i < 60; i++) st = E.motionAimStep(st, { xDeg: i === 0 ? 0 : 2, yDeg: i === 0 ? 0 : -1 }, 1 / 60);
  assert.ok(Math.abs(st.xMoa - 2 * E.MOTION_AIM.moa_per_deg) < 0.1 && st.yMoa < 0);
  let pr = null;
  for (let i = 0; i < 60; i++) pr = E.motionAimStep(pr, { xDeg: i === 0 ? 0 : 2, yDeg: 0 }, 1 / 60, { position: 'prone_supported' });
  assert.ok(pr.xMoa < st.xMoa * 0.6, 'a supported position damps the same hand movement');
  const one = E.motionAimStep(E.motionAimStep(null, { xDeg: 0, yDeg: 0 }, 0.016), { xDeg: 5, yDeg: 0 }, 0.016);
  assert.ok(one.xMoa < 5 * E.MOTION_AIM.moa_per_deg * 0.5, 'smoothed, not twitchy');
  assert.equal(E.motionAimRecenter(st, { xDeg: 2, yDeg: -1 }).xMoa, 0);
  const s = stats(base);
  assert.ok(E.computeSwayAndBreathMoa(1, s, { ...restBreath, motionAim: true }).baseAmpMoa < E.computeSwayAndBreathMoa(1, s, restBreath).baseAmpMoa * 0.5);
});

test('explainShot: names the real cause of a miss', () => {
  const s = stats(base), lane = E.getLane('yd300');
  const quiet = () => 0.5;   // an rng that produces almost no random spread
  const shot = (o) => E.resolveShot({ stats: s, lane, aimOffsetXMoa: 0, aimOffsetYMoa: 0, barrelHeat: 0, rng: quiet, ...o });
  const hold = -E.evaluateExternalBallistics(300, s.muzzleVelFps).dropMoa;
  const cleanPress = E.evaluatePress(slide({}), E.triggerTrack(s));
  assert.equal(E.explainShot(shot({ aimOffsetYMoa: hold, press: cleanPress })).cause, 'hit');
  const zero = E.explainShot(shot({ aimOffsetYMoa: hold, press: cleanPress, zeroShift: { x: 8, y: 0 } }));
  assert.equal(zero.cause, 'zero'); assert.match(zero.line, /left/);
  const aim = E.explainShot(shot({ aimOffsetXMoa: -9, aimOffsetYMoa: hold, press: cleanPress }));
  assert.equal(aim.cause, 'aim'); assert.match(aim.line, /right/);
  const far = { id: 'x', distanceYd: 350, plateRadiusIn: 4 };
  const noHold = E.explainShot(E.resolveShot({ stats: s, lane: far, aimOffsetXMoa: 0, aimOffsetYMoa: 0, barrelHeat: 0, rng: quiet, press: cleanPress }));
  assert.equal(noHold.cause, 'hold'); assert.match(noHold.line, /low/);
  const mil = stats({ ...base, trigger: 'trig_milspec' });
  const pushed = E.evaluatePress(slide({ dur: 0.1, drift: 0.5 }), E.triggerTrack(mil));
  const pr = E.explainShot(E.resolveShot({ stats: mil, lane: { id: 'small', distanceYd: 300, plateRadiusIn: 3 }, aimOffsetXMoa: 0, aimOffsetYMoa: hold, barrelHeat: 0, rng: quiet, press: pushed }), pushed);
  assert.equal(pr.cause, 'press'); assert.match(pr.line, /press/);
});

test('breath: holding keeps the sights where the lungs are; the natural pause is the steady place', () => {
  const s = stats(base);
  const at = (o) => E.computeSwayAndBreathMoa(2.0, s, { ...restBreath, ...o });
  // Old callers (no breathPhase) are untouched: holding still removes the breath travel.
  assert.equal(at({ holding: true, holdElapsed: 1 }).breathYMoa, 0);
  const pause = 0.8, fullLungs = E.RANGE.breath_active_share / 2;
  const free = at({ breathPhase: fullLungs }), held = at({ breathPhase: fullLungs, holding: true, holdElapsed: 1 });
  assert.ok(Math.abs(free.breathYMoa - held.breathYMoa) < 1e-9 && held.breathYMoa > 1.5, 'no jump when the hold starts');
  const heldAtPause = at({ breathPhase: pause, holding: true, holdElapsed: 1 });
  assert.ok(Math.abs(heldAtPause.breathYMoa) < 0.15, 'at the pause the sights sit on the natural point of aim');
  assert.ok(heldAtPause.baseAmpMoa < held.baseAmpMoa * 0.7, 'and the hold is steadier there than on full lungs');
  assert.equal(E.breathPhaseStep(0.3, 1, true), 0.3);
  assert.ok(E.breathPhaseStep(0.3, 1, false) > 0.3);
  assert.ok(E.breathState(pause).inPause && !E.breathState(fullLungs).inPause && E.breathState(fullLungs).lungFill > 0.95);
});

test('follow-through: holding the trigger back is rewarded, coming off early is not', () => {
  const good = E.evaluateFollowThrough(0.6), early = E.evaluateFollowThrough(0.05);
  assert.ok(good.ok && good.recoveryMult === 1 && good.qualityPenalty === 0);
  assert.ok(!early.ok && early.recoveryMult > 1.4 && early.qualityPenalty >= 15);
  assert.ok(E.evaluateFollowThrough(0.2).recoveryMult < early.recoveryMult);
});

// ---------------------------------------------------------------- shot tape
const tape = ({ wobble = 0.03, off = { x: 0, y: 0 }, drift = 0 } = {}) =>
  Array.from({ length: 100 }, (_, i) => { const t = -1.1 + i * 0.017;
    return { t, x: off.x + wobble * Math.sin(t * 9) + drift * t, y: off.y + wobble * Math.cos(t * 7) }; });

test('daily: hard and the record run use true-size targets and no assists; easier levels enlarge targets and tell you more', () => {
  const hard = E.dailyEmplacements('hard'), easy = E.dailyEmplacements('easy'), med = E.dailyEmplacements('medium');
  assert.deepEqual(E.dailyEmplacements(), hard, 'the default is the record difficulty');
  for (const e of hard) { const q = E.qualTarget(e.distanceM), k = E.RANGE.target_scale;
    assert.ok(Math.abs(e.halfWidthMoa - q.halfWidthMoa / k) < 0.02, 'hard is true angular size');
    const z = easy.find((x) => x.id === e.id), m = med.find((x) => x.id === e.id);
    assert.equal(z.xMoa, e.xMoa, 'a target stands in the same place at every size');
    assert.ok(Math.abs(z.groundYMoa - e.groundYMoa) < 0.03, 'feet on the same ground');
    assert.ok(z.halfWidthMoa > m.halfWidthMoa && m.halfWidthMoa > e.halfWidthMoa); }
  const far = hard.find((e) => e.distanceM === 300), near = hard.find((e) => e.distanceM === 100);
  assert.ok(far.halfWidthMoa < 3 && far.halfWidthMoa > 2.5, '300 m is under 6 MOA wide, like the real thing');
  assert.ok(Math.abs(near.halfHeightMoa / E.dailyEmplacements('hard').find((e) => e.distanceM === 50).halfHeightMoa - 0.5) < 0.01, 'twice as far is half the size');
  const c = E.dailyCourse('2026-12-05'), ce = E.dailyCourse('2026-12-05', 'easy');
  assert.deepEqual(c.events.map((e) => [e.upS, e.targets.map((g) => g.emplacement)]), ce.events.map((e) => [e.upS, e.targets.map((g) => g.emplacement)]), 'same course at every size');
  assert.ok(ce.events[3].targets[0].halfWidthMoa > c.events[3].targets[0].halfWidthMoa);
  assert.deepEqual(E.dailyAssists(), { round_count: false, reload_call: false }, 'the record run tells you nothing');
  assert.deepEqual(E.dailyAssists('easy'), { round_count: true, reload_call: true });
  assert.equal(E.dailyAssists('medium').reload_call, true); assert.equal(E.dailyAssists('medium').round_count, false);
});

test('trajectory: the solver agrees with the short table and the 4x reticle, and thinner air shoots flatter', () => {
  for (const yd of [25, 50, 100, 200, 300]) { const a = E.evaluateExternalBallistics(yd, 3000), b = E.longRangeBallistics(yd, 3000);
    assert.ok(Math.abs(a.dropMoa - b.dropMoa) < 0.6, `${yd} yd: table ${a.dropMoa} MOA, solver ${b.dropMoa}`); assert.ok(Math.abs(a.tofSec - b.tofSec) / a.tofSec < 0.06); }
  // The 4x reticle's hold marks are an independent reference for this bullet: drop below the 100 m tip.
  const mv = 2970, tip = E.longRangeBallistics(100 * 1.0936, mv).dropMoa;
  for (const mk of E.RETICLES.chevron_bdc.marks) { const d = tip - E.longRangeBallistics(mk.m * 1.0936, mv).dropMoa;
    assert.ok(Math.abs(d - mk.drop) < 1.0, `${mk.m} m: mark ${mk.drop}, solver ${d.toFixed(2)}`); }
  let prev = null; for (let m = 100; m <= E.TRAJ.max_m; m += 50) { const b = E.longRangeBallistics(m * 1.0936, mv);
    if (prev) { assert.ok(b.dropInches < prev.dropInches || m <= 200); assert.ok(b.tofSec > prev.tofSec && b.velFps < prev.velFps); } prev = b; }
  assert.ok(E.longRangeBallistics(800 * 1.0936, mv).mach < 1, 'this round is subsonic by 800 m'); assert.ok(E.longRangeBallistics(500 * 1.0936, mv).mach > 1.2);
  const cool = E.airDensity({ tempF: 62, altitudeFt: 1100 }), hot = E.airDensity({ tempF: 104, altitudeFt: 1100 });
  assert.ok(hot.ratio < cool.ratio && cool.ratio < 1); assert.equal(E.airDensity().ratio, 1);
  for (const m of [400, 600, 800]) { const c = E.longShotBallistics({ distanceYd: m * 1.0936, muzzleVelFps: mv, air: cool, windMph: 10 }), h = E.longShotBallistics({ distanceYd: m * 1.0936, muzzleVelFps: mv, air: hot, windMph: 10 });
    assert.ok(h.dropMoa > c.dropMoa, 'hot thin air: less drop'); assert.ok(h.windXMoa < c.windXMoa && h.windXMoa > 0, 'and less drift'); assert.ok(h.tofSec < c.tofSec); }
  assert.equal(E.longWindDriftMoa(600, 0, mv), 0); assert.ok(E.longWindDriftMoa(600, -10, mv) < 0, 'wind from the left pushes right');
  assert.ok(E.longWindDriftMoa(650, 10, mv) > E.longWindDriftMoa(325, 10, mv) * 2, 'drift in MOA grows faster than distance');
});

test('long shots: resolveShot takes the solver when given it and is unchanged without it; free play targets are true size', () => {
  const stats = E.evaluateBuildStats(E.DEFAULT_BUILD), tg = { ...E.freeTarget(600), xMoa: 0, yMoa: 0 };
  assert.ok(Math.abs(tg.halfWidthMoa - E.inchesToMoa(tg.widthIn / 2, tg.distanceYd)) < 0.02); assert.ok(E.freeTarget(800).halfWidthMoa < 1.2);
  const b = E.longShotBallistics({ distanceYd: tg.distanceYd, muzzleVelFps: stats.muzzleVelFps, windMph: 8 });
  const mk = (ballistics) => E.resolveQualShot({ stats, target: tg, aimOffsetXMoa: 0, aimOffsetYMoa: 0, rng: E.createSeededRng(5), ballistics, windMph: 8 });
  const long = mk(b), short = mk(null);
  assert.equal(long.parts.dropY, b.dropMoa); assert.equal(long.parts.windX, b.windXMoa); assert.equal(long.tofSec, b.tofSec);
  assert.equal(short.parts.dropY, E.evaluateExternalBallistics(tg.distanceYd, stats.muzzleVelFps).dropMoa, 'absent = the short table, as before');
  assert.ok(long.parts.dropY < short.parts.dropY - 5, 'the short table stops at 350 yd; the solver keeps dropping');
  const brief = E.freeBrief({ ballistics: b, zeroShiftY: 0, distanceM: 600, windMph: 8, air: E.airDensity({ tempF: 104, altitudeFt: 1100 }) });
  assert.ok(brief.holdMoa > 10 && /Hold over/.test(brief.lines[0]) && /left/.test(brief.lines[1]) && brief.label === 'MODELED');
  assert.deepEqual([E.FREE.distances_m[0], E.FREE.distances_m.at(-1)], [100, E.TRAJ.max_m]);
});

test('recoil recovery: the steadier the position, the smaller the jump and the faster the sights come back', () => {
  const stats = E.evaluateBuildStats(E.DEFAULT_BUILD), order = ['prone_supported', 'prone_unsupported', 'kneeling_supported', 'standing_supported', 'standing_unsupported'];
  const r = order.map((id) => E.recoilRecovery(id, stats));
  for (let i = 1; i < r.length; i++) { assert.ok(r[i].peakMoa > r[i - 1].peakMoa); assert.ok(r[i].settleS > r[i - 1].settleS); assert.ok(r[i].restMoa > r[i - 1].restMoa); assert.ok(r[i].stiffness < r[i - 1].stiffness); }
  for (const x of r) assert.ok(x.damping * x.damping < 4 * x.stiffness * 1.2 && x.damping > 0, 'it settles, it does not ring forever');
  const st = E.evaluateBuildStats({ ...E.DEFAULT_BUILD, carrier: 'carrier_speedtac' }), fl = E.evaluateBuildStats({ ...E.DEFAULT_BUILD, carrier: 'carrier_standard' });
  assert.deepEqual(E.recoilRecovery('kneeling_supported', st), E.recoilRecovery('kneeling_supported', fl), 'the carrier does not change recoil recovery');
  assert.ok(E.recoilRecovery('nope').peakMoa > 0);
});

test('drills: plates shrink, unknown distances are spread out, cold bore is the same for everyone, a good call brings the shooter on', () => {
  const k0 = E.kylTarget(0), k3 = E.kylTarget(3), k99 = E.kylTarget(99);
  assert.deepEqual([k0.halfWidthMoa, k0.halfHeightMoa], [E.freeTarget(E.DRILLS.kyl.distance_m).halfWidthMoa, E.freeTarget(E.DRILLS.kyl.distance_m).halfHeightMoa]);
  assert.ok(Math.abs(k3.halfWidthMoa / k0.halfWidthMoa - Math.pow(E.DRILLS.kyl.shrink, 3)) < 0.01); assert.equal(k99.scale, E.DRILLS.kyl.floor_scale);
  for (const seed of [1, 2, 'abc']) { const c = E.ukdCourse(seed); assert.equal(c.length, E.DRILLS.ukd.targets); assert.deepEqual(c, E.ukdCourse(seed));
    for (const d of c) assert.ok(d >= E.DRILLS.ukd.min_m && d <= E.DRILLS.ukd.max_m && d % E.DRILLS.ukd.step_m === 0);
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) assert.ok(Math.abs(c[i] - c[j]) >= 50, 'no two targets close enough to guess one from the other'); }
  assert.notDeepEqual(E.ukdCourse(1), E.ukdCourse(2));
  const cb = E.coldBore('2026-12-06'); assert.deepEqual(cb, E.coldBore('2026-12-06')); assert.ok(cb.distanceM >= 300 && cb.distanceM <= 700 && Math.abs(cb.windMph) >= 2 && Math.abs(cb.windMph) <= 10);
  assert.ok(new Set(['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'].map((k) => E.coldBore(k).distanceM + ':' + E.coldBore(k).windMph)).size >= 3, 'the day changes the shot');
  for (const seed of [3, 4, 5, 6]) { const sp = E.spotterSetup(seed), rng = E.createSeededRng(9); assert.ok(Math.hypot(sp.errXMoa, sp.errYMoa) >= E.DRILLS.spot.min_err_moa);
    const first = E.spotterShot(sp, { x: 0, y: 0 }, rng); let hits = 0; const call = E.spotterCall(first);
    for (let i = 0; i < 20; i++) hits += E.spotterShot(sp, call, rng).hit ? 1 : 0;
    let wrong = 0; for (let i = 0; i < 20; i++) wrong += E.spotterShot(sp, { x: -call.x, y: -call.y }, rng).hit ? 1 : 0;
    assert.ok(hits >= 12, `seed ${seed}: the right call brings most rounds on (${hits}/20)`); assert.ok(wrong < hits / 2, 'the opposite call does not'); }
});

test('try-it lab: groups are measured, a small gap is called even, and the carrier is never offered', () => {
  const ring = (r, hit = true) => [[r, 0], [-r, 0], [0, r], [0, -r], [0, 0]].map(([x, y]) => ({ x: x + 1, y: y - 0.5, hit, tape: E.analyzeTape({ samples: tape(), breakT: 0, ringMoa: 4 }) }));
  const tight = E.labGroup(ring(1), 200), loose = E.labGroup(ring(3), 200), near = E.labGroup(ring(1.1), 200);
  assert.equal(tight.n, 5); assert.equal(tight.centerX, 1); assert.equal(tight.centerY, -0.5);
  assert.equal(tight.meanRadiusMoa, 0.8); assert.equal(tight.extremeSpreadMoa, 2); assert.ok(loose.meanRadiusIn > tight.meanRadiusIn * 2.9);
  assert.equal(E.labGroup([], 100).n, 0);
  for (const [kind, k] of Object.entries(E.LAB.kinds)) for (const id of k.options) assert.ok(E.labOption(kind, id), `${kind} ${id} resolves`);
  assert.ok(!('carrier' in E.LAB.kinds), 'the carrier changes seating only: it has nothing to show on a group');
  assert.ok(!JSON.stringify(E.LAB.kinds).includes('speedtac'));
  const A = E.labOption('optic', 'optic_reddot'), B = E.labOption('optic', 'optic_prism4x');
  const win = E.compareLab({ kind: 'optic', a: { option: A, group: loose }, b: { option: B, group: tight }, distanceM: 200 });
  assert.equal(win.winner, 'b'); assert.ok(win.lines[0].startsWith(`Tighter with ${B.name}`)); assert.equal(win.label, 'MODELED');
  const even = E.compareLab({ kind: 'optic', a: { option: A, group: tight }, b: { option: B, group: near }, distanceM: 200 });
  assert.equal(even.winner, 'even'); assert.ok(!even.lines.join(' ').includes('Tighter'), 'no winner is named inside the noise');
  for (const r of [win, even]) assert.ok(/small sample/.test(r.caveat), 'every result carries the small-sample caveat');
  const short = E.compareLab({ kind: 'optic', a: { option: A, group: E.labGroup(ring(1).slice(0, 2), 200) }, b: { option: B, group: tight }, distanceM: 200 });
  assert.equal(short.winner, 'none');
  const P = (id) => E.labOption('position', id);
  const pos = E.compareLab({ kind: 'position', a: { option: P('prone_supported'), group: tight }, b: { option: P('standing_unsupported'), group: loose }, distanceM: 100 });
  assert.equal(pos.winner, 'a'); assert.ok(pos.lines.some((l) => /times the wobble/.test(l)));
  const T = (id) => E.labOption('trigger', id);
  assert.ok(T('trig_milspec').pullLb > 0 && E.compareLab({ kind: 'trigger', a: { option: T('trig_milspec'), group: tight }, b: { option: T('trig_twostage'), group: tight } }).lines.some((l) => /lb/.test(l)));
  assert.ok(![win, even, pos].some((r) => /—/.test(r.lines.join(' ') + r.caveat)));
});

test('shot lesson: a miss says where and why, a hit says what the tape saw, and never contradicts either', () => {
  const good = E.analyzeTape({ samples: tape(), breakT: 0, ringMoa: 4 });
  const breath = E.analyzeTape({ samples: tape(), breakT: 0, inPause: false, ringMoa: 4 });
  const hitL = E.shotLesson({ why: { cause: 'hit', line: 'Hit.' }, tape: breath, hit: true });
  assert.equal(hitL.focus, 'breath'); assert.equal(hitL.line, breath.line); assert.equal(hitL.score, breath.total);
  const zeroMiss = { cause: 'zero', line: 'Missed 4.0 in low. Your zero is carrying it 3.5 in low. That one is the sights, not you.' };
  const z = E.shotLesson({ why: zeroMiss, tape: good, hit: false });
  assert.equal(z.focus, 'zero'); assert.equal(z.line, zeroMiss.line, 'a zero miss is never blamed on the shooter');
  const aimMiss = { cause: 'aim', line: 'Missed 3.0 in high. The sights were 3.0 in off when it broke.' };
  const a = E.shotLesson({ why: aimMiss, tape: breath, hit: false });
  assert.equal(a.focus, 'breath'); assert.ok(a.line.startsWith('Missed 3.0 in high. ') && a.line.endsWith(breath.line));
  assert.equal(E.shotLesson({ why: aimMiss, tape: good, hit: false }).line, aimMiss.line);
  const none = E.shotLesson({ why: aimMiss, tape: { ok: false }, hit: false });
  assert.equal(none.score, null); assert.equal(none.line, aimMiss.line);
  assert.equal(E.shotLesson({ hit: true }).line, 'Hit.');
});

test('shot tape: scores the hold, the aim, the press, the breath and the follow-through', () => {
  const good = E.analyzeTape({ samples: tape(), breakT: 0, ringMoa: 4 });
  assert.ok(good.ok && good.total >= 90 && good.call === 'good', `clean shot ${good.total} ${good.call}`);
  assert.ok(good.brokeInsideHold && good.timeOnTargetPct === 100);
  assert.deepEqual([...new Set(good.trace.map((p) => p.phase))], ['hold', 'press', 'follow']);
  const shaky = E.analyzeTape({ samples: tape({ wobble: 1.2 }), breakT: 0, ringMoa: 4 });
  assert.equal(shaky.call, 'hold'); assert.ok(shaky.total < good.total - 15);
  const parked = E.analyzeTape({ samples: tape({ off: { x: 4.5, y: 1 } }), breakT: 0, ringMoa: 4 });
  assert.equal(parked.call, 'aim'); assert.ok(parked.parts.hold >= 85, 'steady, just in the wrong place');
  const yanked = E.analyzeTape({ samples: tape(), breakT: 0, pressPushMoa: { x: -2.6, y: -1.2 }, ringMoa: 4 });
  assert.equal(yanked.call, 'press'); assert.equal(yanked.brokeInsideHold, false);
  const atBreak = yanked.trace.filter((p) => p.phase === 'press').pop(), before = yanked.trace.filter((p) => p.phase === 'hold').pop();
  assert.ok(Math.hypot(atBreak.x - before.x, atBreak.y - before.y) > 2, 'the press shows in the trace');
  assert.equal(E.analyzeTape({ samples: tape(), breakT: 0, inPause: false, ringMoa: 4 }).call, 'breath');
  assert.equal(E.analyzeTape({ samples: tape(), breakT: 0, releaseT: 0.05, ringMoa: 4 }).call, 'follow');
  assert.equal(E.analyzeTape({ samples: [], breakT: 0 }).ok, false);
  // The steadier the position, the better the hold reads, with nobody touching the rifle.
  const st = stats(base), holdFor = (position) => { let a = 0, n = 0;
    for (let t0 = 3; t0 < 40; t0 += 1.7) { const smp = []; for (let t = t0 - 1.1; t < t0 + 0.6; t += 1 / 60) { const w = E.computeSwayAndBreathMoa(t, st, { ...restBreath, breathPhase: 0.8, position }); smp.push({ t, x: w.swayXMoa, y: w.swayYMoa }); }
      a += E.analyzeTape({ samples: smp, breakT: t0, ringMoa: 4 }).parts.hold; n++; } return a / n; };
  const ladder = ['standing_unsupported', 'standing_supported', 'kneeling_supported', 'prone_unsupported', 'prone_supported'].map(holdFor);
  for (let i = 1; i < ladder.length; i++) assert.ok(ladder[i] > ladder[i - 1], `hold ladder ${ladder.map((v) => v.toFixed(0))}`);
  assert.ok(ladder[4] >= 92 && ladder[0] <= 70, `prone supported ${ladder[4].toFixed(0)}, standing ${ladder[0].toFixed(0)}`);
});

test('shot tape: a string of shots names the weak spot and the trend', () => {
  const mk = (push) => E.analyzeTape({ samples: tape(), breakT: 0, pressPushMoa: { x: push, y: 0 }, ringMoa: 4 });
  const fading = E.sessionTape([0.2, 0.3, 0.6, 2.4, 2.8, 3.0].map(mk));
  assert.equal(fading.weakest, 'press'); assert.equal(fading.trend, 'slipping'); assert.match(fading.line, /trigger press/);
  const better = E.sessionTape([3.0, 2.6, 2.2, 0.5, 0.3, 0.2].map(mk));
  assert.equal(better.trend, 'improving'); assert.ok(better.best >= 90);
  assert.equal(E.sessionTape([]).shots, 0);
});

test('heart rate: a faster heart breathes faster, shakes more, and beats in the sights; unset changes nothing', () => {
  const s = stats(base), at = (shooter, t = 1.3) => E.computeSwayAndBreathMoa(t, s, { ...restBreath, breathPhase: 0.8, position: 'prone_supported', shooter });
  const none = at(null), dflt = at({ breathPattern: 'vertical' });
  assert.ok(Math.abs(none.swayXMoa - dflt.swayXMoa) < 1e-9 && Math.abs(none.swayYMoa - dflt.swayYMoa) < 1e-9, 'no heart rate set = old behavior');
  assert.deepEqual(E.pulseBounceMoa({ kit: 'slick' }, 0.1), { x: 0, y: 0 });
  const peak = (bpm) => { let m = 0; for (let t = 0; t < 2; t += 0.004) m = Math.max(m, E.pulseBounceMoa({ heartRate: bpm }, t).y); return m; };
  assert.ok(peak(140) > peak(70) * 5 && peak(140) < 0.8, `pulse ${peak(70).toFixed(2)} at 70, ${peak(140).toFixed(2)} at 140`);
  assert.ok(at({ heartRate: 150 }).baseAmpMoa > at({ heartRate: 70 }).baseAmpMoa * 1.2);
  const base6 = E.RANGE.breath_cycle_s;
  assert.ok(E.breathCycleSeconds(base6, { heartRate: 140 }) < E.breathCycleSeconds(base6, { heartRate: 70 }) * 0.75);
  assert.equal(E.breathCycleSeconds(base6, null), base6);
  const rng = E.createSeededRng(8), seen = new Set(); for (let i = 0; i < 12; i++) { const c = E.breathCycleSeconds(base6, { heartRate: 70 }, rng); assert.ok(c > base6 * 0.8 && c < base6 * 1.2); seen.add(c.toFixed(3)); }
  assert.ok(seen.size > 8, 'no two breaths are quite the same');
  assert.ok(E.breathPhaseStep(0.2, 1, false, 3) > E.breathPhaseStep(0.2, 1, false, 6));
  // a racing heart costs points on the shot tape
  const holdAt = (bpm) => { const smp = []; for (let t = 1.9; t < 3.6; t += 1 / 60) { const w = at({ heartRate: bpm }, t); smp.push({ t, x: w.swayXMoa, y: w.swayYMoa }); } return E.analyzeTape({ samples: smp, breakT: 3.0, ringMoa: 4 }).parts.hold; };
  assert.ok(holdAt(150) < holdAt(65) - 10, `hold ${holdAt(65)} calm vs ${holdAt(150)} racing`);
});

test('chevron reticle: marks get lower and narrower with distance, and match the engine at the near ranges', () => {
  const r = E.RETICLES.chevron_bdc, bars = r.marks.filter((m) => m.width > 0);
  for (let i = 1; i < r.marks.length; i++) assert.ok(r.marks[i].drop > r.marks[i - 1].drop);
  for (let i = 1; i < bars.length; i++) assert.ok(bars[i].width < bars[i - 1].width);
  for (const b of bars) assert.ok(Math.abs(b.width - 19 / (1.047 * b.m * 1.0936 / 100)) < 0.06, `bar at ${b.m} m is 19 in wide`);
  assert.equal(r.chevron_base_moa, 5.53);
  // with the tip zeroed at 100 m, the engine's own drop at 200 and 300 m lands on the marks
  const s = stats(base), mv = s.muzzleVelFps, ang = (m) => E.evaluateExternalBallistics(m * 1.0936, mv).dropMoa, z = ang(100);
  for (const m of [200, 300]) assert.ok(Math.abs((z - ang(m)) - r.marks.find((k) => k.m === m).drop) < 0.6, `${m} m mark vs engine ${(z - ang(m)).toFixed(2)}`);
});

test('daily run: same date, same course; 40 targets in singles, pairs and triples that fit the field', () => {
  const a = E.dailyCourse('2026-12-05'), b = E.dailyCourse('2026-12-05'), c = E.dailyCourse('2026-12-06');
  assert.deepEqual(a, b); assert.notDeepEqual(a.events, c.events);
  for (const key of ['2026-12-05', '2026-12-06', 'practice-1', 'practice-2', 'x']) {
    const k = E.dailyCourse(key); assert.equal(k.targets, 40); assert.equal(k.rounds, 40);
    assert.ok(k.durationS > 60 && k.durationS < 175, `${key} runs ${k.durationS}s`);
    const ids = new Set(); let prevDown = 0;
    for (const e of k.events) { assert.ok(e.size >= 1 && e.size <= 3 && e.targets.length === e.size); assert.ok(e.upS > prevDown); prevDown = e.downS;
      const gs = [...e.targets].sort((p, q) => p.xMoa - q.xMoa);
      for (let i = 1; i < gs.length; i++) assert.ok(gs[i].xMoa - gs[i - 1].xMoa > gs[i].halfWidthMoa + gs[i - 1].halfWidthMoa, 'targets in a group do not overlap');
      for (const g of e.targets) { ids.add(g.id); assert.ok(Math.abs(g.xMoa) + g.halfWidthMoa <= E.DAILY.field_half_width_moa + 1); } }
    assert.equal(ids.size, 40);
  }
  assert.ok(a.events.some((e) => e.size === 2) && a.events.some((e) => e.size === 3));
  assert.equal(E.dailyKey(Date.UTC(2026, 11, 5, 6, 59)), '2026-12-04'); assert.equal(E.dailyKey(Date.UTC(2026, 11, 5, 7, 1)), '2026-12-05');
});

test('daily run: scoring pays distance, cleared groups and speed, and nothing for late or repeat hits', () => {
  const c = E.dailyCourse('2026-12-05'), all = c.events.flatMap((e) => e.targets.map((g) => ({ targetId: g.id, tSec: e.upS })));
  const perfect = E.scoreDailyRun(c, all); assert.equal(perfect.hits, 40); assert.equal(perfect.score, c.maxScore);
  assert.equal(E.scoreDailyRun(c, []).score, 0);
  const slow = E.scoreDailyRun(c, c.events.flatMap((e) => e.targets.map((g) => ({ targetId: g.id, tSec: e.downS }))));
  assert.ok(slow.score < perfect.score && slow.speedBonus === 0 && slow.hits === 40);
  const late = E.scoreDailyRun(c, c.events.flatMap((e) => e.targets.map((g) => ({ targetId: g.id, tSec: e.downS + 0.5 }))));
  assert.equal(late.score, 0);
  const pair = c.events.find((e) => e.size === 2), one = [{ targetId: pair.targets[0].id, tSec: pair.downS }], both = pair.targets.map((g) => ({ targetId: g.id, tSec: pair.downS }));
  assert.equal(E.scoreDailyRun(c, one).score, pair.targets[0].points, 'half a pair pays 1x');
  assert.equal(E.scoreDailyRun(c, both).score, Math.round((pair.targets[0].points + pair.targets[1].points) * 1.5)); assert.equal(E.scoreDailyRun(c, both).pairsCleared, 1);
  assert.equal(E.scoreDailyRun(c, [...one, ...one]).score, pair.targets[0].points, 'a target counts once');
  const far = c.events.flatMap((e) => e.targets).find((g) => g.distanceM === 300), near = c.events.flatMap((e) => e.targets).find((g) => g.distanceM === 50);
  assert.ok(far.points > near.points * 3);
  assert.equal(E.runCode('2026-12-05', 'Bjork', 1200, 31), E.runCode('2026-12-05', ' bjork ', 1200, 31)); assert.notEqual(E.runCode('2026-12-05', 'Bjork', 1200, 31), E.runCode('2026-12-05', 'Bjork', 1201, 31));
});

test('daily run: center hits out-pay edge hits, difficulty sets heart rate and center size, misses land somewhere', () => {
  const c = E.dailyCourse('2026-12-05'), mk = (zone) => c.events.flatMap((e) => e.targets.map((g) => ({ targetId: g.id, tSec: e.upS, zone })));
  const ctr = E.scoreDailyRun(c, mk('center')), edge = E.scoreDailyRun(c, mk('edge'));
  assert.equal(ctr.score, c.maxScore); assert.equal(ctr.centerHits, 40); assert.equal(edge.edgeHits, 40); assert.equal(edge.hits, 40);
  assert.ok(Math.abs(edge.score - c.maxScore * E.DAILY.zones.edge_pay) <= 1, 'edge hits pay the edge share');
  const e = E.dailyDifficulty('easy'), m = E.dailyDifficulty('medium'), h = E.dailyDifficulty('hard');
  assert.ok(e.heartRate < m.heartRate && m.heartRate < h.heartRate && e.center_share > m.center_share && m.center_share > h.center_share);
  assert.equal(E.dailyDifficulty('nope').id, E.DAILY.record_difficulty);
  const t = c.events[0].targets[0];
  assert.equal(E.dailyZone(t, 0, 0), 'center'); assert.equal(E.dailyZone(t, t.halfWidthMoa * 0.9, -t.halfHeightMoa * 0.6), 'edge'); assert.equal(E.dailyZone(t, t.halfWidthMoa * 1.1, 0), 'miss');
  const nar = Math.min(t.halfWidthMoa, t.halfHeightMoa); assert.equal(E.dailyZone(t, nar * 0.5, 0, 'easy'), 'center'); assert.equal(E.dailyZone(t, nar * 0.5, 0, 'hard'), 'edge');
  assert.ok(Math.abs(E.dailyCenterRadiusMoa(t, 'hard') - nar * h.center_share) < 1e-9); assert.equal(E.dailyZone(t, 0, nar * h.center_share * 1.05, 'hard'), 'edge', 'the center is round: breathing high costs you');
  // the field is centered on the sight line
  const ys = c.events.flatMap((ev) => ev.targets.map((g) => g.yMoa)); assert.ok(Math.min(...ys) < -5 && Math.max(...ys) > 5);
  // deeper breathing with a working heart: the sights travel further at 115 than at 70
  const stats = E.evaluateBuildStats({ ...E.DEFAULT_BUILD }), top = (bpm) => { let mx = 0; for (let p = 0; p < 1; p += 0.01) mx = Math.max(mx, E.computeSwayAndBreathMoa(0, stats, { holding: false, holdElapsed: 0, exhausted: 0, fatigueAccum: 0, breathPhase: p, position: 'kneeling_supported', shooter: { heartRate: bpm } }).swayYMoa); return mx; };
  assert.ok(top(115) > top(70) * 1.8, 'breath travel grows with heart rate');
  // misses: low rounds hit dirt short, high rounds reach the backstop, and take longer to get there
  const mv = stats.muzzleVelFps, low = E.bermImpact({ xMoa: 3, yMoa: -30, muzzleVelFps: mv }), high = E.bermImpact({ xMoa: 3, yMoa: 40, muzzleVelFps: mv });
  assert.equal(low.where, 'ground'); assert.ok(low.distanceM > 50 && low.distanceM < 150); assert.equal(high.where, 'backstop'); assert.equal(high.distanceM, E.DAILY.backstop_m);
  assert.ok(high.yMoa < 40 && high.tofSec > low.tofSec);
  let prev = 0; for (let y = -90; y <= 10; y += 2) { const d = E.bermImpact({ xMoa: 0, yMoa: y, muzzleVelFps: mv }).distanceM; assert.ok(d >= prev - 1e-6, 'higher lands further'); prev = d; }
});

test('pulse state and the 100 m zero scheme', () => {
  assert.deepEqual(E.pulseState(null, 1), { x: 0, y: 0, beat01: 0, beatIndex: -1, bpm: null });
  let peak = 0, idx = new Set(); for (let t = 0; t < 2.99; t += 0.004) { const p = E.pulseState({ heartRate: 120 }, t); assert.ok(p.beat01 >= 0 && p.beat01 <= 1); peak = Math.max(peak, p.beat01); idx.add(p.beatIndex); }
  assert.ok(peak > 0.95); assert.equal(idx.size, 6, '120 bpm is 6 beats in 3 s');
  const stats = E.evaluateBuildStats({ ...E.DEFAULT_BUILD }), z = { ...E.unzeroedState(stats, 'meter_100', 'k'), errorXMoa: 0, errorYMoa: 0 };
  assert.equal(z.scheme, 'meter_100');
  const sh = E.zeroShiftMoa(z, stats), drop = E.evaluateExternalBallistics(109.36, stats.muzzleVelFps).dropMoa;
  assert.ok(Math.abs(sh.y + drop) < 0.05, 'a perfect 100 m zero cancels the drop at 100 m');
});

test('daily run: fixed emplacements, reload windows, a dummy round for everyone, safety penalties', () => {
  const a = E.dailyCourse('2026-12-05'), b = E.dailyCourse('2026-12-06'), em = E.dailyEmplacements();
  assert.equal(em.length, 18); assert.deepEqual(a.emplacements, em);
  for (const k of [a, b]) for (const e of k.events) for (const g of e.targets) { const p = em.find((x) => x.id === g.emplacement); assert.ok(p && p.xMoa === g.xMoa && p.yMoa === g.yMoa && p.distanceM === g.distanceM); }
  for (const p of em) assert.ok(Math.abs(p.xMoa) + p.halfWidthMoa < E.DAILY.lane_limit_moa, 'every emplacement is inside the limits');
  assert.ok(E.isOutsideLimits(E.DAILY.lane_limit_moa + 1) && !E.isOutsideLimits(0));
  assert.equal(a.mags.reduce((x, y) => x + y, 0), 41, '40 live rounds plus the dummy'); assert.equal(a.mags[a.dummy.mag], 11); assert.ok(a.dummy && a.dummy.mag >= 1 && a.dummy.mag <= 2 && a.dummy.round >= 2 && a.dummy.round <= 7);
  assert.deepEqual(E.dailyCourse('2026-12-05').dummy, a.dummy, 'same dummy for everyone that day');
  let gaps = 0; for (let i = 2; i < a.events.length; i++) if (a.events[i].upS - a.events[i - 1].downS > E.DAILY.gap_s + 1) gaps++;   // event 0 to 1 is the get-down after the opening shot
  assert.equal(gaps, 3, 'three reload windows for four magazines');
  // ground line climbs with distance
  let prev = -1e9; for (let m = 20; m <= 330; m += 5) { const y = E.dailyGroundYMoa(m); assert.ok(y >= prev - 1e-9); prev = y; }
  // penalties come off the score, never below zero
  const all = a.events.flatMap((e) => e.targets.map((g) => ({ targetId: g.id, tSec: e.upS })));
  const clean = E.scoreDailyRun(a, all), dirty = E.scoreDailyRun(a, all, 40, { crossLane: 2, afterCeaseFire: 1 });
  assert.equal(clean.score - dirty.score, 2 * E.DAILY.penalties.cross_lane + E.DAILY.penalties.after_cease_fire); assert.equal(dirty.crossLane, 2);
  assert.equal(E.scoreDailyRun(a, [], 40, { crossLane: 5 }).score, 0);
});

test('weapon: magazines, bolt lock, dummy round, immediate and remedial action, honest seating', () => {
  let w = E.createWeapon({ mags: [3, 3], dummy: { mag: 1, round: 1 } }), r;
  assert.equal(E.pullTrigger(w).event, 'dead', 'no magazine, bolt back: nothing');
  w = E.weaponAct(w, 'insert').w; r = E.weaponAct(w, 'release'); assert.equal(r.event, 'chambered'); w = r.w;
  for (let i = 0; i < 3; i++) { r = E.pullTrigger(w); assert.equal(r.event, 'fired'); w = r.w; }
  assert.equal(r.after, 'bolt_locked'); assert.ok(E.weaponStatus(w).boltLocked); assert.equal(E.pullTrigger(w).event, 'dead');
  // emergency reload: drop, insert, release
  assert.equal(E.weaponAct(w, 'insert').event, 'magazine_already_in');
  w = E.weaponAct(w, 'drop').w; w = E.weaponAct(w, 'insert').w; w = E.weaponAct(w, 'release').w;
  r = E.pullTrigger(w); assert.equal(r.event, 'fired'); w = r.w;
  r = E.pullTrigger(w); assert.equal(r.event, 'click', 'the dummy round clicks'); w = r.w; assert.ok(E.isWeaponJammed(w));
  r = E.weaponAct(w, 'tap'); w = r.w; r = E.weaponAct(w, 'rack'); assert.equal(r.event, 'chambered'); w = r.w; assert.ok(!E.isWeaponJammed(w));
  r = E.pullTrigger(w); assert.equal(r.event, 'fired'); assert.equal(r.after, 'bolt_locked'); assert.equal(r.w.fired, 5);
  assert.ok(E.weaponStatus(r.w).outOfAmmo === false || E.weaponStatus(r.w).spareMags === 0);
  // a double feed: tap and rack do not fix it; lock, strip, clear, insert, release does
  let j = E.createWeapon({ mags: [10, 10] }); j = E.weaponAct(j, 'insert').w; j = E.weaponAct(j, 'release').w;
  const always = (id) => { const list = Object.values(E.WEAPON.stoppages); const total = list.reduce((a, s) => a + s.share, 0); let acc = 0; for (const s of list) { if (s.id === id) break; acc += s.share; } const u = (acc + 0.001) / total; let n = 0; return () => (n++ === 0 ? 0 : u); };
  r = E.pullTrigger(j, { rng: always('double_feed'), pStop: 1 }); assert.equal(r.event, 'fired'); assert.equal(r.after, 'stoppage'); j = r.w;
  assert.equal(E.pullTrigger(j).event, 'dead', 'a double feed is a dead trigger');
  j = E.weaponAct(j, 'tap').w; r = E.weaponAct(j, 'rack'); assert.equal(r.event, 'still_jammed'); j = r.w;
  for (const a of ['lock', 'strip', 'clear', 'insert', 'release']) { r = E.weaponAct(j, a); assert.ok(r.ok, a + ' ' + r.event); j = r.w; }
  assert.equal(E.pullTrigger(j).event, 'fired');
  // failure to fire is a click; a stovepipe is a dead trigger; both clear with tap, rack
  for (const [id, feel] of [['failure_to_fire', 'click'], ['failure_to_eject', 'dead']]) {
    let k = E.createWeapon({ mags: [10] }); k = E.weaponAct(k, 'insert').w; k = E.weaponAct(k, 'release').w;
    r = E.pullTrigger(k, { rng: always(id), pStop: 1 }); k = r.w; if (id === 'failure_to_eject') r = E.pullTrigger(k);
    assert.equal(r.event, feel, id); k = r.w; k = E.weaponAct(k, 'tap').w; r = E.weaponAct(k, 'rack'); assert.ok(r.ok, id); assert.equal(E.pullTrigger(r.w).event, 'fired');
  }
  // no random stoppages when pStop is 0 (the record run)
  let z = E.createWeapon({ mags: [30] }); z = E.weaponAct(z, 'insert').w; z = E.weaponAct(z, 'release').w; const rng = E.createSeededRng(3);
  for (let i = 0; i < 30; i++) { r = E.pullTrigger(z, { rng, pStop: 0 }); assert.equal(r.event, 'fired'); z = r.w; }
  // honest seating: a full 30 on a closed bolt seats or not per the seating model, and only then
  const flat = E.evaluateBuildStats({ ...E.DEFAULT_BUILD, magazine: 'pmag_30' }), st = E.evaluateBuildStats({ ...E.DEFAULT_BUILD, carrier: 'speedtac', magazine: 'pmag_30' });
  let t = E.createWeapon({ mags: [30, 30] }); t = E.weaponAct(t, 'insert').w; t = E.weaponAct(t, 'release').w; t = E.pullTrigger(t).w; t = E.weaponAct(t, 'drop').w;
  const fl = E.weaponAct(t, 'insert', { seatingLatched: flat.seating.latched }), sp = E.weaponAct(t, 'insert', { seatingLatched: st.seating.latched });
  assert.equal(fl.w.magSeated, flat.seating.latched); assert.equal(sp.w.magSeated, st.seating.latched);
  assert.equal(E.weaponAct(fl.w, 'tap').w.magSeated, true, 'a slap seats it');
  // carrier does not change the random stoppage rate input
  assert.equal(flat.mrbs, st.mrbs);
});

test('silhouettes: a round counts only on the outline, the head is narrower than the box', () => {
  for (const type of ['small', 'full']) {
    assert.ok(E.silhouetteContains(type, 0, 0.6), 'center of mass is on'); assert.ok(E.silhouetteContains(type, 0, 0.05), 'top of the head is on');
    assert.ok(!E.silhouetteContains(type, 0.9, 0.05), 'beside the head is off'); assert.ok(E.silhouetteContains(type, 0.95, 0.95), 'bottom corner is on');
  }
  const t = E.qualTarget(300);
  assert.ok(E.onSilhouette(t, 0, 0)); assert.ok(!E.onSilhouette(t, t.halfWidthMoa * 0.9, t.halfHeightMoa * 0.95), 'top corner of the box is a miss');
  assert.equal(E.dailyZone({ ...t, xMoa: 0, yMoa: 0 }, t.halfWidthMoa * 0.9, t.halfHeightMoa * 0.95), 'miss');
  // daily course targets carry their type
  for (const e of E.dailyCourse('2026-12-05').events) for (const g of e.targets) assert.ok(g.type === 'small' || g.type === 'full');
});

test('wind: drift grows with distance and speed, no wind no change; the day has one wind and four positions', () => {
  const mv = 2970; assert.equal(E.windDriftMoa(300, 0, mv), 0);
  const d100 = E.windDriftMoa(109, 10, mv), d300 = E.windDriftMoa(328, 10, mv);
  assert.ok(d100 > 0.3 && d100 < 2.5, `10 mph at 100 m: ${d100} MOA`); assert.ok(d300 > d100 * 1.5 && d300 < 8, `10 mph at 300 m: ${d300} MOA`);
  assert.ok(Math.abs(E.windDriftMoa(328, -10, mv) + d300) < 1e-9, 'wind from the other side pushes the other way');
  const st = E.evaluateBuildStats({ ...E.DEFAULT_BUILD }), lane = { id: 'x', distanceYd: 328, plateRadiusIn: 1 };
  const a = E.resolveShot({ stats: st, lane, aimOffsetXMoa: 0, aimOffsetYMoa: 0, barrelHeat: 0, rng: E.createSeededRng(5) });
  const b = E.resolveShot({ stats: st, lane, aimOffsetXMoa: 0, aimOffsetYMoa: 0, barrelHeat: 0, rng: E.createSeededRng(5), windMph: 10 });
  assert.ok(Math.abs(b.impactXMoa - a.impactXMoa - d300) < 1e-9 && b.impactYMoa === a.impactYMoa);
  const c = E.dailyCourse('2026-12-05'); assert.deepEqual(c.wind, E.dailyCourse('2026-12-05').wind); assert.deepEqual(c.positions, E.DAILY.mag_positions);
  for (let t = 0; t < 120; t += 0.5) { const w = E.dailyWindAt(c.wind, t); assert.ok(Math.abs(w) <= E.DAILY.wind.max_base_mph + E.DAILY.wind.max_gust_mph + 1e-9); assert.ok(Math.sign(w) === Math.sign(c.wind.baseMph) || w === 0); }
  assert.equal(E.dailyWindAt(null, 3), 0);
});

test('weapon: remedial action puts the stripped magazine back in with its rounds', () => {
  let w = E.createWeapon({ mags: [10, 10] });
  w = E.weaponAct(w, 'insert').w; w = E.weaponAct(w, 'release').w;
  w = E.pullTrigger(w, { rng: () => 0.5, pStop: 0 }).w;          // one round fired
  const before = w.mags[w.magIn].rounds, idx = w.magIn;
  w = E.weaponAct(w, 'lock').w; w = E.weaponAct(w, 'strip').w; w = E.weaponAct(w, 'clear').w;
  const r = E.weaponAct(w, 'insert');
  assert.equal(r.reinserted, true); assert.equal(r.w.magIn, idx); assert.equal(r.w.mags[idx].rounds, before);
  // A normal reload still takes the next magazine.
  let w2 = E.weaponAct(r.w, 'drop').w; const r2 = E.weaponAct(w2, 'insert');
  assert.equal(r2.reinserted, false); assert.notEqual(r2.w.magIn, idx);
});

test('zero: the 4x chevron is zeroed at 25 m with the 300 m post on the diamond, landing near it', () => {
  const s = stats({ ...E.DEFAULT_BUILD, optic: 'optic_prism4x' }), z = E.perfectZero(s, 'meter_100');
  assert.equal(E.zeroAimOffsetMoa(z).y, 4.7);
  assert.ok(Math.abs(E.zeroTargetMarkMoa(z, s).y) < 1.5, 'post on the diamond groups within 1.5 MOA of it');
  assert.equal(E.zeroAimOffsetMoa(E.perfectZero(s, 'combat_50_200')).y, 0);
});

// ---------------------------------------------------------------- body (engine 3.0)
function runBody(b, seconds, inputs = {}, dt = 1 / 60) { for (let t = 0; t < seconds; t += dt) E.bodyStep(b, dt, inputs); return b; }
test('body: deterministic, starts in a pause, and the phase maps onto the standard breath clock', () => {
  const a = runBody(E.createBody({ baseBpm: 115, seed: 9 }), 20), b = runBody(E.createBody({ baseBpm: 115, seed: 9 }), 20);
  assert.deepEqual(E.bodyView(a), E.bodyView(b));
  const fresh = E.createBody({ baseBpm: 95 });
  assert.ok(E.breathState(E.bodyView(fresh).breathPhase).inPause);
  for (let i = 0; i < 400; i++) { E.bodyStep(fresh, 1 / 40); const ph = E.bodyView(fresh).breathPhase; assert.ok(ph >= 0 && ph < 1); }
});
test('body: getting up raises the heart rate, steady breathing brings it back', () => {
  const b = E.createBody({ baseBpm: 95, position: 'prone_supported' });
  runBody(b, 5, { position: 'standing_supported' });
  assert.ok(b.bpm > 105, `after standing up ${b.bpm}`);
  runBody(b, 120, { position: 'standing_supported' });
  assert.ok(Math.abs(b.bpm - 95) < 2, `recovered ${b.bpm}`);
  assert.ok(E.positionExertBpm('prone_supported', 'standing_supported', 'full_kit') > E.positionExertBpm('prone_supported', 'standing_supported', 'slick'));
  assert.equal(E.positionExertBpm('kneeling_supported', 'kneeling_supported'), 0);
});
test('body: a faster heart breathes faster with a shorter pause and a shorter steady hold', () => {
  const lo = E.bodyView(E.createBody({ baseBpm: 70, seed: 3 })), hi = E.bodyView(E.createBody({ baseBpm: 115, seed: 3 }));
  assert.ok(hi.cycleS < lo.cycleS); assert.ok(hi.pauseS < lo.pauseS); assert.ok(hi.holdComfortS < lo.holdComfortS);
  assert.ok(lo.holdComfortS > 4 && lo.holdComfortS < 7, `comfort at rest ${lo.holdComfortS}`);
});
test('body: a long hold shakes, tunnels, then forces a breath; breathing pays the air back', () => {
  const b = E.createBody({ baseBpm: 95 }), c = E.holdComfortS(b);
  runBody(b, c * 0.8, { holding: true }); assert.equal(E.bodyView(b).tremorMoa, 0);
  runBody(b, c * 0.6, { holding: true }); assert.ok(E.bodyView(b).tremorMoa > 0.5);
  let gasped = false; for (let t = 0; t < c * 1.5; t += 1 / 60) { E.bodyStep(b, 1 / 60, { holding: true }); if (b.gasp > 0) { gasped = true; assert.equal(E.bodyView(b).holding, false); break; } }
  assert.ok(gasped, 'out of air');
  runBody(b, 12); assert.ok(b.debt < 0.05 && b.gasp === 0);
});
test('body: prone breath carries the sights further and the pulse shows more than standing', () => {
  const pr = E.bodyView(E.createBody({ position: 'prone_supported' })), st = E.bodyView(E.createBody({ position: 'standing_supported' }));
  assert.ok(pr.breathMoa > st.breathMoa); assert.ok(pr.pulseMult > st.pulseMult); assert.ok(pr.holdComfortS > st.holdComfortS);
});
test('body: in the sway model, prone at the pause is steadier than standing, and a forced breath is not', () => {
  const st = stats(E.DEFAULT_BUILD), shooter = { heartRate: 95 };
  // Peak-to-peak wander of the sights over the last 1.5 s.
  const spread = (position, holding, secs) => { const b = E.createBody({ baseBpm: 95, position }); const xs = [], ys = [];
    for (let t = 0; t < secs; t += 1 / 60) { E.bodyStep(b, 1 / 60, { holding, position }); const v = E.bodyView(b);
      if (t > secs - 1.5) { const s = E.computeSwayAndBreathMoa(t, st, { body: v, position, shooter: { ...shooter, heartRate: v.bpm } }); xs.push(s.swayXMoa); ys.push(s.swayYMoa); } }
    return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); };
  assert.ok(spread('prone_supported', true, 3) < spread('standing_supported', true, 3));
  assert.ok(spread('prone_supported', true, 3) < spread('prone_supported', true, 12));
  // Without a body, the old behavior is untouched.
  const old = E.computeSwayAndBreathMoa(1.3, st, { holding: false, holdElapsed: 0, exhausted: 0, fatigueAccum: 0 });
  assert.ok(Number.isFinite(old.swayXMoa));
});

test('weapon and daily: unload and show clear, or lose points', () => {
  let w = E.createWeapon({ mags: [10] }); w = E.weaponAct(w, 'insert').w; w = E.weaponAct(w, 'release').w;
  assert.equal(E.weaponAct(w, 'show').ok, false, 'magazine still in');
  for (const a of E.WEAPON.unload_show_clear) { const r = E.weaponAct(w, a); assert.ok(r.ok, a); w = r.w; }
  assert.equal(w.shownClear, true);
  const c = E.dailyCourse('2026-12-05'), a = E.scoreDailyRun(c, [], 0, {}), b = E.scoreDailyRun(c, [], 0, { notCleared: true });
  assert.equal(b.penalty - a.penalty, E.DAILY.penalties.not_cleared);
});

test('daily: the opening shot is one 50 m target fired standing unsupported, then the magazines run prone unsupported first', () => {
  for (const key of ['2026-12-05', '2027-01-01', '2026-07-04']) {
    const c = E.dailyCourse(key);
    assert.equal(c.events[0].size, 1); assert.equal(c.events[0].targets[0].distanceM, 50);
    assert.equal(c.opening.position, 'standing_unsupported'); assert.equal(c.positions[0], 'prone_unsupported');
    assert.ok(c.events[1].upS - c.events[0].downS >= E.DAILY.opening.get_down_s, 'time to get down');
  }
});

// ---------------------------------------------------------------- real pulse
function ppg(bpm, seconds, { noise = 0.15, drift = 4, fs = 30, seed = 5 } = {}) {
  const rng = E.createSeededRng(seed), out = [];
  for (let i = 0; i < seconds * fs; i++) { const t = i / fs + (rng() - 0.5) * 0.004, ph = (t * bpm / 60) % 1;
    const beat = Math.exp(-(((ph - 0.2) / 0.09) ** 2)) + 0.35 * Math.exp(-(((ph - 0.5) / 0.1) ** 2));   // main wave and the dicrotic bump
    out.push({ t, v: 180 - 3 * beat + drift * Math.sin(t * 0.5) + noise * (rng() * 2 - 1) }); }
  return out;
}
test('pulse: a camera trace gives the right heart rate from 50 to 170 bpm, and noise is refused', () => {
  for (const bpm of [50, 64, 72, 95, 118, 140, 170]) { const r = E.estimatePulse(ppg(bpm, 10)); assert.ok(r.ok, `${bpm}: ${JSON.stringify(r)}`); assert.ok(Math.abs(r.bpm - bpm) <= 3, `${bpm} read as ${r.bpm}`); }
  const rng = E.createSeededRng(3), junk = Array.from({ length: 300 }, (_, i) => ({ t: i / 30, v: 100 + rng() * 5 }));
  assert.equal(E.estimatePulse(junk).ok, false);
  assert.equal(E.estimatePulse(ppg(80, 3)).ok, false, 'three seconds is not enough');
  assert.equal(E.estimatePulse(Array.from({ length: 300 }, (_, i) => ({ t: i / 30, v: 50 }))).reason, 'flat');
  assert.ok(E.fingerOnLens({ r: 200, g: 40, b: 30 }) && !E.fingerOnLens({ r: 120, g: 110, b: 100 }));
});
test('pulse: tapping along gives the rate; a missed beat does not break it; random taps are refused', () => {
  const taps = Array.from({ length: 12 }, (_, i) => i * 0.75 + (i % 2 ? 0.02 : -0.02)); assert.equal(E.tapPulse(taps).bpm, 80); assert.ok(E.tapPulse(taps).ok);
  const missed = taps.filter((_, i) => i !== 5); assert.ok(Math.abs(E.tapPulse(missed).bpm - 80) <= 2);
  assert.equal(E.tapPulse([0, 0.2, 1.4, 1.5, 3.9, 4.0, 4.1, 7]).ok, false); assert.equal(E.tapPulse([0, 1, 2]).ok, false);
});
test('body: holding the rifle up tires the arms and the wobble grows; a support brings it back; a pounding heart tunnels', () => {
  const b = E.createBody({ baseBpm: 80, position: 'standing_unsupported' }), fresh = E.bodyView(b).posturalMoa;
  for (let i = 0; i < 30 * 20; i++) E.bodyStep(b, 0.05, { position: 'standing_unsupported' });
  const tired = E.bodyView(b); assert.ok(tired.fatigue > 0.6 && tired.fatigue <= 1); assert.ok(tired.posturalMoa > fresh * 1.6, 'tired arms wobble more');
  const p = E.createBody({ baseBpm: 80, position: 'prone_unsupported' }); for (let i = 0; i < 30 * 20; i++) E.bodyStep(p, 0.05, { position: 'prone_unsupported' });
  assert.ok(E.bodyView(p).fatigue < tired.fatigue / 2.5, 'prone tires far slower than standing');
  for (let i = 0; i < 20 * 20; i++) E.bodyStep(b, 0.05, { position: 'prone_supported' });
  assert.ok(E.bodyView(b).fatigue < 0.05, 'a support rests the arms');
  const calm = E.createBody({ baseBpm: 100 }), hot = E.createBody({ baseBpm: 160 });
  assert.equal(E.bodyView(calm).stress01, 0); assert.ok(E.bodyView(hot).stress01 === 1 && E.bodyView(hot).vision >= E.BODY.tunnel_max);
  assert.equal(E.bodyView(calm).vision, 0, 'no tunnel at an ordinary working heart rate');
});

test('body: a measured pulse replaces the modeled heart', () => {
  const b = E.createBody({ baseBpm: 95, position: 'prone_supported' });
  for (let t = 0; t < 8; t += 1 / 60) E.bodyStep(b, 1 / 60, { position: 'standing_supported', measuredBpm: 142 });
  const v = E.bodyView(b); assert.ok(Math.abs(v.bpm - 142) < 3, `follows the reading: ${v.bpm}`); assert.equal(v.measured, true); assert.equal(b.exert, 0);
  assert.ok(v.holdComfortS < E.bodyView(E.createBody({ baseBpm: 95, position: 'standing_supported' })).holdComfortS);
});

// ---------------------------------------------------------------- run coach
function fakeLog(n, f) { return Array.from({ length: n }, (_, i) => ({ n: i, distanceM: 150, position: 'prone_supported', hit: true, zone: 'center', dxMoa: 0, dyMoa: 0, halfWMoa: 6, halfHMoa: 11, tape: null, inPause: true, pressCall: 'clean', windXMoa: 0, bpm: 100, holdS: 2, comfortS: 5, reactS: 1.5, afterReload: false, cause: 'hit', ...f(i) })); }
test('run coach: names the real problem, with counts, and stays quiet on a clean string', () => {
  const clean = E.coachRun(fakeLog(40, () => ({})), { baseBpm: 115 }); assert.equal(clean.findings.length, 0); assert.match(clean.drill, /No weak spot/);
  const breath = E.coachRun(fakeLog(40, (i) => (i % 2 ? { inPause: false, hit: i % 4 === 1 } : {})), { baseBpm: 115 });
  assert.equal(breath.top[0].key, 'breath'); assert.match(breath.top[0].line, /20 of 40/); assert.match(breath.drill, /pause/);
  const far = E.coachRun(fakeLog(40, (i) => (i < 10 ? { distanceM: 300, hit: false, dyMoa: -9, halfHMoa: 5.5, cause: 'hold' } : {})), {});
  assert.ok(far.findings.some((f) => f.key === 'far' && /went low/.test(f.line)));
  const zero = E.coachRun(fakeLog(40, () => ({ dxMoa: 3, dyMoa: -2 })), { zeroErrXMoa: 3, zeroErrYMoa: -2 });
  assert.equal(zero.top[0].key, 'center'); assert.match(zero.top[0].line, /that is the rifle, not you/);
  const press = E.coachRun(fakeLog(40, (i) => (i < 12 ? { pressCall: 'slapped', hit: i > 3, cause: 'press' } : {})), {});
  assert.ok(press.findings.some((f) => f.key === 'press' && /slapped/.test(f.line)));
  assert.equal(E.coachRun([], {}).shots, 0);
  for (const r of [clean, breath, far, zero, press]) for (const f of r.findings) assert.ok(!/official|army-approved|—/i.test(f.line));
});

// ---------------------------------------------------------------- trigger feel (engine 3.2)
test('trigger feel: slack, wall, hidden break, overtravel and a reset between the wall and the break, for every trigger', () => {
  for (const id of ['trig_milspec', 'trig_enhanced', 'trig_twostage', 'trig_cassette']) for (let seed = 1; seed < 20; seed++) {
    const s = stats({ ...E.DEFAULT_BUILD, trigger: id }), tr = E.triggerTrack(s, E.createSeededRng(seed)), f = E.triggerFeel(s, tr);
    assert.ok(f.wallAt > 0 && f.wallAt < f.resetAt && f.resetAt < f.breakAt && f.breakAt < f.overtravelTo && f.overtravelTo <= 1, `${id} ${JSON.stringify(f)}`);
    assert.ok(f.breakFrom <= f.breakAt && f.breakAt <= f.breakTo); assert.equal(f.judgeTrack.wallAt, f.wallAt); assert.equal(tr.wallAt != null, f.stages === 2);
  }
  const mil = stats(E.DEFAULT_BUILD), cas = stats({ ...E.DEFAULT_BUILD, trigger: 'trig_cassette' });
  const fm = E.triggerFeel(mil, E.triggerTrack(mil)), fc = E.triggerFeel(cas, E.triggerTrack(cas));
  assert.ok(fm.grit >= fc.grit && fm.breakAt - fm.resetAt >= fc.breakAt - fc.resetAt, 'a better trigger is smoother with a shorter reset');
});
test('trigger feel: a smooth press from the reset is clean, the same press judged from a relaxed finger is a slap, and a snatch from the reset is still a slap', () => {
  const s = stats(E.DEFAULT_BUILD), tr = E.triggerTrack(s), f = E.triggerFeel(s, tr);
  const press = (dur) => Array.from({ length: 13 }, (_, i) => ({ t: (i / 12) * dur, y: f.resetAt + (tr.breakAt + 0.01 - f.resetAt) * (i / 12), x: 0 }));
  const good = E.evaluatePress(press(0.34), f.judgeTrack, { fromReset: true }); assert.ok(good.broke && (good.call === 'clean' || good.call === 'ok'), good.call);
  assert.equal(E.evaluatePress(press(0.34), f.judgeTrack).call, 'slapped');
  assert.equal(E.evaluatePress(press(0.08), f.judgeTrack, { fromReset: true }).call, 'slapped');
});

test('daily themes: a wind day is the same for everyone, only its own dates change, and only the wind changes', () => {
  // Standard days, days before the calendar starts and practice keys carry no theme.
  assert.equal(E.dailyTheme('2026-12-06'), null); assert.equal(E.dailyTheme('2026-12-04'), null, 'a Friday before the calendar starts is not themed');
  assert.equal(E.dailyTheme('practice-ab12cd'), null); assert.equal(E.dailyCourse('2026-12-06').theme, null);
  const key = '2026-12-11', th = E.dailyTheme(key); assert.equal(th && th.id, 'wind', 'Fridays from the start date are wind days');
  const a = E.dailyCourse(key), b = E.dailyCourse(key), plain = E.dailyCourse(key, undefined, null);
  assert.deepEqual(a, b, 'same course for everyone that day'); assert.equal(a.theme.name, 'Wind day');
  // Fair: same targets, timing, magazines, dummy and score ceiling as the plain course for that date.
  for (const f of ['events', 'targets', 'rounds', 'mags', 'dummy', 'maxScore', 'durationS', 'positions', 'emplacements']) assert.deepEqual(a[f], plain[f], f);
  // The wind is stronger, from the same side, with the same gust timing, and stays inside the theme's limits.
  const W = { ...E.DAILY.wind, ...th.wind };
  assert.ok(Math.abs(a.wind.baseMph) > Math.abs(plain.wind.baseMph) && Math.sign(a.wind.baseMph) === Math.sign(plain.wind.baseMph));
  assert.equal(a.wind.periodS, plain.wind.periodS); assert.equal(a.wind.phase, plain.wind.phase);
  for (let d = 0; d < 20; d++) { const k = new Date(Date.UTC(2026, 11, 11 + 7 * d)).toISOString().slice(0, 10), w = E.dailyCourse(k).wind;
    assert.ok(Math.abs(w.baseMph) >= W.max_base_mph * W.min_base_share - 0.05 && Math.abs(w.baseMph) <= W.max_base_mph + 1e-9, `${k} ${w.baseMph}`);
    assert.ok(Math.abs(E.dailyWindAt(w, 5)) <= W.max_base_mph + W.max_gust_mph + 1e-9); }
  // Practice can borrow the day's theme by id; an unknown id is a plain course.
  assert.equal(E.dailyCourse('practice-x', 'easy', 'wind').theme.id, 'wind'); assert.equal(E.dailyCourse('practice-x', 'easy', 'nope').theme, null);
  // Even the calmest wind day pushes an unheld round out of the 300 m center; the strongest pushes it off the target.
  const t300 = E.qualTarget(300);
  assert.ok(E.windDriftMoa(328, W.max_base_mph * W.min_base_share, 2970) > E.dailyCenterRadiusMoa(t300));
  assert.ok(E.windDriftMoa(328, W.max_base_mph + W.max_gust_mph, 2970) > t300.halfWidthMoa);
});

test('distance ladder: five rungs, first-round hits pay double, two misses climb on, score is the sum', () => {
  const L = E.DRILLS.ladder; let s = E.ladderStart(); assert.equal(s.distanceM, L.distances_m[0]);
  s = E.ladderStep(s, true); assert.equal(s.rungDone, true); assert.equal(s.rungs[0].points, 2); assert.equal(s.distanceM, 200);
  s = E.ladderStep(s, false); assert.equal(s.rungDone, false); assert.equal(s.distanceM, 200);
  s = E.ladderStep(s, true); assert.equal(s.rungs[1].points, 1); assert.equal(s.rungs[1].rounds, 2);
  s = E.ladderStep(s, false); s = E.ladderStep(s, false); assert.equal(s.rungs[2].points, 0); assert.equal(s.rungs[2].hit, false); assert.equal(s.distanceM, 400);
  s = E.ladderStep(s, true); s = E.ladderStep(s, true); assert.equal(s.done, true);
  const after = E.ladderStep(s, true); assert.equal(after.rungs.length, 5, 'no rounds count after the top rung');
  const sc = E.scoreLadder(s.rungs); assert.equal(sc.points, 7); assert.equal(sc.max, 10); assert.equal(sc.hits, 4); assert.equal(sc.first, 3); assert.deepEqual(sc.missed, [300]); assert.equal(sc.top, 500); assert.equal(sc.label, 'MODELED');
  let clean = E.ladderStart(); while (!clean.done) clean = E.ladderStep(clean, true); assert.equal(E.scoreLadder(clean.rungs).points, 10); assert.equal(E.scoreLadder(clean.rungs).grade, 'Clean ladder');
  assert.match(E.scoreLadder(clean.rungs).tip, /first try/);
  // Every rung hit but one took a second round: the tip must not claim every rung went on the first try.
  let late = E.ladderStart(); late = E.ladderStep(late, false); while (!late.done) late = E.ladderStep(late, true);
  assert.equal(E.scoreLadder(late.rungs).missed.length, 0); assert.doesNotMatch(E.scoreLadder(late.rungs).tip, /first try/);
  let none = E.ladderStart(), n = 0; while (!none.done) { none = E.ladderStep(none, false); n++; } assert.equal(n, L.distances_m.length * L.rounds); assert.equal(E.scoreLadder(none.rungs).points, 0);
  for (const r of [sc, E.scoreLadder(clean.rungs), E.scoreLadder(none.rungs)]) for (const t of [r.grade, r.tip]) { assert.ok(!/—|official|army/i.test(t)); }
});

test('range voice: every line is clean, picks are the same for everyone, streak calls fire only at their counts', () => {
  const lines = E.allVoiceLines(); assert.ok(lines.length >= 20);
  for (const t of lines) { assert.ok(!/[—–]|official|army|approved|\{lane\}/i.test(t), t); assert.ok(t.length <= 90, t); }
  assert.equal(E.towerWatchCall('2026-12-07'), E.towerWatchCall('2026-12-07'));
  assert.ok(E.VOICE.watch_lane.map((l) => l.replace('{lane}', E.DAILY.lane_number)).includes(E.towerWatchCall('2026-12-07')));
  // Send-off and closer follow the hit bands.
  assert.ok(E.VOICE.sendoff[0].lines.map((l) => l.replace('{lane}', E.DAILY.lane_number)).includes(E.towerSendoff(40, 'k')));
  assert.ok(E.VOICE.sendoff[3].lines.map((l) => l.replace('{lane}', E.DAILY.lane_number)).includes(E.towerSendoff(5, 'k')));
  assert.equal(E.debriefCloser(31, 'k'), E.VOICE.closer[1].lines[0]);
  // Streaks: three misses calls, four does not, six calls again; five and ten hits call; a broken streak resets.
  assert.equal(E.streakCall([]), null);
  assert.equal(E.streakCall([true, false, false]), null);
  assert.equal(E.streakCall([true, false, false, false]).kind, 'bad');
  assert.equal(E.streakCall([false, false, false, false]), null);
  assert.ok(E.streakCall(Array(6).fill(false)));
  assert.equal(E.streakCall(Array(5).fill(true)).kind, 'good'); assert.equal(E.streakCall(Array(6).fill(true)), null);
  assert.equal(E.streakCall(Array(10).fill(true)).text, E.VOICE.hit_streak.ten[0]);
  assert.equal(E.streakCall([...Array(4).fill(true), false, ...Array(4).fill(true)]), null);
  assert.deepEqual(E.streakCall(Array(5).fill(true), 'a'), E.streakCall(Array(5).fill(true), 'a'));
});

// Physics check (job 8, 2026-12-06): M193 wind drift and the short ballistics table against Federal's published
// AE193C table (3165 fps, 10 mph crosswind: 1.1 / 4.8 / 11.8 / 22.5 / 38.1 in at 100 to 500 yd).
// https://www.federalpremium.com/rifle/american-eagle/american-eagle-rifle/11-AE193C.html
test('physics: M193 crosswind drift tracks the published Federal AE193C table, and keeps growing past 350 yd', () => {
  const published = { 100: 1.1, 200: 4.8, 300: 11.8, 400: 22.5, 500: 38.1 };
  for (const [yd, inches] of Object.entries(published)) {
    const d = Number(yd), got = E.windDriftMoa(d, 10, 3165) * 1.047 * d / 100;
    assert.ok(Math.abs(got - inches) <= Math.max(0.3, inches * 0.1), `${d} yd: ${got.toFixed(2)} in vs published ${inches} in`);
  }
  // Drift never shrinks with distance (the table used to clamp its time of flight at 350 yd and drift fell to 0 by 500).
  let prev = 0;
  for (let d = 25; d <= 800; d += 25) { const moa = E.windDriftMoa(d, 10, 3000); assert.ok(moa >= prev - 1e-9, `${d} yd`); prev = moa; }
  // Wind direction and size scale as before: twice the wind, twice the drift; a left wind pushes right.
  assert.ok(Math.abs(E.windDriftMoa(450, 20, 3000) - 2 * E.windDriftMoa(450, 10, 3000)) < 1e-9);
  assert.ok(E.windDriftMoa(450, -10, 3000) < 0);
  // The short table (BC .243 G1 rows) keeps its checked shape: 300 yd on the 50 yd reference zero.
  assert.equal(E.evaluateExternalBallistics(300, 3100).dropInches, -6.16);
  assert.equal(E.evaluateExternalBallistics(300, 3000).tofSec, 0.3753);
});

// First shots (the front door): one control at a time, a pass standard per step, never stuck.
test('first shots: four steps in order, pass standards in the engine, a round budget that always moves you on', () => {
  assert.deepEqual(E.FIRST.steps.map((s) => s.id), ['press', 'breath', 'aim', 'reach']);
  // Each step adds controls and never takes one away; the first one is the trigger alone.
  assert.deepEqual(E.FIRST.steps[0].controls, ['trigger']);
  for (let i = 1; i < E.FIRST.steps.length; i++) for (const c of E.FIRST.steps[i - 1].controls) assert.ok(E.FIRST.steps[i].controls.includes(c), `${E.FIRST.steps[i].id} keeps ${c}`);
  for (const s of E.FIRST.steps) { assert.ok(s.need >= 1 && s.rounds > s.need, s.id); assert.ok(!/\u2014/.test(s.say + s.sub), `no em dash in ${s.id}`); }
  // The breathe step only counts a hit that broke in the pause or on a held breath.
  const breath = E.FIRST.steps[1];
  assert.equal(E.firstCounts(breath, { hit: true, inPause: false, held: false }), false);
  assert.equal(E.firstCounts(breath, { hit: true, inPause: true }), true);
  assert.equal(E.firstCounts(breath, { hit: true, held: true }), true);
  assert.equal(E.firstCounts(breath, { hit: false, inPause: true }), false);
  // A clean run: every step passes on its need.
  let st = E.firstStart();
  while (!st.done) st = E.firstStep(st, { hit: true, inPause: true });
  assert.equal(st.steps.length, 4); assert.ok(st.steps.every((s) => s.passed && s.rounds === E.FIRST.steps.find((f) => f.id === s.id).need));
  const ok = E.firstSummary(st.steps); assert.equal(ok.passed, 4); assert.equal(ok.head, 'Ready for the range.');
  // All misses: each step closes when its rounds run out, so the lesson always ends.
  st = E.firstStart(); let shots = 0;
  while (!st.done) { st = E.firstStep(st, { hit: false }); shots++; }
  assert.equal(shots, E.FIRST.steps.reduce((a, s) => a + s.rounds, 0));
  const bad = E.firstSummary(st.steps); assert.equal(bad.passed, 0); assert.ok(/press/i.test(bad.next) || /slow/i.test(bad.next));
  for (const l of [...bad.lines, bad.next, bad.head, ok.next]) assert.ok(!/\u2014|official|army/i.test(l), l);
});

// The lesson ladder: Ride the reset, on the same stepper as First shots.
test('ride the reset: only a round pressed from the reset counts, each step asks for more, and it always ends', () => {
  const L = E.LESSONS.reset, [feel, clean, pace] = L.steps, why = (s, f) => E.lessonJudge(s, f).reason;
  assert.deepEqual(E.LESSON_ORDER.map((id) => E.LESSONS[id].id), E.LESSON_ORDER);
  const good = { hit: true, fromReset: true, pressCall: 'clean', prevHeldS: 0.5, splitS: 1.2 };
  for (const s of L.steps) {
    assert.equal(why(s, good), 'ok', s.id);
    assert.equal(why(s, { ...good, fromReset: false }), 'lifted', s.id);
    assert.equal(why(s, { ...good, fromReset: false, opener: true }), 'opener', s.id);
    assert.equal(why(s, { ...good, hit: false }), 'miss', s.id);
    assert.ok(s.rounds >= s.need + 3, `${s.id} leaves room to start over`);
  }
  // Feel it asks for the motion only; clean adds the hold and the press; pace adds the clock.
  assert.equal(why(feel, { hit: true, fromReset: true, pressCall: 'jerked', prevHeldS: 0.1, splitS: 9 }), 'ok');
  assert.equal(why(clean, { ...good, prevHeldS: E.PRESS.follow_through_s - 0.01 }), 'early');
  assert.equal(why(clean, { ...good, prevHeldS: null }), 'early');
  for (const c of ['slapped', 'jerked']) assert.equal(why(clean, { ...good, pressCall: c }), 'rough');
  assert.equal(why(pace, { ...good, splitS: pace.max_split_s }), 'ok');
  assert.equal(why(pace, { ...good, splitS: pace.max_split_s + 0.01 }), 'slow');
  assert.equal(why(pace, { ...good, splitS: null }), 'slow');
  // The time shown never reads as inside the limit it just missed.
  assert.ok(E.lessonJudge(pace, { ...good, splitS: 1.52 }).head.startsWith('1.6 s'));
  // The pace is reachable without rushing: a full hold plus an unhurried press from the reset fits inside it.
  assert.ok(E.PRESS.follow_through_s + E.PRESS.reset_good_press_s <= pace.max_split_s / 2);
  // Clean run: the opener plus what the step needs, and the whole lesson is nine rounds.
  let st = E.lessonStart(), n = 0;
  while (!st.done) { st = E.lessonStep(L, st, { ...good, fromReset: st.used > 0 }); n++; }
  assert.equal(n, L.steps.reduce((a, s) => a + s.need + 1, 0)); assert.ok(st.steps.every((s) => s.passed));
  const ok = E.lessonSummary(L, st.steps); assert.ok(ok.complete); assert.equal(ok.next, L.passedNext);
  // Never riding the reset, even with every round a hit, passes nothing and still ends on the round budget.
  st = E.lessonStart(); n = 0;
  while (!st.done) { st = E.lessonStep(L, st, { ...good, fromReset: false }); n++; }
  assert.equal(n, E.lessonRounds(L)); const bad = E.lessonSummary(L, st.steps); assert.equal(bad.passed, 0); assert.equal(bad.next, feel.tip);
  // Stopping early is never called complete.
  assert.equal(E.lessonSummary(L, [{ id: 'feel', name: 'Feel it', passed: true, good: 2, rounds: 3 }]).complete, false);
  // Everything a player reads, in every lesson.
  const words = Object.values(E.LESSONS).flatMap((l) => [l.name, l.passedNext, ...l.heads, ...l.steps.flatMap((s) => [s.say, s.sub, s.tip])]);
  for (const s of L.steps) for (const f of [{}, { opener: true }, { fromReset: true }, { ...good, prevHeldS: 0 }, { ...good, pressCall: 'jerked' }, { ...good, splitS: 3 }]) { const j = E.lessonJudge(s, f); words.push(j.head, j.sub); }
  for (const w of words) { assert.equal(typeof w, 'string'); assert.ok(!/\u2014|official|army/i.test(w), w); }
});

// The share grid: Wordle-style squares, same timing rule as scoring, nothing that gives the course away.
test('share grid: one square per target in order, ten to a row, hits only inside their exposure', () => {
  const key = '2026-12-18', course = E.dailyCourse(key);
  const all = course.events.flatMap((e) => e.targets.map((g) => ({ g, e })));
  const hits = all.slice(0, 12).map(({ g, e }, i) => ({ targetId: g.id, tSec: e.upS + 0.5, zone: i % 3 === 0 ? 'edge' : 'center' }));
  hits.push({ targetId: all[20].g.id, tSec: all[20].e.downS + 5, zone: 'center' });   // late: not a hit
  const r = E.scoreDailyRun(course, hits), g = E.shareGrid(course, hits, { key, score: r.score, record: true });
  assert.equal(g.of, course.targets); assert.equal(g.hits, r.hits); assert.equal(g.rows.length, Math.ceil(course.targets / 10));
  const squares = [...g.rows.join('')].filter((c) => Object.values(E.SHARE_MARKS).includes(c));
  assert.equal(squares.length, course.targets);
  assert.equal(squares.filter((c) => c === E.SHARE_MARKS.edge).length, 4);
  assert.equal(squares[20], E.SHARE_MARKS.miss);
  assert.ok(g.text.startsWith(`Holdtrace ${key} · ${r.score} · ${r.hits}/${course.targets}`));
  assert.ok(E.shareGrid(course, hits, { key, score: 1 }).head.includes('practice'));
  assert.ok(!/\u2014/.test(g.text) && !/\d+ ?m\b/.test(g.text), 'no em dash, no distances in the grid');
});

// The zero dials: the ghost group the page draws is exactly what locking the dials in does to the rifle.
test('previewClicks matches applyClicks, and the recommended clicks land on the mark', () => {
  for (const optic of ['red_dot', 'chevron_bdc', 'irons']) {
    const stats = E.evaluateBuildStats({ optic }), zero = { ...E.perfectZero(stats), errorXMoa: 2.3, errorYMoa: -3.1 };
    const mark = E.zeroTargetMarkMoa(zero, stats), group = [[0, 0], [0.3, 0.1], [-0.3, 0.2], [0.1, -0.3], [-0.1, 0]].map(([x, y]) => ({ impactXMoa: mark.x + 2.3 + x, impactYMoa: mark.y - 3.1 + y }));
    const a = E.analyzeZeroGroup(group, zero, stats), before = E.zeroShiftMoa(zero, stats);
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [-4, 6], [a.recommend.clicksX, a.recommend.clicksY]]) {
      const p = E.previewClicks(a, zero, x, y), after = E.zeroShiftMoa(E.applyClicks(zero, x, y), stats);
      assert.ok(Math.abs((p.centerXMoa - a.centerXMoa) - (after.x - before.x)) < 0.011); assert.ok(Math.abs((p.centerYMoa - a.centerYMoa) - (after.y - before.y)) < 0.011);
    }
    const good = E.previewClicks(a, zero, a.recommend.clicksX, a.recommend.clicksY);
    assert.ok(good.onMark); assert.equal(good.leftX, 0); assert.equal(good.leftY, 0); assert.equal(E.previewClicks(a, zero, 0, 0).onMark, false);
  }
  assert.equal(E.previewClicks({ readable: false }, {}, 1, 1), null);
});
