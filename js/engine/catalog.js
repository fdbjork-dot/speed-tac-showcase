// Speed-Tac Simulation Engine — Parts Catalog & Constants (js/engine/catalog.js)
// Pure data. No DOM, no Three.js. Every number the simulation uses lives in this file.
// Rule: a field a part does not define means NO EFFECT (never zero).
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
    stoppage_rate: 0.45,         // base rate; the cycle twin raises it when the carrier unlocks early (untuned gas)
    service_life: 13600,         // rounds (0.85x baseline)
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
    weight: 11.5,                // oz. ASSUMED equal to the standard carrier until Speed-Tac submits a measured weight.
                                 // Do not guess a different number: a lighter or heavier guess would move cycle, recoil and
                                 // reliability stats that the relief geometry does not touch.
    position: 1.5,
    stoppage_rate: 0.45,         // 1.00x cyclic reliability
    service_life: 16000,         // 1.00x service life (7-lug lockup untouched)
    seating_interference: 0.05,  // Twin -0.100" relief pockets clear top round -> seats all 30 on a closed bolt!
    cycle_mass_mult: 1.00,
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
    click_moa: 0.75,            // sight adjustment per click (front post / rear drum)
    slot: 'optic',
    type: 'iron_sights',
    name: 'Backup Iron Sights (Dual-Aperture)',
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
    post_width_moa: 7.0,         // MODELED: standard 0.072 in A2 front post across ~14.5 in sight radius (~7 MOA)
    aperture_radius_moa: 175,    // MODELED: blurred close rear peep ring apparent radius
    eye_relief_in: 2.2,          // MODELED: nose-to-charging-handle distance to rear peep
    pickup_close: 1.10,
    pickup_far: 1.32,
    aim_fineness: 1.30,          // Coarser front post covers small 300 m targets
    modeled_reference: 'Backup iron sights (dual-aperture rear peep + winged front post)',
    doctrine_tradeoff: 'Nothing to break or run out of battery and featherweight handling, but slowest to align well and the ~7 MOA post covers small 300 m targets.',
    summary: 'Featherweight 2.8 oz dual-aperture rear peep & winged front post. Zero batteries, 50,000-round durability, and lively rifle handling, but the ~7 MOA post covers small 300 m targets.',
    source: 'Simulation Math v0 — Iron Sights Baseline',
    visual: { opticKind: 'irons' },
  },
  {
    id: 'optic_reddot',
    click_moa: 0.5,            // sight adjustment per click (1/2 MOA)
    slot: 'optic',
    type: 'red_dot',
    name: '1x Close Combat Red Dot (2 MOA)',
    shortName: '1x Red Dot (2 MOA)',
    label: 'MODELED',
    weight: 6.2,                 // oz with lower-1/3 mount (1.00x optic baseline)
    position: 3.6,
    stoppage_rate: 0.0,
    service_life: 35000,
    magnification: 1.0,
    min_mag: 1.0,
    max_mag: 1.0,
    fov_deg: 56,
    dot_moa: 2.0,                // MODELED: 2 MOA LED emitter dot (M68 style)
    window_radius_moa: 195,      // MODELED: 30 mm / enclosed tube apparent window radius
    housing_wall_moa: 24,        // MODELED: enclosed aluminum tube wall thickness in view
    eye_relief_in: 99.0,         // MODELED: unlimited eye relief (both eyes open)
    pickup_close: 1.00,          // Fastest close-quarters target pickup!
    pickup_far: 1.14,
    aim_fineness: 1.00,
    modeled_reference: 'M68-style close combat optic (1x tube body, 2 MOA dot, lower-1/3 mount)',
    doctrine_tradeoff: 'Fastest target pickup inside 100 m with both eyes open and unlimited eye relief, but no magnification makes 300 m targets appear very small.',
    summary: 'Parallax-free 1x 2 MOA red dot seen through an enclosed tube on a lower-1/3 mount. Fastest inside 100 m with both eyes open; unmagnified at 300 m.',
    source: 'Simulation Math v0 — 1x Red Dot (M68 Style)',
    visual: { opticKind: 'reddot' },
  },
  {
    id: 'optic_prism4x',
    click_moa: 0.5,            // sight adjustment per click (1/2 MOA)
    slot: 'optic',
    type: 'fixed_prism',
    name: '4x32 Chevron Optic (BDC)',
    shortName: '4x32 Chevron Optic',
    label: 'MODELED',
    weight: 12.4,                // oz (2.00x optic baseline)
    position: 2.6,
    stoppage_rate: 0.0,
    service_life: 42000,
    magnification: 4.0,
    min_mag: 4.0,
    max_mag: 4.0,
    fov_deg: 14.5,
    fov_ft_100yd: 36.8,          // MODELED: published 36.8 ft linear FOV at 100 yd (7 deg real optical FOV)
    eye_relief_in: 1.5,          // MODELED: short 1.5 in eye relief (creates scope shadow when off-axis)
    chevron_base_moa: 5.53,      // MODELED: published chevron base width = 5.53 MOA (19 in shoulders at 300 m)
    chevron_height_moa: 4.80,    // MODELED: tip (100 m) to base legs (300 m) vertical span; inner crotch = 200 m
    stroke_moa: 0.52,            // MODELED: illuminated red fiber chevron leg thickness
    bdc_shoulder_in: 19.0,       // MODELED: horizontal stadia bar width = 19 in man-size silhouette at range
    bdc_stadia: [                // MODELED: 400, 500, 600 m BDC stadia drop (MOA below 100 m tip) & width (MOA)
      { meters: 400, distanceYd: 437.4, belowTipMoa: 9.8,  widthMoa: 4.15 },
      { meters: 500, distanceYd: 546.8, belowTipMoa: 14.6, widthMoa: 3.32 },
      { meters: 600, distanceYd: 656.2, belowTipMoa: 21.2, widthMoa: 2.77 },
    ],
    pickup_close: 1.40,          // Narrow 4x view & tight eye relief slow 25 m pickup
    pickup_far: 1.00,            // Instant BDC stadia hold at 100-300 m!
    aim_fineness: 0.25,          // 1 / 4x = 0.25 fine hold
    modeled_reference: 'M150-style 4x32 fiber-illuminated chevron prism (5.53 MOA base, 36.8 ft FOV @ 100 yd, 1.5 in eye relief)',
    doctrine_tradeoff: 'Built-in 100–600 m range/drop stadia and sharp 4x target ID without batteries, but narrow FOV and tight 1.5 in eye relief cause scope shadow when moving fast up close.',
    summary: 'Forged 4x32 prism with red fiber-optic chevron (tip = 100 m, 5.53 MOA base = 300 m) and 400–600 m BDC stadia. Sharp 300 m hits, but 1.5 in eye relief slows close transitions.',
    source: 'Simulation Math v0 — 4x32 Chevron Optic (M150 Style)',
    visual: { opticKind: 'prism4x' },
  },
  {
    id: 'optic_lpvo',
    click_moa: 0.344,            // sight adjustment per click (0.1 MRAD)
    slot: 'optic',
    type: 'lpvo',
    name: '1-6x24 Variable Optic (FFP)',
    shortName: '1-6x24 Variable',
    label: 'MODELED',
    weight: 21.6,                // oz with 7075 cantilever mount (3.50x optic baseline)
    position: 3.5,
    stoppage_rate: 0.0,
    service_life: 26000,
    magnification: 4.0,          // Default starting zoom; live adjustable 1x..6x!
    min_mag: 1.0,
    max_mag: 6.0,                // MODELED: 1-6x24 Direct View Optic magnification range
    fov_deg: 54,                 // 54 deg at 1x -> 9.0 deg at 6x
    fov_ft_100yd_1x: 115.0,      // MODELED: wide 1x FOV (~115 ft @ 100 yd) -> ~19.2 ft @ 6x
    eye_relief_in: 3.8,          // MODELED: ~3.8 in eye relief (tightens exit pupil at 6x)
    dot_moa: 0.65,               // MODELED: daylight-illuminated center dot
    horseshoe_radius_moa: 4.8,   // MODELED: rapid-pickup illuminated CQB horseshoe ring
    hash_every_moa: 2.0,
    hash_count: 10,
    pickup_close: 1.05,          // 1.05 at 1x, scales up with zoom M!
    pickup_far: 1.12,
    aim_fineness: 0.16,          // Computed dynamically as 1 / M!
    zoom_penalty_sec: 0.55,      // Throw-lever zoom switch costs 0.55s on shot timer
    modeled_reference: '1-6x24 Direct View Optic style (FFP illuminated horseshoe-dot + zero-linked drop marks)',
    doctrine_tradeoff: 'Covers both 1x close speed and 6x 300 m precision in one optic, at the cost of 21.6 oz weight, higher cost, and one more lever to manage under time.',
    summary: 'First-Focal-Plane 1-6x24 variable optic with illuminated horseshoe-dot and drop marks synced to your zero. Fast at 1x and precise at 6x — at the cost of 21.6 oz weight and throw-lever time.',
    source: 'Simulation Math v0 — 1-6x24 Variable Optic (DVO Style)',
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
    length_in: 14.5,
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
    length_in: 14.5,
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
    length_in: 16,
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
  buffer: 'buffer_h2',
  gasSystem: 'gas_carbine',
  gasPort: 'standard',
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
  buffer: 'buffer_h2',
  gasSystem: 'gas_carbine',
  gasPort: 'standard',
  goal: 'duty',
};

