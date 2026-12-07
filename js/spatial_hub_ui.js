// Speed-Tac Spatial Place Hub, 3D Diegetic World Callouts, Range Radio & Crew Shorts UI (spatial_hub_ui.js)
// Collapses the 17-button header wall into a clean 5-control Spatial Compass (>= 44px touch targets)
// while keeping 100% of existing DOM IDs & engineering lab modes intact inside "Modes & Lab".
// Mandatory Canon: U.S. Pat. 11,204,208 B1 * "Stripped carrier only" * "Fit depends on your magazine." * Carl Williams

const EM_DASH_RE = new RegExp('\\u2014', 'g');
const MDASH_ENT_RE = new RegExp('&' + 'mdash;', 'g');

function cleanText(str) {
  return String(str || '').replace(EM_DASH_RE, '·').replace(MDASH_ENT_RE, '&middot;');
}

export const CREW_RADIO_LINES = {
  arrival: {
    speaker: 'Carl Williams',
    role: 'Founder / Machinist',
    badge: 'CW',
    tone: 'carl',
    line: 'Welcome to Maricopa Bay 02. Step up to the vise to set up your rifle, or roll open the blast door and shoot.',
  },
  parking_lot: {
    speaker: 'Carl Williams',
    role: 'Founder / Machinist',
    badge: 'CW',
    tone: 'carl',
    line: 'Sun is up over Maricopa. Step into Bay 02 to set up your rifle, or head straight to the firing line.',
  },
  bay_vise: {
    speaker: 'Carl Williams',
    role: 'Founder / Machinist',
    badge: 'CW',
    tone: 'carl',
    line: 'Every stat on this bench comes straight from the physics twin. Swap a carrier, trigger, or H2 buffer and carry it out the door.',
  },
  closed_bolt_speedtac: {
    speaker: 'Carl Williams',
    role: 'Founder / Machinist',
    badge: 'CW',
    tone: 'carl',
    line: 'Thirty rounds under a closed bolt. Feel the difference twin relief cuts make.',
  },
  closed_bolt_flat: {
    speaker: 'Carl Williams',
    role: 'Founder / Machinist',
    badge: 'CW',
    tone: 'carl',
    line: 'Press a full thirty against flat 8620 steel and feel where the top cartridge stops short of the catch.',
  },
  blast_door_open: {
    speaker: 'Range RSO',
    role: 'Maricopa Proving Line',
    badge: 'RSO',
    tone: 'rso',
    line: 'Bay 02 blast door is up and range is hot. Check the wind flags downrange before sending rounds.',
  },
  firing_line: {
    speaker: 'Range RSO',
    role: 'Maricopa Proving Line',
    badge: 'RSO',
    tone: 'rso',
    line: 'Line is hot from 25 to 300 meters. Breathe naturally, press through the wall, and ride the reset.',
  },
  armory_shop: {
    speaker: 'Foreman Tony',
    role: 'Bay 02 Shop Lead',
    badge: 'FT',
    tone: 'tony',
    line: 'Try any carrier, trigger, optic, or buffer on the 3D range before you buy. Honest physics only.',
  },
};

export const CREW_SHORTS_CATALOG = [
  {
    id: 'showcase_38s',
    kind: 'video',
    title: 'Bay 02 Engineering Showcase (38s · 60 FPS)',
    tag: '16:9 STUDIO FILM',
    src: './videos/Speed-Tac-COLOR-Showcase-38s-60FPS.mp4',
    blurb: 'Inside the Two-Spine Obsidian Hall: twin underside relief pockets (U.S. Pat. 11,204,208 B1), 8-cycle physics, and 30-round closed-bolt lockup.',
  },
  {
    id: 'vertical_reel',
    kind: 'video',
    title: 'Firing Line & Gun-Counter Reel (9:16 · 60 FPS)',
    tag: 'MOBILE REEL',
    src: './videos/Speed-Tac-Mobile-Vertical-9x16-60FPS.mp4',
    blurb: 'Built for shooters at the counter and on the range: see flat-carrier stack bind vs Speed-Tac Dual-Relief click-in.',
  },
  {
    id: 'radio_film_live',
    kind: 'action',
    actionId: 'story_42s',
    title: '42s Vintage Range Radio Story (Live 3D)',
    tag: 'INTERACTIVE 3D',
    blurb: 'Synced 42-second in-engine camera choreography narrated over Bay 02 shop radio.',
  },
  {
    id: 'st208_joyride',
    kind: 'action',
    actionId: 'joyride_st208',
    title: 'ST-208 Micro Joyride with Tony & Carl (Live 3D)',
    tag: 'PLAYABLE FLIGHT',
    blurb: 'Shrink to 1:25 scale and fly inside the cycling receiver alongside Foreman Tony and Carl Williams.',
  },
];

export class SpatialHubController {
  constructor(initialRefs = {}) {
    this._explicitRefs = { ...initialRefs };
    this.currentStation = 'bay_vise'; // 'parking_lot' | 'bay_vise' | 'firing_line' | 'shop'
    this.popoverOpen = false;
    this.activeTab = 'modes'; // 'modes' | 'crew'
    this.activeVideoId = 'showcase_38s';
    this.radioMinimized = false;
    this.radioDismissed = false;
    this.activeRadioKey = 'arrival';
    this.tryCardPinned = false;

    this._rafId = null;
    this._projVec = null;
    this._cabinWorldPos = null;
    this._cabinSearched = false;
    this._lastDoorOpenState = null;
    this._lastCarrierId = null;
    this._legacyIdsRehomed = false;

    this.rootBarEl = null;
    this.brandPlaqueEl = null;
    this.popoverEl = null;
    this.pinsLayerEl = null;
    this.pinEls = new Map();
    this.radioEl = null;

    const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
    this._preserveLegacyDoors = params.get('doors') === '1' && !initialRefs.force;
    const startZone = (params.get('start') || params.get('zone') || '').toLowerCase();
    if (startZone === 'lot' || startZone === 'parking' || startZone === 'parking_lot') {
      this.currentStation = 'parking_lot';
      this.activeRadioKey = 'parking_lot';
    }

    this._injectStyles();
    this._mountDom();
    this._activateCleanMode();
    this._hookBuildAndPortalWatchers();
    this._startProjectionLoop();
    this.sync();
  }

  updateRefs(nextRefs = {}) {
    Object.assign(this._explicitRefs, nextRefs);
    if (nextRefs.force) {
      this._preserveLegacyDoors = false;
      this._activateCleanMode();
    }
    this._hookBuildAndPortalWatchers();
    this.sync();
    return this;
  }

  _refs() {
    const dbg = (typeof window !== 'undefined' && window.__SPEEDTAC_DEBUG__) || {};
    const cw = (typeof window !== 'undefined' && window.__CLEANSHEET_WORLD__) || {};
    const world = this._explicitRefs.world || dbg.world || cw.world || null;
    const buildBench = this._explicitRefs.buildBench || dbg.buildBench || cw.buildBench || null;
    const liveRange = this._explicitRefs.liveRange || dbg.liveRange || cw.liveRange || null;
    const dailyRun = this._explicitRefs.dailyRun || dbg.dailyRun || cw.dailyRun || null;
    const portal = this._explicitRefs.portal || (typeof window !== 'undefined' && window.SpeedTacPortal) || dbg.portal || cw.portal || world?.portal || null;
    const marketplace = this._explicitRefs.marketplace || buildBench?.marketplace || (typeof window !== 'undefined' && window.SpeedTacMarketplace) || dbg.marketplace || cw.marketplace || null;
    const marvel = this._explicitRefs.marvel || dbg.marvel || cw.marvel || null;
    const camera = this._explicitRefs.camera || cw.camera || liveRange?.camera || world?.camera || null;
    const scene = world?.scene || cw.scene || null;
    return { world, portal, buildBench, liveRange, dailyRun, marketplace, marvel, camera, scene, cw, dbg };
  }

