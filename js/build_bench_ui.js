// Speed-Tac Interactive Parts Build Bench & Goal Scoring UI (build_bench_ui.js)
// Data-driven UI rendered directly from parts_catalog.js + sim_math.js.
// Every part and stat displays a [MODELED] badge or Speed-Tac's gold [VERIFIED SLOT] badge.

import {
  BENCH_SLOTS,
  CARRIER_FINISHES,
  TRIGGER_SHOES,
  BARREL_LININGS,
  BUFFERS,
  GAS_SYSTEMS,
  PARTS_BY_ID,
  getPartsForSlot,
  DEFAULT_BUILD,
} from './engine/catalog.js';

import {
  GOAL_PROFILES,
  normalizeBuild,
  evaluateBuildStats,
  evaluatePartGoalImpacts,
} from './engine/index.js';

export class BuildBenchController {
  constructor({ onBuildChange = null, onLaunchRange = null, onFocusSlotCamera = null, onTriggerMagTest = null, onReturnToDoors = null } = {}) {
    this.onBuildChange = onBuildChange;
    this.onLaunchRange = onLaunchRange;
    this.onFocusSlotCamera = onFocusSlotCamera;
    this.onTriggerMagTest = onTriggerMagTest;
    this.onReturnToDoors = onReturnToDoors;

    this.build = normalizeBuild({ ...DEFAULT_BUILD });
    this.previousBuild = normalizeBuild({ ...DEFAULT_BUILD });
    this.stats = evaluateBuildStats(this.build);
    this.previousStats = this.stats;

    this.activeSlot = 'carrier';
    this.isOpen = false;
    this.lastSwapGoalDeltaText = '';

    this.rootEl = null;
    this._injectStyles();
    this._mountDom();
    this.render();
  }

