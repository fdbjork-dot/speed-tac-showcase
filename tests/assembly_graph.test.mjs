// Speed-Tac V4 Recursive WeaponAssemblyGraph & Physics Invariant Tests
// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PART_CATALOG,
  POSTURES,
  SOCKET_SCHEMA,
  SHOULDER_PIVOT_IN,
  createDefaultAssemblyGraph,
  cloneAssemblyGraph,
  validateAssemblyGraph,
  swapPart,
  removePart,
  getPartAtPath,
  listInstalledParts,
  evaluateAssemblyPhysics,
  getPostureBiomechanics,
  getOpticSpec,
  getMuzzleDustFactor,
  evaluateAssemblyBallistics,
  graphFromBuild,
  DEFAULT_BUILD,
  MILSPEC_BASELINE_BUILD,
  airDensity,
  longRangeBallistics,
  longWindDriftMoa,
} from '../js/engine/index.js';

// =============================================================================
// 1. RECURSIVE SOCKET TREE STRUCTURE & MUTATION INVARIANTS
// =============================================================================
test('default graph: builds complete valid recursive socket tree', () => {
  const g = createDefaultAssemblyGraph();
  const v = validateAssemblyGraph(g);
  assert.equal(v.valid, true, `Expected valid default graph, got: ${v.errors.join('; ')}`);
  assert.equal(g.slot, 'lower');
  assert.ok(g.sockets.trigger);
  assert.ok(g.sockets.buffer_system);
  assert.ok(g.sockets.mag_well.sockets.magazine.sockets.ammo_load);
  assert.ok(g.sockets.upper.sockets.bcg);
  assert.ok(g.sockets.upper.sockets.optic);
  assert.ok(g.sockets.upper.sockets.handguard);
  assert.ok(g.sockets.upper.sockets.barrel.sockets.gas_block);
  assert.ok(g.sockets.upper.sockets.barrel.sockets.muzzle_device);
  assert.equal(g.sockets.upper.sockets.barrel.sockets.muzzle_device.sockets.suppressor, null);
});

test('socket schema: covers every modular slot in the 1-year tree', () => {
  const expectedSlots = [
    'lower', 'trigger', 'buffer_system', 'mag_well', 'magazine', 'ammo_load',
    'upper', 'bcg', 'optic', 'throw_lever', 'handguard', 'barrel',
    'gas_block', 'muzzle_device', 'suppressor',
  ];
  for (const slot of expectedSlots) {
    assert.ok(SOCKET_SCHEMA[slot], `Missing SOCKET_SCHEMA entry for ${slot}`);
    assert.ok(PART_CATALOG[slot], `Missing PART_CATALOG table for ${slot}`);
  }
});

test('swapPart: immutable mutation never modifies input graph', () => {
  const g0 = createDefaultAssemblyGraph();
  const snap0 = JSON.stringify(g0);
  const res = swapPart(g0, 'trigger', 'trig_twostage');
  assert.equal(res.ok, true);
  assert.equal(JSON.stringify(g0), snap0);
  assert.equal(getPartAtPath(g0, 'trigger').id, 'trig_milspec');
  assert.equal(getPartAtPath(res.graph, 'trigger').id, 'trig_twostage');
});

test('swapPart: supports both short slot names and full dot-separated paths', () => {
  const g0 = createDefaultAssemblyGraph();
  const r1 = swapPart(g0, 'upper.barrel.muzzle_device', 'muzzle_brake_3chamber');
  assert.equal(r1.ok, true);
  assert.equal(getPartAtPath(r1.graph, 'muzzle_device').id, 'muzzle_brake_3chamber');
  assert.equal(getPartAtPath(r1.graph, 'lower.upper.barrel.muzzle_device').id, 'muzzle_brake_3chamber');
});

test('swapPart: rejects unknown part IDs and unknown socket paths', () => {
  const g0 = createDefaultAssemblyGraph();
  const badPart = swapPart(g0, 'trigger', 'trig_nonexistent');
  assert.equal(badPart.ok, false);
  assert.ok(badPart.validation.errors.length > 0);

  const badPath = swapPart(g0, 'upper.nonexistent_socket', 'trig_milspec');
  assert.equal(badPath.ok, false);
  assert.ok(badPath.validation.errors.length > 0);
});