// =============================================================================
// CYCLE TWIN DATA (internal_cycle_twin_v1) — buffers, gas systems, gas port tune
// These are build properties, not bench slots with 3D meshes (yet). The base rifle
// weight already includes an H2 buffer, so buffer weight is applied as a delta.
// =============================================================================
export const BUFFERS = {
  buffer_carbine: { id: 'buffer_carbine', name: 'Carbine Buffer', shortName: 'Carbine', label: 'MODELED', weight_oz: 3.0 },
  buffer_h1:      { id: 'buffer_h1',      name: 'H1 Buffer',      shortName: 'H1',      label: 'MODELED', weight_oz: 3.8 },
  buffer_h2:      { id: 'buffer_h2',      name: 'H2 Buffer',      shortName: 'H2',      label: 'MODELED', weight_oz: 4.6 },
  buffer_h3:      { id: 'buffer_h3',      name: 'H3 Buffer',      shortName: 'H3',      label: 'MODELED', weight_oz: 5.4 },
};
export const BUFFER_POSITION_IN = -6.5;   // buffer rides in the receiver extension, behind the grip
export const BASE_BUFFER_ID = 'buffer_h2'; // the buffer already counted in BASE_RIFLE.weight_oz

export const GAS_SYSTEMS = {
  gas_carbine: { id: 'gas_carbine', name: 'Carbine-Length Gas', shortName: 'Carbine Gas', label: 'MODELED', t_port_ms: 0.55, port_psi: 26000, drive: 1.10, long_dwell_drive: 1.04 },
  gas_mid:     { id: 'gas_mid',     name: 'Mid-Length Gas',     shortName: 'Mid Gas',     label: 'MODELED', t_port_ms: 0.70, port_psi: 19500, drive: 1.00, long_dwell_drive: 1.00 },
};

