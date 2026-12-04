// Zero Range UI (Table IV style: boresight, 25 m group and zero, confirm at distance).
// Owns the 25 m paper target, the setup card and the "walk downrange" group card.
// All zero math lives in js/engine/zero.js. This file draws and wires buttons only.
import * as THREE from '../../vendor/three.module.js';
import {
  ZERO,
  ZERO_SCHEMES,
  perfectZero,
  unzeroedState,
  applyBoresight,
  applyClicks,
  zeroShiftMoa,
  zeroErrorMoa,
  analyzeZeroGroup,
  scoreZero,
  moaToInchesAtZero,
} from '../engine/index.js';

const MOA_TO_RAD = (Math.PI / 180) / 60;
const STORE_KEY = 'speedtac.zero.v1';
const Z_DIST = 21.0; // scene units from the eye to the paper; size is set by true angle

const SHARPIE_COLORS = [
  { name: 'Red',    hex: '#dc2626', fill: 'rgba(220,38,38,0.12)' },
  { name: 'Blue',   hex: '#2563eb', fill: 'rgba(37,99,235,0.12)' },
  { name: 'Green',  hex: '#16a34a', fill: 'rgba(22,163,74,0.12)' },
  { name: 'Purple', hex: '#9333ea', fill: 'rgba(147,51,234,0.12)' },
  { name: 'Orange', hex: '#ea580c', fill: 'rgba(234,88,12,0.12)' },
];

function drawZeroSilhouette(g, cx, cy, ppm) {
  // Scaled M4/M16A2-style 25m -> 300m head-and-shoulders aiming silhouette (~6.2 MOA W x 10.2 MOA H)
  const sw = ppm * 3.1;
  const sh = ppm * 5.2;
  g.save();
  g.fillStyle = '#252c23';
  g.beginPath();
  g.moveTo(cx - sw, cy + sh * 0.88);
  g.lineTo(cx + sw, cy + sh * 0.88);
  g.lineTo(cx + sw * 0.94, cy + sh * 0.14);
  g.quadraticCurveTo(cx + sw * 0.72, cy - sh * 0.18, cx + sw * 0.44, cy - sh * 0.24);
  g.lineTo(cx + sw * 0.40, cy - sh * 0.70);
  g.quadraticCurveTo(cx + sw * 0.24, cy - sh * 0.96, cx, cy - sh * 0.96);
  g.quadraticCurveTo(cx - sw * 0.24, cy - sh * 0.96, cx - sw * 0.40, cy - sh * 0.70);
  g.lineTo(cx - sw * 0.44, cy - sh * 0.24);
  g.quadraticCurveTo(cx - sw * 0.72, cy - sh * 0.18, cx - sw * 0.94, cy + sh * 0.14);
  g.closePath();
  g.fill();

  // Crisp white center-of-mass crosshairs inside silhouette
  g.strokeStyle = 'rgba(244, 241, 232, 0.92)';
  g.lineWidth = Math.max(1.4, ppm * 0.14);
  const cr = ppm * 1.15;
  g.beginPath();
  g.moveTo(cx - cr, cy); g.lineTo(cx + cr, cy);
  g.moveTo(cx, cy - cr); g.lineTo(cx, cy + cr);
  g.stroke();
  g.restore();
}