test('removePart: forbids detaching required sockets and allows detaching optional sockets', () => {
  const g0 = createDefaultAssemblyGraph();
  for (const reqSlot of ['lower', 'upper', 'barrel', 'bcg', 'trigger', 'buffer_system', 'gas_block', 'handguard']) {
    const res = removePart(g0, reqSlot);
    assert.equal(res.ok, false, `Expected required slot ${reqSlot} to resist removal`);
  }
  const noMag = removePart(g0, 'magazine');
  assert.equal(noMag.ok, true);
  assert.equal(getPartAtPath(noMag.graph, 'magazine'), null);
  assert.equal(getPartAtPath(noMag.graph, 'ammo_load'), null);

  const noMuzzle = removePart(g0, 'muzzle_device');
  assert.equal(noMuzzle.ok, true);
  assert.equal(getPartAtPath(noMuzzle.graph, 'muzzle_device'), null);
});

// =============================================================================
// 2. COMPATIBILITY & CONSTRAINT VALIDATION (SUPPRESSOR, THROW LEVER, GAS BLOCK)
// =============================================================================
test('nested suppressor: fails to mount on A2 flash hider', () => {
  const g0 = createDefaultAssemblyGraph();
  const res = swapPart(g0, 'suppressor', 'supp_qd_556');
  assert.equal(res.ok, false);
  assert.match(res.validation.errors[0], /QD muzzle mount/i);
});

test('nested suppressor: fails to mount on 3-chamber competition brake', () => {
  const g0 = createDefaultAssemblyGraph();
  const withBrake = swapPart(g0, 'muzzle_device', 'muzzle_brake_3chamber').graph;
  const res = swapPart(withBrake, 'suppressor', 'supp_qd_556');
  assert.equal(res.ok, false);
  assert.match(res.validation.errors[0], /QD muzzle mount/i);
});

test('nested suppressor: mounts cleanly on compatible QD 3-prong muzzle mount', () => {
  const g0 = createDefaultAssemblyGraph();
  const withQd = swapPart(g0, 'muzzle_device', 'muzzle_qd_mount');
  assert.equal(withQd.ok, true);
  const withSupp = swapPart(withQd.graph, 'suppressor', 'supp_qd_556');
  assert.equal(withSupp.ok, true);
  assert.equal(getPartAtPath(withSupp.graph, 'suppressor').id, 'supp_qd_556');
});

test('nested suppressor: swapping away from QD mount rejects by default and detaches with autoDetachIncompatible', () => {
  let g = createDefaultAssemblyGraph();
  g = swapPart(g, 'muzzle_device', 'muzzle_qd_mount').graph;
  g = swapPart(g, 'suppressor', 'supp_qd_556').graph;

  const strictSwap = swapPart(g, 'muzzle_device', 'muzzle_a2_flash_hider');
  assert.equal(strictSwap.ok, false);

  const autoSwap = swapPart(g, 'muzzle_device', 'muzzle_a2_flash_hider', { autoDetachIncompatible: true });
  assert.equal(autoSwap.ok, true);
  assert.deepEqual(autoSwap.detached, ['supp_qd_556']);
  assert.equal(getPartAtPath(autoSwap.graph, 'suppressor'), null);
});

test('nested suppressor: cannot mount when muzzle_device socket is empty', () => {
  const noMuzzle = removePart(createDefaultAssemblyGraph(), 'muzzle_device').graph;
  const res = swapPart(noMuzzle, 'suppressor', 'supp_qd_556');
  assert.equal(res.ok, false);
});

test('LPVO throw lever: rejected on fixed optics (ACOG, CCO, Irons)', () => {
  for (const opticId of ['optic_acog_ta31', 'optic_cco_m68', 'optic_irons']) {
    const g = swapPart(createDefaultAssemblyGraph(), 'optic', opticId).graph;
    const res = swapPart(g, 'throw_lever', 'throw_lever_alum');
    assert.equal(res.ok, false, `Throw lever should not mount on ${opticId}`);
    assert.match(res.validation.errors[0], /variable optics/i);
  }
});

test('LPVO throw lever: mounts on 1-6x24 LPVO and reduces zoom switch time', () => {
  const withLpvo = swapPart(createDefaultAssemblyGraph(), 'optic', 'optic_lpvo_1_6').graph;
  const bareSpec = getOpticSpec(withLpvo, { lpvoZoom: 4 });
  const withLever = swapPart(withLpvo, 'throw_lever', 'throw_lever_alum');
  assert.equal(withLever.ok, true);
  const leverSpec = getOpticSpec(withLever.graph, { lpvoZoom: 4 });
  assert.equal(leverSpec.hasThrowLever, true);
  assert.ok(leverSpec.zoomSwitchSec < bareSpec.zoomSwitchSec);
});

test('LPVO throw lever: auto-detaches when swapping from LPVO to fixed optic with autoDetachIncompatible', () => {
  let g = swapPart(createDefaultAssemblyGraph(), 'optic', 'optic_lpvo_1_6').graph;
  g = swapPart(g, 'throw_lever', 'throw_lever_alum').graph;
  const strict = swapPart(g, 'optic', 'optic_acog_ta31');
  assert.equal(strict.ok, false);
  const auto = swapPart(g, 'optic', 'optic_acog_ta31', { autoDetachIncompatible: true });
  assert.equal(auto.ok, true);
  assert.deepEqual(auto.detached, ['throw_lever_alum']);
});

