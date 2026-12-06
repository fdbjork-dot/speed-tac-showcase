// Speed-Tac Simulation Engine - V4 Recursive WeaponAssemblyGraph (js/engine/assembly_graph.js)
// Pure JavaScript: no DOM, no Three.js, runs in the browser and in Node.
//
// Modular 1-year recursive socket tree:
//   lower
//     |- trigger
//     |- buffer_system
//     |- mag_well
//     |    `- magazine
//     |         `- ammo_load
//     `- upper
//          |- bcg
//          |- optic
//          |    `- throw_lever (optional, variable optics only)
//          |- handguard
//          `- barrel
//               |- gas_block
//               `- muzzle_device
//                    `- suppressor (optional, requires compatible QD muzzle mount)
//
// Every modeled value carries label: 'MODELED'. Speed-Tac Dual-Relief carries
// 'VERIFIED_RESERVED' on closed-bolt seating only (honest carrier math canon).

import { BASE_RIFLE, CYCLE } from './catalog.js';
import { clamp } from './util.js';
import { TRAJ, airDensity, longRangeBallistics, longWindDriftMoa, longShotBallistics } from './trajectory.js';

const OZ_TO_KG = 0.028349523125;
const IN_TO_M = 0.0254;
const M_TO_YD = 1.0936132983;

// Shooter shoulder pivot coordinate along the rifle longitudinal axis, measured in inches
// relative to the pistol grip origin (matching catalog.js where +in is toward the muzzle).
// Mid-position carbine stock places the buttpad ~10.5 in behind the pistol grip.
export const SHOULDER_PIVOT_IN = -10.5;

// =============================================================================
// RECURSIVE SOCKET SCHEMA
// =============================================================================
export const SOCKET_SCHEMA = Object.freeze({
  lower: {
    slot: 'lower',
    required: true,
    children: ['trigger', 'buffer_system', 'mag_well', 'upper'],
  },
  trigger: {
    slot: 'trigger',
    required: true,
    children: [],
  },
  buffer_system: {
    slot: 'buffer_system',
    required: true,
    children: [],
  },
  mag_well: {
    slot: 'mag_well',
    required: true,
    children: ['magazine'],
  },
  magazine: {
    slot: 'magazine',
    required: false,
    children: ['ammo_load'],
  },
  ammo_load: {
    slot: 'ammo_load',
    required: false,
    children: [],
  },
  upper: {
    slot: 'upper',
    required: true,
    children: ['bcg', 'optic', 'handguard', 'barrel'],
  },
  bcg: {
    slot: 'bcg',
    required: true,
    children: [],
  },
  optic: {
    slot: 'optic',
    required: false,
    children: ['throw_lever'],
  },
  throw_lever: {
    slot: 'throw_lever',
    required: false,
    children: [],
  },
  handguard: {
    slot: 'handguard',
    required: true,
    children: [],
  },
  barrel: {
    slot: 'barrel',
    required: true,
    children: ['gas_block', 'muzzle_device'],
  },
  gas_block: {
    slot: 'gas_block',
    required: true,
    children: [],
  },
  muzzle_device: {
    slot: 'muzzle_device',
    required: false,
    children: ['suppressor'],
  },
  suppressor: {
    slot: 'suppressor',
    required: false,
    children: [],
  },
});

// =============================================================================
// 4 BIOMECHANICAL POSTURES
// Standing (1.62 m) > Kneeling (1.12 m) > Prone (0.30 m) > Sandbag Rest (1.22 m)
// =============================================================================
export const POSTURES = Object.freeze({
  standing: Object.freeze({
    id: 'standing',
    name: 'Standing',
    label: 'MODELED',
    eyeHeightM: 1.62,
    swayMult: 1.00,
    recoilRecoveryRate: 1.00,
    breathHoldStability: 0.62,
    proneDustSusceptibility: 0.05,
    supported: false,
    sandbagRest: false,
    sandbagLeakIntensity: 0.0,
    shooterPositionId: 'standing_unsupported',
  }),
  kneeling: Object.freeze({
    id: 'kneeling',
    name: 'Kneeling',
    label: 'MODELED',
    eyeHeightM: 1.12,
    swayMult: 0.62,
    recoilRecoveryRate: 1.25,
    breathHoldStability: 0.78,
    proneDustSusceptibility: 0.20,
    supported: true,
    sandbagRest: false,
    sandbagLeakIntensity: 0.0,
    shooterPositionId: 'kneeling_supported',
  }),
  prone: Object.freeze({
    id: 'prone',
    name: 'Prone',
    label: 'MODELED',
    eyeHeightM: 0.30,
    swayMult: 0.36,
    recoilRecoveryRate: 1.55,
    breathHoldStability: 0.90,
    proneDustSusceptibility: 1.00,
    supported: true,
    sandbagRest: false,
    sandbagLeakIntensity: 0.0,
    shooterPositionId: 'prone_unsupported',
  }),
  sandbag_rest: Object.freeze({
    id: 'sandbag_rest',
    name: 'Sandbag Rest',
    label: 'MODELED',
    eyeHeightM: 1.22,
    swayMult: 0.18,
    recoilRecoveryRate: 1.85,
    breathHoldStability: 0.96,
    proneDustSusceptibility: 0.15,
    supported: true,
    sandbagRest: true,
    sandbagLeakIntensity: 0.75,
    shooterPositionId: 'prone_supported',
  }),
});

export function getPostureBiomechanics(postureId = 'standing') {
  const key = typeof postureId === 'string' ? postureId.toLowerCase() : 'standing';
  const posture = POSTURES[key] || POSTURES.standing;
  return { ...posture };
}

