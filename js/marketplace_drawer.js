// Speed-Tac Try-Before-You-Buy Armory Marketplace, Spec Drawer & Shareable Deep-Link Funnel
// Pure UI layer over js/engine/index.js: ZERO physics or stat math in UI.
// Every metric, comparison delta, seating result, and cycle readout comes strictly from evaluateBuildStats(build).

import {
  CARRIER_FINISHES,
  TRIGGER_SHOES,
  BARREL_LININGS,
  BUFFERS,
  GAS_SYSTEMS,
  GAS_PORTS,
  PARTS_LIST,
  PARTS_BY_ID,
  DEFAULT_BUILD,
  MILSPEC_BASELINE_BUILD,
} from './engine/catalog.js';

import {
  GOAL_PROFILES,
  normalizeBuild,
  evaluateBuildStats,
} from './engine/index.js';

export const SPEEDTAC_DIRECT_URL = 'https://speed-tac.com/?utm_source=speedtac_armory&utm_medium=try_on_range&utm_campaign=dec7_holiday_free_shipping';

// Clean Partner / Affiliate & OEM Verification Slot Architecture
// Ready for AvantLink, Primary Arms, Brownells, and direct OEM verified-CAD sponsorships.
export const PARTNER_AFFILIATE_REGISTRY = {
  programVersion: '1.0',
  utmSource: 'speedtac_armory',
  utmMedium: 'try_on_range',
  oemInquiryEmail: 'partners@speed-tac.com',
  oemInquirySubject: 'Speed-Tac Armory Bench - Verified CAD & Test Data Slot Inquiry',
  networks: {
    speedtac_direct: {
      id: 'speedtac_direct',
      name: 'Speed-Tac Direct Factory Store',
      tier: 'VERIFIED_DIRECT',
      baseUrl: SPEEDTAC_DIRECT_URL,
    },
    primary_arms: {
      id: 'primary_arms',
      name: 'Primary Arms (AvantLink Partner Slot)',
      tier: 'AFFILIATE_READY',
      searchBase: 'https://www.primaryarms.com/search?keywords=',
    },
    brownells: {
      id: 'brownells',
      name: 'Brownells (AvantLink Partner Slot)',
      tier: 'AFFILIATE_READY',
      searchBase: 'https://www.brownells.com/search/?search=',
    },
  },
  slotsByItemKey: {
    carrier_standard:    { category: 'Carriers',    query: 'AR-15 M16 Full Mass Bolt Carrier Group Phosphate', sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: 'Mil-Spec 8620 M16-Cut Carrier' },
    carrier_lightweight: { category: 'Carriers',    query: 'AR-15 Lightweight Low Mass Bolt Carrier',          sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: 'Competition Low-Mass Scalloped Carrier' },
    carrier_speedtac:    { category: 'Carriers',    query: 'Speed-Tac Dual-Relief Bolt Carrier',               sponsorSlot: 'SPEEDTAC_DIRECT', refArchetype: 'U.S. Pat. 11,204,208 B1 Dual-Relief Carrier' },
    trig_milspec:        { category: 'Triggers',    query: 'AR-15 Mil-Spec Single Stage Fire Control Group',   sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: 'USGI Single-Stage 6.5 lb Trigger' },
    trig_enhanced:       { category: 'Triggers',    query: 'AR-15 Enhanced Polished Single Stage Trigger',     sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: 'Polished 4.5 lb Duty Single-Stage' },
    trig_twostage:       { category: 'Triggers',    query: 'AR-15 Two Stage Match Trigger 4.5 lb',             sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: '2.5 + 2.0 lb Match Two-Stage Trigger' },
    trig_cassette:       { category: 'Triggers',    query: 'AR-15 Drop-In Competition Cassette Trigger 3.5 lb', sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: 'CNC Housing 3.5 lb Competition Cassette' },
    optic_irons:         { category: 'Optics',      query: 'AR-15 Flip Up Backup Iron Sights Dual Aperture',   sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: 'Dual-Aperture Folding Iron Sights' },
    optic_reddot:        { category: 'Optics',      query: '1x 2 MOA Enclosed Red Dot Rifle Optic Lower 1/3',  sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: 'Enclosed 2 MOA 1x Combat Red Dot' },
    optic_prism4x:       { category: 'Optics',      query: '4x32 Prism Scope Illuminated BDC Chevron 5.56',    sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: '4x32 Fiber/Illuminated Chevron Prism' },
    optic_lpvo:          { category: 'Optics',      query: '1-6x24 FFP LPVO Illuminated Rifle Scope Mount',    sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: '1-6x24 FFP Variable Optic + Cantilever Mount' },
    barrel_light:        { category: 'Barrels',     query: '14.5 AR-15 Lightweight Pencil Barrel 5.56',        sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: '14.5" 0.625" Lightweight Pencil Contour' },
    barrel_standard:     { category: 'Barrels',     query: '14.5 AR-15 Government Profile Barrel 5.56 4150',   sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: '14.5" 4150 CrMoV Standard Contour' },
    barrel_heavy:        { category: 'Barrels',     query: '16 AR-15 Heavy HBAR Match Barrel 5.56',            sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: '16" Heavy Fluted HBAR Match Contour' },
    mag_pmag_30:         { category: 'Magazines',   query: '30 Round AR-15 5.56 Polymer Magazine Anti-Tilt',   sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: 'In-Spec 30-Rd Polymer Box Magazine' },
    mag_usgi_30:         { category: 'Magazines',   query: '30 Round AR-15 Aluminum STANAG Magazine',          sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: 'In-Spec 30-Rd Aluminum STANAG Magazine' },
    mag_usgi_28:         { category: 'Magazines',   query: '30 Round AR-15 Aluminum Magazine Anti-Tilt',       sponsorSlot: 'BENCHMARK_REF', refArchetype: '28-Rd Downloaded Capacity Workaround' },
    mag_lancer_30:       { category: 'Magazines',   query: 'AR-15 Magazine Feed Lip Gauge Tolerance Check',    sponsorSlot: 'BENCHMARK_REF', refArchetype: 'Out-of-Spec Feed-Lip Drag Diagnostic Mag' },
    buffer_carbine:      { category: 'Buffers/Gas', query: 'AR-15 Standard Carbine Buffer 3.0 oz',             sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: '3.0 oz Standard Carbine Recoil Buffer' },
    buffer_h1:           { category: 'Buffers/Gas', query: 'AR-15 H1 Heavy Carbine Buffer 3.8 oz',             sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: '3.8 oz 1-Tungsten H1 Carbine Buffer' },
    buffer_h2:           { category: 'Buffers/Gas', query: 'AR-15 H2 Heavy Buffer 4.6 oz Tungsten',            sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: '4.6 oz 2-Tungsten H2 Duty Buffer' },
    buffer_h3:           { category: 'Buffers/Gas', query: 'AR-15 H3 Heavy Buffer 5.4 oz Tungsten',            sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: '5.4 oz 3-Tungsten H3 Heavy Buffer' },
    gas_carbine:         { category: 'Buffers/Gas', query: 'AR-15 Carbine Length Gas Tube Low Profile Block',  sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: 'Carbine-Length DI Gas System (26k PSI Port)' },
    gas_mid:             { category: 'Buffers/Gas', query: 'AR-15 Mid Length Gas Tube Low Profile Gas Block',  sponsorSlot: 'OPEN_OEM_SLOT', refArchetype: 'Mid-Length DI Gas System (19.5k PSI Port)' },
  },
};

export function buildPartnerSpecLink(itemKey, networkId = 'primary_arms', extraContent = '') {
  if (itemKey === 'carrier_speedtac' || networkId === 'speedtac_direct') {
    const suffix = extraContent ? `&utm_content=${encodeURIComponent(extraContent)}` : '';
    return `${SPEEDTAC_DIRECT_URL}${suffix}`;
  }
  const slot = PARTNER_AFFILIATE_REGISTRY.slotsByItemKey[itemKey] || { query: 'AR-15 Rifle Parts' };
  const net = PARTNER_AFFILIATE_REGISTRY.networks[networkId] || PARTNER_AFFILIATE_REGISTRY.networks.primary_arms;
  const utm = `&utm_source=${PARTNER_AFFILIATE_REGISTRY.utmSource}&utm_medium=${PARTNER_AFFILIATE_REGISTRY.utmMedium}&utm_campaign=${encodeURIComponent(itemKey)}`;
  return `${net.searchBase}${encodeURIComponent(slot.query)}${utm}`;
}

export function buildPartnerInquiryMailto(itemName = 'AR-15 Component') {
  const subj = encodeURIComponent(`${PARTNER_AFFILIATE_REGISTRY.oemInquirySubject} (${itemName})`);
  const body = encodeURIComponent(
    `Hello Speed-Tac Armory Team,\n\nWe would like to inquire about submitting verified CAD mass/geometry and instrumented test telemetry for [${itemName}] on the Speed-Tac Try-Before-You-Buy Build Bench.\n\nCompany / Brand:\nComponent Category:\nWebsite:\n`
  );
  return `mailto:${PARTNER_AFFILIATE_REGISTRY.oemInquiryEmail}?subject=${subj}&body=${body}`;
}

