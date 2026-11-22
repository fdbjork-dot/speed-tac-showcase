// Speed-Tac Unified 38.0s 6-Act Showcase Director (Interior Two-Spine Obsidian Hall)
// Drives continuous interior CatmullRomCurve3 camera choreography across West Proving Spine & East Manufacturing Spine.
// U.S. Pat. 11,204,208 B1 • "Fit depends on your magazine."

import * as THREE from '../vendor/three.module.js';
import { HALL_BOUNDS } from './world.js';

export const SHOWCASE_TOTAL_SEC = 38.0;

export const SHOWCASE_ACTS = [
  { id: 'act1', num: 'ACT 01', label: '1·Macro', t0: 0.0, t1: 5.2, jump: 1.8, title: 'Engraved 5.56mm Ballistics & Bolt Macro', sub: 'Laser-Etched Copper Projectile (5.56 NATO · 62GR · ST-208) & Annealed Brass Headstamp' },
  { id: 'act2', num: 'ACT 02', label: '2·FCG', t0: 5.2, t1: 9.2, jump: 6.4, title: 'Intricate FCG Pin Insertion & 8 Cycles of Function', sub: 'Hammer/Trigger & Retaining Cotter Pin Assembly · Full 8-Cycle Cutaway Kinematics' },
  { id: 'act3', num: 'ACT 03', label: '3·Pre-Cut', t0: 9.2, t1: 16.5, jump: 12.6, title: 'Pre-Cut Flat BCG: Differential Magazine Compatibility', sub: '28-Rd USGI Seats Cleanly vs. 30-Rd USGI / PMAG M3 / Lancer Stack Bind & Double-Feed' },
  { id: 'act4', num: 'ACT 04', label: '4·CNC Cut', t0: 16.5, t1: 23.5, jump: 19.6, title: '5-Axis Dual-Relief Cut (-0.100") & Reliable Cycling', sub: '4-Flute TiAlN End-Mill Carves Twin Relief Pockets · All 4 Magazines Seat at 18.6 lbs' },
  { id: 'act5', num: 'ACT 05', label: '5·East Line', t0: 23.5, t1: 31.5, jump: 26.8, title: 'East Manufacturing Spine: Cells E1–E4 Automation', sub: '5-Axis Trunnion CNC · 6-Axis Robotic Pin Assembly · Hydraulic Staking · ±0.0005" Laser CMM' },
  { id: 'act6', num: 'ACT 06', label: '6·Hall', t0: 31.5, t1: 38.0, jump: 35.0, title: 'SPEED-TAC  •  PATENTED DUAL-RELIEF BOLT CARRIER', sub: 'U.S. Pat. 11,204,208 B1  •  "Fit depends on your magazine."' },
];