  _activateCleanMode() {
    if (typeof document === 'undefined' || this._preserveLegacyDoors) return;
    document.body.classList.add('spatial-hub-active');
    document.body.classList.remove('doors-front');
    this._rehomePrimaryTestIds();
  }

  _rehomePrimaryTestIds() {
    if (this._legacyIdsRehomed || this._preserveLegacyDoors || typeof document === 'undefined') return;
    // Re-home #btn-cin-bench -> Station 2 (Gunsmith Bench) and #btn-cin-scopecam -> Station 3 (Step Out & Shoot)
    // so scripted walkthroughs (browser_walkthroughs.py, browser_smoke.py, browser_zero_range.py) hit our visible >=44px bar!
    const oldBench = document.querySelector('#three-doors-bar #btn-cin-bench');
    const newBench = this.rootBarEl?.querySelector('[data-sh-station="bench"]');
    if (oldBench && newBench && oldBench !== newBench) {
      oldBench.id = 'btn-cin-bench-legacy';
      newBench.id = 'btn-cin-bench';
    }
    const oldShoot = document.querySelector('#three-doors-bar #btn-cin-scopecam');
    const newShoot = this.rootBarEl?.querySelector('[data-sh-station="shoot"]');
    if (oldShoot && newShoot && oldShoot !== newShoot) {
      oldShoot.id = 'btn-cin-scopecam-legacy';
      newShoot.id = 'btn-cin-scopecam';
    }
    const oldLearn = document.querySelector('#three-doors-bar #btn-door-learn');
    const newLearn = this.rootBarEl?.querySelector('[data-sh-station="learn"]');
    if (oldLearn && newLearn && oldLearn !== newLearn) {
      oldLearn.id = 'btn-door-learn-legacy';
      newLearn.id = 'btn-door-learn';
    }
    this._legacyIdsRehomed = true;
  }