  _injectStyles() {
    if (document.getElementById('build-bench-styles')) return;
    const st = document.createElement('style');
    st.id = 'build-bench-styles';
    st.textContent = `
      #build-bench-dock {
        position: fixed;
        left: 50%;
        bottom: 12px;
        transform: translateX(-50%);
        width: min(1180px, calc(100vw - 24px));
        max-height: calc(100vh - 108px);
        overflow-y: auto;
        z-index: 36;
        background: rgba(9, 13, 21, 0.94);
        border: 1px solid rgba(217, 164, 65, 0.42);
        border-radius: 14px;
        box-shadow: 0 18px 48px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.08);
        backdrop-filter: blur(16px);
        padding: 10px 14px 11px;
        color: #f1f5f9;
        font-family: var(--sans, -apple-system, BlinkMacSystemFont, sans-serif);
        pointer-events: auto;
      }
      #build-bench-dock.hidden { display: none !important; }

      .bb-top-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        padding-bottom: 8px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.10);
      }
      .bb-goal-cluster {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .bb-eyebrow {
        font-family: var(--mono, monospace);
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.08em;
        color: #f4c45a;
        text-transform: uppercase;
        margin-right: 4px;
      }
      .bb-goal-btn {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.14);
        color: #cbd5e1;
        border-radius: 999px;
        padding: 3px 8px;
        font-size: 10.5px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .bb-goal-btn:hover { border-color: rgba(244, 196, 90, 0.55); color: #fff; }
      .bb-goal-btn.active {
        background: linear-gradient(135deg, rgba(244, 196, 90, 0.24), rgba(217, 164, 65, 0.12));
        border-color: #f4c45a;
        color: #fef3c7;
        box-shadow: 0 0 12px rgba(244, 196, 90, 0.22);
      }
      .bb-score-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: rgba(15, 23, 42, 0.9);
        border: 1px solid rgba(56, 214, 245, 0.45);
        border-radius: 999px;
        padding: 3px 11px;
        font-family: var(--mono, monospace);
        font-size: 11.5px;
      }
      .bb-score-num {
        font-size: 14px;
        font-weight: 900;
        color: #4ade80;
      }
      .bb-delta-strip {
        font-family: var(--mono, monospace);
        font-size: 10.5px;
        color: #38d6f5;
      }
      .bb-cta-range {
        background: linear-gradient(135deg, #f4c45a, #d97706);
        color: #090d15;
        border: none;
        border-radius: 999px;
        padding: 6px 15px;
        font-size: 12px;
        font-weight: 900;
        letter-spacing: 0.02em;
        cursor: pointer;
        box-shadow: 0 4px 16px rgba(244, 196, 90, 0.35);
      }
      .bb-cta-range:hover { filter: brightness(1.08); }

      /* Goal Part Impact Row */
      .bb-impact-row {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        padding: 5px 0 6px;
        font-size: 10.5px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.07);
      }
      .bb-impact-chip {
        font-family: var(--mono, monospace);
        font-size: 10px;
        padding: 2px 7px;
        border-radius: 5px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.10);
        color: #cbd5e1;
      }
      .bb-impact-chip.pos { border-color: rgba(74, 222, 128, 0.45); color: #86efac; background: rgba(34, 197, 94, 0.10); }
      .bb-impact-chip.neg { border-color: rgba(248, 113, 113, 0.45); color: #fca5a5; background: rgba(239, 68, 68, 0.10); }

      /* Slot Tabs + Sub-Properties */
      .bb-slot-tabs {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: wrap;
        margin-top: 7px;
      }
      .bb-tabs-left {
        display: flex;
        gap: 5px;
        flex-wrap: wrap;
      }
      .bb-slot-tab {
        background: rgba(18, 25, 38, 0.9);
        border: 1px solid rgba(255, 255, 255, 0.13);
        border-radius: 8px;
        padding: 5px 10px;
        color: #cbd5e1;
        font-size: 11.5px;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .bb-slot-tab span.eq-sub {
        font-family: var(--mono, monospace);
        font-size: 9.5px;
        color: #94a3b8;
        font-weight: 600;
      }
      .bb-slot-tab.active {
        background: rgba(56, 214, 245, 0.14);
        border-color: #38d6f5;
        color: #f8fafc;
      }
      .bb-slot-tab.active span.eq-sub { color: #7dd3fc; }

      .bb-props-bar {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
      }
      .bb-prop-btn {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.14);
        color: #cbd5e1;
        border-radius: 6px;
        padding: 3px 8px;
        font-size: 10.5px;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }
      .bb-prop-btn.active {
        background: rgba(244, 196, 90, 0.18);
        border-color: #f4c45a;
        color: #fef3c7;
      }

      /* Part Cards Grid */
      .bb-cards-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(215px, 1fr));
        gap: 7px;
        margin-top: 7px;
      }
      .bb-part-card {
        text-align: left;
        background: rgba(15, 21, 32, 0.88);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 9px;
        padding: 7px 9px;
        cursor: pointer;
        transition: all 0.14s ease;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .bb-part-card:hover {
        border-color: rgba(56, 214, 245, 0.55);
        background: rgba(20, 29, 44, 0.94);
      }
      .bb-part-card.active {
        border-color: #38d6f5;
        background: linear-gradient(160deg, rgba(56, 214, 245, 0.14), rgba(15, 23, 42, 0.92));
        box-shadow: 0 0 0 1px rgba(56, 214, 245, 0.28);
      }
      .bb-part-card.verified-gold.active {
        border-color: #f4c45a;
        background: linear-gradient(160deg, rgba(244, 196, 90, 0.18), rgba(20, 24, 34, 0.95));
        box-shadow: 0 0 16px rgba(244, 196, 90, 0.22);
      }
      .bb-card-hdr {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .bb-card-title {
        font-size: 12px;
        font-weight: 800;
        color: #f8fafc;
      }
      .bb-card-desc {
        font-size: 10.5px;
        color: #94a3b8;
        line-height: 1.32;
      }
      .bb-card-meta {
        font-family: var(--mono, monospace);
        font-size: 10px;
        color: #7dd3fc;
        margin-top: 2px;
      }

      /* Credibility Badges: MODELED vs Gold VERIFIED SLOT */
      .cred-badge {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        font-family: var(--mono, monospace);
        font-size: 8.5px;
        font-weight: 800;
        letter-spacing: 0.05em;
        padding: 1.5px 5px;
        border-radius: 4px;
        text-transform: uppercase;
        white-space: nowrap;
      }
      .cred-badge.modeled {
        background: rgba(148, 163, 184, 0.14);
        border: 1px solid rgba(148, 163, 184, 0.35);
        color: #cbd5e1;
      }
      .cred-badge.verified {
        background: linear-gradient(135deg, rgba(244, 196, 90, 0.28), rgba(180, 83, 9, 0.28));
        border: 1px solid #f4c45a;
        color: #fef08a;
        box-shadow: 0 0 8px rgba(244, 196, 90, 0.25);
      }

      /* 7-Stat Telemetry Strip */
      .bb-stats-grid {
        display: grid;
        grid-template-columns: repeat(9, minmax(0, 1fr));
        gap: 6px;
        margin-top: 8px;
        padding-top: 7px;
        border-top: 1px solid rgba(255, 255, 255, 0.10);
      }
      @media (max-width: 1020px) {
        .bb-stats-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
      /* P2: Closed-Bolt 30-Round Test First Card inside Build Bench */
      .bb-closedbolt-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 6px;
        padding: 6px 10px;
        border-radius: 10px;
        background: linear-gradient(135deg, rgba(244, 196, 90, 0.12), rgba(15, 23, 42, 0.90));
        border: 1px solid rgba(244, 196, 90, 0.44);
      }
      .bb-cb-left, .bb-cb-right {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .bb-cb-status {
        font-family: var(--mono, monospace);
        font-size: 10px;
        font-weight: 800;
        padding: 2px 8px;
        border-radius: 999px;
      }
      .bb-cb-status.ok { background: rgba(74, 222, 128, 0.18); border: 1px solid rgba(74, 222, 128, 0.5); color: #86efac; }
      .bb-cb-status.blocked { background: rgba(239, 68, 68, 0.18); border: 1px solid rgba(239, 68, 68, 0.55); color: #fca5a5; }

      @media (max-width: 820px), (pointer: coarse) {
        #build-bench-dock {
          bottom: 6px;
          width: calc(100vw - 12px);
          max-height: 70dvh;
          padding: 7px 9px 9px;
          border-radius: 14px;
        }
        .bb-closedbolt-card {
          flex-wrap: nowrap;
          overflow-x: auto;
          scrollbar-width: none;
          padding: 4px 7px;
          margin-top: 4px;
        }
        .bb-closedbolt-card::-webkit-scrollbar { display: none; }
        .bb-cb-left, .bb-cb-right { flex-wrap: nowrap; flex-shrink: 0; }
        .bb-cb-disc { display: none !important; }
        .bb-top-bar {
          gap: 5px;
          padding-bottom: 5px;
          flex-wrap: nowrap;
        }
        .bb-goal-cluster {
          flex-wrap: nowrap;
          overflow-x: auto;
          scrollbar-width: none;
          gap: 4px;
          flex: 1 1 auto;
          min-width: 0;
        }
        .bb-goal-cluster::-webkit-scrollbar,
        .bb-tabs-left::-webkit-scrollbar,
        .bb-props-bar::-webkit-scrollbar { display: none; }
        .bb-goal-cluster .bb-eyebrow,
        .bb-delta-strip,
        .bb-slot-tab span.eq-sub,
        .bb-kbd-hint { display: none !important; }
        .bb-goal-btn, .bb-score-pill { white-space: nowrap; flex-shrink: 0; }
        .bb-impact-row { display: none; }
        .bb-slot-tabs { margin-top: 4px; gap: 4px; }
        .bb-tabs-left, .bb-props-bar {
          flex-wrap: nowrap;
          overflow-x: auto;
          scrollbar-width: none;
          width: 100%;
          gap: 4px;
        }
        .bb-slot-tab, .bb-prop-btn { white-space: nowrap; flex-shrink: 0; }
        .bb-goal-btn, .bb-slot-tab, .bb-cta-range, .bb-prop-chip, #build-bench-dock button {
          min-height: 44px;
          min-width: 44px;
        }
        .bb-part-card {
          min-height: 48px;
          padding: 6px 8px;
          gap: 2px;
        }
        .bb-card-desc {
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
          font-size: 9.8px;
        }
        .bb-card-meta { display: none; }
        .bb-cards-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          gap: 5px !important;
          margin-top: 5px;
        }
      }
      .bb-stat-box {
        background: rgba(13, 19, 30, 0.88);
        border: 1px solid rgba(255, 255, 255, 0.13);
        border-radius: 7px;
        padding: 5px 7px;
        min-height: 44px;
        text-align: left;
        cursor: pointer;
        color: inherit;
        font-family: inherit;
        transition: border-color 0.15s ease, transform 0.12s ease;
      }
      .bb-stat-box:hover, .bb-stat-box:focus-visible {
        border-color: #38d6f5;
        transform: translateY(-1px);
        outline: none;
      }
      .bb-stat-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        font-size: 9.5px;
        color: #94a3b8;
        font-weight: 700;
      }
      .bb-stat-val {
        font-family: var(--mono, monospace);
        font-size: 11.5px;
        font-weight: 800;
        color: #f8fafc;
        margin: 2px 0 3px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bb-bar-bg {
        width: 100%;
        height: 4px;
        border-radius: 99px;
        background: rgba(255, 255, 255, 0.10);
        overflow: hidden;
      }
      .bb-bar-fill {
        height: 100%;
        border-radius: 99px;
        background: linear-gradient(90deg, #38d6f5, #4ade80);
        transition: width 0.22s ease;
      }
    `;
    document.head.appendChild(st);
  }