// Fixed gas port conditions. A carrier with supports_gas_tune and build.gasTuned = true
// ignores this and uses an adjustable block solved for a soft, reliable stroke instead.
export const GAS_PORTS = {
  standard:    { id: 'standard',    name: 'Standard Port',  drive: 1.00, eta: 0.100 },
  overgassed:  { id: 'overgassed',  name: 'Overgassed',     drive: 1.25, eta: 0.140 },
  undergassed: { id: 'undergassed', name: 'Undergassed',    drive: 0.72, eta: 0.072 },
};

export const BARREL_EXIT = {
  14.5: { t_exit_ms: 0.95, exit_psi: 10000, dwell_decay: 22.0 },
  16:   { t_exit_ms: 1.05, exit_psi: 8500,  dwell_decay: 19.2 },
};

export const CYCLE = {
  label: 'MODELED',
  chamber_peak_psi: 55000,
  tau_blowdown_ms: 0.6,
  tau_fill_ms: 0.12,
  piston_area_in2: 0.196,
  v_ref_mps: 5.0,            // carrier launch velocity at m_ref with drive = 1
  m_ref_oz: 14.6,
  mass_exponent: 0.85,
  x_free_mm: 3.0,            // carrier travel before the cam pin starts to turn the bolt
  stroke_mm: 95.2,
  spring_preload_N: 24.0,
  spring_rate_N_per_m: 284.0,
  net_return_force_N: 29.5,
  rebound: 0.3,
  lock_ms: 2.0,
  tuned_impact_J: 0.9,       // an adjustable gas block is tuned until the buffer impact drops to this
  tuned_drive_min: 0.55,
  tuned_drive_max: 1.0,
  eject_x_mm: 60,
  clock_at_ref: 3.75,        // decimal hours at v_e = clock_v_ref
  clock_v_ref_mps: 3.5,
  clock_hours_per_mps: 1.2,
  stoppage_pressure_gain: 2.0,  // carrier stoppage multiplier per unit of residual-pressure excess
  stoppage_pressure_deadband: 0.03, // differences under 3% are tolerance, not a penalty
  recoil_deadband: 0.03,
  short_stroke_stoppage_mult: 6.0,
  grip_psi: 4000,
  lug_peak_mpa: 379,
  bolt_rotation_deg: 22.5,
};

// =============================================================================
// RANGE DATA — target lanes, shooter, ballistics table. Pure numbers only.
// =============================================================================
export const RANGE = {
  label: 'MODELED',
  shots_per_string: 5,
  reload_stall_penalty_s: 1.45,
  heat_per_shot: 0.05,           // 30 rapid rounds roughly doubles the spread of a standard barrel
  heat_tau_s: 14.0,
  sway_base_moa: 1.55,
  breath_cycle_s: 6.5,           // about 4 s of breathing, then a natural pause of about 2.5 s
  breath_active_share: 0.615,    // inhale and exhale; the rest of the cycle is the natural pause
  breath_full_lung_penalty: 0.6, // holding on full lungs steadies the sights this much less than holding at the pause
  breath_drift_moa: 2.35,
  breath_hold_steady_s: 3.0,
  breath_hold_reduction: 0.62,
  trigger_j_moa: 2.15,
  default_skill: 0.35,
  dispersion_sigma_factor: 0.5,  // coldMoa is a 5-shot extreme spread; sigma is about half of it
  view_fov_1x_deg: 16.0,         // vertical field of view of the range camera at 1x; magnified view = this / M
  target_scale: 1.6,             // plates are drawn AND scored 1.6x true size so they read on a monitor
  plate_300_radius_in: 6.5,      // plate used for the bench "hit % at 300 yd" stat
};

export const TARGET_LANES = [
  { id: 'yd25',  distanceYd: 25,  label: '25 YD CQB',   plateRadiusIn: 5.5, shape: 'circle' },
  { id: 'yd100', distanceYd: 100, label: '100 YD GONG', plateRadiusIn: 6.5, shape: 'circle' },
  { id: 'yd300', distanceYd: 300, label: '300 YD IPSC', plateRadiusIn: 8.0, shape: 'ipsc' },
];