  _injectStyles() {
    if (typeof document === 'undefined' || document.getElementById('spatial-hub-styles')) return;
    const st = document.createElement('style');
    st.id = 'spatial-hub-styles';
    st.textContent = `
      /* Cleanly collapse legacy 17-button header/dock clutter while keeping all DOM IDs intact */
      body.spatial-hub-active #boot-overlay.fade-out,
      body.spatial-hub-active #cinema-header,
      body.spatial-hub-active #hud-top,
      body.spatial-hub-active #hud-bottom,
      body.spatial-hub-active #three-doors-bar,
      body.spatial-hub-active #doors-brand-badge,
      body.spatial-hub-active #speedtac-portal-chip,
      body.spatial-hub-active #armory-market-launcher,
      body.spatial-hub-active #lore-toast {
        display: none !important;
      }
      body.spatial-hub-active:not(.sh-try-card-open) #cinema-try-card {
        display: none !important;
      }
      body.spatial-hub-active.sh-try-card-open #cinema-try-card {
        display: flex !important;
        bottom: 18px;
        z-index: 37;
      }

      /* Auto-hide Spatial Hub overlays when inside Live Range, Daily Run, Marketplace, Presenter, or Embedded modes */
      body:not(.spatial-hub-active) #spatial-place-bar,
      body:not(.spatial-hub-active) #spatial-brand-plaque,
      body:not(.spatial-hub-active) #spatial-world-pins,
      body:not(.spatial-hub-active) #spatial-range-radio,
      body:not(.spatial-hub-active) #spatial-modes-popover,
      body.range-mode-active #spatial-place-bar,
      body.range-mode-active #spatial-brand-plaque,
      body.range-mode-active #spatial-world-pins,
      body.range-mode-active #spatial-range-radio,
      body.range-mode-active #spatial-modes-popover,
      body.daily-run-active #spatial-place-bar,
      body.daily-run-active #spatial-brand-plaque,
      body.daily-run-active #spatial-world-pins,
      body.daily-run-active #spatial-range-radio,
      body.daily-run-active #spatial-modes-popover,
      body.presenter-stage #spatial-place-bar,
      body.presenter-stage #spatial-brand-plaque,
      body.presenter-stage #spatial-world-pins,
      body.presenter-stage #spatial-range-radio,
      body.sh-marketplace-open #spatial-place-bar,
      body.sh-marketplace-open #spatial-brand-plaque,
      body.sh-marketplace-open #spatial-world-pins,
      body.sh-marketplace-open #spatial-range-radio,
      body.sh-marketplace-open #spatial-modes-popover {
        display: none !important;
      }

      /* Non-interactive diegetic location & patent plaque (0 buttons/links -> 0 control clutter) */
      #spatial-brand-plaque {
        position: fixed;
        top: 13px;
        left: 16px;
        z-index: 41;
        pointer-events: none;
        display: flex;
        flex-direction: column;
        gap: 3px;
        padding: 8px 14px;
        border-radius: 13px;
        background: rgba(8, 12, 20, 0.82);
        border: 1px solid rgba(217, 164, 65, 0.38);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
        max-width: 460px;
      }
      .sh-plaque-top {
        display: flex;
        align-items: center;
        gap: 9px;
      }
      .sh-plaque-logo {
        height: 16px;
        width: auto;
        display: block;
      }
      .sh-plaque-loc {
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.08em;
        color: #f4c45a;
        text-transform: uppercase;
      }
      .sh-plaque-legal {
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 9.5px;
        color: #cbd5e1;
        opacity: 0.9;
        line-height: 1.3;
      }

      /* 5-Station AAA Tactical Spatial Place Bar */
      #spatial-place-bar {
        position: fixed;
        top: 12px;
        right: 16px;
        z-index: 43;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px;
        border-radius: 16px;
        background: rgba(8, 12, 20, 0.88);
        border: 1px solid rgba(217, 164, 65, 0.44);
        box-shadow: 0 16px 42px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.08);
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        pointer-events: auto;
      }
      @media (min-width: 1620px) {
        #spatial-place-bar {
          left: 50%;
          right: auto;
          transform: translateX(-50%);
        }
      }
      @media (max-width: 1420px) and (min-width: 1201px) {
        #spatial-brand-plaque {
          max-width: 325px;
          padding: 7px 11px;
        }
        #spatial-place-bar {
          gap: 4px;
          padding: 4px;
        }
        .sh-station-btn {
          padding: 8px 10px;
          font-size: 11px;
          gap: 4px;
        }
      }
      @media (max-width: 1200px) and (min-width: 821px) {
        #spatial-brand-plaque {
          display: none !important;
        }
        #spatial-place-bar {
          left: 50%;
          right: auto;
          transform: translateX(-50%);
        }
      }

      .sh-station-btn {
        appearance: none;
        min-height: 46px;
        min-width: 46px;
        padding: 8px 14px;
        border-radius: 11px;
        border: 1px solid rgba(255, 255, 255, 0.13);
        background: rgba(16, 23, 36, 0.88);
        color: #e2e8f0;
        font-family: var(--sans, -apple-system, BlinkMacSystemFont, sans-serif);
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.01em;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        white-space: nowrap;
        transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease, box-shadow 0.14s ease;
        box-sizing: border-box;
      }
      .sh-station-btn:hover {
        border-color: rgba(244, 196, 90, 0.68);
        color: #ffffff;
        transform: translateY(-1px);
      }
      .sh-station-btn.active {
        background: linear-gradient(145deg, rgba(56, 214, 245, 0.20), rgba(15, 23, 42, 0.94));
        border-color: #38d6f5;
        color: #f8fafc;
        box-shadow: 0 0 16px rgba(56, 214, 245, 0.22);
      }
      .sh-station-btn.primary-shoot {
        background: linear-gradient(135deg, #f4c45a 0%, #d97706 100%);
        border-color: #fde047;
        color: #070b12;
        font-weight: 900;
        box-shadow: 0 6px 20px rgba(244, 196, 90, 0.36);
      }
      .sh-station-btn.primary-shoot:hover {
        filter: brightness(1.07);
        color: #05080f;
      }
      .sh-station-btn .sh-num {
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 10.5px;
        font-weight: 900;
        opacity: 0.82;
      }
      .sh-station-btn.primary-shoot .sh-num {
        opacity: 0.95;
      }

      /* In-World 3D Diegetic Callout Pins */
      #spatial-world-pins {
        position: fixed;
        inset: 0;
        z-index: 23;
        pointer-events: none;
        overflow: hidden;
      }
      #spatial-world-pins.pins-hidden {
        display: none !important;
      }
      .sh-world-pin {
        position: absolute;
        left: 0;
        top: 0;
        transform: translate(-50%, -50%);
        min-height: 44px;
        min-width: 44px;
        padding: 7px 13px;
        border-radius: 999px;
        background: rgba(8, 12, 20, 0.84);
        border: 1px solid rgba(244, 196, 90, 0.62);
        color: #fef3c7;
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 10.5px;
        font-weight: 800;
        letter-spacing: 0.05em;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        white-space: nowrap;
        pointer-events: auto;
        cursor: pointer;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.68), 0 0 16px rgba(244, 196, 90, 0.15);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
        user-select: none;
      }
      .sh-world-pin:hover {
        background: rgba(22, 28, 42, 0.95);
        border-color: #fde047;
        color: #ffffff;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.82), 0 0 22px rgba(244, 196, 90, 0.34);
      }
      .sh-world-pin.pin-gold {
        background: linear-gradient(135deg, rgba(40, 29, 11, 0.92), rgba(10, 15, 25, 0.92));
        border-color: #f4c45a;
      }
      .sh-world-pin.pin-cyan {
        border-color: rgba(56, 214, 245, 0.68);
        color: #e0f2fe;
      }
      .sh-pin-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #f4c45a;
        box-shadow: 0 0 8px rgba(244, 196, 90, 0.95);
        flex-shrink: 0;
      }
      .sh-world-pin.pin-cyan .sh-pin-dot {
        background: #38d6f5;
        box-shadow: 0 0 8px rgba(56, 214, 245, 0.95);
      }

      /* Subtle Range Radio / Crew Bench Comms Card (bottom-left, never blocks aim) */
      #spatial-range-radio {
        position: fixed;
        left: 16px;
        bottom: 16px;
        z-index: 31;
        width: min(410px, calc(100vw - 32px));
        background: rgba(8, 12, 20, 0.88);
        border: 1px solid rgba(217, 164, 65, 0.46);
        border-radius: 14px;
        padding: 9px 12px;
        color: #f8fafc;
        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.72);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        pointer-events: auto;
        display: flex;
        align-items: center;
        gap: 10px;
      }
      body.sh-bench-open #spatial-range-radio,
      body.sh-try-card-open #spatial-range-radio {
        display: none !important;
      }
      #spatial-range-radio.minimized {
        width: auto;
        padding: 4px 10px;
        border-radius: 999px;
        cursor: pointer;
      }
      #spatial-range-radio.dismissed {
        display: none !important;
      }
      .sh-crew-avatar {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 11px;
        font-weight: 900;
        letter-spacing: 0.04em;
        background: linear-gradient(145deg, rgba(244, 196, 90, 0.28), rgba(30, 41, 59, 0.95));
        border: 1px solid rgba(244, 196, 90, 0.72);
        color: #fef08a;
      }
      .sh-crew-avatar.rso {
        background: linear-gradient(145deg, rgba(74, 222, 128, 0.24), rgba(20, 34, 28, 0.95));
        border-color: rgba(74, 222, 128, 0.68);
        color: #bbf7d0;
      }
      .sh-crew-avatar.tony {
        background: linear-gradient(145deg, rgba(56, 214, 245, 0.24), rgba(15, 28, 42, 0.95));
        border-color: rgba(56, 214, 245, 0.68);
        color: #bae6fd;
      }
      .sh-radio-body {
        flex: 1 1 auto;
        min-width: 0;
      }
      .sh-radio-hdr {
        display: flex;
        align-items: center;
        gap: 6px;
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.03em;
        color: #f4c45a;
      }
      .sh-radio-wave {
        display: inline-flex;
        align-items: flex-end;
        gap: 2px;
        height: 9px;
      }
      .sh-radio-wave i {
        display: block;
        width: 2px;
        background: #4ade80;
        border-radius: 1px;
        animation: shWavePulse 1.1s ease-in-out infinite alternate;
      }
      .sh-radio-wave i:nth-child(1) { height: 4px; animation-delay: 0s; }
      .sh-radio-wave i:nth-child(2) { height: 9px; animation-delay: 0.2s; }
      .sh-radio-wave i:nth-child(3) { height: 6px; animation-delay: 0.4s; }
      @keyframes shWavePulse {
        from { opacity: 0.45; transform: scaleY(0.65); }
        to { opacity: 1; transform: scaleY(1.05); }
      }
      .sh-radio-line {
        font-size: 11.5px;
        line-height: 1.36;
        color: #e2e8f0;
        margin-top: 2px;
      }
      .sh-radio-actions {
        display: flex;
        flex-direction: column;
        gap: 3px;
        flex-shrink: 0;
      }
      .sh-radio-chip {
        min-width: 44px;
        min-height: 44px;
        padding: 0 8px;
        border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(255, 255, 255, 0.05);
        color: #cbd5e1;
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 10px;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        user-select: none;
      }
      .sh-radio-chip:hover {
        border-color: #f4c45a;
        color: #ffffff;
      }

      /* Glassmorphic "Modes & Lab" + "Watch Crew Shorts" Popover */
      #spatial-modes-popover {
        position: fixed;
        top: 68px;
        right: 16px;
        z-index: 52;
        width: min(560px, calc(100vw - 24px));
        max-height: calc(100dvh - 84px);
        overflow-y: auto;
        background: rgba(8, 12, 21, 0.96);
        border: 1.5px solid rgba(244, 196, 90, 0.52);
        border-radius: 16px;
        padding: 14px 16px 16px;
        color: #f8fafc;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.88);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        pointer-events: auto;
        box-sizing: border-box;
      }
      #spatial-modes-popover.hidden {
        display: none !important;
      }
      @media (min-width: 1260px) {
        #spatial-modes-popover {
          right: max(16px, calc(50vw - 380px));
        }
      }
      .sh-pop-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding-bottom: 10px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.10);
      }
      .sh-pop-tabs {
        display: inline-flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .sh-tab-btn {
        min-height: 44px;
        padding: 7px 13px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.15);
        background: rgba(15, 23, 38, 0.9);
        color: #cbd5e1;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
      }
      .sh-tab-btn.active {
        background: linear-gradient(135deg, rgba(244, 196, 90, 0.24), rgba(217, 164, 65, 0.12));
        border-color: #f4c45a;
        color: #fef3c7;
      }
      .sh-close-btn {
        min-height: 44px;
        min-width: 44px;
        padding: 6px 12px;
        border-radius: 10px;
        border: 1px solid rgba(248, 113, 113, 0.45);
        background: rgba(239, 68, 68, 0.12);
        color: #fecaca;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
      }
      .sh-sec-lbl {
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.08em;
        color: #f4c45a;
        text-transform: uppercase;
        margin: 12px 0 6px;
      }
      .sh-modes-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 7px;
      }
      .sh-light-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 6px;
      }
      .sh-mode-btn {
        min-height: 44px;
        padding: 8px 11px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(15, 22, 35, 0.92);
        color: #f1f5f9;
        font-size: 11.5px;
        font-weight: 700;
        text-align: left;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        transition: border-color 0.14s ease, background 0.14s ease;
      }
      .sh-mode-btn:hover {
        border-color: #f4c45a;
        background: rgba(24, 33, 50, 0.96);
      }
      .sh-mode-btn.active {
        border-color: #38d6f5;
        background: rgba(56, 214, 245, 0.16);
        color: #ffffff;
      }
      .sh-mode-btn.gold-accent {
        border-color: rgba(244, 196, 90, 0.58);
        background: linear-gradient(145deg, rgba(244, 196, 90, 0.16), rgba(15, 22, 35, 0.94));
        color: #fef3c7;
      }
      .sh-video-stage {
        margin-top: 10px;
        border-radius: 12px;
        overflow: hidden;
        border: 1px solid rgba(244, 196, 90, 0.42);
        background: #05080f;
      }
      .sh-video-stage video {
        width: 100%;
        max-height: 260px;
        display: block;
        background: #04060c;
      }
      .sh-crew-roster {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 7px;
        margin-top: 8px;
      }
      .sh-crew-card {
        background: rgba(14, 20, 32, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.11);
        border-radius: 10px;
        padding: 8px 9px;
        font-size: 10.5px;
        line-height: 1.36;
        color: #cbd5e1;
      }
      .sh-crew-card strong {
        display: block;
        color: #fef08a;
        font-size: 11px;
        margin-bottom: 2px;
      }

      /* Mobile 390x844 Touch-First Layout: 5 clean >= 46px controls, 0 horizontal overflow */
      @media (max-width: 820px), (pointer: coarse) {
        #spatial-brand-plaque {
          display: none !important;
        }
        #spatial-place-bar {
          top: 8px;
          left: 8px;
          right: 8px;
          transform: none;
          width: calc(100vw - 16px);
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 5px;
          padding: 5px;
          border-radius: 14px;
          box-sizing: border-box;
        }
        .sh-station-btn {
          min-height: 46px !important;
          min-width: 46px !important;
          padding: 6px 8px;
          font-size: 11px;
        }
        .sh-station-btn .sh-desk-lbl {
          display: none;
        }
        .sh-station-btn .sh-mob-lbl {
          display: inline;
        }
        #spatial-modes-popover {
          top: 116px;
          left: 8px;
          right: 8px;
          width: calc(100vw - 16px);
          max-height: calc(100dvh - 126px);
          padding: 12px;
        }
        .sh-modes-grid {
          grid-template-columns: 1fr;
        }
        .sh-light-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .sh-crew-roster {
          grid-template-columns: 1fr;
        }
        #spatial-range-radio {
          left: 8px;
          right: 8px;
          bottom: 10px;
          width: calc(100vw - 16px);
          padding: 8px 10px;
          box-sizing: border-box;
        }
        .sh-world-pin {
          font-size: 9.5px;
          padding: 6px 10px;
          letter-spacing: 0.03em;
        }
      }
      @media (min-width: 821px) and (pointer: fine) {
        .sh-station-btn .sh-mob-lbl {
          display: none;
        }
      }
    `;
    document.head.appendChild(st);
  }