// =============================================================================
// MODULAR PART CATALOG (organized by socket slot)
// All coordinates (positionIn) are inches forward of the pistol grip (+ = muzzle).
// =============================================================================
export const PART_CATALOG = Object.freeze({
  lower: Object.freeze({
    lower_forged_7075: Object.freeze({
      id: 'lower_forged_7075',
      slot: 'lower',
      name: 'Forged 7075-T6 Mil-Spec Lower Receiver',
      shortName: '7075-T6 Lower',
      label: 'MODELED',
      weightOz: 20.5, // Lower receiver, pistol grip, receiver extension, buttstock, LPK
      positionIn: -2.4,
      caliberFamily: '5.56x45',
    }),
    lower_billet_ambi: Object.freeze({
      id: 'lower_billet_ambi',
      slot: 'lower',
      name: 'Billet 7075-T6 Ambidextrous Lower',
      shortName: 'Billet Ambi Lower',
      label: 'MODELED',
      weightOz: 22.1,
      positionIn: -2.2,
      caliberFamily: '5.56x45',
    }),
  }),

  trigger: Object.freeze({
    trig_milspec: Object.freeze({
      id: 'trig_milspec',
      slot: 'trigger',
      name: 'Mil-Spec Single-Stage Trigger',
      shortName: 'Mil-Spec 1-Stage',
      label: 'MODELED',
      weightOz: 2.6,
      positionIn: 0.2,
      pullWeightLb: 6.5,
      stages: 1,
      splitMult: 1.00,
    }),
    trig_enhanced: Object.freeze({
      id: 'trig_enhanced',
      slot: 'trigger',
      name: 'Enhanced Polished Single-Stage',
      shortName: 'Enhanced 1-Stage',
      label: 'MODELED',
      weightOz: 2.5,
      positionIn: 0.2,
      pullWeightLb: 4.5,
      stages: 1,
      splitMult: 0.90,
    }),
    trig_twostage: Object.freeze({
      id: 'trig_twostage',
      slot: 'trigger',
      name: 'Match Two-Stage Trigger',
      shortName: 'Two-Stage Match',
      label: 'MODELED',
      weightOz: 2.7,
      positionIn: 0.2,
      pullWeightLb: 4.5,
      stages: 2,
      splitMult: 1.05,
    }),
    trig_cassette: Object.freeze({
      id: 'trig_cassette',
      slot: 'trigger',
      name: 'Drop-In Competition Cassette',
      shortName: 'Drop-In Cassette',
      label: 'MODELED',
      weightOz: 2.3,
      positionIn: 0.2,
      pullWeightLb: 3.5,
      stages: 1,
      splitMult: 0.88,
    }),
  }),

  buffer_system: Object.freeze({
    buffer_carbine: Object.freeze({
      id: 'buffer_carbine',
      slot: 'buffer_system',
      name: 'Carbine Buffer (3.0 oz) & Standard Spring',
      shortName: 'Carbine Buffer',
      label: 'MODELED',
      weightOz: 3.0,
      springWeightOz: 2.0,
      positionIn: -6.5,
      springRateMult: 1.00,
    }),
    buffer_h1: Object.freeze({
      id: 'buffer_h1',
      slot: 'buffer_system',
      name: 'H1 Buffer (3.8 oz) & Standard Spring',
      shortName: 'H1 Buffer',
      label: 'MODELED',
      weightOz: 3.8,
      springWeightOz: 2.0,
      positionIn: -6.5,
      springRateMult: 1.00,
    }),
    buffer_h2: Object.freeze({
      id: 'buffer_h2',
      slot: 'buffer_system',
      name: 'H2 Buffer (4.6 oz) & Standard Spring',
      shortName: 'H2 Buffer',
      label: 'MODELED',
      weightOz: 4.6,
      springWeightOz: 2.0,
      positionIn: -6.5,
      springRateMult: 1.00,
    }),
    buffer_h3: Object.freeze({
      id: 'buffer_h3',
      slot: 'buffer_system',
      name: 'H3 Buffer (5.4 oz) & Extra-Power Spring',
      shortName: 'H3 Buffer',
      label: 'MODELED',
      weightOz: 5.4,
      springWeightOz: 2.2,
      positionIn: -6.5,
      springRateMult: 1.08,
    }),
  }),

  mag_well: Object.freeze({
    magwell_standard: Object.freeze({
      id: 'magwell_standard',
      slot: 'mag_well',
      name: 'Standard STANAG Magwell',
      shortName: 'Standard Magwell',
      label: 'MODELED',
      weightOz: 0.0, // Integral to lower receiver
      positionIn: 3.4,
      magPattern: 'stanag_556',
      reloadSpeedMult: 1.00,
    }),
    magwell_flared: Object.freeze({
      id: 'magwell_flared',
      slot: 'mag_well',
      name: 'Flared Competition Magwell Funnel',
      shortName: 'Flared Magwell',
      label: 'MODELED',
      weightOz: 1.4,
      positionIn: 3.4,
      magPattern: 'stanag_556',
      reloadSpeedMult: 0.92,
    }),
  }),

  magazine: Object.freeze({
    mag_pmag_30: Object.freeze({
      id: 'mag_pmag_30',
      slot: 'magazine',
      name: '30-Rd Spec Polymer Magazine',
      shortName: '30-Rd Polymer',
      label: 'MODELED',
      weightOz: 5.0, // Empty magazine body + spring + anti-tilt follower
      positionIn: 3.4,
      capacity: 30,
      magPattern: 'stanag_556',
      caliberFamily: '5.56x45',
      toleranceDrag: 0.0,
      followerRiseBaseMs: 36.0, // Fast anti-tilt polymer follower
      springForceMult: 1.04,
      disclosure: 'Fit depends on your magazine.',
    }),
    mag_usgi_30: Object.freeze({
      id: 'mag_usgi_30',
      slot: 'magazine',
      name: '30-Rd Spec Aluminum Magazine',
      shortName: '30-Rd Metal',
      label: 'MODELED',
      weightOz: 4.1, // Empty aluminum STANAG body
      positionIn: 3.4,
      capacity: 30,
      magPattern: 'stanag_556',
      caliberFamily: '5.56x45',
      toleranceDrag: 0.0,
      followerRiseBaseMs: 38.5,
      springForceMult: 1.00,
      disclosure: 'Fit depends on your magazine.',
    }),
    mag_usgi_28: Object.freeze({
      id: 'mag_usgi_28',
      slot: 'magazine',
      name: '28-Rd Downloaded Metal Magazine',
      shortName: '28-Rd Downloaded',
      label: 'MODELED',
      weightOz: 4.1,
      positionIn: 3.4,
      capacity: 28,
      magPattern: 'stanag_556',
      caliberFamily: '5.56x45',
      toleranceDrag: 0.0,
      followerRiseBaseMs: 39.0,
      springForceMult: 0.96,
      disclosure: 'Fit depends on your magazine.',
    }),
    mag_lancer_30: Object.freeze({
      id: 'mag_lancer_30',
      slot: 'magazine',
      name: '30-Rd Out-of-Spec Magazine',
      shortName: 'Out-of-Spec 30',
      label: 'MODELED',
      weightOz: 4.4,
      positionIn: 3.4,
      capacity: 30,
      magPattern: 'stanag_556',
      caliberFamily: '5.56x45',
      toleranceDrag: 16.5,
      followerRiseBaseMs: 47.0, // Draggy/swollen body slows follower rise
      springForceMult: 0.85,
      disclosure: 'Fit depends on your magazine.',
    }),
  }),

  ammo_load: Object.freeze({
    ammo_55gr_m193: Object.freeze({
      id: 'ammo_55gr_m193',
      slot: 'ammo_load',
      name: '5.56 NATO 55 gr M193 FMJ',
      shortName: '55 gr M193',
      label: 'MODELED',
      caliberFamily: '5.56x45',
      grainWeight: 55,
      roundWeightOz: 0.415, // Loaded cartridge weight per round (~11.8 g)
      positionIn: 3.4,
      muzzleVelDeltaFps: 140, // Faster than 62 gr baseline
      bcG7: 0.121,
      gasPressureMult: 0.98,
      recoilImpulseMult: 0.96,
    }),
    ammo_62gr_m855: Object.freeze({
      id: 'ammo_62gr_m855',
      slot: 'ammo_load',
      name: '5.56 NATO 62 gr M855 Green Tip',
      shortName: '62 gr M855',
      label: 'MODELED',
      caliberFamily: '5.56x45',
      grainWeight: 62,
      roundWeightOz: 0.435, // Loaded cartridge weight per round (~12.3 g)
      positionIn: 3.4,
      muzzleVelDeltaFps: 0, // Matches TRAJ.bullet baseline
      bcG7: TRAJ.bc_g7, // 0.151
      gasPressureMult: 1.00,
      recoilImpulseMult: 1.00,
    }),
    ammo_77gr_mk262: Object.freeze({
      id: 'ammo_77gr_mk262',
      slot: 'ammo_load',
      name: '5.56 NATO 77 gr OTM Match (Mk262 Style)',
      shortName: '77 gr OTM Match',
      label: 'MODELED',
      caliberFamily: '5.56x45',
      grainWeight: 77,
      roundWeightOz: 0.470, // Loaded cartridge weight per round (~13.3 g)
      positionIn: 3.4,
      muzzleVelDeltaFps: -220, // Slower at muzzle, higher BC for 600-800m wind bucking
      bcG7: 0.190,
      gasPressureMult: 1.04,
      recoilImpulseMult: 1.07,
    }),
  }),

  upper: Object.freeze({
    upper_forged_m4: Object.freeze({
      id: 'upper_forged_m4',
      slot: 'upper',
      name: 'Forged 7075-T6 Flat-Top M4 Upper Receiver',
      shortName: 'M4 Flat-Top Upper',
      label: 'MODELED',
      weightOz: 11.2, // Upper receiver, dust cover, forward assist, charging handle
      positionIn: 1.6,
      railStandard: 'picatinny_1913',
    }),
  }),

  bcg: Object.freeze({
    carrier_standard: Object.freeze({
      id: 'carrier_standard',
      slot: 'bcg',
      name: 'Standard Full-Mass Flat Carrier',
      shortName: 'Standard Flat',
      label: 'MODELED',
      seatingLabel: 'MODELED',
      weightOz: 11.5,
      positionIn: 1.5,
      seatingInterference: 0.90,
      supportsGasTune: false,
      disclosure: 'Stripped carrier only',
    }),
    carrier_speedtac: Object.freeze({
      id: 'carrier_speedtac',
      slot: 'bcg',
      name: 'Speed-Tac Dual-Relief Carrier (U.S. Pat. 11,204,208 B1)',
      shortName: 'Speed-Tac Dual-Relief',
      label: 'MODELED',
      seatingLabel: 'VERIFIED_RESERVED',
      patent: 'U.S. Pat. 11,204,208 B1',
      // Honest carrier math canon: assumed identical weight to standard carrier until
      // measured manufacturer data is submitted. Only seatingInterference differs.
      weightOz: 11.5,
      positionIn: 1.5,
      seatingInterference: 0.05,
      supportsGasTune: false,
      disclosure: 'Stripped carrier only. Fit depends on your magazine.',
    }),
    carrier_lightweight: Object.freeze({
      id: 'carrier_lightweight',
      slot: 'bcg',
      name: 'Lightweight Skeletonized Carrier',
      shortName: 'Lightweight',
      label: 'MODELED',
      seatingLabel: 'MODELED',
      weightOz: 8.05,
      positionIn: 1.5,
      seatingInterference: 0.90,
      supportsGasTune: true,
      disclosure: 'Stripped carrier only',
    }),
  }),

  optic: Object.freeze({
    optic_acog_ta31: Object.freeze({
      id: 'optic_acog_ta31',
      catalogAlias: 'optic_prism4x',
      slot: 'optic',
      name: 'TA31 4x32 ACOG Fiber-Optic Chevron',
      shortName: 'TA31 4x32 ACOG',
      label: 'MODELED',
      weightOz: 12.4,
      positionIn: 2.6,
      magnification: 4.0,
      minMag: 4.0,
      maxMag: 4.0,
      isVariable: false,
      supportsThrowLever: false,
      objectiveMm: 32,
      fovDeg: 7.0,
      fovFt100Yd: 36.8,
      eyeReliefIn: 1.5,
      eyeBoxMm: 8.0, // Tight 1.5 in eye-box -> noticeable scope shadow off-axis
      fiberOpticBloomCoeff: 0.85, // Top red fiber-optic collector blooms in bright sun
      tritiumBackup: true,
      clickMoa: 0.5,
      reticleType: 'ta31_chevron_bdc',
      chevronBaseMoa: 5.53,
      bdcMeters: [100, 200, 300, 400, 500, 600, 700, 800],
      mountType: 'TA51',
    }),
    optic_cco_m68: Object.freeze({
      id: 'optic_cco_m68',
      catalogAlias: 'optic_reddot',
      slot: 'optic',
      name: 'M68 CCO 1x30 Close Combat Optic (2 MOA)',
      shortName: 'M68 CCO (1x)',
      label: 'MODELED',
      weightOz: 6.2,
      positionIn: 3.6,
      magnification: 1.0,
      minMag: 1.0,
      maxMag: 1.0,
      isVariable: false,
      supportsThrowLever: false,
      objectiveMm: 30,
      fovDeg: 56.0,
      fovFt100Yd: 120.0,
      eyeReliefIn: 99.0, // Unlimited eye relief, both eyes open
      eyeBoxMm: 28.0,
      fiberOpticBloomCoeff: 0.0, // Battery LED emitter, no passive fiber bloom
      tritiumBackup: false,
      clickMoa: 0.5,
      reticleType: 'm68_2moa_dot',
      dotMoa: 2.0,
      mountType: 'QRP2',
      flipCaps: true,
    }),
    optic_lpvo_1_6: Object.freeze({
      id: 'optic_lpvo_1_6',
      catalogAlias: 'optic_lpvo',
      slot: 'optic',
      name: '1-6x24 Variable LPVO (FFP)',
      shortName: '1-6x24 LPVO',
      label: 'MODELED',
      weightOz: 21.6,
      positionIn: 3.5,
      magnification: 4.0,
      minMag: 1.0,
      maxMag: 6.0,
      isVariable: true,
      supportsThrowLever: true,
      objectiveMm: 24,
      fovDeg: 54.0, // At 1x; scales inversely with active magnification
      fovFt100Yd: 115.0,
      eyeReliefIn: 3.8,
      eyeBoxMm: 11.5,
      fiberOpticBloomCoeff: 0.0,
      tritiumBackup: false,
      clickMoa: 0.344,
      reticleType: 'lpvo_horseshoe_ffp',
      dotMoa: 0.65,
      mountType: 'cantilever_30mm',
    }),
    optic_irons: Object.freeze({
      id: 'optic_irons',
      catalogAlias: 'optic_irons',
      slot: 'optic',
      name: 'Backup Iron Sights (Dual-Aperture)',
      shortName: 'Iron Sights (1x)',
      label: 'MODELED',
      weightOz: 2.8,
      positionIn: 6.2,
      magnification: 1.0,
      minMag: 1.0,
      maxMag: 1.0,
      isVariable: false,
      supportsThrowLever: false,
      objectiveMm: 0,
      fovDeg: 60.0,
      fovFt100Yd: 130.0,
      eyeReliefIn: 2.2,
      eyeBoxMm: 18.0,
      fiberOpticBloomCoeff: 0.0,
      tritiumBackup: false,
      clickMoa: 0.75,
      reticleType: 'a2_irons',
      postWidthMoa: 7.0,
      mountType: 'picatinny_buis',
    }),
  }),

  throw_lever: Object.freeze({
    throw_lever_alum: Object.freeze({
      id: 'throw_lever_alum',
      slot: 'throw_lever',
      name: '6061-T6 LPVO Throw Lever',
      shortName: 'LPVO Throw Lever',
      label: 'MODELED',
      weightOz: 0.6,
      positionIn: 2.4,
      requiresVariableOptic: true,
      zoomSwitchMult: 0.55, // Cuts magnification switch time by 45%
    }),
  }),

  handguard: Object.freeze({
    hg_mlok_13: Object.freeze({
      id: 'hg_mlok_13',
      slot: 'handguard',
      name: '13.5" Free-Float M-LOK Handguard',
      shortName: '13.5" M-LOK',
      label: 'MODELED',
      weightOz: 11.4,
      positionIn: 9.0,
      lengthIn: 13.5,
      freeFloat: true,
    }),
    hg_mlok_15_slim: Object.freeze({
      id: 'hg_mlok_15_slim',
      slot: 'handguard',
      name: '15" Slim Free-Float M-LOK Handguard',
      shortName: '15" Slim M-LOK',
      label: 'MODELED',
      weightOz: 12.2,
      positionIn: 10.2,
      lengthIn: 15.0,
      freeFloat: true,
    }),
    hg_quad_ris: Object.freeze({
      id: 'hg_quad_ris',
      slot: 'handguard',
      name: '7" Drop-In Quad Rail (RIS)',
      shortName: '7" Quad RIS',
      label: 'MODELED',
      weightOz: 10.8,
      positionIn: 7.4,
      lengthIn: 7.0,
      freeFloat: false,
    }),
  }),

  barrel: Object.freeze({
    barrel_light: Object.freeze({
      id: 'barrel_light',
      slot: 'barrel',
      name: '14.5" Lightweight Pencil Barrel',
      shortName: '14.5" Pencil',
      label: 'MODELED',
      lengthIn: 14.5,
      weightOz: 20.8,
      positionIn: 10.2,
      muzzlePositionIn: 19.0,
      gasJournalIn: 0.625,
      threadPitch: '1/2x28',
      muzzleVelFps: 2940,
      recoilMod: 1.04,
      precisionMult: 1.08,
    }),
    barrel_standard: Object.freeze({
      id: 'barrel_standard',
      slot: 'barrel',
      name: '14.5" Standard M4 Gov Barrel',
      shortName: '14.5" M4 Gov',
      label: 'MODELED',
      lengthIn: 14.5,
      weightOz: 26.0,
      positionIn: 11.2,
      muzzlePositionIn: 19.0,
      gasJournalIn: 0.750,
      threadPitch: '1/2x28',
      muzzleVelFps: 2970,
      recoilMod: 1.00,
      precisionMult: 1.00,
    }),
    barrel_heavy: Object.freeze({
      id: 'barrel_heavy',
      slot: 'barrel',
      name: '16" Heavy HBAR Match Barrel',
      shortName: '16" Heavy HBAR',
      label: 'MODELED',
      lengthIn: 16.0,
      weightOz: 33.8,
      positionIn: 12.2,
      muzzlePositionIn: 20.5,
      gasJournalIn: 0.750,
      threadPitch: '1/2x28',
      muzzleVelFps: 3060,
      recoilMod: 0.92,
      precisionMult: 0.76,
    }),
  }),

  gas_block: Object.freeze({
    gas_block_carbine_750: Object.freeze({
      id: 'gas_block_carbine_750',
      slot: 'gas_block',
      name: '0.750" Low-Profile Carbine Gas Block',
      shortName: 'Carbine Gas 0.750"',
      label: 'MODELED',
      weightOz: 1.6,
      positionIn: 11.8,
      gasJournalIn: 0.750,
      gasSystemId: 'gas_carbine',
      tPortMs: 0.55,
      portPsi: 26000,
      drive: 1.10,
      adjustable: false,
    }),
    gas_block_carbine_625: Object.freeze({
      id: 'gas_block_carbine_625',
      slot: 'gas_block',
      name: '0.625" Low-Profile Pencil Gas Block',
      shortName: 'Carbine Gas 0.625"',
      label: 'MODELED',
      weightOz: 1.4,
      positionIn: 11.8,
      gasJournalIn: 0.625,
      gasSystemId: 'gas_carbine',
      tPortMs: 0.55,
      portPsi: 26000,
      drive: 1.10,
      adjustable: false,
    }),
    gas_block_mid_adj_750: Object.freeze({
      id: 'gas_block_mid_adj_750',
      slot: 'gas_block',
      name: '0.750" Adjustable Mid-Length Gas Block',
      shortName: 'Adj Mid Gas 0.750"',
      label: 'MODELED',
      weightOz: 1.9,
      positionIn: 13.8,
      gasJournalIn: 0.750,
      gasSystemId: 'gas_mid',
      tPortMs: 0.70,
      portPsi: 19500,
      drive: 0.96,
      adjustable: true,
    }),
  }),

  muzzle_device: Object.freeze({
    muzzle_a2_flash_hider: Object.freeze({
      id: 'muzzle_a2_flash_hider',
      slot: 'muzzle_device',
      name: 'A2 Birdcage Flash Hider',
      shortName: 'A2 Flash Hider',
      label: 'MODELED',
      weightOz: 2.1,
      lengthAddIn: 1.2,
      threadPitch: '1/2x28',
      qdMount: false,
      qdFamily: null,
      overpressureMult: 1.00,
      proneDustCoeff: 0.22, // Closed bottom ports keep prone dust low
      recoilMult: 1.00,
      acousticImpulseDb: 164,
      backpressureMult: 1.00,
    }),
    muzzle_brake_3chamber: Object.freeze({
      id: 'muzzle_brake_3chamber',
      slot: 'muzzle_device',
      name: '3-Chamber Competition Muzzle Brake',
      shortName: '3-Chamber Brake',
      label: 'MODELED',
      weightOz: 3.4,
      lengthAddIn: 2.1,
      threadPitch: '1/2x28',
      qdMount: false,
      qdFamily: null,
      overpressureMult: 1.55, // High side/downward concussive blast
      proneDustCoeff: 0.95, // Blasts dry caliche dust across optic in prone
      recoilMult: 0.72,
      acousticImpulseDb: 168,
      backpressureMult: 1.00,
    }),
    muzzle_qd_mount: Object.freeze({
      id: 'muzzle_qd_mount',
      slot: 'muzzle_device',
      name: 'QD 3-Prong Suppressor Mount',
      shortName: 'QD 3-Prong Mount',
      label: 'MODELED',
      weightOz: 3.9,
      lengthAddIn: 2.0,
      threadPitch: '1/2x28',
      qdMount: true,
      qdFamily: 'qd_556_hub',
      overpressureMult: 1.04,
      proneDustCoeff: 0.28,
      recoilMult: 0.96,
      acousticImpulseDb: 164,
      backpressureMult: 1.00,
    }),
  }),

  suppressor: Object.freeze({
    supp_qd_556: Object.freeze({
      id: 'supp_qd_556',
      slot: 'suppressor',
      name: 'QD 5.56 Duty Suppressor',
      shortName: 'QD 5.56 Suppressor',
      label: 'MODELED',
      weightOz: 13.8,
      lengthAddIn: 5.4,
      qdFamily: 'qd_556_hub',
      overpressureMult: 0.35, // Captures expanding gases in baffle stack
      proneDustCoeff: 0.06, // Minimal prone dust blast
      recoilMult: 0.88,
      acousticImpulseDb: 136, // Reduced acoustic impulse (~28 dB drop)
      backpressureMult: 1.18, // Raises carrier gas drive slightly
      muzzleVelBoostFps: 25, // Mild freebore boost
    }),
  }),
});