// 4 One-Click Pro Loadout Presets for Instant A/B Comparison
export const MARKETPLACE_PRESETS = [
  {
    id: 'speedtac_duty',
    name: 'Speed-Tac Duty Ready',
    tag: 'PATROL OPTIMUM',
    desc: 'Speed-Tac ST3 NP3+ carrier, Enhanced 4.5 lb trigger, 1x Red Dot, Chrome M4 barrel, H2 buffer & 30-rd polymer mag.',
    build: {
      carrier: 'carrier_speedtac',
      carrierFinish: 'np3',
      gasTuned: true,
      trigger: 'trig_enhanced',
      triggerShoe: 'curved',
      optic: 'optic_reddot',
      lpvoZoom: 1.0,
      barrel: 'barrel_standard',
      barrelLining: 'chrome',
      magazine: 'mag_pmag_30',
      buffer: 'buffer_h2',
      gasSystem: 'gas_carbine',
      gasPort: 'standard',
      goal: 'duty',
    },
  },
  {
    id: 'threegun_flat',
    name: '3-Gun Flat-Shooting',
    tag: 'SPLIT SPEED',
    desc: 'Gas-tuned Lightweight DLC carrier, 3.5 lb Flat Cassette trigger, 1-6x LPVO @ 1x, Light barrel, Carbine buffer & Mid gas.',
    build: {
      carrier: 'carrier_lightweight',
      carrierFinish: 'dlc',
      gasTuned: true,
      trigger: 'trig_cassette',
      triggerShoe: 'flat',
      optic: 'optic_lpvo',
      lpvoZoom: 1.0,
      barrel: 'barrel_light',
      barrelLining: 'nitrided',
      magazine: 'mag_pmag_30',
      buffer: 'buffer_carbine',
      gasSystem: 'gas_mid',
      gasPort: 'standard',
      goal: 'competition',
    },
  },
  {
    id: 'precision_spr',
    name: '300m Precision SPR',
    tag: 'SUB-MOA HOLD',
    desc: 'Speed-Tac ST3 NP3+, Match Two-Stage Flat trigger, 1-6x FFP LPVO @ 6x, 16" Heavy 416R Stainless barrel, H2 & Mid gas.',
    build: {
      carrier: 'carrier_speedtac',
      carrierFinish: 'np3',
      gasTuned: true,
      trigger: 'trig_twostage',
      triggerShoe: 'flat',
      optic: 'optic_lpvo',
      lpvoZoom: 6.0,
      barrel: 'barrel_heavy',
      barrelLining: 'stainless',
      magazine: 'mag_pmag_30',
      buffer: 'buffer_h2',
      gasSystem: 'gas_mid',
      gasPort: 'standard',
      goal: 'precision',
    },
  },
  {
    id: 'milspec_baseline',
    name: 'Stock Mil-Spec Baseline',
    tag: 'USGI A/B REF',
    desc: 'Standard Flat Phosphate carrier, 6.5 lb Mil-Spec trigger, Iron Sights, Chrome 14.5" barrel, H2 & 30-rd aluminum mag.',
    build: {
      ...MILSPEC_BASELINE_BUILD,
    },
  },
];

export const MARKETPLACE_CATEGORIES = [
  { id: 'all',        label: 'All Categories' },
  { id: 'carrier',    label: '1 · Carriers' },
  { id: 'trigger',    label: '2 · Triggers' },
  { id: 'optic',      label: '3 · Optics' },
  { id: 'barrel',     label: '4 · Barrels' },
  { id: 'magazine',   label: '5 · Magazines' },
  { id: 'buffer_gas', label: '6 · Buffers & Gas' },
];

const MP_EM_DASH_RE = new RegExp('\\u2014', 'g');
const MP_MDASH_ENT_RE = new RegExp('&' + 'mdash;', 'g');

function cleanNoEmDash(text) {
  return String(text || '').replace(MP_EM_DASH_RE, '·').replace(MP_MDASH_ENT_RE, '&middot;');
}

// Pure visual-only Handguard & Sight Trim resolver mapped from barrel/optic build presets.
// Zero physics or stat impact: keeps evaluateBuildStats(build) 100% honest while giving SpeedTacPbrRifle visual variety.
export function resolveRifleVisualStyle(rawBuild = DEFAULT_BUILD, override = {}) {
  const b = rawBuild || DEFAULT_BUILD;
  const forcedHg = override?.handguard;
  let handguardId = 'kac_quad';
  if (forcedHg === 'kac_quad' || forcedHg === 'm4_ribbed') {
    handguardId = forcedHg;
  } else if (b.barrel === 'barrel_light' || b.optic === 'optic_irons') {
    handguardId = 'm4_ribbed';
  } else {
    handguardId = 'kac_quad';
  }
  const handguardTag = handguardId === 'kac_quad' ? 'KAC Quad-Rail' : 'M4 Carbine Ribbed';

  let sightId = 'a2_fsp_flip';
  let sightTag = 'A2 FSP + Folding Rear';
  if (b.optic === 'optic_irons') {
    sightId = 'carry_handle';
    sightTag = 'Carry Handle + A2 FSP';
  } else if (b.barrel === 'barrel_heavy' || b.gasSystem === 'gas_mid') {
    sightId = 'mk12_lowpro';
    sightTag = 'MK12 Low-Pro Gas Block';
  }

  return {
    handguardId,
    handguardTag,
    sightId,
    sightTag,
    combinedTag: `${handguardTag} · ${sightTag}`,
  };
}

export function syncVisualStyleToPbrRifle(rawBuild = DEFAULT_BUILD, override = {}) {
  const style = resolveRifleVisualStyle(rawBuild, override);
  if (typeof window === 'undefined') return style;
  window.__SPEEDTAC_VISUAL_STYLE__ = style;

  const useKac = style.handguardId === 'kac_quad';
  const useCarry = style.sightId === 'carry_handle';
  const useLowPro = style.sightId === 'mk12_lowpro';

  const applyNodes = (root) => {
    if (!root || typeof root.getObjectByName !== 'function') return;
    const kac = root.handguardKac || root.getObjectByName('handguardKac') || root.getObjectByName('Handguard_KAC_RIS');
    const carb = root.handguardCarbine || root.getObjectByName('handguardCarbine') || root.getObjectByName('Handhuard_Carbine');
    if (kac && carb) {
      kac.visible = useKac;
      carb.visible = !useKac;
    }
    const carry = root.carryHandle || root.getObjectByName('carryHandle') || root.getObjectByName('Rearsight_Carry_Handle');
    const rearFlip = root.ironRear || root.getObjectByName('ironRear') || root.getObjectByName('Iron_Sight_A2');
    if (carry) carry.visible = useCarry;
    if (rearFlip && carry) rearFlip.visible = !useCarry && rawBuild?.optic !== 'optic_lpvo';
    const gbMk12 = root.getObjectByName('Gas_Block_MK12');
    const gbFsp = root.getObjectByName('Gas_Block_sight');
    if (gbMk12 && gbFsp) {
      gbMk12.visible = useLowPro;
      gbFsp.visible = !useLowPro;
    }
  };

  try {
    const pbrApi = window.SpeedTacPbrRifle;
    const dbg = window.__SPEEDTAC_DEBUG__;
    if (typeof pbrApi?.applyVisualStyle === 'function') {
      pbrApi.applyVisualStyle(style, rawBuild);
    }
    const fpRig = dbg?.liveRange?.fpRifleRig || dbg?.liveRange?._fpRifleRig || null;
    if (fpRig) {
      if (typeof pbrApi?.applyBuildToRig === 'function') {
        pbrApi.applyBuildToRig(fpRig, { ...rawBuild, handguardStyle: style.handguardId, sightStyle: style.sightId });
      }
      applyNodes(fpRig);
    }
    const benchRifle = dbg?.world?.arCycle3D?.pbrRoot || dbg?.world?.arCycle3D?.group || null;
    if (benchRifle) {
      applyNodes(benchRifle);
    }
  } catch (_) {}

  return style;
}

// URL Deep-Link Parser & Builder
const ALIAS_MAP = {
  carrier: {
    speedtac: 'carrier_speedtac',
    st2: 'carrier_speedtac',
    st3: 'carrier_speedtac',
    standard: 'carrier_standard',
    flat: 'carrier_standard',
    lightweight: 'carrier_lightweight',
    lw: 'carrier_lightweight',
  },
  finish: {
    st2: 'nitride',
    blacknitride: 'nitride',
    st3: 'np3',
    np3plus: 'np3',
  },
  trigger: {
    milspec: 'trig_milspec',
    enhanced: 'trig_enhanced',
    twostage: 'trig_twostage',
    two_stage: 'trig_twostage',
    cassette: 'trig_cassette',
  },
  optic: {
    irons: 'optic_irons',
    reddot: 'optic_reddot',
    prism: 'optic_prism4x',
    prism4x: 'optic_prism4x',
    lpvo: 'optic_lpvo',
  },
  barrel: {
    light: 'barrel_light',
    pencil: 'barrel_light',
    standard: 'barrel_standard',
    gov: 'barrel_standard',
    heavy: 'barrel_heavy',
    hbar: 'barrel_heavy',
  },
  mag: {
    pmag: 'mag_pmag_30',
    pmag_30: 'mag_pmag_30',
    usgi: 'mag_usgi_30',
    usgi_30: 'mag_usgi_30',
    usgi_28: 'mag_usgi_28',
    downloaded: 'mag_usgi_28',
    lancer_30: 'mag_lancer_30',
    out_of_spec: 'mag_lancer_30',
  },
  buffer: {
    carbine: 'buffer_carbine',
    h1: 'buffer_h1',
    h2: 'buffer_h2',
    h3: 'buffer_h3',
  },
  gas: {
    carbine: 'gas_carbine',
    mid: 'gas_mid',
    midlength: 'gas_mid',
  },
};