  _mountDom() {
    if (typeof document === 'undefined') return;

    // 1. Subtle non-interactive Brand & Patent Location Plaque
    let plaque = document.getElementById('spatial-brand-plaque');
    if (!plaque) {
      plaque = document.createElement('div');
      plaque.id = 'spatial-brand-plaque';
      plaque.setAttribute('aria-hidden', 'true');
      plaque.innerHTML = `
        <div class="sh-plaque-top">
          <img src="./assets/speedtac-wordmark-cream.png" alt="" class="sh-plaque-logo" />
          <span class="sh-plaque-loc">Maricopa Proving Grounds · Bay 02</span>
        </div>
        <div class="sh-plaque-legal">U.S. Pat. 11,204,208 B1 · Stripped carrier only · Fit depends on your magazine.</div>
      `;
      document.body.appendChild(plaque);
    }
    this.brandPlaqueEl = plaque;

    // 2. Clean 5-Control Spatial Place Bar
    let bar = document.getElementById('spatial-place-bar');
    if (!bar) {
      bar = document.createElement('nav');
      bar.id = 'spatial-place-bar';
      bar.setAttribute('aria-label', 'Speed-Tac Spatial Place Compass');
      bar.innerHTML = `
        <button type="button" class="sh-station-btn" id="sh-btn-lot" data-sh-station="lot" data-spatial-station="lot" title="Step outside to the sunlit Arizona gravel parking lot and Range Check-In Cabin">
          <span class="sh-num">1 ·</span>
          <span class="sh-desk-lbl">Parking Lot</span>
          <span class="sh-mob-lbl">Lot</span>
        </button>
        <button type="button" class="sh-station-btn" id="sh-btn-bench-init" data-sh-station="bench" data-spatial-station="bench" title="Walk into Bay 02 Armory Vise &amp; Gunsmith Build Bench">
          <span class="sh-num">2 ·</span>
          <span class="sh-desk-lbl">Gunsmith Bench</span>
          <span class="sh-mob-lbl">Bench</span>
        </button>
        <button type="button" class="sh-station-btn primary-shoot" id="sh-btn-shoot-init" data-sh-station="shoot" data-spatial-station="shoot" title="Roll open Bay 02 blast door and carry your modded rifle to the firing line">
          <span class="sh-num">3 ·</span>
          <span class="sh-desk-lbl">Step Out &amp; Shoot</span>
          <span class="sh-mob-lbl">Shoot</span>
        </button>
        <button type="button" class="sh-station-btn" id="sh-btn-shop" data-sh-station="shop" data-spatial-station="shop" title="Open Try-Before-You-Buy Armory Shop, Pro Presets &amp; Partner Specs">
          <span class="sh-num">4 ·</span>
          <span class="sh-desk-lbl">Armory Shop</span>
          <span class="sh-mob-lbl">Shop</span>
        </button>
        <button type="button" class="sh-station-btn" id="sh-btn-learn-init" data-sh-station="learn" data-spatial-station="learn" title="Interactive Closed-Bolt 30-Round Proof: Standard Flat vs Speed-Tac Dual-Relief">
          <span class="sh-num">5 ·</span>
          <span class="sh-desk-lbl">30-Rd Proof</span>
          <span class="sh-mob-lbl">Proof</span>
        </button>
        <button type="button" class="sh-station-btn" id="sh-btn-more" data-sh-station="more" data-spatial-station="more" aria-expanded="false" title="Daily Qual, Time of Day, Blast Door, Physics Blueprint, Joyride &amp; Crew Shorts">
          <span>&#8943;</span>
          <span class="sh-desk-lbl">Modes &amp; Lab</span>
          <span class="sh-mob-lbl">Modes</span>
        </button>
      `;
      for (const ev of ['pointerdown', 'pointerup', 'click']) {
        bar.addEventListener(ev, (e) => e.stopPropagation());
      }
      document.body.appendChild(bar);
    }
    this.rootBarEl = bar;

    // 3. In-World 3D Projected Diegetic Callout Pins Container
    let pins = document.getElementById('spatial-world-pins');
    if (!pins) {
      pins = document.createElement('div');
      pins.id = 'spatial-world-pins';
      pins.setAttribute('aria-hidden', 'true');
      document.body.appendChild(pins);
    }
    this.pinsLayerEl = pins;
    this._ensurePinElements();

    // 4. Subtle Range Radio / Crew Bench Comms Card
    let radio = document.getElementById('spatial-range-radio');
    if (!radio) {
      radio = document.createElement('aside');
      radio.id = 'spatial-range-radio';
      radio.setAttribute('aria-label', 'Bay 02 Range Radio Comms');
      for (const ev of ['pointerdown', 'pointerup', 'click']) {
        radio.addEventListener(ev, (e) => e.stopPropagation());
      }
      document.body.appendChild(radio);
    }
    this.radioEl = radio;
    this._renderRadio();

    // 5. Glassmorphic "Modes & Lab" + "Watch Crew Shorts" Drawer
    let pop = document.getElementById('spatial-modes-popover');
    if (!pop) {
      pop = document.createElement('section');
      pop.id = 'spatial-modes-popover';
      pop.className = 'hidden';
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', 'Modes, Engineering Lab, and Crew Shorts');
      for (const ev of ['pointerdown', 'pointerup', 'click', 'wheel']) {
        pop.addEventListener(ev, (e) => e.stopPropagation());
      }
      document.body.appendChild(pop);
    }
    this.popoverEl = pop;

    this._bindBarEvents();
    this._renderPopover();
  }