// All keyframes strictly inside enclosed hall bounds:
// X in [-11.5, +18.5], Z in [-12.5, +17.5], Y in [0.4, 7.8]
// West Spine Proving Pedestal centered at (0.0, 2.40, 6.2)
// East Spine Cells E1..E4 centered at (7.5, 1.35, +7.8 / +2.6 / -2.6 / -7.8)
const KEYFRAMES = [
  // Act 1 (0.0..5.2s): 100mm Macro Engraved 5.56mm Copper Projectile & Brass Flank (-X open cutaway side)
  { t: 0.0,  pos: [-1.26, 2.34, 6.96], look: [0.00, 2.22, 6.92], fov: 34 },
  { t: 1.4,  pos: [-1.30, 2.36, 7.18], look: [0.00, 2.24, 7.14], fov: 34 },
  { t: 2.8,  pos: [-1.32, 2.40, 7.42], look: [0.00, 2.28, 7.38], fov: 34 },
  { t: 4.5,  pos: [-1.34, 2.42, 7.60], look: [0.00, 2.32, 7.56], fov: 35 },
  // Transition to Act 2 FCG Pin Insertion (t=5.2..6.6s)
  { t: 5.2,  pos: [-1.72, 2.16, 6.12], look: [0.00, 2.02, 6.18], fov: 42 },
  // Act 2 (5.2..9.2s): FCG Pin Insertion & 8 Cycles of Function
  { t: 6.4,  pos: [-1.76, 2.15, 6.22], look: [0.00, 2.04, 6.26], fov: 43 },
  { t: 9.0,  pos: [-2.05, 2.32, 6.65], look: [0.00, 2.22, 6.35], fov: 45 },
  // Act 3 (9.2..16.5s): Pre-Cut Flat BCG — Differential Magazine Compatibility (0.48 Hz)
  { t: 10.8, pos: [-2.32, 2.08, 7.12], look: [0.00, 2.02, 6.58], fov: 46 },
  { t: 13.6, pos: [-2.25, 2.18, 6.05], look: [0.00, 2.02, 6.58], fov: 45 },
  { t: 16.2, pos: [-2.28, 2.08, 7.12], look: [0.00, 2.02, 6.58], fov: 44 },
  // Act 4 (16.5..23.5s): Upright 5-Axis CNC Dual-Relief Cut & Post-Cut Reliable Cycling (0.45 Hz)
  { t: 16.9,  pos: [-2.85, 2.62, 7.76], look: [-0.80, 2.52, 6.40], fov: 46 },
  { t: 17.85, pos: [-2.88, 2.62, 7.75], look: [-0.80, 2.52, 6.38], fov: 46 },
  { t: 18.9,  pos: [-2.84, 2.60, 7.72], look: [-0.78, 2.52, 6.42], fov: 46 },
  { t: 20.8, pos: [-2.25, 2.08, 7.15], look: [0.00, 2.02, 6.58], fov: 44 },
  { t: 22.2, pos: [-2.15, 2.18, 7.25], look: [0.00, 2.02, 6.58], fov: 44 },
  { t: 22.9, pos: [-0.90, 3.45, 11.20], look: [2.80, 1.90, 7.40], fov: 46 },
  { t: 23.6, pos: [3.20, 3.10, 10.60], look: [6.80, 1.45, 7.80], fov: 48 },
  // Act 5 (23.5..31.5s): East Spine Living Automation — Paired Entry/Dwell per Cell (oblique 3/4 framing along transfer bed)
  // Cell E1 (Z=+7.8): 5-Axis Trunnion + Inverted CAD BCG + 4-Flute End-Mill + Swarf
  { t: 24.0, pos: [5.65, 1.64, 8.45],  look: [7.78, 1.32, 7.80],  fov: 37 },
  { t: 25.3, pos: [5.65, 1.58, 7.15],  look: [7.80, 1.30, 7.80],  fov: 37 },
  // Cell E2 (Z=+2.6): 6-Axis Robot + CAD BCG Cam/Firing/Cotter Pin & FCG Pin Insertion
  { t: 25.8, pos: [5.62, 1.64, 3.40],  look: [7.46, 1.24, 2.72],  fov: 37 },
  { t: 27.1, pos: [5.62, 1.58, 1.95],  look: [7.46, 1.24, 2.66],  fov: 37 },
  // Cell E3 (Z=-2.6): Hydraulic Gas-Key Staking + Galvo Fiber-Laser + 6-Axis Robot
  { t: 27.6,  pos: [5.68, 1.64, -1.78], look: [7.44, 1.12, -2.28], fov: 37 },
  { t: 28.25, pos: [5.78, 1.62, -2.50], look: [7.46, 1.15, -2.58], fov: 37 },
  { t: 28.9,  pos: [5.68, 1.58, -3.22], look: [7.44, 1.12, -2.92], fov: 37 },
  // Cell E4 (Z=-7.8): Sweeping CMM Laser + Vernier Caliper + Readout + 4-Lane Proof Bank
  { t: 29.4, pos: [5.55, 1.66, -6.95], look: [7.58, 1.14, -7.68], fov: 39 },
  { t: 30.8, pos: [5.55, 1.68, -8.35], look: [7.60, 1.14, -7.76], fov: 39 },
  // Act 6 (31.5..38.0s): Smooth Center-Aisle Pullback & Two-Spine Hall Finale
  { t: 32.0, pos: [4.55, 2.85, -3.20], look: [3.75, 1.70, 2.50],  fov: 48 },
  { t: 34.5, pos: [3.85, 4.45, 13.80], look: [3.60, 1.75, 1.20],  fov: 50 },
  { t: 38.0, pos: [3.80, 4.60, 15.50], look: [3.50, 1.80, 0.00],  fov: 50 },
];