// 5.56 M193, 50/200 yd zero, 2.6 in sight height, sea level. Computed with a point-mass G1 model.
// Checked 2026-12-06: a G1 point-mass solver that reproduces Federal's published AE193C table (3165 fps,
// BC .246: 2772 / 2412 / 2080 fps and -7.6 in at 300 yd on a 200 yd zero, 1.5 in sight height, within
// 0.3 in and 16 fps; https://www.federalpremium.com/rifle/american-eagle/american-eagle-rifle/11-AE193C.html)
// gives these rows to within 0.2 in and 2 ms at BC .243. Pinned in tests/engine.test.mjs.
// path_in: bullet position relative to line of sight (negative = low). Rows by muzzle velocity.
export const BALLISTICS_TABLE = {
  distancesYd: [25, 50, 100, 200, 300, 350],
  rows: [
    { muzzle_fps: 3000, path_in: [-1.17, 0.0, 1.49, 0.43, -7.55, -14.9], tof_ms: [25.4, 51.8, 107.3, 231.1, 375.3, 456.0] },
    { muzzle_fps: 3100, path_in: [-1.18, 0.0, 1.56, 0.92, -6.16, -12.8], tof_ms: [24.6, 50.1, 103.7, 223.2, 362.1, 440.0] },
  ],
};

// =============================================================================
// ZEROING (Table IV style: boresight, 25 m grouping and zeroing, confirm at distance).
// Based on the publicly available Army process; not an official training product.
// =============================================================================
export const ZERO = {
  label: 'MODELED',
  distance_yd: 27.34,            // 25 meters
  rounds_per_group: 5,
  round_budget: 25,              // five 5-round groups
  inner_ring_moa: 4.0,           // ring DIAMETERS on the zero target
  outer_ring_moa: 6.0,
  pass_hits_in_inner: 4,         // of 5, with the group center on the mark
  center_tolerance_moa: 1.0,
  paper_half_width_moa: 15.5,    // 8.5 x 11 in sheet at 25 m
  paper_half_height_moa: 20.0,
  unboresighted_error_moa: 30.0, // sights can be this far off before a boresight
  boresighted_error_moa: 5.0,
  supported_sway_mult: 0.22,     // prone supported on a zero range
};

// Where the sights SHOULD point. offset_from: the lane where point of aim = point of impact.
export const ZERO_SCHEMES = {
  battlesight_300: { id: 'battlesight_300', name: '300 Battlesight Zero', shortName: '25/300', poa_poi_yd: 300 },
  combat_50_200:   { id: 'combat_50_200',   name: '50/200 Zero',          shortName: '50/200', poa_poi_yd: 50 },
  // The 4x chevron: chevron tip on at 100 m. On the 25 m paper the soldier aims with the top of the
  // 300 m post (centered under the chevron, level with its base), not the tip: aim25_below_tip_moa.
  meter_100:       { id: 'meter_100',       name: '100 m Zero',           shortName: '100 m',  poa_poi_yd: 109.36, aim25_below_tip_moa: 4.7 },
};
export const DEFAULT_ZERO_SCHEME = 'combat_50_200';

// =============================================================================
// STEEL RUN (60-second multi-distance steel challenge — Shoot door default)
// =============================================================================
export const STEEL_RUN = {
  label: 'MODELED',
  duration_sec: 60,
  lane_points: { yd25: 100, yd100: 250, yd300: 500 },
  transition_bonus_pts: 75,   // bonus for hitting a different distance than the previous hit
  streak_step_mult: 0.25,     // +0.25x per consecutive hit (1.00x -> 3.00x cap)
  max_mult: 3.0,
  center_hit_bonus_pts: 25,   // dead-center ring bonus (radialMissMoa <= 0.45 * plateRadiusMoa)
};