  _mountDom() {
    const el = document.createElement('section');
    el.id = 'build-bench-dock';
    el.className = 'hidden';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', 'AR-15 Interactive Parts Build Bench');
    for (const ev of ['pointerdown', 'pointerup', 'click', 'wheel']) {
      el.addEventListener(ev, (e) => e.stopPropagation());
    }
    document.body.appendChild(el);
    this.rootEl = el;
  }

  open(slotId = null) {
    if (slotId && BENCH_SLOTS.some((s) => s.id === slotId)) {
      this.activeSlot = slotId;
    }
    this.isOpen = true;
    this.rootEl?.classList.remove('hidden');
    this.render();
    if (slotId && this.onFocusSlotCamera) {
      this.onFocusSlotCamera(this.activeSlot);
    }
  }

  close() {
    this.isOpen = false;
    this.rootEl?.classList.add('hidden');
  }

  toggle(force = null) {
    const next = force !== null ? Boolean(force) : !this.isOpen;
    if (next) this.open();
    else this.close();
    return this.isOpen;
  }

  setBuildPatch(patch, { notify = true, recordPrev = true } = {}) {
    if (recordPrev) {
      this.previousBuild = { ...this.build };
      this.previousStats = this.stats;
    }
    this.build = normalizeBuild({ ...this.build, ...patch });
    this.stats = evaluateBuildStats(this.build);

    // Format per-goal delta summary ("Competition +6 · Precision -2")
    if (recordPrev && this.previousStats) {
      const diffs = [];
      for (const [gid, gdef] of Object.entries(GOAL_PROFILES)) {
        const d = this.stats.goalScores[gid] - this.previousStats.goalScores[gid];
        if (d !== 0) {
          diffs.push(`${gdef.shortName} ${d > 0 ? '+' : ''}${d}`);
        }
      }
      if (diffs.length > 0) {
        this.lastSwapGoalDeltaText = diffs.join(' · ');
      }
    }

    this.render();
    if (notify && this.onBuildChange) {
      this.onBuildChange(this.build, this.stats, this.previousStats);
    }
    return this.stats;
  }

  _badgeHtml(label, customText = '') {
    if (label === 'VERIFIED_RESERVED' || label === 'VERIFIED') {
      return `<span class="cred-badge verified" title="Reserved slot for Speed-Tac verified physical test &amp; CAD telemetry (U.S. Pat. 11,204,208 B1)">★ ${customText || 'VERIFIED SLOT'}</span>`;
    }
    return `<span class="cred-badge modeled" title="Modeled engineering baseline value — upgradeable to manufacturer Verified data">MODELED</span>`;
  }