// Map old catalog.js optic IDs to V4 assembly graph IDs for seamless interop.
const OPTIC_ALIASES = Object.freeze({
  optic_prism4x: 'optic_acog_ta31',
  optic_reddot: 'optic_cco_m68',
  optic_lpvo: 'optic_lpvo_1_6',
});

export function lookupPart(slot, partId) {
  if (!slot || !partId) return null;
  const resolvedId = slot === 'optic' && OPTIC_ALIASES[partId] ? OPTIC_ALIASES[partId] : partId;
  const table = PART_CATALOG[slot];
  return table ? (table[resolvedId] || null) : null;
}

// =============================================================================
// GRAPH CONSTRUCTION & IMMUTABLE MUTATION
// =============================================================================
function makeNode(slot, partId, sockets = {}) {
  const schema = SOCKET_SCHEMA[slot];
  const normalizedSockets = {};
  if (schema) {
    for (const childSlot of schema.children) {
      normalizedSockets[childSlot] = sockets[childSlot] ?? null;
    }
  }
  return {
    slot,
    partId: partId || null,
    sockets: normalizedSockets,
  };
}

export function cloneAssemblyGraph(node) {
  if (!node) return null;
  const sockets = {};
  for (const [k, v] of Object.entries(node.sockets || {})) {
    sockets[k] = v ? cloneAssemblyGraph(v) : null;
  }
  return {
    slot: node.slot,
    partId: node.partId,
    sockets,
  };
}