export function parseBuildQueryParams(searchStr = window.location.search) {
  const params = new URLSearchParams(searchStr || '');
  const patch = {};
  let hasBuildParam = false;

  const resolve = (group, rawVal) => {
    if (!rawVal) return null;
    const clean = String(rawVal).trim().toLowerCase();
    return (ALIAS_MAP[group] && ALIAS_MAP[group][clean]) || clean;
  };

  // Support optional preset=? shorthand in addition to explicit part params
  const presetId = params.get('preset') || params.get('build');
  if (presetId) {
    const foundPreset = MARKETPLACE_PRESETS.find((p) => p.id === presetId.trim().toLowerCase());
    if (foundPreset) {
      Object.assign(patch, foundPreset.build);
      hasBuildParam = true;
    }
  }

  const rawCarrier = params.get('carrier');
  if (rawCarrier) {
    const c = resolve('carrier', rawCarrier);
    if (PARTS_BY_ID.get(c)?.slot === 'carrier') {
      patch.carrier = c;
      hasBuildParam = true;
      if (rawCarrier.trim().toLowerCase() === 'st2' && !params.has('finish')) patch.carrierFinish = 'nitride';
      if (rawCarrier.trim().toLowerCase() === 'st3' && !params.has('finish')) patch.carrierFinish = 'np3';
    }
  }

  const rawFinish = params.get('finish') || params.get('carrierFinish');
  if (rawFinish) {
    const f = resolve('finish', rawFinish);
    if (CARRIER_FINISHES[f]) {
      patch.carrierFinish = f;
      hasBuildParam = true;
    }
  }

  const rawGasTuned = params.get('gastuned') ?? params.get('gasTuned');
  if (rawGasTuned !== null && rawGasTuned !== undefined && rawGasTuned !== '') {
    patch.gasTuned = !['0', 'false', 'no', 'off'].includes(String(rawGasTuned).trim().toLowerCase());
    hasBuildParam = true;
  }

  const rawTrigger = params.get('trigger');
  if (rawTrigger) {
    const t = resolve('trigger', rawTrigger);
    if (PARTS_BY_ID.get(t)?.slot === 'trigger') {
      patch.trigger = t;
      hasBuildParam = true;
    }
  }

  const rawShoe = params.get('shoe') || params.get('triggerShoe');
  if (rawShoe) {
    const s = String(rawShoe).trim().toLowerCase();
    if (TRIGGER_SHOES[s]) {
      patch.triggerShoe = s;
      hasBuildParam = true;
    }
  }

  const rawOptic = params.get('optic');
  if (rawOptic) {
    const o = resolve('optic', rawOptic);
    if (PARTS_BY_ID.get(o)?.slot === 'optic') {
      patch.optic = o;
      hasBuildParam = true;
    }
  }

  const rawZoom = params.get('zoom') || params.get('lpvoZoom');
  if (rawZoom !== null && rawZoom !== undefined && rawZoom !== '' && Number.isFinite(Number(rawZoom))) {
    patch.lpvoZoom = Number(rawZoom);
    hasBuildParam = true;
  }

  const rawBarrel = params.get('barrel');
  if (rawBarrel) {
    const br = resolve('barrel', rawBarrel);
    if (PARTS_BY_ID.get(br)?.slot === 'barrel') {
      patch.barrel = br;
      hasBuildParam = true;
    }
  }

  const rawLining = params.get('lining') || params.get('barrelLining');
  if (rawLining) {
    const ln = String(rawLining).trim().toLowerCase();
    if (BARREL_LININGS[ln]) {
      patch.barrelLining = ln;
      hasBuildParam = true;
    }
  }

  const rawMag = params.get('mag') || params.get('magazine');
  if (rawMag) {
    const mg = resolve('mag', rawMag);
    if (PARTS_BY_ID.get(mg)?.slot === 'magazine') {
      patch.magazine = mg;
      hasBuildParam = true;
    }
  }

  const rawBuffer = params.get('buffer');
  if (rawBuffer) {
    const bf = resolve('buffer', rawBuffer);
    if (BUFFERS[bf]) {
      patch.buffer = bf;
      hasBuildParam = true;
    }
  }

  const rawGas = params.get('gas') || params.get('gasSystem');
  if (rawGas) {
    const gs = resolve('gas', rawGas);
    if (GAS_SYSTEMS[gs]) {
      patch.gasSystem = gs;
      hasBuildParam = true;
    }
  }

  const rawPort = params.get('gasPort') || params.get('port');
  if (rawPort) {
    const gp = String(rawPort).trim().toLowerCase();
    if (GAS_PORTS[gp]) {
      patch.gasPort = gp;
      hasBuildParam = true;
    }
  }

  const rawGoal = params.get('goal');
  if (rawGoal) {
    const gl = String(rawGoal).trim().toLowerCase();
    if (GOAL_PROFILES[gl]) {
      patch.goal = gl;
      hasBuildParam = true;
    }
  }

  const doorParam = (params.get('door') || '').trim().toLowerCase();
  const modeParam = (params.get('mode') || '').trim().toLowerCase();
  const marketParam = (params.get('market') || params.get('marketplace') || '').trim().toLowerCase();

  return {
    hasBuildParam,
    patch,
    openBayDoor: doorParam === 'open' || doorParam === '1' || doorParam === 'true',
    mode: modeParam, // 'range' | 'shoot' | 'bench' | 'build' | 'market' | ''
    openMarketplace: marketParam === '1' || marketParam === 'open' || marketParam === 'true' || modeParam === 'market',
  };
}

export function buildShareUrl(rawBuild, { doorOpen = false, mode = '' } = {}) {
  const b = normalizeBuild(rawBuild || DEFAULT_BUILD);
  const url = new URL(window.location.href);
  const p = new URLSearchParams();
  p.set('carrier', b.carrier);
  p.set('finish', b.carrierFinish);
  p.set('trigger', b.trigger);
  p.set('shoe', b.triggerShoe);
  p.set('optic', b.optic);
  if (b.optic === 'optic_lpvo') p.set('zoom', String(b.lpvoZoom));
  p.set('barrel', b.barrel);
  p.set('lining', b.barrelLining);
  p.set('mag', b.magazine);
  p.set('buffer', b.buffer);
  p.set('gas', b.gasSystem);
  if (b.gasPort !== 'standard') p.set('port', b.gasPort);
  if (b.carrier === 'carrier_lightweight') p.set('gastuned', b.gasTuned ? '1' : '0');
  p.set('goal', b.goal);
  if (doorOpen) p.set('door', 'open');
  if (mode) p.set('mode', mode);
  url.search = p.toString();
  return url.toString();
}

function buildAllCatalogItems() {
  const items = [];
  for (const part of PARTS_LIST) {
    items.push({
      key: part.id,
      category: part.slot,
      name: cleanNoEmDash(part.name),
      shortName: cleanNoEmDash(part.shortName),
      label: part.label,
      summary: cleanNoEmDash(part.summary),
      source: cleanNoEmDash(part.source),
      patch: { [part.slot]: part.id },
      isEquipped: (b) => b[part.slot] === part.id,
    });
  }
  for (const buf of Object.values(BUFFERS)) {
    const descMap = {
      buffer_carbine: '3.0 oz standard three-steel-weight carbine buffer. Fastest carrier launch speed and brisk cyclic rate; pairs well with mid-length or tuned gas.',
      buffer_h1: '3.8 oz buffer (1 tungsten, 2 steel weights). Slightly tames carrier launch velocity and bolt bounce on 14.5" carbines.',
      buffer_h2: '4.6 oz patrol duty standard (2 tungsten, 1 steel weight). Smooths bolt unlock residual pressure, softens buffer impact, and steadies ejection near 3:30-4:00.',
      buffer_h3: '5.4 oz heavy buffer (3 tungsten weights). Maximum reciprocating mass for suppressed or overgassed barrels; slows cyclic RPM and softens felt impulse.',
    };
    items.push({
      key: buf.id,
      category: 'buffer_gas',
      subKind: 'Buffer Weight',
      name: `${buf.name} (${buf.weight_oz.toFixed(1)} oz)`,
      shortName: `${buf.shortName} (${buf.weight_oz.toFixed(1)} oz)`,
      label: buf.label || 'MODELED',
      summary: descMap[buf.id] || 'Reciprocating receiver-extension buffer assembly.',
      source: 'Internal Cycle Twin v1 · Modeled Reciprocating Mass',
      patch: { buffer: buf.id },
      isEquipped: (b) => b.buffer === buf.id,
    });
  }
  for (const gs of Object.values(GAS_SYSTEMS)) {
    const gsDesc = gs.id === 'gas_mid'
      ? 'Moves gas port farther downrange (19,500 PSI port pressure vs 26,000 PSI carbine). Drops bolt unlock pressure, softens buffer impact J, and smooths recoil.'
      : 'Mil-spec M4 carbine gas port location (26,000 PSI port pressure). High positive cycle drive in harsh/fouled conditions with brisk carrier velocity.';
    items.push({
      key: gs.id,
      category: 'buffer_gas',
      subKind: 'Gas System Length',
      name: gs.name,
      shortName: gs.shortName,
      label: gs.label || 'MODELED',
      summary: gsDesc,
      source: 'Internal Cycle Twin v1 · Gas Port Blowdown Model',
      patch: { gasSystem: gs.id },
      isEquipped: (b) => b.gasSystem === gs.id,
    });
  }
  return items;
}