test('barrel gas journal: 0.625 pencil barrel rejects 0.750 gas block unless auto-matched', () => {
  const g0 = createDefaultAssemblyGraph();
  const strict = swapPart(g0, 'barrel', 'barrel_light');
  assert.equal(strict.ok, false);
  assert.match(strict.validation.errors[0], /journal/i);

  const auto = swapPart(g0, 'barrel', 'barrel_light', { autoDetachIncompatible: true });
  assert.equal(auto.ok, true);
  assert.equal(getPartAtPath(auto.graph, 'gas_block').id, 'gas_block_carbine_625');
});

// =============================================================================
// 3. ROTATIONAL INERTIA (I = sum m_i r_i^2), MASS & CENTER OF MASS
// =============================================================================
test('rotational inertia: equals exact sum of m_i * r_i^2 around shoulder pivot', () => {
  const g = createDefaultAssemblyGraph();
  const phys = evaluateAssemblyPhysics(g);
  const parts = listInstalledParts(g);

  let expectedI = 0;
  let expectedMassOz = 0;
  for (const p of parts) {
    const mKg = p.weightOz * 0.028349523125;
    const rM = Math.max(0.5, p.positionIn - SHOULDER_PIVOT_IN) * 0.0254;
    expectedI += mKg * rM * rM;
    expectedMassOz += p.weightOz;
  }

  assert.ok(Math.abs(phys.rotationalInertiaKgM2 - expectedI) < 1e-4);
  assert.ok(Math.abs(phys.totalMassOz - expectedMassOz) < 0.02);
  const expectedK = Math.sqrt(expectedI / (expectedMassOz * 0.028349523125));
  assert.ok(Math.abs(phys.radiusOfGyrationM - expectedK) < 1e-3);
});

test('rotational inertia: barrel profile ordering heavy > standard > light', () => {
  const gStd = createDefaultAssemblyGraph();
  const gHeavy = swapPart(gStd, 'barrel', 'barrel_heavy').graph;
  const gLight = swapPart(gStd, 'barrel', 'barrel_light', { autoDetachIncompatible: true }).graph;

  const pLight = evaluateAssemblyPhysics(gLight);
  const pStd = evaluateAssemblyPhysics(gStd);
  const pHeavy = evaluateAssemblyPhysics(gHeavy);

  assert.ok(pHeavy.rotationalInertiaKgM2 > pStd.rotationalInertiaKgM2);
  assert.ok(pStd.rotationalInertiaKgM2 > pLight.rotationalInertiaKgM2);
  assert.ok(pLight.transitionAgilityScore > pHeavy.transitionAgilityScore);
});

test('rotational inertia: nested suppressor adds dramatically more inertia per ounce than rear buffer', () => {
  const gBase = swapPart(createDefaultAssemblyGraph(), 'muzzle_device', 'muzzle_qd_mount').graph;
  const gSupp = swapPart(gBase, 'suppressor', 'supp_qd_556').graph;
  const gH3 = swapPart(gBase, 'buffer_system', 'buffer_h3').graph;

  const basePhys = evaluateAssemblyPhysics(gBase);
  const suppPhys = evaluateAssemblyPhysics(gSupp);
  const h3Phys = evaluateAssemblyPhysics(gH3);

  const deltaISuppPerOz = (suppPhys.rotationalInertiaKgM2 - basePhys.rotationalInertiaKgM2) /
    (suppPhys.totalMassOz - basePhys.totalMassOz);
  const deltaIH3PerOz = (h3Phys.rotationalInertiaKgM2 - basePhys.rotationalInertiaKgM2) /
    (h3Phys.totalMassOz - basePhys.totalMassOz);

  // Muzzle is ~32 in from shoulder vs buffer ~4 in -> (32/4)^2 = ~64x more rotational inertia per oz!
  assert.ok(deltaISuppPerOz > deltaIH3PerOz * 20, `Expected muzzle inertia/oz >> buffer inertia/oz`);
  assert.ok(suppPhys.centerOfMassIn > basePhys.centerOfMassIn);
  assert.ok(h3Phys.centerOfMassIn < basePhys.centerOfMassIn);
});