// =============================================================================
// SHOOTER (the person behind the rifle). Everything here is MODELED.
// A field the profile does not set means the default: right-handed, vertical breathing, slick, calm.
// =============================================================================
export const SHOOTER = {
  label: 'MODELED',
  hands: ['right', 'left'],
  // How the reticle travels with each breath. The shooter picks the one that matches what they see.
  breath_patterns: {
    vertical: { id: 'vertical', name: 'Up and down' },
    diagonal: { id: 'diagonal', name: 'Diagonal' },
    figure8:  { id: 'figure8',  name: 'Figure 8' },
  },
  diagonal_x_share: 0.6,          // sideways share of the breath travel on a diagonal
  figure8_x_share: 0.35,
  // Default diagonal lean by firing hand; the shooter can override it (breathLean).
  default_lean: { left: 'up_left', right: 'up_right' },
  // Wobble relative to standing unsupported.
  positions: {
    // recoil: how the sight picture comes back after a shot. peak scales the jump, stiffness and damping are the
    // spring that brings it back, rest_moa is how far the rifle settles from where it was (you find the target again).
    standing_unsupported: { id: 'standing_unsupported', name: 'Standing unsupported', sway_mult: 1.00, recoil: { peak: 1.35, stiffness: 85, damping: 8.5, rest_moa: 2.4 } },
    standing_supported:   { id: 'standing_supported',   name: 'Standing supported',   sway_mult: 0.60, recoil: { peak: 1.10, stiffness: 115, damping: 11, rest_moa: 1.4 } },
    kneeling_supported:   { id: 'kneeling_supported',   name: 'Kneeling supported',   sway_mult: 0.50, recoil: { peak: 1.00, stiffness: 130, damping: 13, rest_moa: 1.0 } },
    prone_unsupported:    { id: 'prone_unsupported',    name: 'Prone unsupported',    sway_mult: 0.40, recoil: { peak: 0.85, stiffness: 160, damping: 17, rest_moa: 0.5 } },
    prone_supported:      { id: 'prone_supported',      name: 'Prone supported',      sway_mult: 0.22, recoil: { peak: 0.70, stiffness: 190, damping: 20, rest_moa: 0.2 } },
  },
  // Shooting slick vs in full kit (plate carrier, helmet): the stock sits differently and you tire faster.
  kits: {
    slick:    { id: 'slick',    name: 'Slick',    sway_mult: 1.00, transition_add_s: 0.0, reload_add_s: 0.0 },
    full_kit: { id: 'full_kit', name: 'Full kit', sway_mult: 1.12, transition_add_s: 1.5, reload_add_s: 0.4 },
  },
  // Nerves 0..1: more wobble and a rougher trigger press. Supports (magazine on the deck, sandbag) are in the position.
  // Heart rate (beats per minute). Only applies when the shooter sets one. A higher rate breathes
  // faster with a shorter pause, shakes a little more, and puts a visible beat in the sights.
  heart: { rest_bpm: 70, min_bpm: 45, max_bpm: 180, pulse_moa_at_rest: 0.05, pulse_moa_per_bpm: 0.006,
           sway_per_bpm: 0.004, breath_rate_exp: 0.6, breath_jitter: 0.18,
           breath_depth_per_bpm: 0.03 },   // a working heart means deeper breaths: the sights travel further each breath
  nerves_sway_gain: 0.5,
  nerves_trigger_gain: 0.4,
};

// =============================================================================
// BODY (engine 3.0): the shooter's heart, lungs and air, stepped every frame. MODELED.
// Grounded in public marksmanship and physiology sources: the natural respiratory pause after the
// exhale is the steady moment; a held breath is steady for a few seconds and then the body starts to
// shake and the eyes start to tunnel; heart rate rises with every position change and comes back
// down over tens of seconds; a higher heart rate breathes faster with a shorter pause; prone, the
// chest pushes against the ground so each breath lifts the rifle and the pulse shows through the
// contact, while standing the breath is smaller than the muscle sway and the pulse is buried in it.
// Representative values, not measurements of any one person.
// =============================================================================
export const BODY = {
  label: 'MODELED',
  rest_bpm: 70,
  heights: { prone_supported: 0, prone_unsupported: 0, kneeling_supported: 1, standing_supported: 2, standing_unsupported: 2 },
  // Getting up or down: bpm added per level of height changed, plus a push-up from the ground.
  exert_bpm_per_level: 7, exert_bpm_from_prone: 5, exert_bpm_going_down: 3, kit_exert_mult: 1.25,
  exert_tau_s: 30, exert_tau_breathing_s: 24,   // recovery; a little faster on steady, unbroken breathing
  stress_bpm: { reload: 3, malfunction: 6, cross_lane: 4 }, stress_tau_s: 20,
  bpm_rise_tau_s: 2.5, bpm_fall_tau_s: 6.0,
  hold_dive_bpm: -4,                             // a short hold slows the heart a little
  // Breathing: cycle and pause scale with heart rate. The pause share is the still part of each cycle.
  cycle_s_at_rest: 6.5, cycle_rate_exp: 0.6, pause_share_at_rest: 0.385, pause_rate_exp: 0.55, cycle_jitter: 0.16,
  depth_per_bpm: 0.012,                          // deeper breaths when the heart is working
  // Holding: steady for hold_comfort_s (shorter with a fast heart and when standing), then a tremor
  // grows; out of air at about 1.8x that and the body takes a breath whether you like it or not.
  hold_comfort_s_at_rest: 5.5, hold_comfort_rate_exp: 0.5, hold_out_ratio: 1.8,
  tremor_max_moa: 2.4, gasp_s: 2.2, debt_recover_per_s: 0.22, recovery_depth: 1.0, recovery_rate: 0.35,
  // Per position: breath travel (MOA per breath at rest), its sideways share, how much the pulse
  // shows, and how long a hold stays comfortable relative to prone. postural_moa: the faster body
  // sway (about 1 to 2 Hz) of balancing in the position, small prone, largest standing unsupported.
  // Fatigue: holding the rifle up tires the arms. Per second in each position (negative = recovering);
  // at full fatigue the body sway is (1 + fatigue_sway) times what it was. Stress: past tunnel_bpm the
  // edges of vision close in and hearing dulls, opening again as the heart comes down.
  fatigue_per_s: { standing_unsupported: 1 / 40, standing_supported: 1 / 110, kneeling_supported: 1 / 90, prone_unsupported: 1 / 150, prone_supported: -1 / 18 },
  fatigue_sway: 1.3, tunnel_bpm: [124, 158], tunnel_max: 0.55,
  positions: {
    prone_supported:      { postural_moa: 0.04, breath_moa: 2.6, breath_x: 0.08, pulse_mult: 1.25, hold_mult: 1.00 },
    prone_unsupported:    { postural_moa: 0.12, breath_moa: 3.0, breath_x: 0.12, pulse_mult: 1.2, hold_mult: 1.00 },
    kneeling_supported:   { postural_moa: 0.22, breath_moa: 1.9, breath_x: 0.30, pulse_mult: 1.0, hold_mult: 0.95 },
    standing_supported:   { postural_moa: 0.28, breath_moa: 1.5, breath_x: 0.25, pulse_mult: 0.85, hold_mult: 0.88 },
    standing_unsupported: { postural_moa: 0.5, breath_moa: 2.0, breath_x: 0.40, pulse_mult: 0.7, hold_mult: 0.85 },
  },
};