/**
 * Create the default V4 WeaponAssemblyGraph:
 * Speed-Tac Dual-Relief Carrier, 14.5" M4 Gov Barrel, TA31 4x32 ACOG,
 * A2 Flash Hider, H2 Buffer, 30-Rd Polymer Mag loaded with 62 gr M855.
 */
export function createDefaultAssemblyGraph() {
  return makeNode('lower', 'lower_forged_7075', {
    trigger: makeNode('trigger', 'trig_milspec'),
    buffer_system: makeNode('buffer_system', 'buffer_h2'),
    mag_well: makeNode('mag_well', 'magwell_standard', {
      magazine: makeNode('magazine', 'mag_pmag_30', {
        ammo_load: makeNode('ammo_load', 'ammo_62gr_m855'),
      }),
    }),
    upper: makeNode('upper', 'upper_forged_m4', {
      bcg: makeNode('bcg', 'carrier_speedtac'),
      optic: makeNode('optic', 'optic_acog_ta31', {
        throw_lever: null,
      }),
      handguard: makeNode('handguard', 'hg_mlok_13'),
      barrel: makeNode('barrel', 'barrel_standard', {
        gas_block: makeNode('gas_block', 'gas_block_carbine_750'),
        muzzle_device: makeNode('muzzle_device', 'muzzle_a2_flash_hider', {
          suppressor: null,
        }),
      }),
    }),
  });
}