  _partMetaLine(part) {
    if (part.slot === 'carrier') {
      // Recoil comes from the engine's cycle twin for this carrier in the current build, not a fixed number.
      const asIf = evaluateBuildStats({ ...this.build, carrier: part.id });
      return `${part.weight.toFixed(1)} oz · Seat Interf: ${Math.round(part.seating_interference * 100)}% · Recoil ${asIf.cycle.recoilFactor.toFixed(2)}x · Brass ${asIf.cycle.ejectionClockText}`;
    }
    if (part.slot === 'trigger') {
      return `${part.pull_weight.toFixed(1)} lb · ${part.stages}-Stage · Disturb ${part.disturbance_rel.toFixed(2)}x · Split ${part.split_mult.toFixed(2)}x`;
    }
    if (part.slot === 'optic') {
      const magTxt = part.min_mag !== part.max_mag ? `${part.min_mag}-${part.max_mag}x` : `${part.magnification}x`;
      return `${magTxt} · ${part.weight.toFixed(1)} oz · FOV ${part.fov_deg}°`;
    }
    if (part.slot === 'barrel') {
      return `${part.weight.toFixed(1)} oz · Heat h=${part.heat_profile.toFixed(2)} · MOA ${part.precision_mult.toFixed(2)}x`;
    }
    if (part.slot === 'magazine') {
      return `${part.capacity} rds · ${part.weight.toFixed(1)} oz · Drag ${part.tolerance_drag > 0 ? 'HIGH' : '0 lbf'}`;
    }
    return '';
  }

  _renderSlotPropertiesHtml() {
    const s = this.activeSlot;
    const b = this.build;
    if (s === 'carrier') {
      const finBtns = Object.values(CARRIER_FINISHES).map((fin) => `
        <button class="bb-prop-btn ${b.carrierFinish === fin.id ? 'active' : ''}" data-bb-finish="${fin.id}" title="Life ${fin.life_mult}x · Clean ${fin.cleaning_mult}x">
          <span style="width:9px;height:9px;border-radius:50%;background:${fin.swatch};border:1px solid rgba(255,255,255,0.4);display:inline-block;"></span>
          ${fin.shortName}
        </button>
      `).join('');
      const bufBtns = Object.values(BUFFERS).map((buf) => `
        <button class="bb-prop-btn ${b.buffer === buf.id ? 'active' : ''}" data-bb-buffer="${buf.id}" title="${buf.name} (${buf.weight_oz} oz)">
          ${buf.shortName}
        </button>
      `).join('');
      const lwToggle = b.carrier === 'carrier_lightweight'
        ? `<button class="bb-prop-btn ${b.gasTuned ? 'active' : ''}" id="bb-btn-gastune" title="Adjustable Gas Block tuning for Lightweight Carrier">💨 Gas Tuned: ${b.gasTuned ? 'YES' : 'NO (Overgassed!)'}</button>`
        : '';
      return `<span class="bb-eyebrow" style="color:#94a3b8;">Finish:</span>${finBtns}<span class="bb-eyebrow" style="color:#94a3b8;margin-left:4px;">Buffer:</span>${bufBtns}${lwToggle}`;
    }
    if (s === 'trigger') {
      return `<span class="bb-eyebrow" style="color:#94a3b8;">Shoe:</span>` +
        Object.values(TRIGGER_SHOES).map((sh) => `
          <button class="bb-prop-btn ${b.triggerShoe === sh.id ? 'active' : ''}" data-bb-shoe="${sh.id}">
            ${sh.name} (${sh.disturbance_mult.toFixed(2)}x)
          </button>
        `).join('');
    }
    if (s === 'optic' && b.optic === 'optic_lpvo') {
      const maxM = this.stats.parts.optic.max_mag || 6;
      const presets = maxM <= 6 ? [1, 3, 6] : [1, 4, 8];
      return `<span class="bb-eyebrow" style="color:#94a3b8;">Throw Lever:</span>` +
        presets.map((z) => `
          <button class="bb-prop-btn ${Math.abs(b.lpvoZoom - z) < 0.5 ? 'active' : ''}" data-bb-zoom="${z}">${z}x</button>
        `).join('');
    }
    if (s === 'barrel') {
      const gasBtns = Object.values(GAS_SYSTEMS).map((gs) => `
        <button class="bb-prop-btn ${b.gasSystem === gs.id ? 'active' : ''}" data-bb-gas="${gs.id}" title="${gs.name}">
          ${gs.shortName}
        </button>
      `).join('');
      return `<span class="bb-eyebrow" style="color:#94a3b8;">Bore Lining:</span>` +
        Object.values(BARREL_LININGS).map((ln) => `
          <button class="bb-prop-btn ${b.barrelLining === ln.id ? 'active' : ''}" data-bb-lining="${ln.id}">
            ${ln.name}
          </button>
        `).join('') +
        `<span class="bb-eyebrow" style="color:#94a3b8;margin-left:4px;">Gas:</span>${gasBtns}`;
    }
    if (s === 'magazine') {
      const seat = this.stats.seating;
      return `
        <span style="font-family:var(--mono);font-size:10.5px;color:${seat.latched ? '#4ade80' : '#f87171'};margin-right:6px;">
          ${seat.statusText}
        </span>
        <button class="bb-prop-btn active" id="bb-btn-magtest">👉 Replay Closed-Bolt Seating</button>
      `;
    }
    return '';
  }