// =============================================================================
// COACH (reading a group the way a line coach does). MODELED.
// =============================================================================
export const COACH = {
  label: 'MODELED',
  tight_group_moa: 4.0,           // a group this tight is good enough to move sights on
  string_ratio: 1.7,              // spread in one axis this many times the other = stringing
  flyer_shrink: 0.45,             // dropping one shot shrinks the group by this share = one flyer
};

// =============================================================================
// QUALIFICATION (40 pop-up targets, four 10-round magazines, shooter-managed position changes).
// Modeled on the publicly described Army rifle qualification. The target sequence and exposure
// times are representative, not the official table. Not an official training product.
// =============================================================================
export const QUAL = {
  label: 'MODELED',
  rounds_per_mag: 10,
  ratings: [
    { id: 'expert',       name: 'Expert',       min: 36 },
    { id: 'sharpshooter', name: 'Sharpshooter', min: 30 },
    { id: 'marksman',     name: 'Marksman',     min: 23 },
    { id: 'unqualified',  name: 'Unqualified',  min: 0 },
  ],
  yd_per_m: 1.0936,
  // Silhouette sizes in inches (width x height). Small = head and shoulders, full = torso.
  targets: {
    small: { id: 'small', width_in: 26.0, height_in: 21.0 },
    full:  { id: 'full',  width_in: 19.5, height_in: 40.0 },
  },
  target_type_by_m: { 50: 'small', 100: 'small', 150: 'full', 200: 'full', 250: 'full', 300: 'full' },
  // Seconds a target stays up, by distance; a pair stays up for the longer time plus pair_add_s.
  exposure_s: { 50: 3.0, 100: 4.0, 150: 5.0, 200: 6.0, 250: 7.0, 300: 8.0 },
  pair_add_s: 3.0,
  gap_s: 2.0,                     // down time between exposures
  transition_s: 8.0,              // time to change magazine and position before the next phase starts
  reload_s: 3.2,                  // empty-magazine reload
  // The modeled shooter used for squad mates and tests (skill 0..1).
  sim_wobble_gain: 2.7, sim_rush_moa: 15.0, sim_pace_gain: 3.2,
  // Four phases. Each list is the exposures in order; an entry with two distances is a pair.
  phases: [
    { position: 'prone_unsupported', first_shot_position: 'standing_unsupported',
      exposures: [[50], [150], [100, 200], [250], [50, 150], [300], [100], [200]] },
    { position: 'prone_supported',
      exposures: [[100], [200], [150, 300], [250], [50, 200], [300], [150], [100]] },
    { position: 'kneeling_supported',
      exposures: [[50], [100], [150, 200], [50], [100, 250], [150], [200], [100]] },
    { position: 'standing_supported',
      exposures: [[50], [100], [50, 150], [200], [100, 150], [50], [250], [100]] },
  ],
};

// =============================================================================
// PRESS (the trigger squeeze as a motion) and MOTION AIM (the phone is the rifle). MODELED.
// =============================================================================
export const PRESS = {
  label: 'MODELED',
  track_base_px: 150,             // suggested on-screen track length for the mil-spec trigger
  break_at: 0.82, break_jitter: 0.06,   // where along the track the shot breaks; never shown exactly
  wall_at: 0.50,                  // two-stage triggers stop here before the break
  judge_from: 0.45,               // share of the track before the break that is judged ("through the wall")
  slice_s: 0.05,                  // press speed is measured in slices this long
  min_press_s: 0.22,              // faster than this from first touch to break is a slap
  good_press_s: 0.65,
  clean_cv: 0.15, rough_cv: 0.85, // speed evenness: at or below clean is perfect, at rough is a jerk
  clean_mult: 0.25, rough_mult: 2.5,    // multiplier on the trigger's disturbance (an average press is about 1)
  follow_through_s: 0.4,          // keep the trigger held to the rear this long after the break
  early_release_recovery_mult: 1.6,
  full_drift: 0.16,               // sideways thumb drift (in track lengths) that pushes the shot all the way
  // The feel of the trigger (engine 3.2): slack, wall, creep, break, overtravel, reset.
  slack_to: 0.22,                 // a single-stage trigger takes up its slack to here, then you feel the wall
  reset_travel: 0.28,             // how far forward of the break the trigger resets (times the trigger's pull_rel)
  overtravel: 0.07,               // how far the blade moves past the break
  reset_min_press_s: 0.10, reset_good_press_s: 0.30,   // a press from the reset is short: judged on its own clock
  creep_ticks: 7,                 // how many small steps of grit a mil-spec creep has (scaled by pull_rel)
};
export const MOTION_AIM = {
  label: 'MODELED',
  moa_per_deg: 7.5,               // phone tilt to sight movement (a real degree is 60 MOA; this is damped to be playable)
  smoothing_tau_s: 0.07,
  max_moa: 600,
  muscle_sway_share: 0.3,         // with motion aim on, the player's real hand supplies most of the wobble
};