// Find a node in the graph by either a single slot name (e.g. 'muzzle_device', 'suppressor')
// or a dot-separated path (e.g. 'upper.barrel.muzzle_device.suppressor').
function findParentAndSlot(root, pathOrSlot) {
  if (!root || !pathOrSlot) return null;
  const segments = String(pathOrSlot).split('.').filter(Boolean);
  if (segments.length === 1) {
    const targetSlot = segments[0];
    if (root.slot === targetSlot) return { parent: null, slot: targetSlot, node: root };
    const queue = [root];
    while (queue.length > 0) {
      const cur = queue.shift();
      const sockets = cur.sockets || {};
      if (Object.prototype.hasOwnProperty.call(sockets, targetSlot)) {
        return { parent: cur, slot: targetSlot, node: sockets[targetSlot] };
      }
      for (const child of Object.values(sockets)) {
        if (child) queue.push(child);
      }
    }
    return null;
  }

  let cur = root;
  const startIdx = segments[0] === root.slot ? 1 : 0;
  for (let i = startIdx; i < segments.length - 1; i++) {
    const seg = segments[i];
    if (!cur.sockets || !cur.sockets[seg]) return null;
    cur = cur.sockets[seg];
  }
  const finalSlot = segments[segments.length - 1];
  if (!cur.sockets || !Object.prototype.hasOwnProperty.call(cur.sockets, finalSlot)) return null;
  return { parent: cur, slot: finalSlot, node: cur.sockets[finalSlot] };
}

export function getPartAtPath(graph, pathOrSlot) {
  const found = findParentAndSlot(graph, pathOrSlot);
  if (!found || !found.node || !found.node.partId) return null;
  return lookupPart(found.slot, found.node.partId);
}

/**
 * Recursively validate the WeaponAssemblyGraph for structural and mechanical constraints.
 * Returns { valid, errors, warnings }.
 */