export class MarketplaceDrawer {
  constructor({ benchController } = {}) {
    this.bench = benchController;
    this.isOpen = false;
    this.activeCategory = 'all';
    this.flagshipFinish = 'np3'; // 'nitride' (ST2) | 'np3' (ST3)
    this.activePartnerModalKey = null;
    this.catalogItems = buildAllCatalogItems();

    this.backdropEl = null;
    this.toastEl = null;
    this._toastTimer = null;

    this._injectStyles();
    this._mountDom();
    this._injectHeaderButtons();
    this._bindGlobalKeys();

    window.SpeedTacMarketplace = this;
  }

  _injectStyles() {
    if (document.getElementById('armory-marketplace-styles')) return;
    const st = document.createElement('style');
    st.id = 'armory-marketplace-styles';
    st.textContent = `
      #armory-market-launcher {
        position: fixed;
        top: 16px;
        right: 18px;
        z-index: 34;
        min-height: 44px;
        padding: 8px 16px;
        border-radius: 999px;
        background: linear-gradient(135deg, rgba(20, 16, 10, 0.94), rgba(9, 13, 22, 0.95));
        border: 1.5px solid #f4c45a;
        color: #fef3c7;
        font-family: var(--mono, monospace);
        font-size: 11.5px;
        font-weight: 900;
        letter-spacing: 0.05em;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.72), 0 0 20px rgba(244, 196, 90, 0.22);
        backdrop-filter: blur(14px);
        transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease;
      }
      #armory-market-launcher:hover {
        transform: translateY(-1px);
        filter: brightness(1.08);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.8), 0 0 26px rgba(244, 196, 90, 0.35);
      }
      body:not(.doors-front) #armory-market-launcher,
      body.range-mode-active #armory-market-launcher,
      body.embedded-stage #armory-market-launcher {
        display: none !important;
      }
      @media (max-width: 820px) {
        #armory-market-launcher {
          top: 68px;
          right: 12px;
          font-size: 10.5px;
          padding: 8px 13px;
        }
      }

      #armory-marketplace-backdrop {
        position: fixed;
        inset: 0;
        z-index: 72;
        background: rgba(3, 6, 12, 0.82);
        backdrop-filter: blur(12px);
        display: flex;
        justify-content: flex-end;
        align-items: stretch;
      }
      #armory-marketplace-backdrop.hidden {
        display: none !important;
      }

      #armory-marketplace-drawer {
        width: min(1080px, 96vw);
        height: 100dvh;
        background: linear-gradient(180deg, #090d16 0%, #060911 100%);
        border-left: 1.5px solid rgba(244, 196, 90, 0.52);
        box-shadow: -24px 0 72px rgba(0, 0, 0, 0.92);
        color: #f8fafc;
        font-family: var(--sans, -apple-system, BlinkMacSystemFont, sans-serif);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-sizing: border-box;
      }

      .mp-hdr {
        padding: 14px 20px 12px;
        background: linear-gradient(90deg, rgba(244, 196, 90, 0.12), rgba(9, 13, 22, 0.96) 55%);
        border-bottom: 1px solid rgba(244, 196, 90, 0.32);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        flex-shrink: 0;
      }
      .mp-eyebrow {
        font-family: var(--mono, monospace);
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.1em;
        color: #f4c45a;
        text-transform: uppercase;
      }
      .mp-title {
        font-size: 19px;
        font-weight: 900;
        letter-spacing: -0.01em;
        color: #ffffff;
        margin-top: 2px;
      }
      .mp-hdr-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .mp-btn {
        min-height: 44px;
        padding: 8px 14px;
        border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(17, 24, 39, 0.9);
        color: #f1f5f9;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        text-decoration: none;
        transition: all 0.14s ease;
        box-sizing: border-box;
      }
      .mp-btn:hover {
        border-color: #f4c45a;
        color: #ffffff;
      }
      .mp-btn.gold-solid {
        background: linear-gradient(135deg, #f4c45a, #d97706);
        border-color: #fbbf24;
        color: #080c14;
        font-weight: 900;
        box-shadow: 0 4px 18px rgba(244, 196, 90, 0.32);
      }
      .mp-btn.gold-solid:hover {
        filter: brightness(1.07);
        color: #05080f;
      }
      .mp-btn.gold-outline {
        background: rgba(244, 196, 90, 0.13);
        border-color: rgba(244, 196, 90, 0.68);
        color: #fef08a;
      }
      .mp-btn.cyan-outline {
        background: rgba(56, 214, 245, 0.12);
        border-color: rgba(56, 214, 245, 0.55);
        color: #bae6fd;
      }
      .mp-btn.close-btn {
        border-color: rgba(248, 113, 113, 0.52);
        color: #fecaca;
      }

      /* Brushed-Gold Monday Dec 7 Holiday Free U.S. Shipping Launch Banner */
      .mp-holiday-banner {
        padding: 9px 20px;
        background: linear-gradient(90deg, rgba(212, 160, 48, 0.26) 0%, rgba(146, 98, 18, 0.20) 50%, rgba(212, 160, 48, 0.24) 100%);
        border-bottom: 1px solid rgba(244, 196, 90, 0.58);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        flex-shrink: 0;
      }
      .mp-holiday-banner-txt {
        font-family: var(--mono, monospace);
        font-size: 11px;
        font-weight: 900;
        color: #fef08a;
        letter-spacing: 0.05em;
      }
      .mp-holiday-banner-sub {
        font-size: 11px;
        font-weight: 700;
        color: #fde68a;
      }

      /* Compact Equipped Build Receipt Bar */
      .mp-receipt-bar {
        padding: 9px 20px;
        background: rgba(13, 19, 31, 0.96);
        border-bottom: 1px solid rgba(255, 255, 255, 0.10);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        flex-shrink: 0;
      }
      .mp-receipt-slots {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        flex: 1 1 auto;
      }
      .mp-rcp-chip {
        font-family: var(--mono, monospace);
        font-size: 10px;
        padding: 3px 8px;
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.12);
        color: #e2e8f0;
        white-space: nowrap;
      }
      .mp-rcp-chip.verified {
        background: rgba(244, 196, 90, 0.16);
        border-color: rgba(244, 196, 90, 0.65);
        color: #fef08a;
      }
      .mp-receipt-telemetry {
        display: flex;
        align-items: center;
        gap: 8px;
        font-family: var(--mono, monospace);
        font-size: 10.5px;
        color: #7dd3fc;
        flex-wrap: wrap;
      }

      /* Scrollable Body */
      .mp-body {
        flex: 1 1 auto;
        overflow-y: auto;
        padding: 14px 20px 24px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }

      /* 4 Pro Loadout Presets */
      .mp-presets-strip {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
      }
      .mp-preset-card {
        text-align: left;
        background: rgba(15, 22, 35, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 10px;
        padding: 9px 11px;
        cursor: pointer;
        color: #f8fafc;
        transition: all 0.15s ease;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .mp-preset-card:hover {
        border-color: rgba(244, 196, 90, 0.65);
        background: rgba(22, 30, 46, 0.95);
      }
      .mp-preset-card.active {
        border-color: #f4c45a;
        background: linear-gradient(155deg, rgba(244, 196, 90, 0.19), rgba(14, 20, 32, 0.95));
        box-shadow: 0 0 16px rgba(244, 196, 90, 0.18);
      }
      .mp-preset-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .mp-preset-tag {
        font-family: var(--mono, monospace);
        font-size: 9px;
        font-weight: 800;
        color: #f4c45a;
        letter-spacing: 0.06em;
      }
      .mp-preset-score {
        font-family: var(--mono, monospace);
        font-size: 10px;
        font-weight: 800;
        color: #4ade80;
      }
      .mp-preset-name {
        font-size: 12.5px;
        font-weight: 900;
        color: #ffffff;
      }
      .mp-preset-desc {
        font-size: 10.5px;
        color: #94a3b8;
        line-height: 1.35;
      }

      /* Flagship Speed-Tac Hero Card */
      .mp-flagship {
        background: linear-gradient(145deg, rgba(36, 27, 11, 0.92) 0%, rgba(11, 16, 27, 0.97) 58%, rgba(16, 24, 38, 0.96) 100%);
        border: 1.5px solid #f4c45a;
        border-radius: 14px;
        padding: 14px 16px;
        box-shadow: 0 14px 40px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(254, 240, 138, 0.22);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .mp-flagship-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      }
      .mp-gold-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-family: var(--mono, monospace);
        font-size: 10px;
        font-weight: 900;
        letter-spacing: 0.06em;
        padding: 3px 9px;
        border-radius: 6px;
        background: linear-gradient(135deg, rgba(244, 196, 90, 0.32), rgba(180, 83, 9, 0.34));
        border: 1px solid #f4c45a;
        color: #fef08a;
      }
      .mp-modeled-badge {
        display: inline-flex;
        align-items: center;
        font-family: var(--mono, monospace);
        font-size: 9px;
        font-weight: 800;
        letter-spacing: 0.06em;
        padding: 2px 7px;
        border-radius: 5px;
        background: rgba(148, 163, 184, 0.14);
        border: 1px solid rgba(148, 163, 184, 0.36);
        color: #cbd5e1;
      }
      .mp-finish-toggle {
        display: inline-flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .mp-fin-pill {
        min-height: 38px;
        padding: 6px 11px;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(12, 17, 28, 0.9);
        color: #e2e8f0;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .mp-fin-pill.active {
        border-color: #f4c45a;
        background: rgba(244, 196, 90, 0.20);
        color: #fef3c7;
      }
      .mp-ab-compare {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
      }
      .mp-ab-box {
        background: rgba(8, 12, 21, 0.86);
        border: 1px solid rgba(255, 255, 255, 0.11);
        border-radius: 9px;
        padding: 8px 10px;
      }
      .mp-ab-lbl {
        font-family: var(--mono, monospace);
        font-size: 9.5px;
        color: #94a3b8;
        text-transform: uppercase;
      }
      .mp-ab-val {
        font-family: var(--mono, monospace);
        font-size: 12px;
        font-weight: 900;
        margin-top: 3px;
      }

      /* Category Tabs */
      .mp-cat-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        padding-top: 2px;
      }
      .mp-cat-tabs {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .mp-cat-tab {
        min-height: 38px;
        padding: 6px 12px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.15);
        background: rgba(15, 23, 38, 0.9);
        color: #cbd5e1;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
      }
      .mp-cat-tab.active {
        background: rgba(244, 196, 90, 0.22);
        border-color: #f4c45a;
        color: #fef3c7;
      }

      /* Interactive 6-Category Part Cards Grid */
      .mp-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .mp-card {
        background: rgba(13, 19, 31, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.13);
        border-radius: 12px;
        padding: 12px 13px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 9px;
        transition: border-color 0.15s ease;
      }
      .mp-card:hover {
        border-color: rgba(56, 214, 245, 0.5);
      }
      .mp-card.equipped {
        border-color: #38d6f5;
        background: linear-gradient(160deg, rgba(56, 214, 245, 0.11), rgba(12, 18, 30, 0.95));
      }
      .mp-card.verified-card {
        border-color: rgba(244, 196, 90, 0.78);
        background: linear-gradient(160deg, rgba(244, 196, 90, 0.14), rgba(12, 18, 30, 0.96));
      }
      .mp-card-hdr {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }
      .mp-card-cat {
        font-family: var(--mono, monospace);
        font-size: 9.5px;
        color: #f4c45a;
        font-weight: 800;
        text-transform: uppercase;
      }
      .mp-card-title {
        font-size: 13.5px;
        font-weight: 900;
        color: #f8fafc;
        margin-top: 2px;
      }
      .mp-card-summary {
        font-size: 11px;
        color: #cbd5e1;
        line-height: 1.4;
      }

      /* 5 Live Engine-Computed Deltas Table */
      .mp-deltas-grid {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 5px;
        background: rgba(7, 11, 19, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 8px;
        padding: 6px 7px;
      }
      .mp-d-cell {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .mp-d-lbl {
        font-family: var(--mono, monospace);
        font-size: 8.5px;
        color: #94a3b8;
        text-transform: uppercase;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .mp-d-val {
        font-family: var(--mono, monospace);
        font-size: 10px;
        font-weight: 800;
        color: #f1f5f9;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .mp-d-sub {
        font-family: var(--mono, monospace);
        font-size: 9px;
        color: #64748b;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .mp-d-sub.good { color: #4ade80; }
      .mp-d-sub.bad { color: #f87171; }
      .mp-d-sub.neutral { color: #94a3b8; }

      .mp-card-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: wrap;
        padding-top: 4px;
        border-top: 1px solid rgba(255, 255, 255, 0.07);
      }
      .mp-partner-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 10px;
        color: #94a3b8;
      }
      .mp-inquiry-link {
        color: #f4c45a;
        text-decoration: underline;
        font-weight: 700;
        cursor: pointer;
        background: none;
        border: none;
        padding: 0;
        font-size: 10px;
        font-family: inherit;
      }

      /* Partner Spec Popover inside Drawer */
      .mp-partner-modal {
        background: rgba(8, 13, 23, 0.98);
        border: 1.5px solid #f4c45a;
        border-radius: 12px;
        padding: 14px 16px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      /* Toast */
      #armory-share-toast {
        position: fixed;
        bottom: 24px;
        right: 24px;
        z-index: 95;
        background: rgba(9, 14, 24, 0.97);
        border: 1.5px solid #f4c45a;
        border-radius: 12px;
        padding: 11px 16px;
        color: #fef3c7;
        font-family: var(--mono, monospace);
        font-size: 11.5px;
        font-weight: 800;
        box-shadow: 0 16px 42px rgba(0, 0, 0, 0.85);
        max-width: min(460px, calc(100vw - 32px));
        pointer-events: none;
      }
      #armory-share-toast.hidden { display: none !important; }

      @media (max-width: 900px) {
        #armory-marketplace-drawer {
          width: 100vw;
          border-left: none;
        }
        .mp-presets-strip {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .mp-ab-compare {
          grid-template-columns: 1fr;
        }
        .mp-grid {
          grid-template-columns: 1fr;
        }
        .mp-deltas-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
        .mp-btn, .mp-cat-tab, .mp-fin-pill {
          min-height: 44px;
        }
      }
    `;
    document.head.appendChild(st);
  }