  _pinDefinitions() {
    return [
      // Parking Lot 3D Diegetic Hotspots
      {
        id: 'walk_armory',
        zone: 'parking_lot',
        label: '[ WALK INTO BAY 02 ARMORY -> ]',
        cls: 'pin-gold',
        getPos: (cam) => (cam && cam.position.z < -13.0 ? [0.0, 2.55, -13.2] : [0.0, 2.65, 5.4]),
        onClick: () => this.goStation('bench'),
      },
      {
        id: 'range_cabin',
        zone: 'parking_lot',
        label: '[ RANGE CHECK-IN · DAILY QUAL ]',
        cls: 'pin-cyan',
        getPos: (cam) => {
          if (this._cabinWorldPos && cam && cam.position.z < -13.0) {
            return this._cabinWorldPos;
          }
          return cam && cam.position.z < -13.0 ? [-6.4, 2.55, -19.2] : [-5.6, 3.25, 6.4];
        },
        onClick: () => this.launchMode('daily_qual'),
      },
      // Inside Bay 02 3D Diegetic Hotspots
      {
        id: 'gunsmith_vise',
        zone: 'bay_vise',
        label: '[ GUNSMITH VISE · MOD RIFLE ]',
        cls: 'pin-cyan',
        getPos: () => [0.0, 0.78, 8.95],
        onClick: () => this.goStation('bench'),
      },
      {
        id: 'step_range',
        zone: 'bay_vise',
        label: '[ STEP OUT TO RANGE -> ]',
        cls: 'pin-gold',
        getPos: () => [0.0, 3.65, 18.2],
        onClick: () => this.goStation('shoot'),
      },
      {
        id: 'armory_wall',
        zone: 'bay_vise',
        label: '[ ARMORY WALL · 24 PARTS ]',
        cls: '',
        getPos: () => [6.2, 4.45, 1.4],
        onClick: () => this.goStation('shop'),
      },
    ];
  }