test('center of mass: balanceShiftIn tracks offset from BASE_RIFLE ideal balance point', () => {
  const gStd = createDefaultAssemblyGraph();
  const gSupp = swapPart(
    swapPart(gStd, 'muzzle_device', 'muzzle_qd_mount').graph,
    'suppressor',
    'supp_qd_556'
  ).graph;
  const pStd = evaluateAssemblyPhysics(gStd);
  const pSupp = evaluateAssemblyPhysics(gSupp);
  assert.ok(pSupp.balanceShiftIn > pStd.balanceShiftIn);
  assert.ok(Math.abs((pStd.centerOfMassIn - 4.55) - pStd.balanceShiftIn) < 0.01);
});

test('ammo load mass: heavier 77gr rounds increase loaded rifle mass over 55gr rounds', () => {
  const g55 = swapPart(createDefaultAssemblyGraph(), 'ammo_load', 'ammo_55gr_m193').graph;
  const g62 = createDefaultAssemblyGraph();
  const g77 = swapPart(createDefaultAssemblyGraph(), 'ammo_load', 'ammo_77gr_mk262').graph;

  const p55 = evaluateAssemblyPhysics(g55);
  const p62 = evaluateAssemblyPhysics(g62);
  const p77 = evaluateAssemblyPhysics(g77);

  assert.ok(p77.totalMassOz > p62.totalMassOz);
  assert.ok(p62.totalMassOz > p55.totalMassOz);
});

// =============================================================================
// 4. HONEST CARRIER MATH & BRAND CANON (CLAUDE.md)
// =============================================================================
test('HONEST CARRIER MATH: Speed-Tac and Standard carrier are identical on mass, inertia, recoil, dwell', () => {
  const gSpeedTac = createDefaultAssemblyGraph();
  const gStandard = swapPart(gSpeedTac, 'bcg', 'carrier_standard').graph;

  const pST = evaluateAssemblyPhysics(gSpeedTac);
  const pStd = evaluateAssemblyPhysics(gStandard);

  assert.equal(pST.totalMassOz, pStd.totalMassOz);
  assert.equal(pST.rotationalInertiaKgM2, pStd.rotationalInertiaKgM2);
  assert.equal(pST.centerOfMassIn, pStd.centerOfMassIn);
  assert.equal(pST.recoilIndex, pStd.recoilIndex);
  assert.equal(pST.dwell.gasDwellMs, pStd.dwell.gasDwellMs);
  assert.equal(pST.dwell.unlockMs, pStd.dwell.unlockMs);
  assert.equal(pST.dwell.carrierCycleMs, pStd.dwell.carrierCycleMs);
  assert.equal(pST.dwell.cyclicRpm, pStd.dwell.cyclicRpm);

  // Seating is the ONLY difference, and ONLY seating carries VERIFIED_RESERVED.
  assert.equal(pST.seating.closedBoltLatched, true);
  assert.equal(pStd.seating.closedBoltLatched, false);
  assert.equal(pST.labels.seating, 'VERIFIED_RESERVED');
  assert.equal(pStd.labels.seating, 'MODELED');
  assert.equal(pST.labels.mass, 'MODELED');
  assert.equal(pST.labels.inertia, 'MODELED');
  assert.equal(pST.labels.dwell, 'MODELED');
});

test('seating canon: out-of-spec mag fails on Speed-Tac; 28-rd downloaded mag seats on flat carrier', () => {
  const gSTOut = swapPart(createDefaultAssemblyGraph(), 'magazine', 'mag_lancer_30').graph;
  assert.equal(evaluateAssemblyPhysics(gSTOut).seating.closedBoltLatched, false);

  let gFlat28 = swapPart(createDefaultAssemblyGraph(), 'bcg', 'carrier_standard').graph;
  gFlat28 = swapPart(gFlat28, 'magazine', 'mag_usgi_28').graph;
  assert.equal(evaluateAssemblyPhysics(gFlat28).seating.closedBoltLatched, true);
});

test('brand canon: patent number, required disclosures, and zero em dashes in all user-facing strings', () => {
  const st = PART_CATALOG.bcg.carrier_speedtac;
  assert.equal(st.patent, 'U.S. Pat. 11,204,208 B1');
  assert.match(st.name, /U\.S\. Pat\. 11,204,208 B1/);
  assert.match(st.disclosure, /Stripped carrier only/);
  assert.match(st.disclosure, /Fit depends on your magazine\./);

  // Check zero em dashes (U+2014) across the entire PART_CATALOG and POSTURES
  const allStrings = [];
  for (const slotTable of Object.values(PART_CATALOG)) {
    for (const part of Object.values(slotTable)) {
      for (const val of Object.values(part)) {
        if (typeof val === 'string') allStrings.push(val);
      }
    }
  }
  for (const posture of Object.values(POSTURES)) {
    for (const val of Object.values(posture)) {
      if (typeof val === 'string') allStrings.push(val);
    }
  }
  for (const s of allStrings) {
    assert.equal(s.includes('\u2014'), false, `Em dash found in user-facing string: "${s}"`);
  }
});