// =============================================================================
// SHOT TAPE (the after-shot review: where the sights were before, during and after the break).
// The same picture the best electronic trainers draw from a sensor on the barrel. Here the
// engine already knows every part of it, so no hardware is needed. MODELED.
// =============================================================================
export const TAPE = {
  label: 'MODELED',
  window_s: 3.0,                  // how much sight movement the UI keeps
  hold_from_s: 1.0,               // the hold is judged over the last second before the press
  press_s: 0.2,                   // the press is the last 0.2 s (about one human reaction time)
  follow_s: 0.5,                  // follow-through is judged for this long after the break
  // [as good as it gets, poor]. These are scaled to this engine's wobble model (prone supported
  // scores near 100, standing unsupported near 55). The modeled wobble is smaller than a real rifle's.
  hold_radius_moa: [0.06, 0.6],   // how big the wobble area is over the last second
  hold_speed_moa_s: [0.3, 3.0],   // how fast the sights are moving
  aim_off_ring_share: [0.25, 1.2],// how far the middle of the hold sits from the target center, in target radii
  press_shift_moa: [0.3, 3.0],    // how far the press moved the muzzle off the hold
  follow_shift_moa: [0.3, 3.0],   // how far the sights wandered right after the shot
  weights: { hold: 0.30, aim: 0.15, press: 0.30, breath: 0.10, follow: 0.15 },
  weak_below: 70,
};

// =============================================================================
// RETICLES drawn at true angular size (MOA below the aiming point; + is lower in the glass).
// chevron_bdc is modeled on the publicly documented 4x32 chevron combat optic: tip = 100 m,
// inside point = 200 m, top of the post = 300 m, bars for 400 to 800 m, each bar as wide as a
// 19 in target at that range, chevron base 5.53 MOA. Drop values are representative. MODELED.
// =============================================================================
export const RETICLES = {
  label: 'MODELED',
  red_dot: { id: 'red_dot', name: 'Red dot (1x)', magnification: 1, dot_moa: 2.0, zero_m: null },
  // Iron sights: a carbine front post about 0.07 in wide, roughly 17 to 19 in from the eye, covers 12 to 15 MOA.
  // Aim with the top of the post. Zeroed for 300 m (the 25 m battlesight zero).
  irons: { id: 'irons', name: 'Iron sights', magnification: 1, post_width_moa: 13, zero_scheme: 'battlesight_300', part: 'optic_irons' },
  chevron_bdc: {
    id: 'chevron_bdc', name: '4x chevron', magnification: 4, zero_m: 100, fov_ft_at_100yd: 36.8, eye_relief_in: 1.5,
    chevron_base_moa: 5.53, chevron_leg_moa: 0.9,
    marks: [   // meters, MOA below the tip, bar width in MOA (0 = a point, not a bar)
      { m: 100, drop: 0.0, width: 0 }, { m: 200, drop: 1.45, width: 0 }, { m: 300, drop: 4.7, width: 0 },
      { m: 400, drop: 8.4, width: 4.15 }, { m: 500, drop: 13.2, width: 3.32 }, { m: 600, drop: 19.2, width: 2.77 },
      { m: 700, drop: 26.5, width: 2.37 }, { m: 800, drop: 35.4, width: 2.07 },
    ],
  },
};