  _ensurePinElements() {
    if (!this.pinsLayerEl) return;
    const defs = this._pinDefinitions();
    for (const def of defs) {
      if (this.pinEls.has(def.id)) continue;
      const el = document.createElement('div');
      el.className = `sh-world-pin ${def.cls || ''}`.trim();
      el.dataset.shPin = def.id;
      el.dataset.shPinZone = def.zone;
      el.innerHTML = `<span class="sh-pin-dot"></span><span>${cleanText(def.label)}</span>`;
      for (const ev of ['pointerdown', 'pointerup']) {
        el.addEventListener(ev, (e) => e.stopPropagation());
      }
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        def.onClick();
      });
      this.pinsLayerEl.appendChild(el);
      this.pinEls.set(def.id, { el, def, lastX: null, lastY: null });
    }
  }

  _bindBarEvents() {
    if (!this.rootBarEl) return;
    this.rootBarEl.querySelectorAll('[data-sh-station]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const st = btn.dataset.shStation;
        if (st === 'more') {
          this.togglePopover();
        } else {
          this.closePopover();
          this.goStation(st);
        }
      });
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.popoverOpen) {
          this.closePopover();
        }
      });
    }
  }

  _exitActiveSubmodes({ keepBench = false, keepTryCard = false } = {}) {
    const { buildBench, liveRange, dailyRun, marketplace, cw } = this._refs();
    if (!keepTryCard && this.tryCardPinned) {
      this.tryCardPinned = false;
      document.body.classList.remove('sh-try-card-open');
    }
    if (dailyRun?.active) dailyRun.exit();
    if (liveRange?.active) liveRange.exit();
    if (marketplace?.isOpen) marketplace.close();
    if (!keepBench && buildBench?.isOpen) buildBench.close();
    if (cw?.storyDirector?.active) cw.toggleStoryMode?.(false);
    if (cw?.joyride?.active) cw.joyride.exit();
    if (cw?.iglooAtmos?.scrollModeActive) cw.iglooAtmos.scrollModeActive = false;
    if (cw?.marvel?.scopeCamActive) cw.marvel.toggleScopeCam(false);
    document.body.classList.remove('doors-front');
  }

  goStation(stationId) {
    const { portal, buildBench, liveRange, dailyRun, marketplace, cw } = this._refs();
    this.closePopover();

    if (stationId === 'lot') {
      this._exitActiveSubmodes({ keepBench: false });
      this.currentStation = 'parking_lot';
      if (typeof portal?.flyToParkingLot === 'function') {
        portal.flyToParkingLot({ fromUser: true });
      } else if (typeof cw?.setCamera === 'function') {
        cw.setCamera([-9.2, 3.05, -8.8], [0.0, 2.35, 9.5], 48);
      } else if (typeof cw?.setPreset === 'function') {
        cw.setPreset(1);
      }
      this.sayRadio('parking_lot');
      this.sync();
      return;
    }

    if (stationId === 'bench') {
      this._exitActiveSubmodes({ keepBench: true });
      this.currentStation = 'bay_vise';
      if (typeof portal?.walkIntoArmory === 'function') {
        portal.walkIntoArmory({ fromUser: true });
      } else if (typeof cw?.setCamera === 'function') {
        cw.setCamera([-13.80, 3.45, 9.05], [0.0, 2.22, 8.95], 50);
      } else if (typeof cw?.setPreset === 'function') {
        cw.setPreset(3);
      }
      if (buildBench) {
        buildBench.open();
      } else {
        document.getElementById('btn-hdr-bench')?.click();
      }
      this.sayRadio('bay_vise');
      this.sync();
      return;
    }

    if (stationId === 'shoot') {
      this._exitActiveSubmodes({ keepBench: false });
      this.currentStation = 'firing_line';
      if (typeof portal?.openDoor === 'function') {
        portal.openDoor({ fromUser: true, frameCamera: false });
      }
      if (typeof portal?.stepToFiringLine === 'function') {
        portal.stepToFiringLine({ fromUser: true });
      }
      if (buildBench?.onLaunchRange) {
        buildBench.onLaunchRange(buildBench.build, buildBench.stats);
      } else if (liveRange?.enter) {
        liveRange.enter();
      } else {
        document.getElementById('btn-hdr-scopecam')?.click();
      }
      this.sayRadio('firing_line');
      this.sync();
      return;
    }

    if (stationId === 'learn') {
      this._exitActiveSubmodes({ keepTryCard: true });
      this.currentStation = 'bay_vise';
      if (typeof portal?.walkIntoArmory === 'function') {
        portal.walkIntoArmory({ fromUser: true });
      }
      this.tryCardPinned = true;
      document.body.classList.add('cinema-first', 'door-learn-active', 'sh-try-card-open');
      this.sayRadio('closed_bolt_speedtac');
      this.sync();
      return;
    }

    if (stationId === 'shop') {
      if (liveRange?.active) liveRange.exit();
      if (dailyRun?.active) dailyRun.exit();
      document.body.classList.remove('doors-front');
      if (marketplace?.open) {
        marketplace.open('all');
      } else {
        document.getElementById('btn-hdr-marketplace')?.click();
      }
      this.sayRadio('armory_shop');
      this.sync();
    }
  }

  launchMode(modeId) {
    const { portal, buildBench, dailyRun } = this._refs();
    if (modeId !== 'blast_door_toggle' && !modeId.startsWith('light_')) {
      this.closePopover();
    }

    switch (modeId) {
      case 'daily_qual':
        this._exitActiveSubmodes();
        if (typeof portal?.openDoor === 'function') portal.openDoor({ fromUser: true, frameCamera: false });
        if (document.getElementById('btn-hdr-daily')) {
          document.getElementById('btn-hdr-daily').click();
        } else {
          dailyRun?.enter?.();
        }
        break;
      case 'zero_train':
        this._exitActiveSubmodes();
        if (typeof portal?.openDoor === 'function') portal.openDoor({ fromUser: true, frameCamera: false });
        document.getElementById('btn-hdr-train')?.click();
        break;
      case 'blast_door_toggle':
        if (portal?.toggleDoor) {
          portal.toggleDoor({ fromUser: true, frameCamera: true });
        } else {
          document.getElementById('btn-hdr-baydoor')?.click();
        }
        if (portal?.isOpen?.()) {
          this.sayRadio('blast_door_open');
        }
        this._renderPopover();
        break;
      case 'try_closed_bolt':
        this._exitActiveSubmodes({ keepTryCard: true });
        this.currentStation = 'bay_vise';
        this.tryCardPinned = !this.tryCardPinned;
        document.body.classList.toggle('sh-try-card-open', this.tryCardPinned);
        if (this.tryCardPinned) {
          this.sayRadio('closed_bolt_speedtac');
        }
        break;
      case 'story_42s':
        this._exitActiveSubmodes();
        document.getElementById('btn-cin-story')?.click();
        break;
      case 'stat_provenance':
        buildBench?.showStatProvenanceModal?.('reload');
        break;
      case 'optics_guide':
        document.getElementById('btn-learn-optics')?.click();
        break;
      case 'physics_blueprint':
        this._exitActiveSubmodes();
        document.getElementById('btn-cin-marvel')?.click();
        break;
      case 'joyride_st208':
        this._exitActiveSubmodes();
        document.getElementById('btn-cin-joyride')?.click();
        break;
      case 'scroll_cinema':
        this._exitActiveSubmodes();
        document.getElementById('btn-cin-scroll')?.click();
        break;
      case 'specs_box':
        document.getElementById('btn-cin-specs')?.click();
        break;
      case 'free_fly':
        this._exitActiveSubmodes();
        document.getElementById('btn-cin-fly')?.click();
        break;
      default:
        if (modeId.startsWith('light_')) {
          const preset = modeId.replace('light_', '');
          if (typeof portal?.setLightPreset === 'function') {
            portal.setLightPreset(preset);
          } else if (typeof portal?.setTimeOfDay === 'function') {
            portal.setTimeOfDay(preset);
          }
          if (portal && typeof portal.isOpen === 'function' && !portal.isOpen()) {
            portal.openDoor({ fromUser: true, frameCamera: true });
          }
          this._renderPopover();
        }
        break;
    }
    this.sync();
  }

  openPopover(tab = null) {
    if (tab === 'modes' || tab === 'crew') {
      this.activeTab = tab;
    }
    this.popoverOpen = true;
    this.popoverEl?.classList.remove('hidden');
    this.rootBarEl?.querySelector('[data-sh-station="more"]')?.setAttribute('aria-expanded', 'true');
    this._renderPopover();
    this.sync();
  }

  closePopover() {
    if (!this.popoverOpen) return;
    const vid = this.popoverEl?.querySelector('video');
    if (vid && !vid.paused) {
      try { vid.pause(); } catch (_) {}
    }
    this.popoverOpen = false;
    this.popoverEl?.classList.add('hidden');
    this.rootBarEl?.querySelector('[data-sh-station="more"]')?.setAttribute('aria-expanded', 'false');
    this.sync();
  }

  togglePopover(force = null) {
    const want = force !== null ? Boolean(force) : !this.popoverOpen;
    if (want) this.openPopover();
    else this.closePopover();
    return this.popoverOpen;
  }

  sayRadio(key) {
    if (!CREW_RADIO_LINES[key]) return;
    this.activeRadioKey = key;
    this.radioDismissed = false;
    this._renderRadio();
  }

  _renderRadio() {
    if (!this.radioEl) return;
    const entry = CREW_RADIO_LINES[this.activeRadioKey] || CREW_RADIO_LINES.arrival;
    this.radioEl.classList.toggle('minimized', this.radioMinimized);
    this.radioEl.classList.toggle('dismissed', this.radioDismissed);

    if (this.radioMinimized) {
      this.radioEl.innerHTML = `
        <div class="sh-radio-chip" data-sh-radio-expand="1" style="border:none;background:transparent;gap:6px;">
          <span class="sh-radio-wave" aria-hidden="true"><i></i><i></i><i></i></span>
          <span>CH 02 · ${cleanText(entry.speaker)}</span>
        </div>
      `;
      this.radioEl.querySelector('[data-sh-radio-expand]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.radioMinimized = false;
        this._renderRadio();
      });
      return;
    }

    this.radioEl.innerHTML = `
      <div class="sh-crew-avatar ${entry.tone}" aria-hidden="true">${entry.badge}</div>
      <div class="sh-radio-body">
        <div class="sh-radio-hdr">
          <span class="sh-radio-wave" aria-hidden="true"><i></i><i></i><i></i></span>
          <span>${cleanText(entry.speaker)} · ${cleanText(entry.role)}</span>
        </div>
        <div class="sh-radio-line">"${cleanText(entry.line)}"</div>
      </div>
      <div class="sh-radio-actions">
        <div class="sh-radio-chip" data-sh-open-crew="1" title="Watch Speed-Tac Crew Shorts &amp; Animations">Shorts &#9656;</div>
        <div class="sh-radio-chip" data-sh-radio-min="1" title="Minimize Range Radio">&minus;</div>
      </div>
    `;

    this.radioEl.querySelector('[data-sh-open-crew]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openPopover('crew');
    });
    this.radioEl.querySelector('[data-sh-radio-min]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.radioMinimized = true;
      this._renderRadio();
    });
  }

  _renderPopover() {
    if (!this.popoverEl) return;
    const { portal, marketplace } = this._refs();
    const doorOpen = Boolean(portal?.isOpen?.());
    const curLight = (typeof portal?.getLightPreset === 'function' ? portal.getLightPreset() : portal?.lightPreset) || 'midday';

    if (this.activeTab === 'crew') {
      const activeClip = CREW_SHORTS_CATALOG.find((c) => c.id === this.activeVideoId && c.kind === 'video') || CREW_SHORTS_CATALOG[0];
      const cardsHtml = CREW_SHORTS_CATALOG.map((clip) => {
        const isSel = clip.id === activeClip.id && clip.kind === 'video';
        return `
          <button type="button" class="sh-mode-btn ${isSel ? 'active' : ''} ${clip.kind === 'action' ? 'gold-accent' : ''}" data-sh-clip="${clip.id}">
            <span>
              <strong style="display:block;font-size:11.5px;">${cleanText(clip.title)}</strong>
              <span style="display:block;font-size:10px;color:#94a3b8;font-weight:500;margin-top:2px;">${cleanText(clip.blurb)}</span>
            </span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;color:#f4c45a;flex-shrink:0;">${clip.tag}</span>
          </button>
        `;
      }).join('');

      this.popoverEl.innerHTML = `
        <div class="sh-pop-top">
          <div class="sh-pop-tabs">
            <button type="button" class="sh-tab-btn" data-sh-tab="modes">&#9881; Modes &amp; Lab</button>
            <button type="button" class="sh-tab-btn active" data-sh-tab="crew">&#127909; Watch Crew Shorts</button>
          </div>
          <button type="button" class="sh-close-btn" id="sh-pop-close" aria-label="Close Modes and Lab">&times; Close</button>
        </div>

        <div class="sh-video-stage">
          <video id="sh-crew-video" src="${activeClip.src}" poster="./og-preview.jpg" controls playsinline preload="none"></video>
        </div>

        <div class="sh-sec-lbl">Speed-Tac Animated Universe &amp; Live 3D Shorts</div>
        <div class="sh-modes-grid" style="grid-template-columns:1fr;">${cardsHtml}</div>

        <div class="sh-sec-lbl">Bay 02 Crew Roster</div>
        <div class="sh-crew-roster">
          <div class="sh-crew-card">
            <strong>Carl Williams · Founder</strong>
            Machinist &amp; inventor of U.S. Pat. 11,204,208 B1. Cut twin relief channels into 8620 steel so all 30 rounds click home on a closed bolt.
          </div>
          <div class="sh-crew-card">
            <strong>Foreman Tony · Shop Lead</strong>
            Runs the East Spine 5-axis CNC cell, CMM laser tolerances, and ST-208 receiver inspection flights.
          </div>
          <div class="sh-crew-card">
            <strong>Range RSO · Maricopa Line</strong>
            Runs the 90-second zero, 40-target qualification course, crosswind flags, and clear-rifle checks.
          </div>
        </div>
      `;
    } else {
      const lights = [
        { id: 'midday', label: 'Midday' },
        { id: 'dusk', label: 'Dusk' },
        { id: 'dawn', label: 'Dawn' },
        { id: 'overcast', label: 'Overcast' },
      ];
      const lightBtns = lights.map((l) => `
        <button type="button" class="sh-mode-btn ${curLight === l.id ? 'active' : ''}" data-sh-mode="light_${l.id}" style="justify-content:center;text-align:center;">
          ${l.label}
        </button>
      `).join('');

      this.popoverEl.innerHTML = `
        <div class="sh-pop-top">
          <div class="sh-pop-tabs">
            <button type="button" class="sh-tab-btn active" data-sh-tab="modes">&#9881; Modes &amp; Lab</button>
            <button type="button" class="sh-tab-btn" data-sh-tab="crew">&#127909; Watch Crew Shorts</button>
          </div>
          <button type="button" class="sh-close-btn" id="sh-pop-close" aria-label="Close Modes and Lab">&times; Close</button>
        </div>

        <div class="sh-sec-lbl">Range Qualification &amp; Bay 02 Blast Door</div>
        <div class="sh-modes-grid">
          <button type="button" class="sh-mode-btn gold-accent" id="spatial-opt-daily" data-sh-mode="daily_qual" data-spatial-action="daily">
            <span>&#9201; Daily Qual (Holdtrace)</span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;">40 TGT</span>
          </button>
          <button type="button" class="sh-mode-btn" data-sh-mode="zero_train">
            <span>&#127919; 25m Boresight &amp; Zero</span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;">MOA</span>
          </button>
          <button type="button" class="sh-mode-btn ${doorOpen ? 'active' : ''}" id="doors-open-btn" data-sh-mode="blast_door_toggle">
            <span>&#128682; Bay Blast Door</span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;color:${doorOpen ? '#4ade80' : '#f4c45a'};">${doorOpen ? 'OPEN' : 'CLOSED'}</span>
          </button>
          <button type="button" class="sh-mode-btn ${this.tryCardPinned ? 'active' : ''}" data-sh-mode="try_closed_bolt">
            <span>&#128297; Closed-Bolt 30-Rd Card</span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;">PEEL</span>
          </button>
        </div>

        <div class="sh-sec-lbl">Sonoran Desert Time of Day</div>
        <div class="sh-light-grid">${lightBtns}</div>

        <div class="sh-sec-lbl">Engineering Digital Twin &amp; Crew Cinema</div>
        <div class="sh-modes-grid">
          <button type="button" class="sh-mode-btn" data-sh-mode="story_42s">
            <span>&#9654; 42s Radio Film</span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;">AUDIO</span>
          </button>
          <button type="button" class="sh-mode-btn" data-sh-mode="joyride_st208">
            <span>&#128640; ST-208 Joyride</span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;">TONY &amp; CARL</span>
          </button>
          <button type="button" class="sh-mode-btn" data-sh-mode="physics_blueprint">
            <span>&#128300; Physics Blueprint</span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;">68 MS</span>
          </button>
          <button type="button" class="sh-mode-btn" data-sh-mode="stat_provenance">
            <span>&#128202; Stat Provenance</span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;">AUDIT</span>
          </button>
          <button type="button" class="sh-mode-btn" data-sh-mode="optics_guide">
            <span>&#128065; Optics Guide</span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;">4 SIGHTS</span>
          </button>
          <button type="button" class="sh-mode-btn" data-sh-mode="specs_box">
            <span>&#128230; ST2 / ST3 &amp; Box</span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;">SPECS</span>
          </button>
          <button type="button" class="sh-mode-btn" data-sh-mode="free_fly">
            <span>&#128377; Free Fly</span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;">ROAM</span>
          </button>
          <button type="button" class="sh-mode-btn gold-accent" data-sh-open-crew-tab="1">
            <span>&#127909; Crew Videos</span>
            <span style="font-family:var(--mono,monospace);font-size:9.5px;">60 FPS</span>
          </button>
        </div>

        <!-- Hidden-accessible programmatic compatibility hooks for legacy test selectors -->
        <div style="display:none;" aria-hidden="true">
          <button type="button" id="portal-door-header-btn"></button>
          <button type="button" id="armory-market-header-btn"></button>
        </div>
      `;

      this.popoverEl.querySelector('#portal-door-header-btn')?.addEventListener('click', () => {
        this.launchMode('blast_door_toggle');
      });
      this.popoverEl.querySelector('#armory-market-header-btn')?.addEventListener('click', () => {
        if (marketplace?.open) marketplace.open('all');
        else this.goStation('shop');
      });
    }

    this.popoverEl.querySelector('#sh-pop-close')?.addEventListener('click', () => this.closePopover());
    this.popoverEl.querySelectorAll('[data-sh-tab]').forEach((tb) => {
      tb.addEventListener('click', () => {
        this.activeTab = tb.dataset.shTab;
        this._renderPopover();
      });
    });
    this.popoverEl.querySelector('[data-sh-open-crew-tab]')?.addEventListener('click', () => {
      this.activeTab = 'crew';
      this._renderPopover();
    });
    this.popoverEl.querySelectorAll('[data-sh-mode]').forEach((mb) => {
      mb.addEventListener('click', () => {
        this.launchMode(mb.dataset.shMode);
      });
    });
    this.popoverEl.querySelectorAll('[data-sh-clip]').forEach((cb) => {
      cb.addEventListener('click', () => {
        const clip = CREW_SHORTS_CATALOG.find((c) => c.id === cb.dataset.shClip);
        if (!clip) return;
        if (clip.kind === 'action') {
          this.launchMode(clip.actionId);
          return;
        }
        this.activeVideoId = clip.id;
        this._renderPopover();
        const vid = this.popoverEl?.querySelector('#sh-crew-video');
        if (vid) {
          vid.play?.().catch(() => {});
        }
      });
    });
  }

  _hookBuildAndPortalWatchers() {
    const { buildBench } = this._refs();
    if (buildBench && !buildBench.__spatialHubHooked) {
      buildBench.__spatialHubHooked = true;
      const origSetPatch = buildBench.setBuildPatch.bind(buildBench);
      buildBench.setBuildPatch = (patch, opts) => {
        const prevCarrier = buildBench.build?.carrier;
        const res = origSetPatch(patch, opts);
        const nextCarrier = buildBench.build?.carrier;
        if (nextCarrier && nextCarrier !== prevCarrier) {
          if (nextCarrier === 'carrier_speedtac') {
            this.sayRadio('closed_bolt_speedtac');
          } else if (nextCarrier === 'carrier_standard') {
            this.sayRadio('closed_bolt_flat');
          }
        }
        this.sync();
        return res;
      };
    }
  }

  _resolveActiveZone() {
    const { portal, camera } = this._refs();
    if (typeof portal?.getCurrentZone === 'function') {
      const z = portal.getCurrentZone();
      if (z === 'parking_lot' || z === 'bay_vise' || z === 'firing_line') {
        return z;
      }
    }
    if (camera?.position && camera.position.z < -13.0) {
      return 'parking_lot';
    }
    return this.currentStation === 'parking_lot' ? 'parking_lot' : 'bay_vise';
  }

  _discoverCabinAnchorIfNeeded(scene) {
    if (this._cabinSearched || !scene?.traverse) return;
    scene.traverse((obj) => {
      if (this._cabinWorldPos) return;
      if (obj?.name && /SiteOfficeCabin|RangeCabin|CheckInCabin/i.test(obj.name)) {
        const wp = obj.position?.clone?.();
        if (wp && typeof obj.getWorldPosition === 'function') {
          obj.getWorldPosition(wp);
          this._cabinWorldPos = [wp.x, wp.y + 2.4, wp.z];
        }
      }
    });
    if (this._cabinWorldPos) {
      this._cabinSearched = true;
    }
  }

  sync() {
    if (typeof document === 'undefined') return;
    this._rehomePrimaryTestIds();
    const { portal, buildBench, liveRange, dailyRun, marketplace } = this._refs();
    const mpOpen = Boolean(marketplace?.isOpen);
    const bbOpen = Boolean(buildBench?.isOpen);
    document.body.classList.toggle('sh-marketplace-open', mpOpen);
    document.body.classList.toggle('sh-bench-open', bbOpen);

    const doorOpen = Boolean(portal?.isOpen?.());
    if (this._lastDoorOpenState !== null && doorOpen && !this._lastDoorOpenState && !liveRange?.active && !dailyRun?.active) {
      this.sayRadio('blast_door_open');
    }
    this._lastDoorOpenState = doorOpen;

    const zone = this._resolveActiveZone();
    if (this.rootBarEl) {
      this.rootBarEl.querySelector('[data-sh-station="lot"]')?.classList.toggle('active', zone === 'parking_lot' && !bbOpen && !mpOpen);
      this.rootBarEl.querySelector('[data-sh-station="bench"]')?.classList.toggle('active', bbOpen || (zone === 'bay_vise' && !mpOpen && !this.popoverOpen));
      this.rootBarEl.querySelector('[data-sh-station="shop"]')?.classList.toggle('active', mpOpen);
      this.rootBarEl.querySelector('[data-sh-station="more"]')?.classList.toggle('active', this.popoverOpen);
    }
  }

  _startProjectionLoop() {
    if (typeof window === 'undefined') return;
    const step = () => {
      this._updateProjectedPins();
      this._rafId = window.requestAnimationFrame(step);
    };
    this._rafId = window.requestAnimationFrame(step);
  }

  _updateProjectedPins() {
    if (!this.pinsLayerEl || this._preserveLegacyDoors) return;
    const { camera, scene, buildBench, liveRange, dailyRun, marketplace, cw } = this._refs();

    const mpOpen = Boolean(marketplace?.isOpen);
    const bbOpen = Boolean(buildBench?.isOpen);
    if (document.body.classList.contains('sh-marketplace-open') !== mpOpen) {
      document.body.classList.toggle('sh-marketplace-open', mpOpen);
    }
    if (document.body.classList.contains('sh-bench-open') !== bbOpen) {
      document.body.classList.toggle('sh-bench-open', bbOpen);
    }

    const hideAll = Boolean(
      !document.body.classList.contains('spatial-hub-active') ||
      !camera ||
      liveRange?.active ||
      dailyRun?.active ||
      mpOpen ||
      bbOpen ||
      this.popoverOpen ||
      this.tryCardPinned ||
      cw?.storyDirector?.active ||
      cw?.joyride?.active ||
      cw?.iglooAtmos?.scrollModeActive ||
      cw?.marvel?.scopeCamActive ||
      document.body.classList.contains('range-mode-active') ||
      document.body.classList.contains('daily-run-active') ||
      document.getElementById('stat-provenance-modal') ||
      (document.getElementById('optics-learn-modal') && document.getElementById('optics-learn-modal').style.display !== 'none')
    );

    this.pinsLayerEl.classList.toggle('pins-hidden', hideAll);
    if (hideAll) return;

    if (scene) {
      this._discoverCabinAnchorIfNeeded(scene);
    }

    if (!this._projVec && typeof camera.position?.clone === 'function') {
      this._projVec = camera.position.clone();
    }
    if (!this._projVec || typeof this._projVec.project !== 'function') return;

    const zone = this._resolveActiveZone();
    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;
    const isMob = vw <= 820;
    const minY = isMob ? 132 : 84;
    const maxY = isMob ? vh - 118 : vh - 86;
    const padHalfW = isMob ? 116 : 132;
    const minX = padHalfW;
    const maxX = Math.max(padHalfW, vw - padHalfW);

    const placedBoxes = [];
    for (const entry of this.pinEls.values()) {
      const { el, def } = entry;
      if (def.zone !== zone) {
        el.style.display = 'none';
        entry.lastX = null;
        entry.lastY = null;
        continue;
      }
      const [wx, wy, wz] = def.getPos(camera);
      this._projVec.set(wx, wy, wz).project(camera);
      const nx = this._projVec.x;
      const ny = this._projVec.y;
      const nz = this._projVec.z;

      if (nz < -1.0 || nz > 1.0 || Math.abs(nx) > 1.04 || Math.abs(ny) > 1.04) {
        el.style.display = 'none';
        entry.lastX = null;
        entry.lastY = null;
        continue;
      }

      let sx = (nx * 0.5 + 0.5) * vw;
      let sy = (-ny * 0.5 + 0.5) * vh;
      if (sy < minY || sy > maxY || sx < -40 || sx > vw + 40) {
        el.style.display = 'none';
        entry.lastX = null;
        entry.lastY = null;
        continue;
      }
      sx = Math.max(minX, Math.min(maxX, sx));

      // Screen-space de-overlap so two 3D callouts never intercept each other
      for (const prev of placedBoxes) {
        if (Math.abs(sx - prev.x) < 230 && Math.abs(sy - prev.y) < 52) {
          sy = prev.y + 56 <= maxY ? prev.y + 56 : prev.y - 56;
        }
      }
      placedBoxes.push({ x: sx, y: sy });

      el.style.display = 'inline-flex';
      if (entry.lastX == null || entry.lastY == null || Math.hypot(sx - entry.lastX, sy - entry.lastY) > 1.6) {
        entry.lastX = sx;
        entry.lastY = sy;
        el.style.left = `${Math.round(sx)}px`;
        el.style.top = `${Math.round(sy)}px`;
      }
    }
  }
}

export function initSpatialHub(ctx = {}) {
  if (typeof window === 'undefined') return null;
  if (window.SpeedTacSpatialHub instanceof SpatialHubController) {
    window.SpeedTacSpatialHub.updateRefs(ctx);
    if (window.__SPEEDTAC_DEBUG__) window.__SPEEDTAC_DEBUG__.spatialHub = window.SpeedTacSpatialHub;
    if (window.__CLEANSHEET_WORLD__) window.__CLEANSHEET_WORLD__.spatialHub = window.SpeedTacSpatialHub;
    return window.SpeedTacSpatialHub;
  }
  const hub = new SpatialHubController(ctx);
  window.SpeedTacSpatialHub = hub;
  if (window.__SPEEDTAC_DEBUG__) window.__SPEEDTAC_DEBUG__.spatialHub = hub;
  if (window.__CLEANSHEET_WORLD__) window.__CLEANSHEET_WORLD__.spatialHub = hub;
  return hub;
}