// =============================================================================
// 5. GAS / FOLLOWER DWELL TIMING RACE
// =============================================================================
test('gas/follower dwell: suppressor backpressure increases gas dwell and cyclic RPM', () => {
  const gQd = swapPart(createDefaultAssemblyGraph(), 'muzzle_device', 'muzzle_qd_mount').graph;
  const gSupp = swapPart(gQd, 'suppressor', 'supp_qd_556').graph;

  const pUnsupp = evaluateAssemblyPhysics(gQd);
  const pSupp = evaluateAssemblyPhysics(gSupp);

  assert.ok(pSupp.dwell.gasDwellMs > pUnsupp.dwell.gasDwellMs);
  assert.ok(pSupp.dwell.backpressureMult > 1.0);
  assert.ok(pSupp.dwell.cyclicRpm > pUnsupp.dwell.cyclicRpm);
  assert.ok(pSupp.dwell.carrierCycleMs < pUnsupp.dwell.carrierCycleMs);
});

test('gas/follower dwell: heavier H3 buffer slows cyclic rate and increases follower dwell margin', () => {
  const gCarb = swapPart(createDefaultAssemblyGraph(), 'buffer_system', 'buffer_carbine').graph;
  const gH3 = swapPart(createDefaultAssemblyGraph(), 'buffer_system', 'buffer_h3').graph;

  const pCarb = evaluateAssemblyPhysics(gCarb);
  const pH3 = evaluateAssemblyPhysics(gH3);

  assert.ok(pH3.dwell.carrierCycleMs > pCarb.dwell.carrierCycleMs);
  assert.ok(pH3.dwell.cyclicRpm < pCarb.dwell.cyclicRpm);
  assert.ok(pH3.dwell.dwellMarginMs > pCarb.dwell.dwellMarginMs);
});

test('gas/follower dwell: out-of-spec magazine slows follower rise and shrinks dwell margin', () => {
  const gGood = createDefaultAssemblyGraph();
  const gBad = swapPart(gGood, 'magazine', 'mag_lancer_30').graph;

  const pGood = evaluateAssemblyPhysics(gGood);
  const pBad = evaluateAssemblyPhysics(gBad);

  assert.ok(pBad.dwell.followerRiseMs > pGood.dwell.followerRiseMs);
  assert.ok(pBad.dwell.dwellMarginMs < pGood.dwell.dwellMarginMs);
});

test('gas/follower dwell: lightweight carrier cycles faster than full-mass carrier', () => {
  const gStd = createDefaultAssemblyGraph();
  const gLw = swapPart(gStd, 'bcg', 'carrier_lightweight').graph;

  const pStd = evaluateAssemblyPhysics(gStd);
  const pLw = evaluateAssemblyPhysics(gLw);

  assert.ok(pLw.dwell.carrierCycleMs < pStd.dwell.carrierCycleMs);
  assert.ok(pLw.dwell.unlockMs < pStd.dwell.unlockMs);
});

// =============================================================================
// 6. OVERPRESSURE & PRONE CALICHE DUST-BLAST COEFFICIENTS
// =============================================================================
test('prone dust blast: strict ordering 3-chamber brake > A2 flash hider > QD suppressor', () => {
  const gA2 = createDefaultAssemblyGraph();
  const gBrake = swapPart(gA2, 'muzzle_device', 'muzzle_brake_3chamber').graph;
  const gSupp = swapPart(
    swapPart(gA2, 'muzzle_device', 'muzzle_qd_mount').graph,
    'suppressor',
    'supp_qd_556'
  ).graph;

  const dustBrake = getMuzzleDustFactor(gBrake, 'prone');
  const dustA2 = getMuzzleDustFactor(gA2, 'prone');
  const dustSupp = getMuzzleDustFactor(gSupp, 'prone');

  assert.ok(dustBrake.proneDustCoeff > dustA2.proneDustCoeff);
  assert.ok(dustA2.proneDustCoeff > dustSupp.proneDustCoeff);
  assert.ok(dustBrake.effectiveDustBlast > dustA2.effectiveDustBlast * 3);
  assert.ok(dustA2.effectiveDustBlast > dustSupp.effectiveDustBlast * 3);
  assert.ok(dustBrake.glassObscuration01 > 0.7);
  assert.ok(dustSupp.glassObscuration01 < 0.1);
});