  _mountDom() {
    // 1. Top-right Launcher Pill on Three Doors Home
    if (!document.getElementById('armory-market-launcher')) {
      const launchBtn = document.createElement('button');
      launchBtn.id = 'armory-market-launcher';
      launchBtn.type = 'button';
      launchBtn.setAttribute('aria-label', 'Open Armory Marketplace Try and Buy Drawer');
      launchBtn.innerHTML = `<span>&#127963; ARMORY MARKETPLACE &middot; TRY &amp; BUY</span>`;
      launchBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.open();
      });
      document.body.appendChild(launchBtn);
    }

    // 2. Slide-Over Backdrop & Drawer
    let backdrop = document.getElementById('armory-marketplace-backdrop');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'armory-marketplace-backdrop';
      backdrop.className = 'hidden';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.setAttribute('aria-label', 'Armory Marketplace Try Before You Buy Catalog');
      backdrop.innerHTML = `<aside id="armory-marketplace-drawer"></aside>`;
      for (const ev of ['pointerdown', 'pointerup', 'click', 'wheel']) {
        backdrop.addEventListener(ev, (e) => e.stopPropagation());
      }
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) this.close();
      });
      document.body.appendChild(backdrop);
    }
    this.backdropEl = backdrop;
    this.drawerEl = backdrop.querySelector('#armory-marketplace-drawer');

    // 3. Toast
    let toast = document.getElementById('armory-share-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'armory-share-toast';
      toast.className = 'hidden';
      toast.setAttribute('role', 'status');
      document.body.appendChild(toast);
    }
    this.toastEl = toast;
  }

  _injectHeaderButtons() {
    // Inject into #cinema-header .cin-actions right beside #btn-hdr-bench
    const cinActions = document.querySelector('#cinema-header .cin-actions');
    if (cinActions && !document.getElementById('btn-hdr-marketplace')) {
      const btn = document.createElement('button');
      btn.id = 'btn-hdr-marketplace';
      btn.type = 'button';
      btn.className = 'cin-pill gold';
      btn.style.cssText = 'border-color:#f4c45a;background:linear-gradient(135deg,rgba(244,196,90,0.28),rgba(180,83,9,0.22));color:#fef3c7;font-weight:900;';
      btn.title = 'Open Try-Before-You-Buy Armory Marketplace, Presets & Shareable Build Link';
      btn.innerHTML = '&#127963; Armory Marketplace';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.open();
      });
      const benchBtn = document.getElementById('btn-hdr-bench');
      if (benchBtn && benchBtn.parentNode === cinActions) {
        benchBtn.insertAdjacentElement('afterend', btn);
      } else {
        cinActions.prepend(btn);
      }
    }

    // Inject into Pro Lab #hud-top right beside #btn-top-bench
    const topBenchBtn = document.getElementById('btn-top-bench');
    if (topBenchBtn && topBenchBtn.parentNode && !document.getElementById('btn-top-marketplace')) {
      const topBtn = document.createElement('button');
      topBtn.id = 'btn-top-marketplace';
      topBtn.type = 'button';
      topBtn.className = 'hud-btn cta-amber';
      topBtn.title = 'Open Armory Marketplace · Try & Buy';
      topBtn.innerHTML = '&#127963; Marketplace';
      topBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.open();
      });
      topBenchBtn.insertAdjacentElement('afterend', topBtn);
    }
  }

  _bindGlobalKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.close();
      }
    });
  }

  showToast(title, detail = '', ms = 3200) {
    if (!this.toastEl) return;
    this.toastEl.innerHTML = `
      <div style="color:#f4c45a;font-size:10px;letter-spacing:0.08em;">${cleanNoEmDash(title)}</div>
      ${detail ? `<div style="color:#f8fafc;font-size:11px;margin-top:3px;font-weight:600;word-break:break-all;">${cleanNoEmDash(detail)}</div>` : ''}
    `;
    this.toastEl.classList.remove('hidden');
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastEl?.classList.add('hidden');
    }, ms);
  }

  open(category = null) {
    if (category && MARKETPLACE_CATEGORIES.some((c) => c.id === category)) {
      this.activeCategory = category;
    }
    const curFinish = this.bench?.build?.carrierFinish;
    if (curFinish === 'nitride' || curFinish === 'np3') {
      this.flagshipFinish = curFinish;
    }
    this.isOpen = true;
    this.backdropEl?.classList.remove('hidden');
    this.render();
  }

  close() {
    this.isOpen = false;
    this.activePartnerModalKey = null;
    this.backdropEl?.classList.add('hidden');
  }

  toggle(force = null) {
    const next = force !== null ? Boolean(force) : !this.isOpen;
    if (next) this.open();
    else this.close();
    return this.isOpen;
  }

  _openBayDoorIfAvailable() {
    const portal = window.SpeedTacPortal || window.__SPEEDTAC_DEBUG__?.portal || null;
    if (portal && typeof portal.openDoor === 'function') {
      portal.openDoor({ fromUser: true, frameCamera: true });
      return true;
    }
    return false;
  }

  _ensureBenchVisible() {
    if (document.body.classList.contains('doors-front')) {
      const benchDoorBtn = document.getElementById('btn-cin-bench');
      if (benchDoorBtn) benchDoorBtn.click();
      else this.bench?.open?.();
    } else if (this.bench && !this.bench.isOpen) {
      this.bench.open();
    }
  }

  async copyShareLink({ doorOpen = false, mode = '' } = {}) {
    const b = this.bench ? this.bench.build : DEFAULT_BUILD;
    const portal = window.SpeedTacPortal || window.__SPEEDTAC_DEBUG__?.portal || null;
    const isDoorOpen = doorOpen || Boolean(typeof portal?.isOpen === 'function' ? portal.isOpen() : portal?.doorOpen);
    const url = buildShareUrl(b, { doorOpen: isDoorOpen, mode });

    try {
      window.history.replaceState(null, '', url);
    } catch (_) {}

    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch (_) {}
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        copied = true;
      } catch (_) {}
    }
    this.showToast(
      copied ? 'SHAREABLE BUILD LINK COPIED TO CLIPBOARD' : 'SHAREABLE BUILD URL UPDATED IN ADDRESS BAR',
      url
    );
    return url;
  }

  _presetMatchesBuild(presetBuild, curBuild) {
    const keys = ['carrier', 'carrierFinish', 'trigger', 'triggerShoe', 'optic', 'barrel', 'barrelLining', 'magazine', 'buffer', 'gasSystem'];
    return keys.every((k) => presetBuild[k] === curBuild[k]);
  }

  _formatSignedDelta(candVal, curVal, unit = '', decimals = 1, lowerIsBetter = false) {
    const diff = candVal - curVal;
    if (Math.abs(diff) < 1e-6) {
      return { text: 'Equipped / +0', cls: 'neutral' };
    }
    const sign = diff > 0 ? '+' : '';
    const good = lowerIsBetter ? diff < 0 : diff > 0;
    return {
      text: `${sign}${diff.toFixed(decimals)}${unit} vs cur`,
      cls: good ? 'good' : 'bad',
    };
  }

  render() {
    if (!this.isOpen || !this.drawerEl || !this.bench) return;
    const curBuild = this.bench.build;
    const curStats = this.bench.stats;
    const p = curStats.parts;

    // Flagship Speed-Tac vs Standard Flat live engine comparison (always evaluated with a 30-rd spec magazine if a 28-rd is active, plus current mag note)
    const testMagId = p.mag.capacity === 30 && !p.mag.tolerance_drag ? curBuild.magazine : 'mag_pmag_30';
    const stStats = evaluateBuildStats({
      ...curBuild,
      carrier: 'carrier_speedtac',
      carrierFinish: this.flagshipFinish,
      magazine: testMagId,
    });
    const flatStats = evaluateBuildStats({
      ...curBuild,
      carrier: 'carrier_standard',
      carrierFinish: this.flagshipFinish,
      magazine: testMagId,
    });
    const speedScoreDelta = stStats.planeScores.speed - flatStats.planeScores.speed;
    const isSpeedTacEquipped = curBuild.carrier === 'carrier_speedtac';

    // 1. Equipped Build Receipt Chips
    const receiptChips = [
      { lbl: `Carrier: ${p.carrier.shortName} (${p.finish.shortName})`, verified: p.carrier.label === 'VERIFIED_RESERVED' },
      { lbl: `Trigger: ${p.trigger.shortName} (${p.shoe.name})`, verified: false },
      { lbl: `Optic: ${p.optic.shortName}${p.optic.max_mag > p.optic.min_mag ? ` @ ${curStats.activeMag}x` : ''}`, verified: false },
      { lbl: `Barrel: ${p.barrel.shortName} (${p.lining.name})`, verified: false },
      { lbl: `Mag: ${p.mag.shortName}`, verified: false },
      { lbl: `Buffer/Gas: ${p.buffer.shortName} · ${p.gasSystem.shortName}`, verified: false },
      { lbl: `Trim: ${resolveRifleVisualStyle(curBuild, this.bench?.visualOverride).combinedTag}`, verified: false },
    ].map((c) => `<span class="mp-rcp-chip ${c.verified ? 'verified' : ''}">${c.verified ? '&#9733; ' : ''}${cleanNoEmDash(c.lbl)}</span>`).join('');

    // 2. 4 One-Click Pro Loadout Presets
    const presetsHtml = MARKETPLACE_PRESETS.map((pr) => {
      const prStats = evaluateBuildStats(pr.build);
      const prVis = resolveRifleVisualStyle(pr.build);
      const isAct = this._presetMatchesBuild(pr.build, curBuild);
      const goalDef = GOAL_PROFILES[pr.build.goal] || GOAL_PROFILES.duty;
      return `
        <button type="button" class="mp-preset-card ${isAct ? 'active' : ''}" data-mp-preset="${pr.id}">
          <div class="mp-preset-top">
            <span class="mp-preset-tag">${pr.tag}</span>
            <span class="mp-preset-score">${goalDef.shortName} ${prStats.goalScores[pr.build.goal]}/100 &middot; ${prStats.weightLb} lb</span>
          </div>
          <div class="mp-preset-name">${pr.name}</div>
          <div class="mp-preset-desc">${pr.desc}</div>
          <div style="font-family:var(--mono,monospace);font-size:9.5px;color:#7dd3fc;margin-top:2px;">&#9670; ${prVis.combinedTag}</div>
        </button>
      `;
    }).join('');

    // 3. Category Tabs
    const catTabsHtml = MARKETPLACE_CATEGORIES.map((cat) => {
      const count = cat.id === 'all'
        ? this.catalogItems.length
        : this.catalogItems.filter((it) => it.category === cat.id).length;
      return `
        <button type="button" class="mp-cat-tab ${this.activeCategory === cat.id ? 'active' : ''}" data-mp-cat="${cat.id}">
          ${cat.label} <span style="opacity:0.7;font-family:var(--mono);font-size:10px;">(${count})</span>
        </button>
      `;
    }).join('');

    // 4. Partner Modal / Spec Sheet (if open)
    let partnerModalHtml = '';
    if (this.activePartnerModalKey) {
      const item = this.catalogItems.find((i) => i.key === this.activePartnerModalKey);
      const slotMeta = PARTNER_AFFILIATE_REGISTRY.slotsByItemKey[this.activePartnerModalKey] || {};
      const paUrl = buildPartnerSpecLink(this.activePartnerModalKey, 'primary_arms');
      const brUrl = buildPartnerSpecLink(this.activePartnerModalKey, 'brownells');
      const mailUrl = buildPartnerInquiryMailto(item ? item.name : this.activePartnerModalKey);
      partnerModalHtml = `
        <div class="mp-partner-modal" id="mp-partner-spec-sheet">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div>
              <div class="mp-eyebrow">PARTNER / AFFILIATE AVAILABILITY &amp; OEM VERIFICATION SLOT</div>
              <div style="font-size:15px;font-weight:900;color:#fff;margin-top:2px;">${item ? item.name : this.activePartnerModalKey}</div>
            </div>
            <button type="button" class="mp-btn close-btn" id="mp-close-partner-modal">&times; Close Spec</button>
          </div>
          <div style="font-size:12px;color:#cbd5e1;line-height:1.45;">
            <b>Reference Archetype:</b> ${cleanNoEmDash(slotMeta.refArchetype || 'Modeled Engineering Baseline')} &middot;
            <b>Credibility Tier:</b> <span class="mp-modeled-badge">MODELED</span> (Generic baseline physics; ready for AvantLink / retailer availability lookup or manufacturer CAD verification).
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="mp-btn gold-outline" href="${paUrl}" target="_blank" rel="noopener noreferrer">Primary Arms Spec / Stock &#8599;</a>
            <a class="mp-btn gold-outline" href="${brUrl}" target="_blank" rel="noopener noreferrer">Brownells Spec / Stock &#8599;</a>
            <a class="mp-btn cyan-outline" href="${mailUrl}">Want your verified CAD data on the bench? Partner Inquiry &#8599;</a>
          </div>
        </div>
      `;
    }

    // 5. Filtered Part Cards across all 6 categories
    const visibleItems = this.activeCategory === 'all'
      ? this.catalogItems
      : this.catalogItems.filter((it) => it.category === this.activeCategory);

    const cardsHtml = visibleItems.map((item) => {
      const equipped = item.isEquipped(curBuild);
      const candStats = evaluateBuildStats({ ...curBuild, ...item.patch });
      const isVerified = item.label === 'VERIFIED_RESERVED' || item.label === 'VERIFIED';

      const wDelta = this._formatSignedDelta(candStats.weightOz, curStats.weightOz, ' oz', 1, true);
      const tDelta = this._formatSignedDelta(candStats.triggerDisturbanceMoa, curStats.triggerDisturbanceMoa, "'", 2, true);
      const mDelta = this._formatSignedDelta(candStats.coldMoa, curStats.coldMoa, ' MOA', 2, true);

      const seatVal = candStats.seating.latched
        ? `SEATS ${candStats.seating.roundsSeated}/${candStats.seating.roundsSeated}`
        : `STALL ${candStats.seating.stopPct}%`;
      let seatDeltaCls = 'neutral';
      let seatDeltaTxt = `${candStats.seating.peakForceLbf} lbf push`;
      if (candStats.seating.latched !== curStats.seating.latched) {
        seatDeltaCls = candStats.seating.latched ? 'good' : 'bad';
        seatDeltaTxt = candStats.seating.latched ? 'Fixes stall!' : 'Blocks on closed';
      }

      const cycVal = candStats.cycle.shortStroke
        ? 'SHORT STROKE'
        : `${candStats.cycle.cyclicRpm} RPM · ${candStats.cycle.ejectionClockText}`;
      const cycSub = candStats.cycle.shortStroke
        ? 'Undergassed!'
        : `${candStats.cycle.bufferImpactJ} J · ${candStats.recoilIndex}x rec`;

      const catTitleMap = {
        carrier: '1 · Bolt Carrier',
        trigger: '2 · Trigger',
        optic: '3 · Optic',
        barrel: '4 · Barrel',
        magazine: '5 · Magazine',
        buffer_gas: `6 · ${item.subKind || 'Buffer & Gas'}`,
      };

      const ctaPartnerHtml = isVerified
        ? `<a class="mp-btn gold-solid" href="${buildPartnerSpecLink('carrier_speedtac', 'speedtac_direct', curBuild.carrierFinish)}" target="_blank" rel="noopener noreferrer">Buy Direct at Speed-Tac.com &#8599;</a>`
        : `<button type="button" class="mp-btn gold-outline" data-mp-partner="${item.key}">Check Partner Spec / Availability &#8599;</button>`;

      const candBuild = { ...curBuild, ...item.patch };
      const candVis = (item.category === 'barrel' || item.category === 'optic')
        ? resolveRifleVisualStyle(candBuild)
        : null;
      const visTrimChip = candVis
        ? `<div style="margin-top:5px;display:inline-flex;align-items:center;gap:5px;font-family:var(--mono,monospace);font-size:9.5px;color:#7dd3fc;background:rgba(56,214,245,0.10);border:1px solid rgba(56,214,245,0.32);border-radius:5px;padding:2px 7px;">&#9670; Visual Trim: ${candVis.combinedTag}</div>`
        : '';

      return `
        <article class="mp-card ${equipped ? 'equipped' : ''} ${isVerified ? 'verified-card' : ''}" data-mp-card="${item.key}">
          <div>
            <div class="mp-card-hdr">
              <div>
                <div class="mp-card-cat">${catTitleMap[item.category] || item.category}</div>
                <div class="mp-card-title">${item.name}</div>
              </div>
              ${isVerified
                ? `<span class="mp-gold-badge">&#9733; VERIFIED SLOT &bull; U.S. PAT. 11,204,208 B1</span>`
                : `<span class="mp-modeled-badge">MODELED</span>`
              }
            </div>
            <div class="mp-card-summary" style="margin-top:6px;">${item.summary}</div>
            ${visTrimChip}
          </div>

          <div>
            <div class="mp-deltas-grid" aria-label="Live Engine Deltas Against Current Rifle">
              <div class="mp-d-cell">
                <span class="mp-d-lbl">Weight</span>
                <span class="mp-d-val">${candStats.weightLb} lb</span>
                <span class="mp-d-sub ${wDelta.cls}">${wDelta.text}</span>
              </div>
              <div class="mp-d-cell">
                <span class="mp-d-lbl">30-Rd Seat</span>
                <span class="mp-d-val" style="color:${candStats.seating.latched ? '#86efac' : '#fca5a5'};">${seatVal}</span>
                <span class="mp-d-sub ${seatDeltaCls}">${seatDeltaTxt}</span>
              </div>
              <div class="mp-d-cell">
                <span class="mp-d-lbl">Trig Disturb</span>
                <span class="mp-d-val">&plusmn;${candStats.triggerDisturbanceMoa}'</span>
                <span class="mp-d-sub ${tDelta.cls}">${tDelta.text}</span>
              </div>
              <div class="mp-d-cell">
                <span class="mp-d-lbl">Cold MOA</span>
                <span class="mp-d-val">${candStats.coldMoa} MOA</span>
                <span class="mp-d-sub ${mDelta.cls}">${mDelta.text}</span>
              </div>
              <div class="mp-d-cell">
                <span class="mp-d-lbl">Cycle / Clock</span>
                <span class="mp-d-val">${cycVal}</span>
                <span class="mp-d-sub neutral">${cycSub}</span>
              </div>
            </div>

            <div class="mp-card-actions" style="margin-top:8px;">
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="mp-btn ${equipped ? 'cyan-outline' : ''}" data-mp-equip="${item.key}">
                  ${equipped ? '&#10003; Equipped on Bench' : '&#128295; Equip'}
                </button>
                <button type="button" class="mp-btn cyan-outline" data-mp-feel="${item.key}">
                  &#127919; Equip &amp; Feel on Range
                </button>
              </div>
              ${ctaPartnerHtml}
            </div>

            <div class="mp-partner-row" style="margin-top:6px;">
              <span>${isVerified ? 'Stripped carrier only. Fit depends on your magazine.' : cleanNoEmDash(item.source)}</span>
              ${isVerified
                ? `<span style="color:#fef08a;font-family:var(--mono);font-weight:800;">Inventor: Carl Williams</span>`
                : `<a class="mp-inquiry-link" href="${buildPartnerInquiryMailto(item.name)}">Want your verified CAD data on the bench? Partner Inquiry</a>`
              }
            </div>
          </div>
        </article>
      `;
    }).join('');

    this.drawerEl.innerHTML = `
      <header class="mp-hdr">
        <div>
          <div class="mp-eyebrow">SPEED-TAC ARMORY MARKETPLACE &middot; TRY ON 3D RANGE BEFORE YOU BUY</div>
          <div class="mp-title">Interactive Spec Drawer, Honest Deltas &amp; Direct / Partner Slots</div>
        </div>
        <div class="mp-hdr-actions">
          <button type="button" class="mp-btn gold-solid" id="mp-btn-carry-firing-line" title="Open Bay 02 blast door and carry this exact rifle build out to the firing line">
            &#127919; Carry Rifle to Firing Line -&gt;
          </button>
          <button type="button" class="mp-btn cyan-outline" id="mp-btn-copy-link" title="Copy shareable URL for this exact rifle build">
            &#128279; Share / Copy Build Link
          </button>
          <a class="mp-btn gold-outline" href="${buildPartnerSpecLink('carrier_speedtac', 'speedtac_direct', curBuild.carrierFinish)}" target="_blank" rel="noopener noreferrer">
            Buy Direct at Speed-Tac.com &#8599;
          </a>
          <button type="button" class="mp-btn close-btn" id="mp-btn-close" aria-label="Close Armory Marketplace">&times; Close</button>
        </div>
      </header>

      <div class="mp-holiday-banner" role="region" aria-label="Holiday Launch Free U.S. Shipping Offer">
        <span class="mp-holiday-banner-txt">HOLIDAY EVENT (DEC 7 - DEC 25) &middot; FREE U.S. SHIPPING APPLIED AUTOMATICALLY AT SPEED-TAC.COM</span>
        <span class="mp-holiday-banner-sub">Stripped carrier only &middot; Fit depends on your magazine.</span>
      </div>

      <section class="mp-receipt-bar" id="mp-equipped-receipt" aria-label="Equipped Build Receipt">
        <div class="mp-receipt-slots">
          <span class="mp-eyebrow" style="margin-right:4px;">EQUIPPED BUILD RECEIPT:</span>
          ${receiptChips}
        </div>
        <div class="mp-receipt-telemetry">
          <span><b>${curStats.weightLb} lb</b></span>
          <span>&middot;</span>
          <span style="color:${curStats.seating.latched ? '#4ade80' : '#f87171'};"><b>${curStats.seating.latched ? `30-Rd Seat: CLICK (${curStats.seating.roundsSeated}/${curStats.seating.roundsSeated})` : `Seat: STALL ${curStats.seating.stopPct}%`}</b></span>
          <span>&middot;</span>
          <span><b>${curStats.coldMoa} MOA</b></span>
          <span>&middot;</span>
          <span><b>${curStats.cycle.shortStroke ? 'SHORT STROKE' : `${curStats.cycle.cyclicRpm} RPM @ ${curStats.cycle.ejectionClockText}`}</b></span>
        </div>
      </section>

      <div class="mp-body">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap;">
            <span class="mp-eyebrow">ONE-CLICK PRO LOADOUT PRESETS (INSTANT A/B COMPARISON)</span>
            <span style="font-size:11px;color:#94a3b8;">Every number computed live by <code style="color:#7dd3fc;">evaluateBuildStats(build)</code></span>
          </div>
          <div class="mp-presets-strip">${presetsHtml}</div>
        </div>

        <section class="mp-flagship" id="mp-flagship-speedtac" aria-label="Flagship Direct Product Speed-Tac Dual-Relief Bolt Carrier">
          <div class="mp-flagship-top">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="mp-gold-badge">&#9733; VERIFIED SLOT &bull; U.S. PAT. 11,204,208 B1</span>
                <span style="font-family:var(--mono);font-size:10.5px;color:#86efac;font-weight:800;">
                  ${isSpeedTacEquipped ? '&#10003; CURRENTLY IN YOUR RIFLE' : 'READY TO DROP IN &amp; TEST'}
                </span>
              </div>
              <div style="font-size:17px;font-weight:900;color:#ffffff;margin-top:5px;">
                Speed-Tac Dual-Relief Bolt Carrier &middot; ${this.flagshipFinish === 'nitride' ? 'ST2 Blacknitride+' : 'ST3 NP3+'}
              </div>
              <div style="font-size:11.5px;color:#fde68a;font-weight:700;margin-top:3px;">
                Stripped carrier only. Fit depends on your magazine.
              </div>
              <div style="font-size:11.5px;color:#cbd5e1;margin-top:3px;line-height:1.42;">
                Patented twin underside relief channels by Carl Williams let a full 30-round in-spec magazine click home on a closed bolt while keeping full-mass 8620 reliability and 7-lug lockup untouched. Zero fake stat inflation: weight (${stStats.weightLb} lb), cold accuracy (${stStats.coldMoa} MOA), and cycle (${stStats.cycle.cyclicRpm} RPM @ ${stStats.cycle.ejectionClockText}) match a standard full-mass carrier.
              </div>
            </div>

            <div class="mp-finish-toggle" role="group" aria-label="Choose Speed-Tac Surface Finish">
              <button type="button" class="mp-fin-pill ${this.flagshipFinish === 'nitride' ? 'active' : ''}" data-mp-st-finish="nitride">
                <span style="width:10px;height:10px;border-radius:50%;background:#1c2330;border:1px solid rgba(255,255,255,0.5);"></span>
                ST2 Blacknitride+
              </button>
              <button type="button" class="mp-fin-pill ${this.flagshipFinish === 'np3' ? 'active' : ''}" data-mp-st-finish="np3">
                <span style="width:10px;height:10px;border-radius:50%;background:#d6e0ec;border:1px solid rgba(255,255,255,0.5);"></span>
                ST3 NP3+
              </button>
            </div>
          </div>

          <div class="mp-ab-compare">
            <div class="mp-ab-box">
              <div class="mp-ab-lbl">Standard Flat Carrier (30-Rd Closed Bolt)</div>
              <div class="mp-ab-val" style="color:#fca5a5;">${cleanNoEmDash(flatStats.seating.statusText)}</div>
            </div>
            <div class="mp-ab-box" style="border-color:rgba(74,222,128,0.45);">
              <div class="mp-ab-lbl">Speed-Tac Dual-Relief (30-Rd Closed Bolt)</div>
              <div class="mp-ab-val" style="color:#4ade80;">${cleanNoEmDash(stStats.seating.statusText)}</div>
            </div>
            <div class="mp-ab-box">
              <div class="mp-ab-lbl">Reload Speed Score &amp; Clean Interval</div>
              <div class="mp-ab-val" style="color:#fef08a;">
                +${speedScoreDelta} Speed Score &middot; ${stStats.cleaningIntervalRds} rd clean
              </div>
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="mp-btn gold-outline" id="mp-btn-flagship-baydoor">
                &#128682; Equip &amp; Test Out Bay Door
              </button>
              <button type="button" class="mp-btn cyan-outline" id="mp-btn-flagship-range">
                &#127919; Equip &amp; Shoot Live Range
              </button>
            </div>
            <a class="mp-btn gold-solid" id="mp-btn-buy-speedtac-direct" href="${buildPartnerSpecLink('carrier_speedtac', 'speedtac_direct', this.flagshipFinish)}" target="_blank" rel="noopener noreferrer">
              Order Proven ST2 / ST3 Carrier &middot; Free U.S. Shipping &#8599;
            </a>
          </div>
        </section>

        ${partnerModalHtml}

        <div class="mp-cat-bar">
          <div class="mp-cat-tabs" role="tablist" aria-label="Part Categories">${catTabsHtml}</div>
          <a class="mp-inquiry-link" href="${buildPartnerInquiryMailto('OEM Catalog Partnership')}">
            Want your verified CAD data on the bench? Partner Inquiry &#8599;
          </a>
        </div>

        <div class="mp-grid">${cardsHtml}</div>
      </div>
    `;

    this._bindDrawerEvents();
  }

  _bindDrawerEvents() {
    if (!this.drawerEl) return;

    this.drawerEl.querySelector('#mp-btn-close')?.addEventListener('click', () => this.close());

    this.drawerEl.querySelector('#mp-btn-carry-firing-line')?.addEventListener('click', () => {
      this.close();
      this._openBayDoorIfAvailable();
      window.SpeedTacPortal?.stepToFiringLine?.({ fromUser: true });
      if (this.bench) {
        syncVisualStyleToPbrRifle(this.bench.build, this.bench.visualOverride);
        if (this.bench.onLaunchRange) {
          this.bench.onLaunchRange(this.bench.build, this.bench.stats);
          return;
        }
      }
      window.__SPEEDTAC_DEBUG__?.liveRange?.enter?.();
    });

    this.drawerEl.querySelector('#mp-btn-copy-link')?.addEventListener('click', () => {
      this.copyShareLink();
    });

    this.drawerEl.querySelectorAll('[data-mp-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pr = MARKETPLACE_PRESETS.find((p) => p.id === btn.dataset.mpPreset);
        if (!pr || !this.bench) return;
        if (this.bench.visualOverride) this.bench.visualOverride.handguard = null;
        this.bench.setBuildPatch(pr.build);
        if (pr.build.carrierFinish === 'nitride' || pr.build.carrierFinish === 'np3') {
          this.flagshipFinish = pr.build.carrierFinish;
        }
        this.render();
        this.showToast(`LOADOUT EQUIPPED: ${pr.name.toUpperCase()}`, cleanNoEmDash(pr.desc), 2400);
      });
    });

    this.drawerEl.querySelectorAll('[data-mp-st-finish]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fin = btn.dataset.mpStFinish;
        this.flagshipFinish = fin;
        if (this.bench?.build?.carrier === 'carrier_speedtac') {
          this.bench.setBuildPatch({ carrierFinish: fin });
        }
        this.render();
      });
    });

    // Flagship 1-Click: Equip Speed-Tac + Open Bay Door (and expose 3D Bay / Bench immediately)
    this.drawerEl.querySelector('#mp-btn-flagship-baydoor')?.addEventListener('click', () => {
      if (!this.bench) return;
      const nextMag = this.bench.stats.parts.mag.capacity === 30 && !this.bench.stats.parts.mag.tolerance_drag
        ? this.bench.build.magazine
        : 'mag_pmag_30';
      this.bench.setBuildPatch({
        carrier: 'carrier_speedtac',
        carrierFinish: this.flagshipFinish,
        magazine: nextMag,
      });
      this.close();
      this._ensureBenchVisible();
      const openedPortal = this._openBayDoorIfAvailable();
      if (!openedPortal && this.bench.onTriggerMagTest) {
        this.bench.onTriggerMagTest(this.bench.build, this.bench.stats);
      }
      this.showToast(
        'SPEED-TAC DUAL-RELIEF EQUIPPED',
        openedPortal
          ? 'Bay 02 North Door rolling open · ready to test downrange or launch Live Range [O].'
          : 'Closed-bolt 30-rd seating test active · press Shoot on Live Range [O] anytime.'
      );
    });

    // Flagship 1-Click: Equip Speed-Tac + Open Bay Door + Launch straight into Live Range
    this.drawerEl.querySelector('#mp-btn-flagship-range')?.addEventListener('click', () => {
      if (!this.bench) return;
      this.bench.setBuildPatch({
        carrier: 'carrier_speedtac',
        carrierFinish: this.flagshipFinish,
      });
      this.close();
      this._openBayDoorIfAvailable();
      if (this.bench.onLaunchRange) {
        this.bench.onLaunchRange(this.bench.build, this.bench.stats);
      }
    });

    this.drawerEl.querySelectorAll('[data-mp-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCategory = btn.dataset.mpCat;
        this.render();
      });
    });

    this.drawerEl.querySelectorAll('[data-mp-equip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = this.catalogItems.find((i) => i.key === btn.dataset.mpEquip);
        if (!item || !this.bench) return;
        this.bench.setBuildPatch(item.patch);
        this.render();
        this.showToast(`EQUIPPED ON BENCH: ${item.shortName.toUpperCase()}`, `Updated 3D rifle & live stats.`);
      });
    });

    this.drawerEl.querySelectorAll('[data-mp-feel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = this.catalogItems.find((i) => i.key === btn.dataset.mpFeel);
        if (!item || !this.bench) return;
        this.bench.setBuildPatch(item.patch);
        this.close();
        this._openBayDoorIfAvailable();
        if (this.bench.onLaunchRange) {
          this.bench.onLaunchRange(this.bench.build, this.bench.stats);
        }
      });
    });

    this.drawerEl.querySelectorAll('[data-mp-partner]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activePartnerModalKey = btn.dataset.mpPartner;
        this.render();
        this.drawerEl.querySelector('#mp-partner-spec-sheet')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });

    this.drawerEl.querySelector('#mp-close-partner-modal')?.addEventListener('click', () => {
      this.activePartnerModalKey = null;
      this.render();
    });
  }
}