export function validateAssemblyGraph(graph) {
  const errors = [];
  const warnings = [];

  if (!graph || graph.slot !== 'lower') {
    return { valid: false, errors: ['Root assembly node must be a lower receiver.'], warnings };
  }

  function walk(node, parentNode) {
    const schema = SOCKET_SCHEMA[node.slot];
    if (!schema) {
      errors.push(`Unknown socket slot: ${node.slot}.`);
      return;
    }

    const part = lookupPart(node.slot, node.partId);
    if (!part) {
      errors.push(`Unknown part "${node.partId}" for slot "${node.slot}".`);
      return;
    }

    // 1. Nested suppressor requires a compatible QD muzzle mount.
    if (node.slot === 'suppressor') {
      const muzzlePart = parentNode ? lookupPart('muzzle_device', parentNode.partId) : null;
      if (!muzzlePart) {
        errors.push('Suppressor cannot be mounted without a muzzle device.');
      } else if (!muzzlePart.qdMount) {
        errors.push(
          `${part.shortName} requires a compatible QD muzzle mount (currently mounted: ${muzzlePart.shortName}).`
        );
      } else if (muzzlePart.qdFamily !== part.qdFamily) {
        errors.push(
          `${part.shortName} QD family (${part.qdFamily}) does not match ${muzzlePart.shortName} (${muzzlePart.qdFamily}).`
        );
      }
    }

    // 2. LPVO throw lever is only valid on variable-magnification optics.
    if (node.slot === 'throw_lever') {
      const opticPart = parentNode ? lookupPart('optic', parentNode.partId) : null;
      if (!opticPart) {
        errors.push('Throw lever requires an optic.');
      } else if (!opticPart.isVariable || !opticPart.supportsThrowLever) {
        errors.push(
          `LPVO throw lever is only compatible with variable optics (cannot mount on ${opticPart.shortName}).`
        );
      }
    }

    // 3. Gas block journal must match barrel journal diameter.
    if (node.slot === 'gas_block') {
      const barrelPart = parentNode ? lookupPart('barrel', parentNode.partId) : null;
      if (barrelPart && barrelPart.gasJournalIn && part.gasJournalIn !== barrelPart.gasJournalIn) {
        errors.push(
          `Gas block journal (${part.gasJournalIn}") does not match ${barrelPart.shortName} journal (${barrelPart.gasJournalIn}").`
        );
      }
    }

    // 4. Muzzle device thread pitch must match barrel thread pitch.
    if (node.slot === 'muzzle_device') {
      const barrelPart = parentNode ? lookupPart('barrel', parentNode.partId) : null;
      if (barrelPart && barrelPart.threadPitch && part.threadPitch !== barrelPart.threadPitch) {
        errors.push(
          `Muzzle device thread (${part.threadPitch}) does not match barrel thread (${barrelPart.threadPitch}).`
        );
      }
    }

    // 5. Magazine pattern must match magwell; ammo caliber must match magazine.
    if (node.slot === 'magazine') {
      const magWellPart = parentNode ? lookupPart('mag_well', parentNode.partId) : null;
      if (magWellPart && part.magPattern !== magWellPart.magPattern) {
        errors.push(`Magazine pattern (${part.magPattern}) is incompatible with ${magWellPart.shortName}.`);
      }
    }
    if (node.slot === 'ammo_load') {
      const magPart = parentNode ? lookupPart('magazine', parentNode.partId) : null;
      if (magPart && part.caliberFamily !== magPart.caliberFamily) {
        errors.push(`Ammo caliber (${part.caliberFamily}) is incompatible with ${magPart.shortName}.`);
      }
    }

    // Recurse into child sockets.
    const sockets = node.sockets || {};
    for (const childSlot of schema.children) {
      const childSchema = SOCKET_SCHEMA[childSlot];
      const childNode = sockets[childSlot];
      if (!childNode) {
        if (childSchema && childSchema.required) {
          errors.push(`Required socket "${childSlot}" under "${node.slot}" is empty.`);
        }
      } else {
        if (childNode.slot !== childSlot) {
          errors.push(`Socket "${childSlot}" contains mismatched node slot "${childNode.slot}".`);
        } else {
          walk(childNode, node);
        }
      }
    }
  }

  walk(graph, null);

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Immutably swap (or detach when partId is null) a part at a given slot/path.
 * Preserves existing compatible child subtrees where possible (e.g., swapping the barrel
 * keeps the muzzle device if compatible; swapping to a non-QD muzzle device auto-detaches
 * a nested suppressor only when options.autoDetachIncompatible is true, otherwise returns
 * a validation error so callers/tests can inspect constraint enforcement).
 *
 * Returns { ok, graph, validation, detached }.
 */
export function swapPart(graph, pathOrSlot, partId, options = {}) {
  const { autoDetachIncompatible = false } = options;
  const next = cloneAssemblyGraph(graph);
  const target = findParentAndSlot(next, pathOrSlot);

  if (!target) {
    return {
      ok: false,
      graph,
      validation: { valid: false, errors: [`Socket path "${pathOrSlot}" not found in assembly graph.`], warnings: [] },
      detached: [],
    };
  }

  const slot = target.slot;
  const schema = SOCKET_SCHEMA[slot];
  const detached = [];

  if (partId === null || partId === undefined) {
    if (schema.required) {
      return {
        ok: false,
        graph,
        validation: { valid: false, errors: [`Cannot detach required socket "${slot}".`], warnings: [] },
        detached: [],
      };
    }
    if (target.parent) {
      target.parent.sockets[slot] = null;
    }
    const validation = validateAssemblyGraph(next);
    return { ok: validation.valid, graph: validation.valid ? next : graph, validation, detached };
  }

  const resolvedId = slot === 'optic' && OPTIC_ALIASES[partId] ? OPTIC_ALIASES[partId] : partId;
  const part = lookupPart(slot, resolvedId);
  if (!part) {
    return {
      ok: false,
      graph,
      validation: { valid: false, errors: [`Unknown part "${partId}" for slot "${slot}".`], warnings: [] },
      detached: [],
    };
  }

  // Preserve existing child nodes when replacing an occupied socket.
  const existingSockets = target.node ? target.node.sockets : {};
  const newNode = makeNode(slot, part.id, existingSockets);

  // Optional auto-detachment of incompatible child attachments (useful for UI quick-swaps).
  if (autoDetachIncompatible) {
    if (slot === 'muzzle_device' && !part.qdMount && newNode.sockets.suppressor) {
      detached.push(newNode.sockets.suppressor.partId);
      newNode.sockets.suppressor = null;
    }
    if (slot === 'optic' && !part.isVariable && newNode.sockets.throw_lever) {
      detached.push(newNode.sockets.throw_lever.partId);
      newNode.sockets.throw_lever = null;
    }
    if (slot === 'barrel' && newNode.sockets.gas_block) {
      const gb = lookupPart('gas_block', newNode.sockets.gas_block.partId);
      if (gb && gb.gasJournalIn !== part.gasJournalIn) {
        const matchingGb = Object.values(PART_CATALOG.gas_block).find(
          (candidate) => candidate.gasJournalIn === part.gasJournalIn
        );
        if (matchingGb) {
          newNode.sockets.gas_block = makeNode('gas_block', matchingGb.id);
        }
      }
    }
  }

  if (target.parent) {
    target.parent.sockets[slot] = newNode;
  } else {
    // Swapping root lower receiver
    next.partId = part.id;
  }

  const validation = validateAssemblyGraph(next);
  return {
    ok: validation.valid,
    graph: validation.valid ? next : graph,
    validation,
    detached,
  };
}

export function removePart(graph, pathOrSlot) {
  return swapPart(graph, pathOrSlot, null);
}

/**
 * Flatten the recursive socket tree into a list of installed parts with their
 * resolved longitudinal positions (inches forward of pistol grip) and masses.
 */
export function listInstalledParts(graph) {
  const barrel = getPartAtPath(graph, 'barrel');
  const muzzle = getPartAtPath(graph, 'muzzle_device');
  const mag = getPartAtPath(graph, 'magazine');
  const barrelMuzzleIn = barrel ? barrel.muzzlePositionIn : 19.0;
  const muzzleLengthIn = muzzle ? muzzle.lengthAddIn : 0;

  const list = [];

  function walk(node, path) {
    if (!node || !node.partId) return;
    const part = lookupPart(node.slot, node.partId);
    if (!part) return;

    let weightOz = part.weightOz || 0;
    let positionIn = part.positionIn ?? 0;

    if (node.slot === 'buffer_system') {
      weightOz = (part.weightOz || 0) + (part.springWeightOz || 0);
    } else if (node.slot === 'ammo_load') {
      const rounds = mag ? mag.capacity : 30;
      weightOz = (part.roundWeightOz || 0.435) * rounds;
      positionIn = mag ? mag.positionIn : 3.4;
    } else if (node.slot === 'muzzle_device') {
      positionIn = barrelMuzzleIn + (part.lengthAddIn || 1.2) * 0.5;
    } else if (node.slot === 'suppressor') {
      positionIn = barrelMuzzleIn + muzzleLengthIn + (part.lengthAddIn || 5.4) * 0.5;
    }

    const rFromShoulderIn = Math.max(0.5, positionIn - SHOULDER_PIVOT_IN);
    const massKg = weightOz * OZ_TO_KG;
    const rMeters = rFromShoulderIn * IN_TO_M;
    const inertiaKgM2 = massKg * rMeters * rMeters;

    list.push({
      slot: node.slot,
      path,
      partId: part.id,
      name: part.name,
      shortName: part.shortName,
      label: part.label,
      weightOz: Number(weightOz.toFixed(3)),
      massKg: Number(massKg.toFixed(5)),
      positionIn: Number(positionIn.toFixed(2)),
      rFromShoulderIn: Number(rFromShoulderIn.toFixed(2)),
      rFromShoulderM: Number(rMeters.toFixed(4)),
      inertiaKgM2: Number(inertiaKgM2.toFixed(6)),
    });

    for (const [childSlot, childNode] of Object.entries(node.sockets || {})) {
      if (childNode) {
        walk(childNode, `${path}.${childSlot}`);
      }
    }
  }

  walk(graph, graph ? graph.slot : 'lower');
  return list;
}

// =============================================================================
// OPTIC SPECIFICATIONS (TA31 ACOG, M68 CCO, LPVO, IRONS)
// =============================================================================
export function getOpticSpec(opticIdOrGraph, env = {}) {
  const { sunElevationDeg = 55, ambientLux = 85000, lpvoZoom = null } = env;

  let opticPart = null;
  let hasThrowLever = false;

  if (opticIdOrGraph && typeof opticIdOrGraph === 'object' && opticIdOrGraph.slot) {
    opticPart = getPartAtPath(opticIdOrGraph, 'optic');
    hasThrowLever = Boolean(getPartAtPath(opticIdOrGraph, 'throw_lever'));
  } else if (typeof opticIdOrGraph === 'string') {
    opticPart = lookupPart('optic', opticIdOrGraph);
  }

  if (!opticPart) {
    opticPart = PART_CATALOG.optic.optic_irons;
  }

  const activeMag = opticPart.isVariable
    ? clamp(Number.isFinite(Number(lpvoZoom)) ? Number(lpvoZoom) : opticPart.magnification, opticPart.minMag, opticPart.maxMag)
    : opticPart.magnification;

  const activeFovDeg = opticPart.isVariable
    ? Number((opticPart.fovDeg / activeMag).toFixed(2))
    : opticPart.fovDeg;

  // Exit pupil / eye-box tightens on variable optics at higher magnification.
  const activeEyeBoxMm = opticPart.isVariable
    ? Number((opticPart.eyeBoxMm * (1.0 - 0.08 * (activeMag - 1.0))).toFixed(2))
    : opticPart.eyeBoxMm;

  // Passive fiber-optic sunlight bloom (TA31 ACOG red fiber tube in Maricopa sunlight).
  // Scales smoothly from 0 at night/indoor low lux up to fiberOpticBloomCoeff in direct sun.
  const sunFactor = clamp(Math.sin(clamp(sunElevationDeg, 0, 90) * (Math.PI / 180)), 0, 1);
  const luxFactor = clamp(ambientLux / 100000, 0, 1);
  const effectiveBloom = Number((opticPart.fiberOpticBloomCoeff * (0.35 * sunFactor + 0.65 * luxFactor)).toFixed(3));

  const zoomSwitchSec = opticPart.isVariable
    ? Number((0.55 * (hasThrowLever ? 0.55 : 1.0)).toFixed(3))
    : 0;

  return {
    id: opticPart.id,
    catalogAlias: opticPart.catalogAlias || opticPart.id,
    name: opticPart.name,
    shortName: opticPart.shortName,
    label: opticPart.label,
    magnification: Number(activeMag.toFixed(2)),
    minMag: opticPart.minMag,
    maxMag: opticPart.maxMag,
    isVariable: opticPart.isVariable,
    supportsThrowLever: opticPart.supportsThrowLever,
    hasThrowLever,
    zoomSwitchSec,
    objectiveMm: opticPart.objectiveMm,
    fovDeg: activeFovDeg,
    fovFt100Yd: opticPart.isVariable
      ? Number((opticPart.fovFt100Yd / activeMag).toFixed(1))
      : opticPart.fovFt100Yd,
    eyeReliefIn: opticPart.eyeReliefIn,
    eyeBoxMm: activeEyeBoxMm,
    fiberOpticBloomCoeff: opticPart.fiberOpticBloomCoeff,
    effectiveBloom,
    tritiumBackup: opticPart.tritiumBackup,
    clickMoa: opticPart.clickMoa,
    reticleType: opticPart.reticleType,
    chevronBaseMoa: opticPart.chevronBaseMoa ?? null,
    bdcMeters: opticPart.bdcMeters ? [...opticPart.bdcMeters] : null,
    dotMoa: opticPart.dotMoa ?? null,
    mountType: opticPart.mountType,
    flipCaps: Boolean(opticPart.flipCaps),
  };
}

// =============================================================================
// MUZZLE OVERPRESSURE & PRONE CALICHE DUST-BLAST COEFFICIENTS
// =============================================================================
export function getMuzzleDustFactor(graphOrDeviceId, postureId = 'prone') {
  const posture = getPostureBiomechanics(postureId);
  let muzzlePart = null;
  let suppressorPart = null;

  if (graphOrDeviceId && typeof graphOrDeviceId === 'object' && graphOrDeviceId.slot) {
    muzzlePart = getPartAtPath(graphOrDeviceId, 'muzzle_device');
    suppressorPart = getPartAtPath(graphOrDeviceId, 'suppressor');
  } else if (typeof graphOrDeviceId === 'string') {
    suppressorPart = lookupPart('suppressor', graphOrDeviceId);
    if (!suppressorPart) {
      muzzlePart = lookupPart('muzzle_device', graphOrDeviceId);
    }
  }

  // If a nested suppressor is installed, its baffle stack governs muzzle exit blast & dust.
  const activeDevice = suppressorPart || muzzlePart || PART_CATALOG.muzzle_device.muzzle_a2_flash_hider;
  const baseDustCoeff = activeDevice.proneDustCoeff;
  const effectiveDustBlast = Number((baseDustCoeff * posture.proneDustSusceptibility).toFixed(4));
  const glassObscuration01 = Number(clamp(effectiveDustBlast * 0.92, 0, 1).toFixed(3));

  return {
    deviceId: activeDevice.id,
    deviceName: activeDevice.shortName,
    suppressed: Boolean(suppressorPart),
    postureId: posture.id,
    proneDustCoeff: baseDustCoeff,
    postureSusceptibility: posture.proneDustSusceptibility,
    effectiveDustBlast,
    glassObscuration01,
    overpressureMult: activeDevice.overpressureMult,
    acousticImpulseDb: activeDevice.acousticImpulseDb,
    recoilMult: activeDevice.recoilMult,
    label: 'MODELED',
  };
}

// =============================================================================
// FULL PHYSICS EVALUATION: ROTATIONAL INERTIA, MASS, COM, GAS/FOLLOWER DWELL
// =============================================================================
export function evaluateAssemblyPhysics(graph, options = {}) {
  const { posture = 'standing', sunElevationDeg = 55, ambientLux = 85000, lpvoZoom = null } = options;
  const validation = validateAssemblyGraph(graph);
  const parts = listInstalledParts(graph);

  // 1. Exact Mass, Center of Mass, and Rotational Inertia I = sum(m_i * r_i^2)
  let totalMassOz = 0;
  let momentInOz = 0;
  let rotationalInertiaKgM2 = 0;

  for (const item of parts) {
    totalMassOz += item.weightOz;
    momentInOz += item.weightOz * item.positionIn;
    rotationalInertiaKgM2 += item.inertiaKgM2;
  }

  const totalMassLb = totalMassOz / 16.0;
  const totalMassKg = totalMassOz * OZ_TO_KG;
  const centerOfMassIn = momentInOz / Math.max(1.0, totalMassOz);
  const balanceShiftIn = centerOfMassIn - BASE_RIFLE.x_ideal_in;

  // Radius of gyration around shoulder pivot: k = sqrt(I / M)
  const radiusOfGyrationM = Math.sqrt(rotationalInertiaKgM2 / Math.max(1e-6, totalMassKg));

  // Transition responsiveness scales inversely with rotational inertia around the shoulder.
  // Reference carbine inertia ~0.72 kg*m^2.
  const refInertiaKgM2 = 0.72;
  const inertiaRatio = rotationalInertiaKgM2 / refInertiaKgM2;
  const transitionAgilityScore = Math.round(clamp(100 - (inertiaRatio - 0.80) * 55, 10, 99));

  // 2. Gas / Follower Dwell Timing Race
  const bcg = getPartAtPath(graph, 'bcg') || PART_CATALOG.bcg.carrier_standard;
  const buffer = getPartAtPath(graph, 'buffer_system') || PART_CATALOG.buffer_system.buffer_h2;
  const barrel = getPartAtPath(graph, 'barrel') || PART_CATALOG.barrel.barrel_standard;
  const gasBlock = getPartAtPath(graph, 'gas_block') || PART_CATALOG.gas_block.gas_block_carbine_750;
  const muzzle = getPartAtPath(graph, 'muzzle_device') || PART_CATALOG.muzzle_device.muzzle_a2_flash_hider;
  const suppressor = getPartAtPath(graph, 'suppressor');
  const mag = getPartAtPath(graph, 'magazine');
  const ammo = getPartAtPath(graph, 'ammo_load') || PART_CATALOG.ammo_load.ammo_62gr_m855;

  const tExitMs = barrel.lengthIn >= 16 ? 1.05 : 0.95;
  const backpressureMult = suppressor ? suppressor.backpressureMult : muzzle.backpressureMult;
  const gasDwellMs = Math.max(0.08, (tExitMs - gasBlock.tPortMs) * backpressureMult);

  const reciprocatingOz = bcg.weightOz + buffer.weightOz;
  const reciprocatingKg = reciprocatingOz * OZ_TO_KG;
  const mRefKg = CYCLE.m_ref_oz * OZ_TO_KG;

  const gasDrive = gasBlock.drive * backpressureMult * ammo.gasPressureMult;
  const launchVelocityMps = CYCLE.v_ref_mps * gasDrive * Math.pow(mRefKg / reciprocatingKg, CYCLE.mass_exponent);

  // Unlock timing (carrier free travel before cam pin rotates bolt)
  const gasForceN = CYCLE.piston_area_in2 * 6.4516e-4 * (0.10 * gasBlock.portPsi * backpressureMult) * 6894.76;
  const unlockMs = gasBlock.tPortMs + Math.sqrt((2 * (CYCLE.x_free_mm / 1000) * reciprocatingKg) / gasForceN) * 1000;

  // Rearward + forward stroke cycle duration
  const strokeM = CYCLE.stroke_mm / 1000;
  const springEnergyJ = (CYCLE.spring_preload_N * strokeM + 0.5 * CYCLE.spring_rate_N_per_m * strokeM * strokeM) * buffer.springRateMult;
  const kineticJ = 0.5 * reciprocatingKg * launchVelocityMps * launchVelocityMps;
  const impactJ = Math.max(0, kineticJ - springEnergyJ);
  const shortStroke = kineticJ <= springEnergyJ;

  let carrierCycleMs = 68.0;
  if (!shortStroke) {
    const vImpact = Math.sqrt((2 * impactJ) / reciprocatingKg);
    const tRear = strokeM / ((launchVelocityMps + vImpact) / 2);
    const aFwd = (CYCLE.net_return_force_N * buffer.springRateMult) / reciprocatingKg;
    const vb = CYCLE.rebound * vImpact;
    const tFwd = (-vb + Math.sqrt(vb * vb + 2 * aFwd * strokeM)) / aFwd;
    carrierCycleMs = unlockMs + (tRear + tFwd) * 1000 + CYCLE.lock_ms;
  }

  // Magazine follower rise time: heavier bullets slightly increase stack inertia;
  // out-of-spec mag drag slows follower rise significantly.
  const ammoMassRatio = ammo.grainWeight / 62.0;
  const followerRiseMs = mag
    ? (mag.followerRiseBaseMs * (0.92 + 0.08 * ammoMassRatio)) / mag.springForceMult
    : 0;
  const dwellMarginMs = mag ? carrierCycleMs - followerRiseMs : carrierCycleMs;
  const feedRaceSafe = !shortStroke && dwellMarginMs >= 10.0;

  // 3. Closed-bolt seating (the ONLY stat where Speed-Tac differs from standard carrier)
  const closedBoltLatched = !mag
    ? true
    : (mag.capacity <= 28 || (bcg.seatingInterference <= 0.1 && mag.toleranceDrag < 5.0));

  // 4. Optic, Muzzle Dust, and Posture Biomechanics
  const opticSpec = getOpticSpec(graph, { sunElevationDeg, ambientLux, lpvoZoom });
  const postureBio = getPostureBiomechanics(posture);
  const muzzleBlast = getMuzzleDustFactor(graph, postureBio.id);

  // 5. Effective Muzzle Velocity (barrel + ammo + optional suppressor boost)
  const muzzleVelFps = Math.round(
    barrel.muzzleVelFps + ammo.muzzleVelDeltaFps + (suppressor ? suppressor.muzzleVelBoostFps : 0)
  );

  // 6. Combined Recoil Index (reciprocating mass, total mass, muzzle brake/suppressor, barrel, ammo)
  const recoilIndex = Number((
    (BASE_RIFLE.w_ref_oz / Math.max(40, totalMassOz))
    * barrel.recoilMod
    * muzzleBlast.recoilMult
    * ammo.recoilImpulseMult
    * (launchVelocityMps / 5.0)
  ).toFixed(3));

  return {
    valid: validation.valid,
    validation,
    totalMassOz: Number(totalMassOz.toFixed(2)),
    totalMassLb: Number(totalMassLb.toFixed(3)),
    totalMassKg: Number(totalMassKg.toFixed(4)),
    centerOfMassIn: Number(centerOfMassIn.toFixed(3)),
    balanceShiftIn: Number(balanceShiftIn.toFixed(3)),
    shoulderPivotIn: SHOULDER_PIVOT_IN,
    rotationalInertiaKgM2: Number(rotationalInertiaKgM2.toFixed(5)),
    radiusOfGyrationM: Number(radiusOfGyrationM.toFixed(4)),
    transitionAgilityScore,
    dwell: {
      gasDwellMs: Number(gasDwellMs.toFixed(3)),
      unlockMs: Number(unlockMs.toFixed(3)),
      carrierCycleMs: Number(carrierCycleMs.toFixed(2)),
      cyclicRpm: shortStroke ? 0 : Math.round(60000 / carrierCycleMs),
      followerRiseMs: Number(followerRiseMs.toFixed(2)),
      dwellMarginMs: Number(dwellMarginMs.toFixed(2)),
      feedRaceSafe,
      shortStroke,
      backpressureMult: Number(backpressureMult.toFixed(2)),
    },
    seating: {
      closedBoltLatched,
      carrierId: bcg.id,
      magId: mag ? mag.id : null,
      label: bcg.seatingLabel || 'MODELED',
    },
    muzzleVelFps,
    ammoBcG7: ammo.bcG7,
    ammoGrain: ammo.grainWeight,
    recoilIndex,
    optic: opticSpec,
    muzzleBlast,
    posture: postureBio,
    parts,
    labels: {
      mass: 'MODELED',
      inertia: 'MODELED',
      dwell: 'MODELED',
      muzzleBlast: 'MODELED',
      posture: 'MODELED',
      optic: 'MODELED',
      seating: bcg.seatingLabel || 'MODELED',
    },
  };
}

// =============================================================================
// 800m EXTERIOR BALLISTICS BRIDGE (delegates to trajectory.js G7 solver)
// =============================================================================
export function evaluateAssemblyBallistics(graph, {
  distanceM = 300,
  windMph = 0,
  tempF = TRAJ.temp_f.midday,
  altitudeFt = TRAJ.site.altitude_ft,
} = {}) {
  const phys = evaluateAssemblyPhysics(graph);
  const clampedM = clamp(Number(distanceM) || 100, 10, TRAJ.max_m);
  const distanceYd = clampedM * M_TO_YD;
  const air = airDensity({ tempF, altitudeFt });
  const shot = longShotBallistics({
    distanceYd,
    muzzleVelFps: phys.muzzleVelFps,
    air,
    windMph,
  });

  return {
    distanceM: clampedM,
    distanceYd: Number(distanceYd.toFixed(1)),
    muzzleVelFps: phys.muzzleVelFps,
    ammoGrain: phys.ammoGrain,
    air,
    ...shot,
  };
}

/**
 * Convenience bridge: convert a flat legacy build object (from catalog.js DEFAULT_BUILD)
 * into a WeaponAssemblyGraph so existing Bench/Range flows interoperate cleanly.
 */
export function graphFromBuild(build = {}) {
  let g = createDefaultAssemblyGraph();
  const swaps = [
    ['bcg', build.carrier],
    ['trigger', build.trigger],
    ['optic', build.optic],
    ['barrel', build.barrel],
    ['magazine', build.magazine],
    ['buffer_system', build.buffer],
  ];
  for (const [slot, id] of swaps) {
    if (id) {
      const res = swapPart(g, slot, id, { autoDetachIncompatible: true });
      if (res.ok) g = res.graph;
    }
  }
  return g;
}