function lerp(a, b, k) {
  return a + (b - a) * k;
}

function clampInsideHall(v) {
  v.x = Math.max(HALL_BOUNDS.camMinX, Math.min(HALL_BOUNDS.camMaxX, v.x));
  v.y = Math.max(HALL_BOUNDS.camMinY, Math.min(HALL_BOUNDS.camMaxY, v.y));
  v.z = Math.max(HALL_BOUNDS.camMinZ, Math.min(HALL_BOUNDS.camMaxZ, v.z));
  return v;
}

function wrapLines(ctx, text, maxW, maxLines = 2) {
  if (ctx.measureText(text).width <= maxW) return [text];
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(cand).width <= maxW || !cur) {
      cur = cand;
    } else {
      lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (lines.length < maxLines && cur) {
    const usedCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
    const rest = words.slice(usedCount).join(' ');
    lines.push(rest || cur);
  }
  return lines;
}

export class PowersOfTenDirector {
  constructor({ scene, camera, renderer, composer, world, params, onStateChange = null }) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.composer = composer;
    this.world = world;
    this.params = params || new URLSearchParams();
    this.onStateChange = onStateChange;

    this.cinemaMode = this.params.get('scale_cinema') === '1';
    this.captureMode = this.params.get('capture') === '1';
    this.capW = this.captureMode ? Math.max(320, parseInt(this.params.get('w') || '1920', 10)) : (window.innerWidth || 1920);
    this.capH = this.captureMode ? Math.max(320, parseInt(this.params.get('h') || '1080', 10)) : (window.innerHeight || 1080);
    this.captureFps = Math.max(24, Math.min(60, parseInt(this.params.get('fps') || '60', 10)));
    this.portraitMode = this.params.get('portrait') === '1' || (this.capH > this.capW);

    this.active = this.cinemaMode;
    this.playing = this.cinemaMode;
    this.loop = false;
    this.t = 0;
    this.currentLookTarget = new THREE.Vector3(0, 2.36, 6.72);
    this.currentFocusDist = 1.05;

    this._posCurve = null;
    this._lookCurve = null;
    this._overlayCanvas = null;
    this._overlayCtx = null;
    this._compositeCanvas = null;
    this._compositeCtx = null;
    this._interactiveUi = null;