test('overpressure & acoustic impulse: brake loudest, suppressor cuts acoustic impulse >= 25 dB', () => {
  const dBrake = getMuzzleDustFactor('muzzle_brake_3chamber', 'prone');
  const dA2 = getMuzzleDustFactor('muzzle_a2_flash_hider', 'prone');
  const dSupp = getMuzzleDustFactor('supp_qd_556', 'prone');

  assert.ok(dBrake.overpressureMult > dA2.overpressureMult);
  assert.ok(dA2.overpressureMult > dSupp.overpressureMult);
  assert.ok(dBrake.acousticImpulseDb > dA2.acousticImpulseDb);
  assert.ok(dA2.acousticImpulseDb - dSupp.acousticImpulseDb >= 25);
});

test('muzzle recoil mitigation: 3-chamber brake cuts recoil more than suppressor and A2', () => {
  const gA2 = createDefaultAssemblyGraph();
  const gBrake = swapPart(gA2, 'muzzle_device', 'muzzle_brake_3chamber').graph;
  const gSupp = swapPart(
    swapPart(gA2, 'muzzle_device', 'muzzle_qd_mount').graph,
    'suppressor',
    'supp_qd_556'
  ).graph;

  const pA2 = evaluateAssemblyPhysics(gA2);
  const pBrake = evaluateAssemblyPhysics(gBrake);
  const pSupp = evaluateAssemblyPhysics(gSupp);

  assert.ok(pBrake.recoilIndex < pA2.recoilIndex);
  assert.ok(pSupp.recoilIndex < pA2.recoilIndex);
  assert.ok(pBrake.muzzleBlast.recoilMult < pSupp.muzzleBlast.recoilMult);
});

test('prone dust posture scaling: 3-chamber brake kicks up far more dust in prone than standing', () => {
  const gBrake = swapPart(createDefaultAssemblyGraph(), 'muzzle_device', 'muzzle_brake_3chamber').graph;
  const prone = getMuzzleDustFactor(gBrake, 'prone');
  const kneel = getMuzzleDustFactor(gBrake, 'kneeling');
  const stand = getMuzzleDustFactor(gBrake, 'standing');

  assert.ok(prone.effectiveDustBlast > kneel.effectiveDustBlast * 4);
  assert.ok(kneel.effectiveDustBlast > stand.effectiveDustBlast * 3);
});

// =============================================================================
// 7. FOUR BIOMECHANICAL POSTURES (STANDING, KNEELING, PRONE, SANDBAG REST)
// =============================================================================
test('posture biomechanics: exact eye heights for all 4 postures', () => {
  assert.equal(getPostureBiomechanics('standing').eyeHeightM, 1.62);
  assert.equal(getPostureBiomechanics('kneeling').eyeHeightM, 1.12);
  assert.equal(getPostureBiomechanics('prone').eyeHeightM, 0.30);
  assert.equal(getPostureBiomechanics('sandbag_rest').eyeHeightM, 1.22);
});

test('posture biomechanics: strict sway ordering standing > kneeling > prone > sandbag_rest', () => {
  const s = getPostureBiomechanics('standing');
  const k = getPostureBiomechanics('kneeling');
  const p = getPostureBiomechanics('prone');
  const b = getPostureBiomechanics('sandbag_rest');

  assert.ok(s.swayMult > k.swayMult);
  assert.ok(k.swayMult > p.swayMult);
  assert.ok(p.swayMult > b.swayMult);
});

test('posture biomechanics: recoil recovery and breath stability increase with support', () => {
  const s = getPostureBiomechanics('standing');
  const k = getPostureBiomechanics('kneeling');
  const p = getPostureBiomechanics('prone');
  const b = getPostureBiomechanics('sandbag_rest');

  assert.ok(b.recoilRecoveryRate > p.recoilRecoveryRate);
  assert.ok(p.recoilRecoveryRate > k.recoilRecoveryRate);
  assert.ok(k.recoilRecoveryRate > s.recoilRecoveryRate);

  assert.ok(b.breathHoldStability > p.breathHoldStability);
  assert.ok(p.breathHoldStability > k.breathHoldStability);
  assert.ok(k.breathHoldStability > s.breathHoldStability);
});

test('posture biomechanics: sandbag_rest activates burlap sand leak; unknown posture defaults to standing', () => {
  const bag = getPostureBiomechanics('sandbag_rest');
  assert.equal(bag.sandbagRest, true);
  assert.ok(bag.sandbagLeakIntensity > 0);
  assert.equal(getPostureBiomechanics('prone').sandbagRest, false);
  assert.equal(getPostureBiomechanics('unknown_posture').id, 'standing');
});