// =============================================================================
// DAILY RUN (the contest course). Everyone who plays on the same date gets the same course.
// A timed zero, then 40 pop-up targets: singles, pairs and triples. MODELED.
// =============================================================================
export const DAILY = {
  label: 'MODELED',
  zero: { seconds: 90, groups: 2, rounds_per_group: 5 },   // two 5-round groups: group and adjust, then confirm
  targets: 40, rounds: 40,
  distances_m: [50, 100, 150, 200, 250, 300],
  distance_weight: [5, 6, 5, 4, 3, 2],          // how often each distance comes up
  points: { 50: 10, 100: 15, 150: 20, 200: 30, 250: 40, 300: 50 },
  group_weight: [[1, 0.5], [2, 0.35], [3, 0.15]], // singles, pairs, triples
  multiplier: { 1: 1, 2: 1.5, 3: 2 },             // paid only when every target in the group is hit
  speed_bonus_share: 0.2,                         // up to this share of a hit's points for hitting it early
  // Exposure per target. Lengthened in engine 3.0: a thumb on glass needs a little longer than a rifle.
  exposure_s: { 50: 2.7, 100: 3.0, 150: 3.4, 200: 3.9, 250: 4.4, 300: 4.9 },
  extra_target_s: 1.6, gap_s: 0.6, lead_in_s: 3.0,
  field_half_width_moa: 120,                      // how far left and right targets can appear
  horizon_rise_moa: 28,                           // far targets sit higher in the view
  position: 'kneeling_supported',
  // Where the round lands on the target matters: the center pays full, the edge pays less.
  // Difficulty sets the heart rate and how big the center is. The record run is always 'hard'.
  zones: { center_pay: 1.0, edge_pay: 0.5 },
  // target_scale: how large targets are drawn and scored. 1.0 is true angular size, so 300 m looks and
  // shoots like 300 m. Easy and medium enlarge them to learn on. assists: what the range tells you.
  difficulty: { easy:   { id: 'easy',   name: 'Easy',   heartRate: 70,  center_share: 0.60, target_scale: 1.6, assists: { round_count: true,  reload_call: true } },
                medium: { id: 'medium', name: 'Medium', heartRate: 95,  center_share: 0.48, target_scale: 1.3, assists: { round_count: false, reload_call: true } },
                hard:   { id: 'hard',   name: 'Hard',   heartRate: 115, center_share: 0.36, target_scale: 1.0, assists: { round_count: false, reload_call: false } } },
  record_difficulty: 'hard',
  backstop_m: 320, backstop_height_moa: 9, near_ground_m: 25,
  // The lane. Targets come up from fixed emplacements (three per distance, one in each third of the
  // lane), the way a real range is built. Left and right limits are rays from the firing point.
  lane_limit_moa: 138,                 // your left and right limits, each side of the lane center
  lane_number: 7,
  // Four magazines of ten, like the qualification table: every tenth round the bolt locks back and
  // you reload with the bolt open. One dummy round is loaded somewhere in the run, the same place for
  // everyone, so everyone gets the same malfunction to clear.
  mags: [10, 10, 10, 10],
  dummy_round: true,
  reload_gap_s: 3.0,                   // extra time after the event where a clean shooter's magazine runs dry
  // One position per magazine, like the four positions of the qualification table (representative,
  // not official). You change position during the reload.
  // Representative of the public qualification order: the first shot standing unsupported at a close
  // target, then down to prone unsupported, prone supported, kneeling supported, standing supported.
  mag_positions: ['prone_unsupported', 'prone_supported', 'kneeling_supported', 'standing_supported'],
  opening: { position: 'standing_unsupported', distance_m: 50, get_down_s: 3.0 },
  // Wind: one day's wind, the same for everyone. Full-value crosswind in mph, gusting around a base.
  wind: { max_base_mph: 8, max_gust_mph: 4, gust_period_s: [7, 14], min_base_share: 0.15 },
  // Themed days. A theme changes the whole day's course for everyone on that date, never one player's.
  // The calendar starts on 'from' so no day that has already been played changes. weekdays: 0 = Sunday.
  // A theme overrides only the fields it lists; everything else is the standard course.
  course_themes: {
    wind: { id: 'wind', name: 'Wind day', blurb: 'A strong crosswind all run, gusting on top. Read the flags and hold into it.',
            wind: { max_base_mph: 12, max_gust_mph: 5, min_base_share: 0.6 } },
  },
  theme_calendar: { from: '2026-12-07', weekdays: { 5: 'wind' } },
  // Safety penalties, taken off the score.
  // not_cleared: the rifle was not unloaded and shown clear after cease fire (within clear_s seconds).
  penalties: { cross_lane: 50, after_cease_fire: 100, not_cleared: 50 }, clear_s: 15,
};

// =============================================================================
// WEAPON: magazines, the bolt, stoppages and how to clear them. MODELED.
// Stoppage shares are modeled estimates for a game, not measured data. The rate of random stoppages
// comes from the build's MRBS (stats.mrbs), so the carrier does not change it (honest carrier math).
// =============================================================================
export const WEAPON = {
  label: 'MODELED',
  stoppages: {
    failure_to_fire:    { id: 'failure_to_fire',    name: 'Failure to fire',    feel: 'click', share: 0.35, fix: 'immediate' },
    failure_to_feed:    { id: 'failure_to_feed',    name: 'Failure to feed',    feel: 'click', share: 0.25, fix: 'immediate' },
    failure_to_eject:   { id: 'failure_to_eject',   name: 'Stovepipe',          feel: 'dead',  share: 0.20, fix: 'immediate' },
    double_feed:        { id: 'double_feed',        name: 'Double feed',        feel: 'dead',  share: 0.12, fix: 'remedial' },
    failure_to_extract: { id: 'failure_to_extract', name: 'Failure to extract', feel: 'dead',  share: 0.08, fix: 'remedial' },
  },
  immediate_action: ['tap', 'rack'],
  remedial_action: ['lock', 'strip', 'clear', 'insert', 'release'],
  emergency_reload: ['drop', 'insert', 'release'],
  unload_show_clear: ['drop', 'lock', 'show'],
  tactical_reload: ['drop', 'insert'],
  // Seconds a trained shooter takes for each step (used by the modeled squad mate and the coach).
  step_s: { tap: 0.35, rack: 0.55, drop: 0.35, insert: 0.85, release: 0.3, lock: 0.7, strip: 0.6, clear: 1.3, seat_slap: 0.45 },
  practice_stoppage_mult: 25,          // "malfunction practice": stoppages far more often than a real rifle
};