    this._initSplines();
    this._initOverlayCanvas();
    if (!this.cinemaMode) {
      this._initInteractiveRailUi();
    } else {
      this._prepCinemaStage();
    }
  }

  _initSplines() {
    const posPts = KEYFRAMES.map((k) => {
      const p = new THREE.Vector3(...k.pos);
      const l = new THREE.Vector3(...k.look);
      if (this.portraitMode) {
        const pullMult = k.t < 23.5 ? 1.15 : 1.08;
        p.sub(l).multiplyScalar(pullMult).add(l);
      }
      return clampInsideHall(p);
    });
    this._posCurve = new THREE.CatmullRomCurve3(posPts, false, 'centripetal', 0.35);
    this._lookCurve = new THREE.CatmullRomCurve3(
      KEYFRAMES.map((k) => new THREE.Vector3(...k.look)),
      false,
      'centripetal',
      0.35
    );
  }

  _initOverlayCanvas() {
    const c = document.createElement('canvas');
    c.id = 'showcase-cinema-overlay';
    c.width = this.capW;
    c.height = this.capH;
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:25;';
    if (!this.cinemaMode) c.style.display = 'none';
    document.body.appendChild(c);
    this._overlayCanvas = c;
    this._overlayCtx = c.getContext('2d');

    this._compositeCanvas = document.createElement('canvas');
    this._compositeCanvas.width = this.capW;
    this._compositeCanvas.height = this.capH;
    this._compositeCtx = this._compositeCanvas.getContext('2d');
  }

  _prepCinemaStage() {
    this.camera.far = 180;
    this.camera.updateProjectionMatrix();
    const hudTop = document.getElementById('hud-top');
    const hudBot = document.getElementById('hud-bottom');
    const toast = document.getElementById('lore-toast');
    if (hudTop) hudTop.style.display = 'none';
    if (hudBot) hudBot.style.display = 'none';
    if (toast) toast.style.display = 'none';
    if (this.renderer && this.composer) {
      this.renderer.setSize(this.capW, this.capH, false);
      this.composer.setSize(this.capW, this.capH);
      this.camera.aspect = this.capW / this.capH;
      this.camera.updateProjectionMatrix();
    }
    this._applyFrameState(0);
  }

  _initInteractiveRailUi() {
    const box = document.createElement('div');
    box.id = 'v13-scale-rail';
    box.style.cssText = [
      'position:fixed;left:50%;bottom:50px;transform:translateX(-50%);z-index:28;',
      'display:none;align-items:center;gap:7px;padding:7px 14px;border-radius:12px;',
      'background:rgba(10,13,19,0.92);backdrop-filter:blur(12px);',
      'border:1px solid rgba(217,164,65,0.45);box-shadow:0 12px 32px rgba(0,0,0,0.65);',
      'font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-size:11.5px;color:#f1f5f9;',
    ].join('');

    const actButtonsHtml = SHOWCASE_ACTS.map(
      (a) => `<button class="hud-btn showcase-act-btn" data-act-jump="${a.jump}" style="padding:4px 8px;font-size:11px;">${a.label}</button>`
    ).join('');

    box.innerHTML = `
      <button id="showcase-play" class="hud-btn active" style="padding:4px 10px;">▶ Fly</button>
      <input id="showcase-scrub" type="range" min="0" max="38" step="0.05" value="0" style="width:165px;accent-color:#d9a441;" />
      <span id="showcase-act-lbl" style="font-family:ui-monospace,monospace;font-size:11px;color:#d9a441;min-width:138px;">ACT 01 · Macro</span>
      ${actButtonsHtml}
      <button id="showcase-close" class="hud-btn" style="padding:4px 8px;">✕</button>
    `;
    document.body.appendChild(box);
    this._interactiveUi = box;

    const scrub = box.querySelector('#showcase-scrub');
    const playBtn = box.querySelector('#showcase-play');

    playBtn.addEventListener('click', () => {
      this.playing = !this.playing;
      playBtn.textContent = this.playing ? '⏸ Pause' : '▶ Fly';
      playBtn.classList.toggle('active', this.playing);
    });

    scrub.addEventListener('input', () => {
      this.playing = false;
      playBtn.textContent = '▶ Fly';
      playBtn.classList.remove('active');
      this.setShowcaseTime(Number(scrub.value));
    });

    for (const btn of box.querySelectorAll('.showcase-act-btn')) {
      btn.addEventListener('click', () => {
        this.active = true;
        this.playing = false;
        playBtn.textContent = '▶ Fly';
        playBtn.classList.remove('active');
        this.setShowcaseTime(Number(btn.dataset.actJump));
      });
    }

    box.querySelector('#showcase-close').addEventListener('click', () => this.toggleRail(false));
  }

  toggleRail(forceState = null) {
    this.active = forceState !== null ? Boolean(forceState) : !this.active;
    if (this._interactiveUi) {
      this._interactiveUi.style.display = this.active ? 'flex' : 'none';
    }
    const ar = this.world?.arCycle3D;
    if (!this.active) {
      this.playing = false;
      if (ar && typeof ar.setShowcaseTime === 'function') {
        ar.setShowcaseTime(null);
      }
      this.camera.fov = 50;
      this.camera.near = 0.06;
      this.camera.far = 160;
      this.camera.updateProjectionMatrix();
    } else {
      this.camera.far = 180;
      this.camera.updateProjectionMatrix();
      if (!this.cinemaMode) {
        this.playing = true;
        const pBtn = this._interactiveUi?.querySelector('#showcase-play');
        if (pBtn) {
          pBtn.textContent = '⏸ Pause';
          pBtn.classList.add('active');
        }
      }
      this._applyFrameState(this.t);
    }
    if (this.onStateChange) this.onStateChange(this.active, this.t);
    return this.active;
  }

  setShowcaseTime(tSec) {
    if (tSec == null) {
      this.toggleRail(false);
      return;
    }
    this.active = true;
    this.t = Math.max(0, Math.min(SHOWCASE_TOTAL_SEC, Number(tSec)));
    if (this._interactiveUi) {
      this._interactiveUi.style.display = 'flex';
    }
    this._applyFrameState(this.t);
    if (this.onStateChange) this.onStateChange(this.active, this.t);
  }

  getShowcaseTime() {
    return this.active ? this.t : null;
  }

  getActAt(t) {
    for (const act of SHOWCASE_ACTS) {
      if (t <= act.t1) return act;
    }
    return SHOWCASE_ACTS[SHOWCASE_ACTS.length - 1];
  }

  _timeToSplineU(t) {
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      const k0 = KEYFRAMES[i];
      const k1 = KEYFRAMES[i + 1];
      if (t <= k1.t) {
        const segLen = Math.max(1e-4, k1.t - k0.t);
        const f = Math.max(0, Math.min(1, (t - k0.t) / segLen));
        const s = f * f * (3 - 2 * f);
        return (i + lerp(f, s, 0.45)) / (KEYFRAMES.length - 1);
      }
    }
    return 1.0;
  }

  _fovAt(t) {
    let fov = KEYFRAMES[KEYFRAMES.length - 1].fov;
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      const k0 = KEYFRAMES[i];
      const k1 = KEYFRAMES[i + 1];
      if (t <= k1.t) {
        const f = (t - k0.t) / Math.max(1e-4, k1.t - k0.t);
        fov = lerp(k0.fov, k1.fov, f * f * (3 - 2 * f));
        break;
      }
    }
    if (this.portraitMode) fov = Math.min(72, fov + 14);
    return fov;
  }

  _applyFrameState(t) {
    const uSpline = this._timeToSplineU(t);
    const pos = clampInsideHall(this._posCurve.getPoint(uSpline));
    const look = this._lookCurve.getPoint(uSpline);
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
    this.currentLookTarget.copy(look);
    this.currentFocusDist = Math.max(0.15, pos.distanceTo(look));
    this.camera.fov = this._fovAt(t);
    this.camera.near = 0.04;
    this.camera.far = 180;
    this.camera.updateProjectionMatrix();

    // Drive ARLiveCycle3D deterministically on the unified 38.0s 6-Act timeline
    const ar = this.world?.arCycle3D;
    if (ar) {
      if (typeof ar.setShowcaseTime === 'function') {
        ar.setShowcaseTime(t);
      } else {
        // Fallback for pre-contract builds
        if (t < 9.2) {
          ar.setVariant?.('speedtac');
          ar.setXRay?.(t >= 2.0 && t <= 7.8);
        } else if (t < 16.5) {
          ar.setXRay?.(false);
          ar.setVariant?.('flat');
        } else if (t < 23.5) {
          ar.setXRay?.(false);
          ar.setVariant?.('speedtac');
        } else {
          ar.setXRay?.(t >= 33.0 && t <= 36.0);
          ar.setVariant?.('speedtac');
        }
      }
    }

    const act = this.getActAt(t);
    if (this._interactiveUi) {
      const sc = this._interactiveUi.querySelector('#showcase-scrub');
      const lb = this._interactiveUi.querySelector('#showcase-act-lbl');
      if (sc && document.activeElement !== sc) sc.value = t.toFixed(2);
      if (lb) lb.textContent = `${act.num} · ${act.label.split('·')[1] || act.label} (${t.toFixed(1)}s)`;
      for (const b of this._interactiveUi.querySelectorAll('.showcase-act-btn')) {
        const j = Number(b.dataset.actJump);
        b.classList.toggle('active', j >= act.t0 && j <= act.t1);
      }
    }
  }

  update(dt) {
    if (!this.active) return false;
    if (this.playing) {
      this.t += dt;
      if (this.t >= SHOWCASE_TOTAL_SEC) {
        if (this.loop) {
          this.t = 0;
        } else {
          this.t = SHOWCASE_TOTAL_SEC;
          this.playing = false;
          const pBtn = this._interactiveUi?.querySelector('#showcase-play');
          if (pBtn) {
            pBtn.textContent = '▶ Fly';
            pBtn.classList.remove('active');
          }
        }
      }
    }
    this._applyFrameState(this.t);
    return true;
  }

  composite() {
    if (!this.cinemaMode || !this._overlayCtx) return;
    if (!this.captureMode && (this._overlayCanvas.width !== window.innerWidth || this._overlayCanvas.height !== window.innerHeight)) {
      this._overlayCanvas.width = window.innerWidth;
      this._overlayCanvas.height = window.innerHeight;
      this.portraitMode = window.innerHeight > window.innerWidth;
    }

    const ctx = this._overlayCtx;
    const W = this._overlayCanvas.width;
    const H = this._overlayCanvas.height;
    const S = this.portraitMode ? (W / 720) : (H / 720);
    ctx.clearRect(0, 0, W, H);

    // Subtle radial optical cinema vignette
    const vig = ctx.createRadialGradient(
      W * 0.5, H * 0.5, Math.min(W, H) * 0.34,
      W * 0.5, H * 0.5, Math.hypot(W, H) * 0.56
    );
    vig.addColorStop(0, 'rgba(5,7,11,0)');
    vig.addColorStop(1, 'rgba(5,7,11,0.32)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    const botGradH = this.portraitMode ? 225 * S : 112 * S;
    const botG = ctx.createLinearGradient(0, H - botGradH, 0, H);
    botG.addColorStop(0, 'rgba(7,9,14,0)');
    botG.addColorStop(1, 'rgba(7,9,14,0.84)');
    ctx.fillStyle = botG;
    ctx.fillRect(0, H - botGradH, W, botGradH);

    const t = this.t;
    const act = this.getActAt(t);
    const arTel = this.world?.arCycle3D?.getTelemetry?.() || null;
    const eastTel = this.world?.eastSpine?.getTelemetry?.() || null;

    ctx.save();
    const bx = 22 * S;
    const by = 18 * S;
    const bh = 32 * S;
    const expFont = `700 ${Math.round(12.5 * S)}px ui-monospace, SFMono-Regular, monospace`;
    const zoneFont = `600 ${Math.round((this.portraitMode ? 11 : 11.8) * S)}px system-ui, -apple-system, sans-serif`;

    const badgeTitle = act.title.toUpperCase();
    ctx.font = expFont;
    const expW = ctx.measureText(act.num).width;
    ctx.font = zoneFont;
    const zoneW = ctx.measureText(badgeTitle).width;
    const bw = Math.min(W - 44 * S, 36 * S + expW + zoneW + 22 * S);

    ctx.fillStyle = 'rgba(11,14,20,0.82)';
    ctx.strokeStyle = 'rgba(217,164,65,0.55)';
    ctx.lineWidth = 1.2 * S;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 10 * S);
    ctx.fill();
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = expFont;
    ctx.fillStyle = '#d9a441';
    ctx.fillText(act.num, bx + 14 * S, by + bh * 0.5);

    ctx.font = zoneFont;
    ctx.fillStyle = '#eef2f6';
    ctx.fillText(badgeTitle, bx + 14 * S + expW + 12 * S, by + bh * 0.5, bw - (28 * S + expW));

    // Right Telemetry Pill
    let pillTxt = 'U.S. PAT. 11,204,208 B1 · +0.100" DUAL-RELIEF';
    let pillCol = '#d9a441';
    if (t >= 5.2 && t < 9.2 && arTel) {
      pillTxt = `CYCLE: ${(arTel.cycleName || '8-CYCLE').toUpperCase()} · PINS ${arTel.fcgPinsSeated ? 'LOCKED' : 'INSERTING'}`;
      pillCol = '#38d6f5';
    } else if (t >= 9.2 && t < 16.5) {
      const ok = /PASS|WORKS/i.test(arTel?.magCompatStatus || '');
      pillTxt = arTel
        ? `${(arTel.magId || '').toUpperCase()} · ${arTel.magCompatStatus} · ${(arTel.seatingForceLbs ?? 74.8).toFixed(1)} LBS`
        : 'PRE-CUT FLAT BCG: 28-RD WORKS / 30-RD BIND (74.8 LBS)';
      pillCol = ok ? '#4ade80' : '#ef4444';
    } else if (t >= 16.5 && t < 23.5) {
      pillTxt = 'SPEED-TAC +0.100" CUT · ALL 4 MAGS SEAT (18.6 LBS)';
      pillCol = '#4ade80';
    } else if (t >= 23.5 && t < 31.5) {
      pillTxt = eastTel?.toleranceReadout || 'CMM METROLOGY ±0.0005" · +0.100" VERIFIED';
      pillCol = '#38d6f5';
    }

    const pFont = `700 ${Math.round(11 * S)}px ui-monospace, SFMono-Regular, monospace`;
    ctx.font = pFont;
    const pTw = ctx.measureText(pillTxt).width;
    const pw = Math.min(W - 44 * S, pTw + 36 * S);
    const pillY = this.portraitMode ? by + bh + 10 * S : by;
    const px = this.portraitMode ? bx : (W - bx - pw);

    ctx.fillStyle = 'rgba(11,14,20,0.84)';
    ctx.strokeStyle = pillCol;
    ctx.beginPath();
    ctx.roundRect(px, pillY, pw, bh, 10 * S);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pillCol;
    ctx.beginPath();
    ctx.arc(px + 14 * S, pillY + bh * 0.5, 4 * S, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.fillText(pillTxt, px + 24 * S, pillY + bh * 0.5, pw - 32 * S);

    // Bottom act title & subtitle
    const fadeIn = act.t0 === 0.0 ? 1.0 : Math.min(1.0, (t - act.t0) / 0.30);
    const fadeOut = act.t1 >= SHOWCASE_TOTAL_SEC ? 1.0 : Math.min(1.0, (act.t1 - t) / 0.30);
    const capAlpha = Math.max(0.0, Math.min(1.0, Math.min(fadeIn, fadeOut)));

    const bottomPad = this.portraitMode ? 150 * S : 30 * S;
    const maxTextW = W - (this.portraitMode ? 72 * S : 120 * S);
    const titleFont = `700 ${Math.round((this.portraitMode ? 17.5 : 21) * S)}px system-ui, -apple-system, sans-serif`;
    const subFont = `500 ${Math.round((this.portraitMode ? 12 : 13.5) * S)}px ui-monospace, SFMono-Regular, monospace`;

    ctx.globalAlpha = capAlpha;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.88)';
    ctx.shadowBlur = 10 * S;

    ctx.font = subFont;
    const subLines = this.portraitMode ? wrapLines(ctx, act.sub, maxTextW, 2) : [act.sub];
    const subLineH = 18 * S;
    let curY = H - bottomPad - (subLines.length - 1) * subLineH;
    ctx.fillStyle = 'rgba(226,232,240,0.94)';
    for (let i = subLines.length - 1; i >= 0; i--) {
      ctx.fillText(subLines[i], W * 0.5, curY, maxTextW);
      curY -= subLineH;
    }

    curY -= 11 * S;
    ctx.font = titleFont;
    const titleLines = this.portraitMode ? wrapLines(ctx, act.title, maxTextW, 2) : [act.title];
    const titleLineH = 24 * S;
    ctx.fillStyle = t >= 31.5 ? '#d9a441' : '#f8fafc';
    for (let i = titleLines.length - 1; i >= 0; i--) {
      ctx.fillText(titleLines[i], W * 0.5, curY, maxTextW);
      curY -= titleLineH;
    }

    ctx.restore();
  }

  async runHeadlessCapture(stepFrameFn) {
    this.active = true;
    this.playing = false;
    this.cinemaMode = true;
    this._prepCinemaStage();

    await new Promise((r) => setTimeout(r, 350));

    const totalFrames = Math.round(SHOWCASE_TOTAL_SEC * this.captureFps);
    const dt = 1.0 / this.captureFps;
    const glCanvas = this.renderer.domElement;

    for (let i = 0; i < totalFrames; i++) {
      this.t = i * dt;
      this._applyFrameState(this.t);
      stepFrameFn(dt);

      this._compositeCtx.drawImage(glCanvas, 0, 0, this.capW, this.capH);
      this._compositeCtx.drawImage(this._overlayCanvas, 0, 0, this.capW, this.capH);

      const blob = await new Promise((res) => this._compositeCanvas.toBlob(res, 'image/jpeg', 0.93));
      await fetch(`/frame?i=${i}`, { method: 'POST', body: blob });
    }

    await fetch('/capture-done', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        frames: totalFrames,
        duration: SHOWCASE_TOTAL_SEC,
        width: this.capW,
        height: this.capH,
        fps: this.captureFps,
        ok: true,
      }),
    });
  }
}