  render() {
    if (!this.rootEl) return;
    const st = this.stats;
    const b = this.build;
    const activeGoal = GOAL_PROFILES[b.goal] || GOAL_PROFILES.duty;
    const impacts = evaluatePartGoalImpacts(b, b.goal);

    // Goal pills
    const goalBtnsHtml = Object.values(GOAL_PROFILES).map((g) => `
      <button class="bb-goal-btn ${b.goal === g.id ? 'active' : ''}" data-bb-goal="${g.id}" title="${g.tagline}">
        ${g.icon} ${g.name} <span style="opacity:0.8;font-family:var(--mono);margin-left:3px;">${st.goalScores[g.id]}</span>
      </button>
    `).join('');

    // Part impacts on active goal
    const impactChipsHtml = impacts.map((imp) => {
      const cls = imp.delta > 0 ? 'pos' : (imp.delta < 0 ? 'neg' : '');
      const sign = imp.delta > 0 ? `+${imp.delta}` : `${imp.delta}`;
      return `<span class="bb-impact-chip ${cls}">${imp.partName}: <b>${imp.delta === 0 ? 'baseline' : sign}</b></span>`;
    }).join('');

    // 5 Slot tabs
    const equippedBySlot = {
      carrier: st.parts.carrier.shortName,
      trigger: st.parts.trigger.shortName,
      optic: st.parts.optic.shortName,
      barrel: st.parts.barrel.shortName,
      magazine: st.parts.mag.shortName,
    };
    const slotTabsHtml = BENCH_SLOTS.map((sl) => `
      <button class="bb-slot-tab ${this.activeSlot === sl.id ? 'active' : ''}" data-bb-slot="${sl.id}">
        <span>${sl.icon} ${sl.shortLabel}</span>
        <span class="eq-sub">${equippedBySlot[sl.id]}</span>
      </button>
    `).join('');

    // Cards for active slot
    const slotParts = getPartsForSlot(this.activeSlot);
    const activePartId = b[this.activeSlot];
    const cardsHtml = slotParts.map((p) => {
      const isAct = p.id === activePartId;
      const isVer = p.label === 'VERIFIED_RESERVED' || p.label === 'VERIFIED';
      return `
        <button class="bb-part-card ${isAct ? 'active' : ''} ${isVer ? 'verified-gold' : ''}" data-bb-pick="${p.id}" data-bb-pick-slot="${p.slot}">
          <div class="bb-card-hdr">
            <span class="bb-card-title">${p.shortName}</span>
            ${this._badgeHtml(p.label, isVer ? 'VERIFIED SLOT' : '')}
          </div>
          <div class="bb-card-desc">${p.summary}</div>
          <div class="bb-card-meta">${this._partMetaLine(p)}</div>
        </button>
      `;
    }).join('');

    // 9 Live Stat Boxes (every stat shows real units + 0-100 bar + MODELED / VERIFIED badge!)
    // Badges come from the engine's per-stat labels. Only seating can carry the carrier's label.
    const L = st.labels;
    const seatVal = st.seating.latched
      ? `Seats ${st.seating.roundsSeated}/${st.seating.roundsSeated}`
      : `Stalls ${st.seating.stopPct}%`;
    const cycVal = st.cycle.shortStroke
      ? 'Short stroke'
      : `${st.cycle.cyclicRpm} RPM · ${st.cycle.ejectionClockText}`;
    const cycPct = st.cycle.shortStroke ? 8 : Math.max(10, Math.round(100 - Math.abs(st.cycle.ejectionClock - 3.75) * 34));
    const statItems = [
      { id: 'weight', lbl: 'Weight', val: `${st.weightLb} lb`, title: `${st.weightOz} oz`, pct: st.planeScores.handling, badge: 'MODELED' },
      { id: 'balance', lbl: 'Balance', val: `${st.balanceIn}" fwd`, pct: st.planeScores.handling, badge: 'MODELED' },
      { id: 'recoil', lbl: 'Recoil', val: `${st.recoilIndex}x · ${st.splitTimeSec.toFixed(2)}s`, pct: st.planeScores.recoil, badge: 'MODELED' },
      { id: 'reliability', lbl: 'Reliability', val: `${st.mrbs.toLocaleString()} MRBS`, pct: st.planeScores.reliability, badge: L.reliability },
      { id: 'durability', lbl: 'Durability', val: `${(st.serviceLifeRds / 1000).toFixed(1)}k rds`, pct: st.planeScores.durability, badge: 'MODELED' },
      { id: 'trigger', lbl: 'Trigger', val: `${st.pullWeightLb} lb · ±${st.triggerDisturbanceMoa}'`, pct: st.planeScores.trigger, badge: 'MODELED' },
      { id: 'precision', lbl: 'Precision', val: `${st.coldMoa} MOA · ${st.hitProb300Pct}%`, pct: st.planeScores.accuracy300, badge: 'MODELED' },
      { id: 'reload', lbl: 'Reload', val: seatVal, pct: st.seating.latched ? 100 : st.seating.stopPct * 0.6, badge: L.seating, badgeTxt: 'SLOT' },
      { id: 'cycle', lbl: 'Cycle', val: cycVal, pct: cycPct, badge: L.cycle },
    ];
    const statsHtml = statItems.map((si) => `
      <button type="button" class="bb-stat-box" data-bb-stat="${si.id}" title="Tap to see what ${si.lbl} measures and whether it is MODELED or VERIFIED">
        <div class="bb-stat-top">
          <span>${si.lbl} <span style="opacity:0.65;">ⓘ</span></span>
          ${this._badgeHtml(si.badge, si.badgeTxt || '')}
        </div>
        <div class="bb-stat-val">${si.val}</div>
        <div class="bb-bar-bg"><div class="bb-bar-fill" style="width:${si.pct}%;"></div></div>
      </button>
    `).join('');

    this.rootEl.innerHTML = `
      <div class="bb-top-bar">
        <div class="bb-goal-cluster">
          <span class="bb-eyebrow">🔧 BUILD BENCH · GOAL:</span>
          ${goalBtnsHtml}
          <span class="bb-score-pill" title="${activeGoal.tagline}">
            <span>${activeGoal.shortName} Score:</span>
            <span class="bb-score-num">${st.activeGoalScore}/100</span>
          </span>
          ${this.lastSwapGoalDeltaText ? `<span class="bb-delta-strip">Δ ${this.lastSwapGoalDeltaText}</span>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          <button class="bb-prop-btn" id="bb-btn-doors" title="Return to Three Doors Home">☰ Doors</button>
          <button class="bb-cta-range" id="bb-btn-shoot-range" title="Test this exact rifle build at 25, 100 &amp; 300m!">🎯 Shoot<span class="bb-kbd-hint"> on Live Range [O]</span></button>
          <button class="bb-prop-btn" id="bb-btn-close" style="border-color:rgba(239,68,68,0.5);color:#fca5a5;">× Close</button>
        </div>
      </div>

      <div class="bb-closedbolt-card" id="bb-closed-bolt-card" aria-label="Closed-Bolt 30-Round Magazine Seating Test">
        <div class="bb-cb-left">
          <span class="bb-eyebrow" style="margin:0;">CLOSED-BOLT 30-RD TEST:</span>
          <span class="bb-cb-status ${st.seating.latched ? 'ok' : 'blocked'}">
            ${st.seating.latched ? `CLICK! SEATS ${st.seating.roundsSeated}/${st.seating.roundsSeated}` : `BLOCKED AT ${st.seating.stopPct}%`}
          </span>
          <span class="bb-cb-disc" style="font-family:var(--mono);font-size:9.5px;color:#94a3b8;">Stripped carrier only · Fit depends on your magazine.</span>
        </div>
        <div class="bb-cb-right">
          <button class="bb-prop-btn ${b.carrier === 'carrier_standard' ? 'active' : ''}" id="bb-cb-flat">1 · Flat Carrier</button>
          <button class="bb-prop-btn ${b.carrier === 'carrier_speedtac' ? 'active' : ''}" id="bb-cb-speedtac">2 · Speed-Tac</button>
          <button class="bb-prop-btn active" id="bb-cb-push">👉 Test 30-Rd Push</button>
        </div>
      </div>

      <div class="bb-impact-row">
        <span style="color:#94a3b8;font-weight:700;">Goal Impact vs Mil-Spec:</span>
        ${impactChipsHtml}
      </div>

      <div class="bb-slot-tabs">
        <div class="bb-tabs-left">${slotTabsHtml}</div>
        <div class="bb-props-bar">${this._renderSlotPropertiesHtml()}</div>
      </div>

      <div class="bb-cards-grid">${cardsHtml}</div>

      <div class="bb-stats-grid">${statsHtml}</div>
    `;

    this._bindRenderedEvents();
  }

  _bindRenderedEvents() {
    if (!this.rootEl) return;

    this.rootEl.querySelectorAll('[data-bb-goal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setBuildPatch({ goal: btn.dataset.bbGoal }, { recordPrev: false });
      });
    });

    this.rootEl.querySelectorAll('[data-bb-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeSlot = btn.dataset.bbSlot;
        this.render();
        if (this.onFocusSlotCamera) this.onFocusSlotCamera(this.activeSlot);
      });
    });

    this.rootEl.querySelectorAll('[data-bb-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.dataset.bbPickSlot;
        const partId = btn.dataset.bbPick;
        this.setBuildPatch({ [slot]: partId });
      });
    });

    this.rootEl.querySelectorAll('[data-bb-finish]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setBuildPatch({ carrierFinish: btn.dataset.bbFinish });
      });
    });

    this.rootEl.querySelectorAll('[data-bb-buffer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setBuildPatch({ buffer: btn.dataset.bbBuffer });
      });
    });

    this.rootEl.querySelectorAll('[data-bb-gas]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setBuildPatch({ gasSystem: btn.dataset.bbGas });
      });
    });

    this.rootEl.querySelector('#bb-btn-gastune')?.addEventListener('click', () => {
      this.setBuildPatch({ gasTuned: !this.build.gasTuned });
    });

    this.rootEl.querySelectorAll('[data-bb-shoe]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setBuildPatch({ triggerShoe: btn.dataset.bbShoe });
      });
    });

    this.rootEl.querySelectorAll('[data-bb-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setBuildPatch({ lpvoZoom: Number(btn.dataset.bbZoom) });
      });
    });

    this.rootEl.querySelectorAll('[data-bb-lining]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setBuildPatch({ barrelLining: btn.dataset.bbLining });
      });
    });

    this.rootEl.querySelector('#bb-btn-magtest')?.addEventListener('click', () => {
      if (this.onTriggerMagTest) this.onTriggerMagTest(this.build, this.stats);
    });

    this.rootEl.querySelector('#bb-cb-flat')?.addEventListener('click', () => {
      this.setBuildPatch({ carrier: 'carrier_standard', magazine: 'mag_pmag_30' });
      if (this.onTriggerMagTest) this.onTriggerMagTest(this.build, this.stats);
    });
    this.rootEl.querySelector('#bb-cb-speedtac')?.addEventListener('click', () => {
      this.setBuildPatch({ carrier: 'carrier_speedtac', magazine: 'mag_pmag_30' });
      if (this.onTriggerMagTest) this.onTriggerMagTest(this.build, this.stats);
    });
    this.rootEl.querySelector('#bb-cb-push')?.addEventListener('click', () => {
      if (this.onTriggerMagTest) this.onTriggerMagTest(this.build, this.stats);
    });
    this.rootEl.querySelector('#bb-btn-doors')?.addEventListener('click', () => {
      if (this.onReturnToDoors) this.onReturnToDoors();
      else this.close();
    });

    this.rootEl.querySelector('#bb-btn-shoot-range')?.addEventListener('click', () => {
      if (this.onLaunchRange) this.onLaunchRange(this.build, this.stats);
    });

    this.rootEl.querySelector('#bb-btn-close')?.addEventListener('click', () => {
      this.close();
    });

    this.rootEl.querySelectorAll('[data-bb-stat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.showStatProvenanceModal(btn.dataset.bbStat);
      });
    });
  }

  showStatProvenanceModal(initialStatId = 'reload') {
    const st = this.stats;
    const p = st.parts;
    let curId = initialStatId || 'reload';

    const specs = {
      weight: {
        name: 'Total Rifle Weight',
        val: `${st.weightLb} lb (${st.weightOz} oz)`,
        badge: 'MODELED',
        what: 'Loaded rifle weight including receiver base, barrel contour, optic + mount, carrier, buffer, and loaded magazine.',
        drivers: `${p.barrel.shortName} (${p.barrel.weight} oz) · ${p.optic.shortName} (${p.optic.weight} oz) · ${p.carrier.shortName} (${p.carrier.weight} oz) · ${p.buffer.shortName} (${p.buffer.weight_oz} oz) · ${p.mag.shortName} (${p.mag.weight} oz)`,
        provenance: 'MODELED from published component weights. Speed-Tac and a standard M16-cut carrier share identical modeled mass (11.5 oz) until physical production lot weigh-ins are logged.',
      },
      balance: {
        name: 'Center of Gravity (Forward of Grip)',
        val: `${st.balanceIn}" forward`,
        badge: 'MODELED',
        what: 'Moment-arm balance point ahead of the pistol grip. Nose-heavy barrels steady the sight picture briefly on rest, but tire your support arm faster in long offhand strings.',
        drivers: `${p.barrel.shortName} (@ +${p.barrel.position}") · ${p.optic.shortName} (@ +${p.optic.position}") · ${p.buffer.shortName} (@ -6.5")`,
        provenance: 'MODELED via 1D torque balance across every mounted component.',
      },
      recoil: {
        name: 'Felt Recoil & Split Floor',
        val: `${st.recoilIndex}x recoil · ${st.splitTimeSec.toFixed(2)}s split floor`,
        badge: 'MODELED',
        what: 'Muzzle rise impulse and minimum recovery time between aimed shots, driven by reciprocating mass, gas drive, buffer impact energy, and trigger reset.',
        drivers: `${p.carrier.shortName} · ${p.buffer.shortName} · ${p.gasSystem.shortName} · Buffer hit ${st.cycle.bufferImpactJ} J · ${p.trigger.shortName}`,
        provenance: 'MODELED by the internal cycle twin (js/engine/cycle.js). Speed-Tac gets zero recoil advantage over a standard carrier.',
      },
      reliability: {
        name: 'Mean Rounds Between Stoppages (MRBS)',
        val: `${st.mrbs.toLocaleString()} MRBS`,
        badge: st.labels.reliability,
        what: 'Expected rounds before a feed, extraction, or cycle stoppage under normal fouling, penalized if reciprocating velocity falls near the short-stroke margin.',
        drivers: `${p.carrier.shortName} (${p.finish.shortName}) · ${p.mag.shortName} · ${p.barrel.shortName} · ${p.gasSystem.shortName}`,
        provenance: 'MODELED from component stoppage rates and cycle-margin physics. Triggers and optics do not move mechanical reliability unless specified.',
      },
      durability: {
        name: 'Estimated Service Life',
        val: `${st.serviceLifeRds.toLocaleString()} rounds`,
        badge: 'MODELED',
        what: 'System service life limited by the fastest-wearing subsystem (throat erosion, carrier finish wear, extractor/lug stress, or magazine feed lips).',
        drivers: `${p.barrel.shortName} (${p.lining.name}) · ${p.carrier.shortName} (${p.finish.shortName}) · ${p.mag.shortName}`,
        provenance: 'MODELED engineering wear curve. Marked MODELED until instrumented endurance firing logs replace it.',
      },
      trigger: {
        name: 'Trigger Pull & Break Disturbance',
        val: `${st.pullWeightLb} lb · ±${st.triggerDisturbanceMoa} MOA`,
        badge: 'MODELED',
        what: 'How much angular sight disturbance the sear break introduces right as the hammer falls, scaled by pull weight, two-stage take-up, and curved vs flat shoe leverage.',
        drivers: `${p.trigger.name} (${p.shoe.name} shoe)`,
        provenance: 'MODELED from pull weight and sear geometry. Directly nudges every shot on the Live Range.',
      },
      precision: {
        name: 'Cold Mechanical Dispersion & 300m Hit %',
        val: `${st.coldMoa} MOA · ${st.hitProb300Pct}% @ 300m`,
        badge: 'MODELED',
        what: '5-shot extreme spread from a cold barrel plus modeled hit probability on the 300-meter silhouette given your optic magnification, trigger break, and barrel harmonics.',
        drivers: `${p.barrel.shortName} (${p.lining.name}, h=${st.heatProfile.toFixed(2)}) · ${p.optic.shortName} (${st.activeMag.toFixed(1)}x)`,
        provenance: 'MODELED via Gaussian dispersion + G1 5.56 external ballistics.',
      },
      reload: {
        name: 'Closed-Bolt Magazine Seating',
        val: st.seating.latched ? `Seats ${st.seating.roundsSeated}/${st.seating.roundsSeated} cleanly` : `Stalls at ${st.seating.stopPct}% (+1.65s retry)`,
        badge: st.labels.seating,
        what: 'Whether a fully loaded magazine compresses its top round far enough past the bolt carrier underside on a closed bolt for the magazine catch to click home.',
        drivers: `${p.carrier.name} (interference ${Math.round(p.carrier.seating_interference * 100)}%) + ${p.mag.name} (${p.mag.capacity} rds)`,
        provenance: st.labels.seating === 'VERIFIED_RESERVED'
          ? '★ VERIFIED SLOT (RESERVED): U.S. Pat. 11,204,208 B1 Dual-Relief underside geometry by Carl Williams. Reserved for physical force-gauge & CAD telemetry. Stripped carrier only — fit depends on your magazine. Speed-Tac receives ZERO advantage on any other stat.'
          : 'MODELED closed-bolt spring stack interference.',
      },
      cycle: {
        name: 'Internal Cycle Twin & Ejection Clock',
        val: st.cycle.shortStroke ? 'SHORT STROKE' : `${st.cycle.cyclicRpm} RPM · Brass @ ${st.cycle.ejectionClockText}`,
        badge: st.labels.cycle,
        what: '68 ms gas-port blowdown, bolt unlock residual pressure, carrier launch speed, buffer impact velocity, cyclic rate, and brass ejection clock direction.',
        drivers: `${p.gasSystem.shortName} · ${p.carrier.shortName} · ${p.buffer.shortName} · Unlock ${st.cycle.unlockMs} ms (${st.cycle.residualPsi} psi)`,
        provenance: 'MODELED physics twin (js/engine/cycle.js) driving both the 3D cutaway rifle and range brass ejection.',
      },
    };

    document.getElementById('stat-provenance-modal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'stat-provenance-modal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:64;background:rgba(4,7,14,0.84);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:12px;';
    for (const ev of ['pointerdown', 'pointerup', 'click']) modal.addEventListener(ev, (e) => e.stopPropagation());
    document.body.appendChild(modal);

    const draw = () => {
      const sp = specs[curId] || specs.reload;
      const pills = Object.entries(specs).map(([k, v]) => {
        const isVer = v.badge === 'VERIFIED_RESERVED' || v.badge === 'VERIFIED';
        const act = k === curId;
        return `<button type="button" data-prov-pick="${k}" style="min-height:44px;padding:6px 11px;border-radius:9px;border:1px solid ${act ? (isVer ? '#f4c45a' : '#38d6f5') : 'rgba(255,255,255,0.16)'};background:${act ? 'rgba(56,214,245,0.16)' : 'rgba(15,23,42,0.88)'};color:${isVer ? '#fef08a' : '#f8fafc'};font-weight:800;font-size:11.5px;cursor:pointer;">${isVer ? '★ ' : ''}${k.charAt(0).toUpperCase() + k.slice(1)}</button>`;
      }).join('');

      modal.innerHTML = `
        <div style="width:min(740px,96vw);max-height:90dvh;overflow-y:auto;background:rgba(9,13,22,0.98);border:1px solid rgba(56,214,245,0.48);border-radius:16px;padding:16px 18px;color:#f8fafc;box-shadow:0 24px 64px rgba(0,0,0,0.9);font-family:var(--sans,system-ui);box-sizing:border-box;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <div>
              <div style="font-family:var(--mono,monospace);font-size:10px;font-weight:800;color:#38d6f5;letter-spacing:0.08em;">9-STAT ENGINE PROVENANCE · HONEST MATH AUDIT</div>
              <div style="font-size:18px;font-weight:900;margin-top:2px;">Tap Any Stat to Inspect Formula Drivers &amp; Source</div>
            </div>
            <button id="prov-btn-close" style="min-height:44px;min-width:44px;padding:6px 12px;border-radius:9px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:#fff;font-weight:800;cursor:pointer;">&times; Close</button>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;">${pills}</div>

          <div style="margin-top:12px;background:rgba(15,23,42,0.92);border:1px solid ${sp.badge === 'VERIFIED_RESERVED' ? '#f4c45a' : 'rgba(148,163,184,0.32)'};border-radius:12px;padding:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div style="font-size:16px;font-weight:900;color:#f8fafc;">${sp.name}</div>
              ${this._badgeHtml(sp.badge, sp.badge === 'VERIFIED_RESERVED' ? 'VERIFIED SLOT' : '')}
            </div>
            <div style="font-family:var(--mono,monospace);font-size:20px;font-weight:900;color:#fef08a;margin-top:6px;">${sp.val}</div>
            <div style="font-size:12.5px;color:#e2e8f0;line-height:1.48;margin-top:8px;"><b>What it is:</b> ${sp.what}</div>
            <div style="font-size:12px;color:#7dd3fc;line-height:1.45;margin-top:8px;font-family:var(--mono,monospace);"><b>Equipped inputs:</b> ${sp.drivers}</div>
            <div style="font-size:12px;color:#cbd5e1;line-height:1.48;margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.1);"><b>Provenance (${sp.badge === 'VERIFIED_RESERVED' ? 'VERIFIED SLOT' : 'MODELED'}):</b> ${sp.provenance}</div>
          </div>
        </div>
      `;
      modal.querySelector('#prov-btn-close')?.addEventListener('click', () => modal.remove());
      modal.querySelectorAll('[data-prov-pick]').forEach((b) => {
        b.addEventListener('click', () => {
          curId = b.dataset.provPick;
          draw();
        });
      });
    };
    draw();
  }
}
