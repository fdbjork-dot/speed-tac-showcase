// Speed-Tac Build Bench & Live Range — Unified Parts Catalog (parts_catalog.js)
// Implements the "Data, not code" schema from Build Bench and Range: Simulation Math v0.
// Adding a new carrier, trigger, optic, barrel, or magazine is a single catalog entry here — zero code changes required.
//
// Label system (Credibility + OEM Business Model):
//   - 'MODELED'           -> Generic engineering baseline values (grey [MODELED] badge)
//   - 'VERIFIED_RESERVED' -> Gold [VERIFIED SLOT] reserved for Speed-Tac (U.S. Pat. 11,204,208 B1) lab test data
//   - 'VERIFIED'          -> Manufacturer-supplied CAD & physical test data

export const BASE_RIFLE = {
  id: 'base_m4_carbine',
  name: 'Base Forged 7075-T6 Carbine Chassis',
  label: 'MODELED',
  weight_oz: 54.0,          // Upper, lower, M-LOK handguard, buffer tube, H2 buffer, stock & grip (oz)
  position_in: 1.15,        // Center of gravity forward of pistol grip (inches)
  stoppage_rate: 0.30,      // Base stoppages per 1,000 rounds
  service_life: 25000,      // Base chassis service life (rounds)
  base_moa: 1.55,           // Mechanical 5-shot baseline dispersion (MOA) with M193/M855 5.56mm
  w_ref_oz: 112.0,          // 7.00 lb reference carbine weight (W_ref)
  x_ideal_in: 4.55,         // Ideal neutral balance point forward of pistol grip (x_ideal, inches)
  player_max_push_lbf: 26.0 // Maximum single-hand closed-bolt magazine push force (lbf)
};

export const BENCH_SLOTS = [
  { id: 'carrier',  label: '1 · Bolt Carrier', shortLabel: 'Carrier',  icon: '⚙️' },
  { id: 'trigger',  label: '2 · Trigger',      shortLabel: 'Trigger',  icon: '⚡' },
  { id: 'optic',    label: '3 · Optic',        shortLabel: 'Optic',    icon: '🎯' },
  { id: 'barrel',   label: '4 · Barrel',       shortLabel: 'Barrel',   icon: '🔩' },
  { id: 'magazine', label: '5 · Magazine',     shortLabel: 'Magazine', icon: '🔋' },
];

// Property tables from Simulation Math v0 (Pages 7-9)
export const CARRIER_FINISHES = {
  phosphate: {
    id: 'phosphate',
    name: 'Mil-Spec Phosphate',
    shortName: 'Phosphate',
    label: 'MODELED',
    life_mult: 1.00,
    stoppage_mult: 1.00,
    cleaning_mult: 1.00,
    swatch: '#47505c',
    pbr: { color: 0x3b424c, roughness: 0.68, metalness: 0.58, clearcoat: 0.02, env: 0.92, etchInt: 0.42 },
  },
  nitride: {
    id: 'nitride',
    name: 'Blacknitride+ (ST2)',
    shortName: 'Nitride (ST2)',
    label: 'MODELED',
    life_mult: 1.15,
    stoppage_mult: 0.95,
    cleaning_mult: 1.20,
    swatch: '#1c2330',
    pbr: { color: 0x1e2533, roughness: 0.31, metalness: 0.86, clearcoat: 0.16, env: 1.75, etchInt: 0.48 },
  },
  np3: {
    id: 'np3',
    name: 'NP3 Nickel-PTFE (ST3)',
    shortName: 'NP3 (ST3)',
    label: 'MODELED',
    life_mult: 1.20,
    stoppage_mult: 0.90,
    cleaning_mult: 1.50,
    swatch: '#d6e0ec',
    pbr: { color: 0xc9d4e3, roughness: 0.34, metalness: 0.80, clearcoat: 0.20, env: 1.58, etchInt: 0.35 },
  },
  dlc: {
    id: 'dlc',
    name: 'Diamond-Like Carbon (DLC)',
    shortName: 'DLC Mirror',
    label: 'MODELED',
    life_mult: 1.30,
    stoppage_mult: 0.88,
    cleaning_mult: 1.60,
    swatch: '#0b0f17',
    pbr: { color: 0x0f141e, roughness: 0.12, metalness: 0.94, clearcoat: 0.72, env: 2.35, etchInt: 0.54 },
  },
};