// =============================================================================
// 8. TA31 4x32 ACOG & M68 CCO OPTIC SPECIFICATIONS
// =============================================================================
test('TA31 4x32 ACOG spec: fixed 4x, 1.5" eye relief, tight eye-box, 800m BDC, sunlight fiber bloom', () => {
  const midday = getOpticSpec('optic_acog_ta31', { sunElevationDeg: 70, ambientLux: 100000 });
  const dusk = getOpticSpec('optic_acog_ta31', { sunElevationDeg: 5, ambientLux: 4000 });

  assert.equal(midday.magnification, 4.0);
  assert.equal(midday.isVariable, false);
  assert.equal(midday.eyeReliefIn, 1.5);
  assert.ok(midday.eyeBoxMm <= 9.0);
  assert.equal(midday.chevronBaseMoa, 5.53);
  assert.deepEqual(midday.bdcMeters, [100, 200, 300, 400, 500, 600, 700, 800]);
  assert.ok(midday.fiberOpticBloomCoeff > 0.7);
  assert.ok(midday.effectiveBloom > dusk.effectiveBloom * 3);
  assert.equal(midday.tritiumBackup, true);
});

test('M68 CCO spec: fixed 1x, 2 MOA dot, unlimited eye relief, QRP2 mount, zero fiber bloom', () => {
  const cco = getOpticSpec('optic_cco_m68', { sunElevationDeg: 70, ambientLux: 100000 });
  const acog = getOpticSpec('optic_acog_ta31', { sunElevationDeg: 70, ambientLux: 100000 });

  assert.equal(cco.magnification, 1.0);
  assert.equal(cco.isVariable, false);
  assert.equal(cco.dotMoa, 2.0);
  assert.equal(cco.mountType, 'QRP2');
  assert.equal(cco.flipCaps, true);
  assert.ok(cco.eyeReliefIn > 50);
  assert.ok(cco.eyeBoxMm > acog.eyeBoxMm * 2);
  assert.equal(cco.fiberOpticBloomCoeff, 0);
  assert.equal(cco.effectiveBloom, 0);
});

test('LPVO 1-6x24 spec: variable zoom narrows FOV and tightens eye-box at 6x', () => {
  const at1x = getOpticSpec('optic_lpvo_1_6', { lpvoZoom: 1.0 });
  const at6x = getOpticSpec('optic_lpvo_1_6', { lpvoZoom: 6.0 });

  assert.equal(at1x.isVariable, true);
  assert.equal(at1x.magnification, 1.0);
  assert.equal(at6x.magnification, 6.0);
  assert.ok(at6x.fovDeg < at1x.fovDeg / 5);
  assert.ok(at6x.eyeBoxMm < at1x.eyeBoxMm);
});

test('optic aliases: legacy catalog.js IDs resolve to V4 optic specs seamlessly', () => {
  assert.equal(getOpticSpec('optic_prism4x').id, 'optic_acog_ta31');
  assert.equal(getOpticSpec('optic_reddot').id, 'optic_cco_m68');
  assert.equal(getOpticSpec('optic_lpvo').id, 'optic_lpvo_1_6');

  const g = swapPart(createDefaultAssemblyGraph(), 'optic', 'optic_reddot');
  assert.equal(g.ok, true);
  assert.equal(getPartAtPath(g.graph, 'optic').id, 'optic_cco_m68');
});

// =============================================================================
// 9. 800m EXTERIOR BALLISTICS INVARIANTS
// =============================================================================
test('800m ballistics: gravity drop and time of flight grow monotonically from 100m to 800m', () => {
  const g = createDefaultAssemblyGraph();
  const distances = [100, 200, 300, 400, 500, 600, 700, 800];
  const results = distances.map((d) => evaluateAssemblyBallistics(g, { distanceM: d, windMph: 10 }));

  for (let i = 1; i < results.length; i++) {
    assert.ok(results[i].tofSec > results[i - 1].tofSec, `TOF should increase at ${distances[i]}m`);
    assert.ok(results[i].velFps < results[i - 1].velFps, `Velocity should decay at ${distances[i]}m`);
    assert.ok(results[i].windXMoa > results[i - 1].windXMoa, `Wind drift should grow at ${distances[i]}m`);
    if (distances[i] >= 300) {
      assert.ok(results[i].dropMoa < results[i - 1].dropMoa, `Bullet should drop further at ${distances[i]}m`);
    }
  }

  // At 800m, M855 from 14.5" barrel has significant drop (> 20 MOA) and TOF > 1.2s
  const at800 = results[results.length - 1];
  assert.ok(at800.dropMoa < -20, `Expected substantial drop at 800m, got ${at800.dropMoa} MOA`);
  assert.ok(at800.tofSec > 1.2, `Expected TOF > 1.2s at 800m, got ${at800.tofSec}s`);
  assert.equal(at800.label, 'MODELED');
});