function makePaperTexture() {
  const c = document.createElement('canvas');
  c.width = 496; c.height = 640;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, c.width, c.height);
  const ppm = c.width / (ZERO.paper_half_width_moa * 2);
  for (let i = -20; i <= 20; i++) {
    const x = c.width / 2 + i * ppm;
    const y = c.height / 2 + i * ppm;
    g.strokeStyle = i % 5 === 0 ? 'rgba(30,30,30,0.42)' : 'rgba(40,40,40,0.20)';
    g.lineWidth = i % 5 === 0 ? 1.6 : 1.0;
    if (x >= 0 && x <= c.width) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.height); g.stroke(); }
    if (y >= 0 && y <= c.height) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); }
  }
  drawZeroSilhouette(g, c.width / 2, c.height / 2, ppm);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ZeroRangeUI {
  constructor(lr) {
    this.lr = lr;
    this.active = false;
    this.zeros = this._load();        // optic id -> zero state the player built
    this.pending = { x: 0, y: 0 };    // clicks dialed on the card, not yet applied
    this._attempt = 0;
    this._groupHistory = [];          // colored Sharpie group walk history for current zero session
    this._buildPaperTarget();
    this._mountModal();
  }

  _playGerberTurretClick() {
    try {
      navigator.vibrate?.(6);
      const ctx = this.lr?.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const gain = ctx.createGain();
      o1.type = 'triangle';
      o2.type = 'square';
      o1.frequency.setValueAtTime(3120, now);
      o1.frequency.exponentialRampToValueAtTime(2180, now + 0.018);
      o2.frequency.setValueAtTime(4850, now);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
      o1.connect(gain); o2.connect(gain); gain.connect(ctx.destination);
      o1.start(now); o2.start(now);
      o1.stop(now + 0.024); o2.stop(now + 0.024);
    } catch (_) {}
  }

  _playTowerPaChime(mode = 'cold') {
    try {
      const ctx = this.lr?.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const notes = mode === 'cold' ? [740, 554] : [554, 740];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + idx * 0.14);
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1150, now);
        bp.Q.value = 2.4; // bullhorn PA speaker timbre
        g.gain.setValueAtTime(0.09, now + idx * 0.14);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.16);
        osc.connect(bp); bp.connect(g); g.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.17);
      });
    } catch (_) {}
  }

  // ---- state -------------------------------------------------------------
  _load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (_) { return {}; }
  }
  _save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.zeros)); } catch (_) { /* storage is optional */ }
  }
  zeroFor(stats) {
    return this.zeros[stats.parts.optic.id] || perfectZero(stats);
  }
  _set(stats, zero) {
    this.zeros[stats.parts.optic.id] = zero;
    this._save();
  }
  shiftFor(stats) {
    return zeroShiftMoa(this.zeroFor(stats), stats);
  }
  // Vertical shift of the zero SCHEME alone, so the reticle hold marks match the zero in use.
  idealShiftY(stats) {
    const z = this.zeroFor(stats);
    return zeroShiftMoa({ ...z, errorXMoa: 0, errorYMoa: 0, clicksX: 0, clicksY: 0 }, stats).y;
  }
  statusText(stats) {
    const z = this.zeroFor(stats);
    const name = ZERO_SCHEMES[z.scheme].shortName;
    if (z.factory) return `Factory ${name}`;
    return z.confirmed ? `Your ${name} · ${scoreZero(z)}/100` : `NOT ZEROED (${name})`;
  }

  // ---- 3D paper target ----------------------------------------------------
  _buildPaperTarget() {
    const lr = this.lr;
    const ar = lr.world?.arCycle3D;
    const eyeZ = (ar?.boltFaceZ ?? 7.65) - 3.36;
    const sightY = (ar?.boreY ?? 2.40) + 0.96;
    const halfW = Z_DIST * Math.tan(ZERO.paper_half_width_moa * MOA_TO_RAD);
    const halfH = Z_DIST * Math.tan(ZERO.paper_half_height_moa * MOA_TO_RAD);
    const grp = new THREE.Group();
    grp.name = 'ZeroRange_25m_Target';
    grp.visible = false;
    const backer = new THREE.Mesh(
      new THREE.PlaneGeometry(halfW * 3.2, halfH * 3.0),
      new THREE.MeshBasicMaterial({ color: 0x8a6a45, side: THREE.DoubleSide })
    );
    backer.position.set(0, sightY, eyeZ + Z_DIST + 0.01);
    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(halfW * 2, halfH * 2),
      new THREE.MeshBasicMaterial({ map: makePaperTexture(), side: THREE.DoubleSide })
    );
    paper.position.set(0, sightY, eyeZ + Z_DIST);
    paper.rotation.y = Math.PI; // face the shooter
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 0.25, sightY, halfW * 0.25),
      new THREE.MeshBasicMaterial({ color: 0x5b4630 })
    );
    post.position.set(0, sightY / 2 - halfH, eyeZ + Z_DIST + 0.03);
    grp.add(backer, paper, post);
    lr.corridorGroup?.add(grp);
    this.group = grp;
    // Shape the node like a Live Range target node so the shared shot code can use it.
    this.node = {
      def: { id: 'zero25m', distanceYd: ZERO.distance_yd, plateRadiusIn: 4.0, zDistFromEye: Z_DIST, label: '25 M ZERO' },
      yawRad: 0,
      worldRadius: halfW * 0.12,
      worldPos: new THREE.Vector3(0, sightY, eyeZ + Z_DIST),
      swingAngle: 0, swingVel: 0,
      platePivot: new THREE.Group(),
    };
  }

  // ---- mode switching -----------------------------------------------------
  open() {
    const { stats } = this.lr.getBuildAndStats();
    const z = this.zeroFor(stats);
    if (z.factory || z.confirmed) this._showSetupCard(stats, z);
    else this._enterRange();
  }

  _enterRange() {
    const lr = this.lr;
    this.active = true;
    this.pending = { x: 0, y: 0 };
    this.group.visible = true;
    for (const n of lr.targetNodes) n.group.visible = false;
    lr.userYawRad = 0; lr.userPitchRad = 0;
    lr.hudEl?.querySelectorAll('[data-lr-lane]').forEach((b) => b.classList.remove('active'));
    lr.hudEl?.querySelector('#lr-btn-zero')?.classList.add('active');
    this.modal.classList.add('hidden');
    lr._reticleKey = '';
    lr.barrelHeat = 0; // walking downrange to read the target lets the barrel cool
    lr.startNewString();
    this._playTowerPaChime('hot');
    lr._showShotBanner?.('📢 TOWER PA — LINE IS HOT: Supported sandbag position · Fire 5-round zero group', true);
  }

  leave() {
    if (!this.active) return;
    this.active = false;
    this.group.visible = false;
    for (const n of this.lr.targetNodes) n.group.visible = true;
    this.lr.hudEl?.querySelector('#lr-btn-zero')?.classList.remove('active');
    this.modal.classList.add('hidden');
    this.lr._reticleKey = '';
  }

  // ---- cards --------------------------------------------------------------
  _mountModal() {
    const m = document.createElement('div');
    m.id = 'zero-range-modal';
    m.className = 'hidden';
    m.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(3,5,10,0.72);';
    const st = document.createElement('style');
    st.textContent = `
      #zero-range-modal.hidden { display: none !important; }
      .zr-card { width: min(860px, calc(100vw - 16px)); max-height: calc(100dvh - 16px); overflow-y: auto; -webkit-overflow-scrolling: touch; background: rgba(9,13,21,0.97);
        border: 1px solid rgba(217,164,65,0.5); border-radius: 14px; padding: 14px 16px; color: #e2e8f0; font-family: var(--sans, system-ui); box-sizing: border-box; }
      .zr-eyebrow { font-family: var(--mono, monospace); font-size: 10.5px; font-weight: 800; color: #f4c45a; letter-spacing: .04em; }
      .zr-row { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 8px; align-items: flex-start; }
      .zr-col { flex: 1 1 260px; min-width: 0; }
      .zr-btn { background: rgba(13,19,30,.92); color: #e2e8f0; border: 1px solid rgba(255,255,255,.20); border-radius: 9px; min-height: 44px; min-width: 44px; padding: 8px 13px; font-weight: 800; font-size: 12.5px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
      .zr-btn:hover { border-color: #f4c45a; }
      .zr-btn.primary { background: linear-gradient(180deg,#f4c45a,#d9a441); color: #111; border-color: #f4c45a; }
      .zr-btn.sel { border-color: #38d6f5; color: #7dd3fc; }
      .zr-kv { font-family: var(--mono, monospace); font-size: 11.5px; line-height: 1.55; }
      .zr-kv b { color: #f4c45a; }
      .zr-dial { display: flex; align-items: center; gap: 8px; margin-top: 6px; font-family: var(--mono, monospace); font-size: 12px; }
      .zr-dial span.v { min-width: 112px; text-align: center; font-weight: 800; color: #7dd3fc; }
      .zr-note { font-size: 11.5px; color: #94a3b8; margin-top: 6px; line-height: 1.42; }
      #zr-target { width: 340px; max-width: 100%; height: auto; aspect-ratio: 1 / 1; border-radius: 8px; display: block; }
      @media (max-width: 680px) {
        .zr-card { padding: 10px 12px; }
        .zr-row { gap: 8px; margin-top: 6px; }
        #zr-target { width: min(196px, calc(100vw - 44px)); margin: 0 auto; }
        .zr-kv { font-size: 11px; line-height: 1.4; }
        .zr-note { font-size: 10.5px; margin-top: 4px; }
      }
    `;
    document.head.appendChild(st);
    document.body.appendChild(m);
    this.modal = m;
  }

  _showSetupCard(stats, current) {
    let scheme = current.factory ? 'battlesight_300' : current.scheme;
    const draw = () => {
      this.modal.innerHTML = `
        <div class="zr-card" role="dialog" aria-label="Zero Range setup">
          <div class="zr-eyebrow">ZERO RANGE · 25 M GROUP AND ZERO · <span style="color:#94a3b8">MODELED</span></div>
          <h3 style="font-size:19px;font-weight:900;margin:4px 0 2px;">Zero your ${stats.parts.optic.shortName}</h3>
          <div class="zr-note">A new optic does not shoot where it points. Boresight to get on paper, fire 5-round groups at 25 meters,
            adjust the sights until the group sits on the zero mark, then confirm at distance. You have ${ZERO.round_budget} rounds.
            Every click on this optic moves the impact ${stats.parts.optic.click_moa} MOA.</div>
          <div class="zr-row">
            <div class="zr-col">
              <div class="zr-eyebrow">1 · PICK A ZERO</div>
              <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap;">
                ${Object.values(ZERO_SCHEMES).map((s) => `<button class="zr-btn ${s.id === scheme ? 'sel' : ''}" data-zr-scheme="${s.id}">${s.name}</button>`).join('')}
              </div>
              <div class="zr-note">${scheme === 'battlesight_300'
                ? 'Point of aim equals point of impact at 300. Hold center out to 300; rounds print a little high in between.'
                : 'Point of aim equals point of impact at 50 and again near 200. Flat out to 200; hold over at 300.'}</div>
            </div>
            <div class="zr-col">
              <div class="zr-eyebrow">2 · START</div>
              <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap;">
                <button class="zr-btn primary" data-zr-start="bore">Boresight, then shoot</button>
                <button class="zr-btn" data-zr-start="skip">Skip boresight</button>
              </div>
              <div class="zr-note">Skipping the boresight is allowed. You may not hit the paper.</div>
              ${current.factory ? '' : `<div class="zr-note">Current: ${this.statusText(stats)}. Starting again replaces it.</div>`}
            </div>
          </div>
          <div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:rgba(15,23,42,0.88);border:1px dashed rgba(56,214,245,0.42);">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="zr-eyebrow" style="color:#38d6f5;">🎖️ QUALIFICATION: COMING NEXT</span>
              <span style="font-family:var(--mono,monospace);font-size:10px;color:#94a3b8;">40 EXPOSURES · 4×10 MAGAZINES · 50–300m POP-UP LANES</span>
            </div>
            <div class="zr-note" style="margin-top:4px;">
              Zero your optic here first. Timed pop-up silhouette exposures across prone unsupported, prone supported, kneeling, and standing supported (23 Marksman / 30 Sharpshooter / 36 Expert public standard) plug straight into your saved zero next.
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;margin-top:12px;"><button class="zr-btn" data-zr-cancel>Cancel</button></div>
        </div>`;
      this.modal.querySelectorAll('[data-zr-scheme]').forEach((b) => b.addEventListener('click', () => { scheme = b.dataset.zrScheme; draw(); }));
      this.modal.querySelectorAll('[data-zr-start]').forEach((b) => b.addEventListener('click', () => {
        this._attempt += 1;
        this._groupHistory = [];
        let z = unzeroedState(stats, scheme, `attempt${this._attempt}-${Date.now() % 100000}`);
        if (b.dataset.zrStart === 'bore') z = applyBoresight(z);
        this._set(stats, z);
        this._enterRange();
      }));
      this.modal.querySelector('[data-zr-cancel]')?.addEventListener('click', () => this.modal.classList.add('hidden'));
    };
    draw();
    this.modal.classList.remove('hidden');
  }

  // Called by the Live Range when a 5-round group is complete.
  showGroupCard() {
    const lr = this.lr;
    const { stats } = lr.getBuildAndStats();
    let zero = this.zeroFor(stats);
    zero = { ...zero, roundsFired: zero.roundsFired + lr.shots.length, groupsFired: zero.groupsFired + 1 };
    const a = analyzeZeroGroup(lr.shots, zero, stats);
    if (a.zeroed) zero = { ...zero, confirmed: true };
    this._set(stats, zero);
    this.pending = { x: a.recommend.clicksX, y: a.recommend.clicksY };
    const shots = lr.shots.map((s) => ({ x: s.impactXMoa, y: s.impactYMoa }));
    if (zero.groupsFired === 1) this._groupHistory = [];
    const curSharpie = SHARPIE_COLORS[(zero.groupsFired - 1) % SHARPIE_COLORS.length];
    this._groupHistory.push({
      groupNum: zero.groupsFired,
      sharpie: curSharpie,
      shots,
      readable: a.readable,
      centerXMoa: a.centerXMoa,
      centerYMoa: a.centerYMoa,
      groupMoa: a.groupMoa,
    });
    this._playTowerPaChime('cold');

    const outOfAmmo = !a.zeroed && zero.roundsFired >= ZERO.round_budget;
    const dirX = (v) => (v > 0 ? 'LEFT' : 'RIGHT');
    const dirY = (v) => (v > 0 ? 'UP' : 'DOWN');
    const describe = (v, pos, neg) => (Math.abs(v) < 0.05 ? 'on' : `${Math.abs(v).toFixed(1)} MOA ${v > 0 ? pos : neg}`);
    const looseGroup = a.readable && a.groupMoa > 4.8;

    const draw = () => {
      const p = this.pending;
      const sharpieLegend = this._groupHistory.map((gh) =>
        `<span style="display:inline-flex;align-items:center;gap:4px;font-family:var(--mono,monospace);font-size:10px;color:${gh.sharpie.hex};font-weight:800;">● G${gh.groupNum} (${gh.sharpie.name})</span>`
      ).join(' · ');

      const ncoLine = !a.readable
        ? `🪖 <b>NCO Coach:</b> Not enough holes on paper — boresight first so we aren't burning your 25-round allotment into the berm.`
        : a.zeroed
          ? `🪖 <b>NCO Coach:</b> ${a.inInner}/${a.shots} inside the 4-MOA circle — circle it in ${curSharpie.name} Sharpie, log your clicks, and confirm on steel!`
          : looseGroup
            ? `🪖 <b>NCO Coach:</b> ${a.groupMoa} MOA is loose — don't chase flyers with your Gerber. Settle handguard into the sandbag, plant mag baseplate, exhale, and squeeze straight.`
            : `🪖 <b>NCO Coach:</b> Good ${a.groupMoa} MOA group (circled in ${curSharpie.name} Sharpie). Dial Gerber clicks (${zero.clickMoa} MOA/click) to walk it onto the 4-MOA circle.`;

      this.modal.innerHTML = `
        <div class="zr-card" role="dialog" aria-label="Zero target">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:4px 8px;margin-bottom:5px;border-radius:7px;background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.42);font-family:var(--mono,monospace);font-size:10px;color:#fde68a;font-weight:800;">
            <span>📢 TOWER PA · COLD LINE — Personnel downrange circling targets (hands off weapons)</span>
            <span>${sharpieLegend}</span>
          </div>
          <div class="zr-eyebrow">ZERO RANGE · GROUP ${zero.groupsFired} · ROUNDS ${zero.roundsFired} / ${ZERO.round_budget} · <span style="color:#94a3b8">MODELED</span></div>
          <h3 style="font-size:17px;font-weight:900;margin:3px 0 0;color:${a.zeroed ? '#4ade80' : '#e2e8f0'};">${a.verdict}</h3>
          <div class="zr-row">
            <div class="zr-col" style="flex:0 0 auto;width:auto;"><canvas id="zr-target" width="400" height="400"></canvas></div>
            <div class="zr-col">
              <div class="zr-kv">
                ${a.readable ? `
                Group center: <b>${describe(a.offXMoa, 'left', 'right')}</b>, <b>${describe(a.offYMoa, 'high', 'low')}</b> of mark (${a.offInches}" @ 25 m)<br>
                Group size: <b>${a.groupMoa} MOA</b> (${moaToInchesAtZero(a.groupMoa).toFixed(2)}") · Rings: <b>${a.inInner}/${a.shots}</b> (4') · <b>${a.inOuter}/${a.shots}</b> (6')<br>
                Paper: <b>${a.onPaper}/${a.shots}</b> · Optic: <b>${zero.clickMoa} MOA/click</b> (1 sq = ${(1 / zero.clickMoa).toFixed(1)} clicks)` : `Holes on paper: <b>${a.onPaper} / ${a.shots}</b>`}
              </div>
              <div style="margin-top:6px;padding:6px 9px;border-radius:8px;background:${looseGroup ? 'rgba(239,68,68,0.12)' : 'rgba(56,214,245,0.10)'};border:1px solid ${looseGroup ? 'rgba(239,68,68,0.42)' : 'rgba(56,214,245,0.34)'};font-size:11px;line-height:1.38;color:#e2e8f0;">
                ${ncoLine}
              </div>
              ${a.zeroed ? `
                <div class="zr-note">Zero score <b style="color:#f4c45a;">${scoreZero(zero)} / 100</b>. Saved to this optic for Steel Run &amp; 300m confirmation.</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
                  <button class="zr-btn primary" data-zr-act="confirm300">Confirm at 300 yd</button>
                  <button class="zr-btn" data-zr-act="confirm100">Confirm at 100 yd</button>
                  <button class="zr-btn" data-zr-act="again">Fire another group</button>
                </div>` : outOfAmmo ? `
                <div class="zr-note" style="color:#fca5a5;">Out of ammunition. Start over to draw another ${ZERO.round_budget} rounds.</div>
                <div style="display:flex;gap:8px;margin-top:8px;"><button class="zr-btn primary" data-zr-act="restart">Start over</button></div>` : `
                ${a.readable ? `
                <div class="zr-eyebrow" style="margin-top:8px;">🔧 GERBER / TURRET CLICKS (move impacts onto mark)</div>
                <div class="zr-dial"><button class="zr-btn" data-zr-dial="y-">↓ Down</button><span class="v">${p.y === 0 ? 'ELEV 0' : `${dirY(p.y)} ${Math.abs(p.y)} clk`}</span><button class="zr-btn" data-zr-dial="y+">↑ Up</button></div>
                <div class="zr-dial"><button class="zr-btn" data-zr-dial="x-">→ Right</button><span class="v">${p.x === 0 ? 'WIND 0' : `${dirX(p.x)} ${Math.abs(p.x)} clk`}</span><button class="zr-btn" data-zr-dial="x+">← Left</button></div>` : ''}
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
                  <button class="zr-btn primary" data-zr-act="apply">${a.readable ? 'Apply clicks & fire next group' : 'Fire again'}</button>
                  ${zero.boresighted ? '' : '<button class="zr-btn" data-zr-act="bore">Boresight now</button>'}
                  <button class="zr-btn" data-zr-act="bench">Bench</button>
                </div>`}
              ${a.zeroed || outOfAmmo ? `<div style="display:flex;gap:8px;margin-top:8px;"><button class="zr-btn" data-zr-act="bench">Back to bench</button></div>` : ''}
            </div>
          </div>
        </div>`;
      this._drawTarget(this.modal.querySelector('#zr-target'), shots, a);
      this.modal.querySelectorAll('[data-zr-dial]').forEach((b) => b.addEventListener('click', () => {
        const [axis, sign] = b.dataset.zrDial.split('');
        this.pending[axis] += sign === '+' ? 1 : -1;
        this._playGerberTurretClick();
        draw();
      }));
      this.modal.querySelectorAll('[data-zr-act]').forEach((b) => b.addEventListener('click', () => {
        if (b.dataset.zrAct === 'apply' && (this.pending.x !== 0 || this.pending.y !== 0)) {
          this._playGerberTurretClick();
        }
        this._act(b.dataset.zrAct, stats, a);
      }));
    };
    draw();
    this.modal.classList.remove('hidden');
  }

  _act(action, stats, analysis) {
    const lr = this.lr;
    let zero = this.zeroFor(stats);
    if (action === 'apply') {
      if (analysis.readable) zero = applyClicks(zero, this.pending.x, this.pending.y);
      this._set(stats, zero);
      this._enterRange();
    } else if (action === 'bore') {
      this._set(stats, applyBoresight(zero));
      this._enterRange();
    } else if (action === 'again') {
      this._enterRange();
    } else if (action === 'restart') {
      delete this.zeros[stats.parts.optic.id];
      this._groupHistory = [];
      this._save();
      this.modal.classList.add('hidden');
      this.active = false;
      this.open();
    } else if (action === 'confirm300' || action === 'confirm100') {
      this.leave();
      lr.selectTargetLane(action === 'confirm300' ? 2 : 1);
      lr.startNewString();
    } else if (action === 'bench') {
      this.leave();
      lr.exit();
      lr.onReturnToBench?.();
    }
  }

  // The zero target as the shooter sees it downrange: 1 MOA grid, scaled silhouette, directional helpers, Sharpie group circles & holes.
  _drawTarget(cv, shots, a) {
    if (!cv) return;
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2;
    const span = 13; // MOA from center to edge
    const ppm = W / (span * 2);
    // +X is the shooter's left, +Y is up.
    const X = (moa) => cx - moa * ppm;
    const Y = (moa) => cy - moa * ppm;
    g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, W, H);
    for (let i = -span; i <= span; i++) {
      g.strokeStyle = i % 5 === 0 ? 'rgba(30,30,30,0.38)' : 'rgba(30,30,30,0.14)';
      g.lineWidth = i % 5 === 0 ? 1.5 : 1.0;
      g.beginPath(); g.moveTo(X(i), 0); g.lineTo(X(i), H); g.moveTo(0, Y(i)); g.lineTo(W, Y(i)); g.stroke();
    }

    // Marginal sight-adjustment directional arrows (printed on M4/M16A2 zero sheets)
    g.fillStyle = 'rgba(30, 41, 59, 0.78)';
    g.font = '800 10px ui-monospace, Menlo, monospace';
    g.textAlign = 'center';
    g.fillText('▲ IMPACT LOW → DIAL UP', cx, 13);
    g.fillText('▼ IMPACT HIGH → DIAL DOWN', cx, H - 44);
    g.save();
    g.translate(12, cy); g.rotate(-Math.PI / 2); g.fillText('◀ DIAL RIGHT', 0, 0); g.restore();
    g.save();
    g.translate(W - 12, cy); g.rotate(Math.PI / 2); g.fillText('DIAL LEFT ▶', 0, 0); g.restore();

    // Scaled 300m olive-charcoal aiming silhouette at point of aim
    drawZeroSilhouette(g, cx, cy, ppm);

    // Zero offset mark and 4 MOA / 6 MOA rings
    const mx = X(a.mark.x), my = Y(a.mark.y);
    g.strokeStyle = '#15803d'; g.lineWidth = 2.2; g.setLineDash([5, 4]);
    g.beginPath(); g.arc(mx, my, (ZERO.inner_ring_moa / 2) * ppm, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#b45309'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(mx, my, (ZERO.outer_ring_moa / 2) * ppm, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.strokeStyle = '#16a34a'; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(mx - 7, my); g.lineTo(mx + 7, my); g.moveTo(mx, my - 7); g.lineTo(mx, my + 7); g.stroke();

    // Multi-group Colored Sharpie circles + bullet holes (Group 1 Red, Group 2 Blue, Group 3 Green...)
    const hist = this._groupHistory && this._groupHistory.length > 0
      ? this._groupHistory
      : [{ groupNum: 1, sharpie: SHARPIE_COLORS[0], shots, readable: a.readable, centerXMoa: a.centerXMoa, centerYMoa: a.centerYMoa, groupMoa: a.groupMoa }];

    hist.forEach((gh, idx) => {
      const isLatest = idx === hist.length - 1;
      const col = gh.sharpie.hex;
      // Sharpie hand-circled loop around the group
      if (gh.readable && gh.centerXMoa !== null) {
        const gx = X(gh.centerXMoa), gy = Y(gh.centerYMoa);
        const radPx = Math.max(14, ((gh.groupMoa || 2.5) * 0.54 + 0.55) * ppm);
        g.save();
        g.strokeStyle = col;
        g.fillStyle = isLatest ? gh.sharpie.fill : 'transparent';
        g.globalAlpha = isLatest ? 0.95 : 0.62;
        g.lineWidth = isLatest ? 2.8 : 2.0;
        g.beginPath();
        g.ellipse(gx, gy, radPx * 1.04, radPx * 0.96, 0.18 * idx, 0, Math.PI * 2);
        if (isLatest) g.fill();
        g.stroke();
        g.font = '900 11px ui-monospace, Menlo, monospace';
        g.fillStyle = col;
        g.textAlign = 'left';
        g.fillText(`G${gh.groupNum}`, gx + radPx * 0.72, gy - radPx * 0.72);
        if (isLatest) {
          g.beginPath(); g.moveTo(gx - 6, gy - 6); g.lineTo(gx + 6, gy + 6); g.moveTo(gx + 6, gy - 6); g.lineTo(gx - 6, gy + 6); g.stroke();
          g.beginPath(); g.setLineDash([4, 3]); g.moveTo(gx, gy); g.lineTo(mx, my); g.stroke(); g.setLineDash([]);
        }
        g.restore();
      }
      // Bullet holes for this group
      for (const s of gh.shots) {
        if (Math.abs(s.x) > span || Math.abs(s.y) > span) continue;
        g.save();
        g.globalAlpha = isLatest ? 1.0 : 0.48;
        g.fillStyle = isLatest ? '#09090b' : col;
        g.beginPath(); g.arc(X(s.x), Y(s.y), Math.max(3.4, 0.42 * ppm), 0, Math.PI * 2); g.fill();
        g.strokeStyle = isLatest ? '#ffffff' : 'rgba(255,255,255,0.75)';
        g.lineWidth = 1.2;
        g.stroke();
        g.restore();
      }
    });

    g.textAlign = 'left';
    g.fillStyle = '#1e293b'; g.font = '800 10.5px ui-monospace, Menlo, monospace';
    g.fillText('1 sq = 1 MOA (¼" @ 25m · 1" @ 100m · 3" @ 300m)', 8, H - 25);
    g.fillStyle = '#15803d'; g.fillText('Green 4\' ring = zero mark · Sharpie G1/G2/G3 = groups', 8, H - 10);
    const off = shots.length - shots.filter((s) => Math.abs(s.x) <= span && Math.abs(s.y) <= span).length;
    if (off > 0) { g.fillStyle = '#b91c1c'; g.fillText(`${off} round(s) off paper`, 8, 26); }
  }
}