export const TRIGGER_SHOES = {
  curved: { id: 'curved', name: 'Curved Bow', disturbance_mult: 1.00 },
  flat:   { id: 'flat',   name: 'Flat Face',  disturbance_mult: 0.90 },
};

export const BARREL_LININGS = {
  chrome:    { id: 'chrome',    name: 'Chrome-Lined',   life_mult: 1.20, precision_mult: 1.05, pbrHex: 0x262d38, rough: 0.44, metal: 0.78 },
  nitrided:  { id: 'nitrided',  name: 'QPQ Nitrided',   life_mult: 1.15, precision_mult: 1.00, pbrHex: 0x181e28, rough: 0.28, metal: 0.88 },
  stainless: { id: 'stainless', name: '416R Stainless', life_mult: 0.90, precision_mult: 0.95, pbrHex: 0xc2ccd8, rough: 0.26, metal: 0.90 },
};

// Unified Flat Parts Array — Every swappable component lives right here!
export const PARTS_LIST = [
  // ===========================================================================
  // SLOT 1: BOLT CARRIERS (Simulation Math v0 Page 7)
  // ===========================================================================
  {
    id: 'carrier_standard',
    slot: 'carrier',
    type: 'standard',
    name: 'Standard Full-Mass Flat Carrier',
    shortName: 'Standard Flat',
    label: 'MODELED',
    weight: 11.5,                // oz (1.00x baseline)
    position: 1.5,               // inches forward of grip
    stoppage_rate: 0.45,         // per 1,000 rounds (1.00x)
    service_life: 16000,         // rounds (1.00x)
    recoil_mod: 1.00,
    seating_interference: 0.90,  // Blocks at ~85% insertion on closed bolt with full 30-rd mag!
    cycle_mass_mult: 1.00,       // Feeds 68.0 ms Physics Twin curve solver
    summary: 'Mil-spec 8620 full-mass carrier. Reliable in firing cycle, but flat underside blocks a full 30-round magazine on a closed bolt (~85% stall).',
    source: 'Simulation Math v0 — Mil-Spec M16/M4 Baseline',
    visual: { variant: 'flat', lightweightCuts: false },
  },
  {
    id: 'carrier_lightweight',
    slot: 'carrier',
    type: 'lightweight',
    name: 'Lightweight Skeletonized Carrier',
    shortName: 'Lightweight',
    label: 'MODELED',
    weight: 8.05,                // oz (0.70x baseline)
    position: 1.5,
    stoppage_rate: 0.45,         // 1.00x if gas_tuned, 1.40x (0.63) if untuned!
    stoppage_untuned_mult: 1.40,
    service_life: 13600,         // rounds (0.85x baseline)
    recoil_mod: 0.90,            // 0.90 if gas_tuned, 1.10 if untuned!
    recoil_untuned_mod: 1.10,
    seating_interference: 0.90,  // Still has flat bottom rail -> blocks on full 30-rd mag!
    cycle_mass_mult: 0.70,       // Cycles 18% faster on 68 ms graph; unlocks at higher residual chamber PSI if untuned!
    supports_gas_tune: true,
    summary: '30% lighter scalloped 8620 body cuts recoil & splits when gas-tuned, or unlocks early & harsh if untuned. Still blocks full 30-rd closed-bolt reloads.',
    source: 'Simulation Math v0 — Competition Low-Mass Model',
    visual: { variant: 'flat', lightweightCuts: true },
  },
  {
    id: 'carrier_speedtac',
    slot: 'carrier',
    type: 'relief_geometry',
    name: 'Speed-Tac Dual-Relief Carrier',
    shortName: 'Speed-Tac Dual-Relief',
    label: 'VERIFIED_RESERVED',
    badgeText: 'VERIFIED SLOT • U.S. PAT. 11,204,208 B1',
    weight: 11.35,               // oz (~1.00x full-mass inertia preserved)
    position: 1.5,
    stoppage_rate: 0.45,         // 1.00x cyclic reliability
    service_life: 16000,         // 1.00x service life (7-lug lockup untouched)
    recoil_mod: 1.00,
    seating_interference: 0.05,  // Twin -0.100" relief pockets clear top round -> seats all 30 on a closed bolt!
    cycle_mass_mult: 0.99,
    summary: 'Patented twin underside relief pockets (U.S. Pat. 11,204,208 B1) let a full 30-round magazine click home on a closed bolt while keeping full-mass reliability. Stripped carrier only; fit depends on your magazine.',
    source: 'Speed-Tac U.S. Patent 11,204,208 B1 • Gold Verified Data Slot',
    visual: { variant: 'speedtac', lightweightCuts: false },
  },

  // ===========================================================================
  // SLOT 2: TRIGGERS (Simulation Math v0 Page 8)
  // ===========================================================================
  {
    id: 'trig_milspec',
    slot: 'trigger',
    type: 'milspec_1s',
    name: 'Mil-Spec Single-Stage Trigger',
    shortName: 'Mil-Spec 1-Stage',
    label: 'MODELED',
    weight: 2.6,
    position: 0.2,
    stoppage_rate: 0.12,         // Full-power hammer spring ignites hard military primers reliably
    service_life: 25000,
    pull_weight: 6.5,            // lb (1.00x)
    pull_rel: 1.00,
    travel_rel: 1.00,
    stages: 1,
    reset_rel: 1.00,
    disturbance_rel: 1.00,       // 1.00 * 1.00 / 1 = 1.00
    split_mult: 1.00,
    summary: 'Standard 6.5 lb single-stage duty trigger. Bombproof primer ignition and service life, but long creepy break nudges sights off target at distance.',
    source: 'Simulation Math v0 — USGI Single-Stage Baseline',
    visual: { style: 'milspec' },
  },
  {
    id: 'trig_enhanced',
    slot: 'trigger',
    type: 'enhanced_1s',
    name: 'Enhanced Polished Single-Stage',
    shortName: 'Enhanced 1-Stage',
    label: 'MODELED',
    weight: 2.5,
    position: 0.2,
    stoppage_rate: 0.14,
    service_life: 24000,
    pull_weight: 4.5,            // lb (0.70x)
    pull_rel: 0.70,
    travel_rel: 0.70,
    stages: 1,
    reset_rel: 0.70,
    disturbance_rel: 0.49,       // 0.70 * 0.70 / 1 = 0.49
    split_mult: 0.90,
    summary: 'Precision-honed 4.5 lb single-stage sear geometry cuts trigger disturbance in half (0.49x) and speeds up follow-up splits by 10% without sacrificing duty reliability.',
    source: 'Simulation Math v0 — Enhanced Single-Stage',
    visual: { style: 'enhanced' },
  },
  {
    id: 'trig_twostage',
    slot: 'trigger',
    type: 'two_stage',
    name: 'Match Two-Stage Trigger',
    shortName: 'Two-Stage Match',
    label: 'MODELED',
    weight: 2.7,
    position: 0.2,
    stoppage_rate: 0.16,
    service_life: 22000,
    pull_weight: 4.5,            // 2.5 lb 1st stage + 2.0 lb icicle wall (0.85 rel)
    pull_rel: 0.85,
    travel_rel: 0.35,
    stages: 2,
    reset_rel: 0.80,
    disturbance_rel: 0.15,       // 0.85 * 0.35 / 2 = 0.149 -> ultra-clean break!
    split_mult: 1.05,            // Taking up 1st-stage slack adds 5% to rapid splits
    summary: 'Smooth take-up to a crisp 2.0 lb second-stage glass wall. Cuts aim disturbance by 85% (0.15x) for tight 300-yard groups, at a slight 5% rapid-split cost.',
    source: 'Simulation Math v0 — Match Two-Stage',
    visual: { style: 'twostage' },
  },
  {
    id: 'trig_cassette',
    slot: 'trigger',
    type: 'cassette',
    name: 'Drop-In Competition Cassette',
    shortName: 'Drop-In Cassette',
    label: 'MODELED',
    weight: 2.3,
    position: 0.2,
    stoppage_rate: 0.32,         // Lighter hammer mass & tight housing tolerances slightly raise blown-primer/light-strike risk
    service_life: 16500,
    pull_weight: 3.5,            // lb (0.65 rel)
    pull_rel: 0.65,
    travel_rel: 0.60,
    stages: 1,
    reset_rel: 0.60,
    disturbance_rel: 0.39,       // 0.65 * 0.60 / 1 = 0.39
    split_mult: 0.88,            // Fastest 0.88x reset for competition splits!
    summary: 'Self-contained CNC aluminum cassette housing with 3.5 lb pull and ultra-short reset. Fastest split times (0.88x) for competition, with slightly lower harsh-duty margin.',
    source: 'Simulation Math v0 — Drop-In Cassette',
    visual: { style: 'cassette' },
  },

  // ===========================================================================
  // SLOT 3: OPTICS (Simulation Math v0 Pages 4, 5 & 8)
  // ===========================================================================
  {
    id: 'optic_irons',
    slot: 'optic',
    type: 'iron_sights',
    name: 'Flip-Up Backup Iron Sights (BUIS)',
    shortName: 'Iron Sights (1x)',
    label: 'MODELED',
    weight: 2.8,                 // oz (0.20x optic baseline)
    position: 6.2,               // split rear T2 + front R22 average CG
    stoppage_rate: 0.0,
    service_life: 50000,
    magnification: 1.0,
    min_mag: 1.0,
    max_mag: 1.0,
    fov_deg: 60,
    pickup_close: 1.10,
    pickup_far: 1.32,
    aim_fineness: 1.30,          // Coarser front post covers small 300-yd steel
    summary: 'Featherweight 2.8 oz machined A2 peep & front post. Zero batteries, 50,000-round durability, and lively rifle handling, but front post subtends wide past 100 yards.',
    source: 'Simulation Math v0 — Iron Sights Baseline',
    visual: { opticKind: 'irons' },
  },
  {
    id: 'optic_reddot',
    slot: 'optic',
    type: 'red_dot',
    name: 'Micro Enclosed Red Dot (2 MOA)',
    shortName: 'Red Dot (1x)',
    label: 'MODELED',
    weight: 6.2,                 // oz with skeletonized lower-1/3 mount (1.00x optic baseline)
    position: 3.6,
    stoppage_rate: 0.0,
    service_life: 35000,
    magnification: 1.0,
    min_mag: 1.0,
    max_mag: 1.0,
    fov_deg: 56,
    pickup_close: 1.00,          // Fastest close-quarters target pickup!
    pickup_far: 1.14,
    aim_fineness: 1.00,
    summary: 'Parallax-free 1x crisp 2 MOA red dot on a skeletonized riser. Fastest close-range target pickup and light handling; unmagnified at 300 yards.',
    source: 'Simulation Math v0 — 1x Red Dot Baseline',
    visual: { opticKind: 'reddot' },
  },
  {
    id: 'optic_prism4x',
    slot: 'optic',
    type: 'fixed_prism',
    name: 'Fixed 4x32 Combat Prism (BDC)',
    shortName: 'Fixed 4x Prism',
    label: 'MODELED',
    weight: 12.4,                // oz (2.00x optic baseline)
    position: 2.6,
    stoppage_rate: 0.0,
    service_life: 42000,
    magnification: 4.0,
    min_mag: 4.0,
    max_mag: 4.0,
    fov_deg: 14.5,
    pickup_close: 1.40,          // Narrow 4x view slows 25-yd pickup
    pickup_far: 1.00,            // Instant BDC stadia hold at 100-300 yd!
    aim_fineness: 0.25,          // 1 / 4x = 0.25 fine hold
    summary: 'Forged 4x32 prism with fiber-illuminated etched chevron & 100/200/300 yd BDC stadia. Bombproof duty glass and sharp 300-yd hits, but slower at 25 yards.',
    source: 'Simulation Math v0 — Fixed 4x ACOG-Style Prism',
    visual: { opticKind: 'prism4x' },
  },
  {
    id: 'optic_lpvo',
    slot: 'optic',
    type: 'lpvo',
    name: 'Tactical 1-8x24 FFP LPVO Scope',
    shortName: 'LPVO 1-8x24',
    label: 'MODELED',
    weight: 21.6,                // oz with 7075 cantilever mount (3.50x optic baseline)
    position: 3.5,
    stoppage_rate: 0.0,
    service_life: 26000,
    magnification: 4.0,          // Default starting zoom; live adjustable 1x..8x!
    min_mag: 1.0,
    max_mag: 8.0,
    fov_deg: 54,                 // 54 deg at 1x -> 6.75 deg at 8x
    pickup_close: 1.05,          // 1.05 at 1x, scales up with zoom M!
    pickup_far: 1.12,
    aim_fineness: 0.16,          // Computed dynamically as 1 / M!
    zoom_penalty_sec: 0.55,      // Throw-lever zoom switch costs 0.55s on shot timer
    summary: 'First-Focal-Plane 1-8x24 variable optic in a 7075 dual-ring mount. True 1x speed up close and 8x precision at 300 yards — at the cost of 21.6 oz high-mounted weight and throw-lever time.',
    source: 'Simulation Math v0 — Variable LPVO Model',
    visual: { opticKind: 'lpvo' },
  },

  // ===========================================================================
  // SLOT 4: BARRELS (Simulation Math v0 Page 9)
  // ===========================================================================
  {
    id: 'barrel_light',
    slot: 'barrel',
    type: 'light',
    name: '14.5" Lightweight Pencil Barrel',
    shortName: 'Light Profile',
    label: 'MODELED',
    weight: 20.8,                // oz (0.80x barrel baseline)
    position: 10.2,              // Pulls balance point rearward toward receiver!
    stoppage_rate: 0.10,
    service_life: 16500,
    recoil_mod: 1.04,
    heat_profile: 1.50,          // Heats up 50% faster; groups open up in rapid strings!
    precision_mult: 1.08,
    muzzle_vel_fps: 2940,
    summary: 'Slim 0.625" pencil contour trims 5.2 oz off the front end for snappy target transitions, but heats 50% faster (h=1.50) and opens groups during sustained strings.',
    source: 'Simulation Math v0 — Light Profile Barrel',
    visual: { radiusScale: 0.78, heavyFlutes: false },
  },
  {
    id: 'barrel_standard',
    slot: 'barrel',
    type: 'standard',
    name: '14.5" Standard M4 Gov Barrel',
    shortName: 'Standard Profile',
    label: 'MODELED',
    weight: 26.0,                // oz (1.00x baseline)
    position: 11.2,              // Baseline front CG
    stoppage_rate: 0.08,
    service_life: 20000,
    recoil_mod: 1.00,
    heat_profile: 1.00,          // 1.00x thermal baseline
    precision_mult: 1.00,
    muzzle_vel_fps: 2970,
    summary: 'Standard 4150 CrMoV 1:7" twist M4 contour. Balanced handling, thermal capacity (h=1.00), and service life across duty and general-purpose builds.',
    source: 'Simulation Math v0 — Standard Profile Baseline',
    visual: { radiusScale: 1.00, heavyFlutes: false },
  },
  {
    id: 'barrel_heavy',
    slot: 'barrel',
    type: 'heavy',
    name: '16" Heavy HBAR Match Barrel',
    shortName: 'Heavy Profile',
    label: 'MODELED',
    weight: 33.8,                // oz (1.30x baseline)
    position: 12.2,              // Shifts CG forward (nose-heavy, steady on bags/hold)
    stoppage_rate: 0.07,
    service_life: 23000,
    recoil_mod: 0.92,
    heat_profile: 0.60,          // Resists thermal group shift (h=0.60) in long strings!
    precision_mult: 0.76,        // Stiffer harmonics tighten cold mechanical MOA!
    muzzle_vel_fps: 3060,
    summary: 'Thick bull/HBAR contour adds 7.8 oz forward mass — slowing close-range handling, but tightening mechanical MOA (0.76x) and cutting heat drift by 40% (h=0.60).',
    source: 'Simulation Math v0 — Heavy Match Profile',
    visual: { radiusScale: 1.28, heavyFlutes: true },
  },

  // ===========================================================================
  // SLOT 5: MAGAZINES (Simulation Math v0 Pages 5 & 9 — Synced with 4 Existing Mags!)
  // ===========================================================================
  {
    id: 'mag_pmag_30',
    arMagId: 'pmag_30',
    slot: 'magazine',
    type: 'polymer_spec',
    name: '30-Rd Spec Polymer Magazine',
    shortName: '30-Rd Polymer',
    label: 'MODELED',
    weight: 14.2,                // oz loaded (0.85x shell weight)
    position: 3.4,
    capacity: 30,
    tolerance_drag: 0.0,
    stoppage_rate: 0.22,
    service_life: 18000,
    summary: 'In-spec 30-round polymer box magazine with anti-tilt follower. Blocks at ~85% on a flat closed bolt; seats all 30 cleanly with Speed-Tac Dual-Relief.',
    source: 'Simulation Math v0 — Polymer In-Spec 30-Rd',
  },
  {
    id: 'mag_usgi_30',
    arMagId: 'usgi_30',
    slot: 'magazine',
    type: 'metal_spec',
    name: '30-Rd Spec Aluminum Magazine',
    shortName: '30-Rd Metal',
    label: 'MODELED',
    weight: 15.6,                // oz loaded (1.00x metal baseline)
    position: 3.4,
    capacity: 30,
    tolerance_drag: 0.0,
    stoppage_rate: 0.28,
    service_life: 15000,
    summary: 'In-spec 30-round aluminum STANAG magazine. Top-round stack binds against a standard flat carrier on a closed bolt; clicks home with Speed-Tac.',
    source: 'Simulation Math v0 — Metal In-Spec 30-Rd',
  },
  {
    id: 'mag_usgi_28',
    arMagId: 'usgi_28',
    slot: 'magazine',
    type: 'downloaded',
    name: '28-Rd Downloaded Metal Magazine',
    shortName: '28-Rd Downloaded',
    label: 'MODELED',
    weight: 14.7,
    position: 3.4,
    capacity: 28,                // Give up 2 rounds of capacity for spring slack!
    tolerance_drag: 0.0,
    stoppage_rate: 0.25,
    service_life: 15000,
    summary: 'Traditional 28-round downloaded workaround: seats on any closed bolt by sacrificing 2 rounds of capacity before the fight starts.',
    source: 'Simulation Math v0 — 28-Rd Downloaded Baseline',
  },
  {
    id: 'mag_lancer_30',
    arMagId: 'lancer_30',
    slot: 'magazine',
    type: 'out_of_spec',
    name: '30-Rd Out-of-Spec Magazine',
    shortName: 'Out-of-Spec 30',
    label: 'MODELED',
    weight: 15.5,
    position: 3.4,
    capacity: 30,
    tolerance_drag: 16.5,        // High F_tol drag -> binds on ANY carrier!
    stoppage_rate: 3.60,         // High feed-lip stoppage rate
    service_life: 7500,
    summary: 'Swollen body / bent feed-lip tolerance failure (high F_tol drag). Fails to seat cleanly on ANY carrier — proving why fit always depends on your magazine.',
    source: 'Simulation Math v0 — Out-of-Spec Tolerance Check',
  },
];

export const PARTS_BY_ID = new Map(PARTS_LIST.map((p) => [p.id, p]));

export function getPartsForSlot(slotId) {
  return PARTS_LIST.filter((p) => p.slot === slotId);
}

export const DEFAULT_BUILD = {
  carrier: 'carrier_speedtac',
  carrierFinish: 'np3',
  gasTuned: true,
  trigger: 'trig_milspec',
  triggerShoe: 'curved',
  optic: 'optic_lpvo',
  lpvoZoom: 4.0,
  barrel: 'barrel_standard',
  barrelLining: 'nitrided',
  magazine: 'mag_pmag_30',
  goal: 'duty',
};

export const MILSPEC_BASELINE_BUILD = {
  carrier: 'carrier_standard',
  carrierFinish: 'phosphate',
  gasTuned: false,
  trigger: 'trig_milspec',
  triggerShoe: 'curved',
  optic: 'optic_irons',
  lpvoZoom: 1.0,
  barrel: 'barrel_standard',
  barrelLining: 'chrome',
  magazine: 'mag_usgi_30',
  goal: 'duty',
};