test('800m ballistics: zero wind yields zero wind drift; crosswind drifts proportionally', () => {
  const g = createDefaultAssemblyGraph();
  const noWind = evaluateAssemblyBallistics(g, { distanceM: 800, windMph: 0 });
  const wind5 = evaluateAssemblyBallistics(g, { distanceM: 800, windMph: 5 });
  const wind10 = evaluateAssemblyBallistics(g, { distanceM: 800, windMph: 10 });

  assert.equal(noWind.windXMoa, 0);
  assert.ok(wind5.windXMoa > 0);
  assert.ok(Math.abs(wind10.windXMoa - 2 * wind5.windXMoa) < 0.05);
});

test('800m ballistics: 16" heavy barrel shoots flatter and arrives faster at 800m than 14.5" standard', () => {
  const g14 = createDefaultAssemblyGraph();
  const g16 = swapPart(g14, 'barrel', 'barrel_heavy').graph;

  const b14 = evaluateAssemblyBallistics(g14, { distanceM: 800, windMph: 8 });
  const b16 = evaluateAssemblyBallistics(g16, { distanceM: 800, windMph: 8 });

  assert.ok(b16.muzzleVelFps > b14.muzzleVelFps);
  assert.ok(b16.dropMoa > b14.dropMoa, 'Faster 16" barrel should drop less (less negative MOA) at 800m');
  assert.ok(b16.tofSec < b14.tofSec);
  assert.ok(b16.windXMoa < b14.windXMoa);
});

test('800m ballistics: hot Maricopa midday air (104 F, 1100 ft) shoots flatter than sea-level standard', () => {
  const g = createDefaultAssemblyGraph();
  const seaLevel = evaluateAssemblyBallistics(g, { distanceM: 800, tempF: 59, altitudeFt: 0, windMph: 10 });
  const maricopa = evaluateAssemblyBallistics(g, { distanceM: 800, tempF: 104, altitudeFt: 1100, windMph: 10 });

  assert.ok(maricopa.air.rho < seaLevel.air.rho);
  assert.ok(maricopa.dropMoa > seaLevel.dropMoa);
  assert.ok(maricopa.tofSec < seaLevel.tofSec);
  assert.ok(maricopa.windXMoa < seaLevel.windXMoa);
});

test('800m ballistics: suppressor muzzle velocity boost flattens 800m trajectory slightly', () => {
  const gQd = swapPart(createDefaultAssemblyGraph(), 'muzzle_device', 'muzzle_qd_mount').graph;
  const gSupp = swapPart(gQd, 'suppressor', 'supp_qd_556').graph;

  const bUnsupp = evaluateAssemblyBallistics(gQd, { distanceM: 800 });
  const bSupp = evaluateAssemblyBallistics(gSupp, { distanceM: 800 });

  assert.equal(bSupp.muzzleVelFps - bUnsupp.muzzleVelFps, 25);
  assert.ok(bSupp.dropMoa > bUnsupp.dropMoa);
});

test('800m ballistics: direct trajectory.js G7 solver consistency at 800m (874.9 yd)', () => {
  const air = airDensity({ tempF: 95, altitudeFt: 1100 });
  const b = longRangeBallistics(800 * 1.0936132983, 2970, air);
  const w = longWindDriftMoa(800 * 1.0936132983, 10, 2970, air);
  assert.ok(Number.isFinite(b.dropMoa) && b.dropMoa < -20);
  assert.ok(Number.isFinite(b.tofSec) && b.tofSec > 1.2);
  assert.ok(Number.isFinite(w) && w > 5);
});

// =============================================================================
// 10. LEGACY BUILD BRIDGE & GRAPH CLONING
// =============================================================================
test('graphFromBuild: converts DEFAULT_BUILD and MILSPEC_BASELINE_BUILD into valid assembly graphs', () => {
  const gDef = graphFromBuild(DEFAULT_BUILD);
  const gMil = graphFromBuild(MILSPEC_BASELINE_BUILD);

  assert.equal(validateAssemblyGraph(gDef).valid, true);
  assert.equal(validateAssemblyGraph(gMil).valid, true);
  assert.equal(getPartAtPath(gDef, 'bcg').id, 'carrier_speedtac');
  assert.equal(getPartAtPath(gMil, 'bcg').id, 'carrier_standard');
  assert.equal(getPartAtPath(gDef, 'optic').id, 'optic_lpvo_1_6');
  assert.equal(getPartAtPath(gMil, 'optic').id, 'optic_irons');
});

test('cloneAssemblyGraph: deep-clones nested sockets without shared references', () => {
  const g0 = createDefaultAssemblyGraph();
  const c0 = cloneAssemblyGraph(g0);
  assert.notEqual(g0, c0);
  assert.notEqual(g0.sockets.upper, c0.sockets.upper);
  assert.notEqual(g0.sockets.upper.sockets.barrel, c0.sockets.upper.sockets.barrel);
  assert.deepEqual(g0, c0);
});
