// Speed-Tac Precision Engineering · Real-Time Dual-Relief Cutaway Kinematics Lab
// Compliant schematic comparison (zero proprietary pocket dimensions, zero force numbers, zero third-party brand claims):
//   LEFT:  Standard Flat Carrier Underside (Top round presses against flat steel on a closed bolt)
//   RIGHT: Speed-Tac U.S. Pat. 11,204,208 B1 Dual-Relief Pockets (Two machined relief pockets clear top round)
//   "Stripped carrier only · Fit depends on your magazine."

const LAB_MAG_MATRIX = [
  { id: 'usgi_28', label: '28-Rd Downloaded', flatPass: true,  patPass: true,  note: 'Downloaded by 2 rounds' },
  { id: 'usgi_30', label: '30-Rd Spec Metal', flatPass: false, patPass: true,  note: 'Full 30-rd metal stack' },
  { id: 'pmag_30', label: '30-Rd Spec Polymer', flatPass: false, patPass: true, note: 'Full 30-rd polymer stack' },
  { id: 'lancer_30', label: '30-Rd Out-of-Spec', flatPass: false, patPass: false, note: 'Why fit depends on mag' },
];

export class CutawayPhysicsLab {
  constructor(modalEl, canvasEl, audioEngine = null) {
    this.modalEl = modalEl;
    this.canvas = canvasEl;
    this.ctx = canvasEl ? canvasEl.getContext('2d') : null;
    this.audio = audioEngine;

    this.isOpen = false;
    this.viewMode = 'split'; // 'split' | 'speedtac' | 'flat'
    this.magId = 'usgi_30';
    this.pushPct = 88;
    this.autoPlaying = false;
    this.autoT = 0;
    this.shockTimer = 0;
    this.clickPlayed = false;

    this._bindControls();
  }

  _bindControls() {
    if (!this.modalEl) return;
    const slider = this.modalEl.querySelector('#cutaway-slider');
    const valLbl = this.modalEl.querySelector('#cutaway-pct-val');
    const btnAuto = this.modalEl.querySelector('#btn-cutaway-auto');
    const btnTest = this.modalEl.querySelector('#btn-cutaway-slam') || this.modalEl.querySelector('#btn-cutaway-test');
    const btnSplit = this.modalEl.querySelector('#btn-cutaway-split');
    const btnPat = this.modalEl.querySelector('#btn-cutaway-pat');
    const btnFlat = this.modalEl.querySelector('#btn-cutaway-flat');
    const btnClose = this.modalEl.querySelector('#btn-cutaway-close');
    const magSelect = this.modalEl.querySelector('#cutaway-mag-select');

    const syncButtons = () => {
      if (btnSplit) btnSplit.classList.toggle('active', this.viewMode === 'split');
      if (btnPat) btnPat.classList.toggle('active', this.viewMode === 'speedtac');
      if (btnFlat) btnFlat.classList.toggle('active', this.viewMode === 'flat');
    };

    if (slider) {
      slider.addEventListener('input', (e) => {
        this.autoPlaying = false;
        const prev = this.pushPct;
        this.pushPct = Number(e.target.value);
        if (valLbl) valLbl.textContent = `${Math.round(this.pushPct)}%`;
        if (prev < 86 && this.pushPct >= 86) {
          this._emitSeatAudio();
        }
      });
    }

    if (btnAuto) {
      btnAuto.addEventListener('click', () => {
        this.autoPlaying = true;
        this.autoT = 0;
        this.pushPct = 0;
        this.clickPlayed = false;
      });
    }

    if (btnTest) {
      btnTest.addEventListener('click', () => {
        this.autoPlaying = false;
        this.pushPct = 100;
        this.shockTimer = 0.65;
        if (slider) slider.value = '100';
        if (valLbl) valLbl.textContent = '100%';
        this._emitSeatAudio();
      });
    }

    if (magSelect) {
      magSelect.value = this.magId;
      magSelect.addEventListener('change', (e) => {
        this.setMagazine(e.target.value);
      });
    }

    if (btnSplit) btnSplit.addEventListener('click', () => { this.viewMode = 'split'; syncButtons(); });
    if (btnPat) btnPat.addEventListener('click', () => { this.viewMode = 'speedtac'; syncButtons(); });
    if (btnFlat) btnFlat.addEventListener('click', () => { this.viewMode = 'flat'; syncButtons(); });
    if (btnClose) btnClose.addEventListener('click', () => this.close());
  }

  _emitSeatAudio() {
    if (!this.audio) return;
    const entry = LAB_MAG_MATRIX.find((m) => m.id === this.magId) || LAB_MAG_MATRIX[1];
    const works = this.viewMode !== 'flat' ? entry.patPass : entry.flatPass;
    if (typeof this.audio.playMagSeat === 'function') this.audio.playMagSeat(works);
    else if (typeof this.audio.playCutawayClick === 'function') this.audio.playCutawayClick(works);
  }

  setMagazine(magId) {
    if (LAB_MAG_MATRIX.some((m) => m.id === magId)) {
      this.magId = magId;
      const magSelect = this.modalEl?.querySelector?.('#cutaway-mag-select');
      if (magSelect && magSelect.value !== magId) {
        magSelect.value = magId;
      }
    }
  }

  open(audioEngine = null) {
    if (audioEngine) this.audio = audioEngine;
    this.isOpen = true;
    if (this.modalEl) this.modalEl.classList.remove('hidden');
    const magSelect = this.modalEl?.querySelector?.('#cutaway-mag-select');
    if (magSelect && magSelect.value !== this.magId) {
      magSelect.value = this.magId;
    }
    this.autoPlaying = true;
    this.autoT = 0;
    this.pushPct = 0;
    this.clickPlayed = false;
  }

  close() {
    this.isOpen = false;
    this.autoPlaying = false;
    if (this.modalEl) this.modalEl.classList.add('hidden');
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  _computeKinematics(p, isPatented) {
    const magSpec = LAB_MAG_MATRIX.find((m) => m.id === this.magId) || LAB_MAG_MATRIX[1];
    const magWorks = isPatented ? magSpec.patPass : magSpec.flatPass;

    let magRise = 0;
    let strainNorm = 0; // normalized 0..1 visual resistance curve (no unverified lbf numbers)
    let latched = false;
    let bindShock = 0;

    if (p <= 0.66) {
      magRise = (p / 0.66) * 0.74;
      strainNorm = 0.08 + (p / 0.66) * 0.14;
    } else {
      const over = (p - 0.66) / 0.34;
      if (magWorks) {
        const ease = Math.min(1, over / 0.62);
        magRise = 0.74 + ease * 0.26;
        strainNorm = 0.22 + ease * 0.05;
        latched = magRise >= 0.985;
      } else {
        magRise = 0.74 + Math.min(0.03, over * 0.03);
        strainNorm = 0.22 + Math.pow(over, 1.12) * 0.74;
        latched = false;
        bindShock = over;
      }
    }
    return { magRise, strainNorm, latched, bindShock, magSpec, magWorks };
  }

  update(dt, elapsed) {
    if (!this.isOpen || !this.canvas || !this.ctx) return;

    if (this.shockTimer > 0) this.shockTimer = Math.max(0, this.shockTimer - dt);

    if (this.autoPlaying) {
      this.autoT += dt * 0.62;
      const clamped = Math.min(1, this.autoT);
      const eased = 1 - Math.pow(1 - clamped, 2.6);
      this.pushPct = eased * 94;
      const slider = this.modalEl?.querySelector('#cutaway-slider');
      const valLbl = this.modalEl?.querySelector('#cutaway-pct-val');
      if (slider) slider.value = String(Math.round(this.pushPct));
      if (valLbl) valLbl.textContent = `${Math.round(this.pushPct)}%`;

      if (!this.clickPlayed && this.pushPct >= 87) {
        this.clickPlayed = true;
        this.shockTimer = 0.45;
        this._emitSeatAudio();
      }
      if (this.autoT >= 1.05) {
        this.autoPlaying = false;
      }
    }

    this._render(elapsed);
  }

  _render(elapsed) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(320, this.canvas.clientWidth || 860);
    const H = Math.max(360, this.canvas.clientHeight || 480);
    if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) {
      this.canvas.width = Math.round(W * dpr);
      this.canvas.height = Math.round(H * dpr);
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#070b12';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(56, 214, 245, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 26) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 26) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    const p = Math.max(0, Math.min(1, this.pushPct / 100));
    const rigH = H - 84;

    if (this.viewMode === 'split') {
      const halfW = Math.floor(W * 0.5);
      this._drawRigColumn(ctx, 0, 0, halfW - 2, rigH, p, false, elapsed);
      this._drawRigColumn(ctx, halfW + 2, 0, halfW - 2, rigH, p, true, elapsed);
      ctx.strokeStyle = 'rgba(244, 196, 90, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(halfW, 12); ctx.lineTo(halfW, rigH - 6); ctx.stroke();
    } else {
      this._drawRigColumn(ctx, 0, 0, W, rigH, p, this.viewMode === 'speedtac', elapsed);
    }

    this._drawCompatMatrixFooter(ctx, 0, rigH, W, 84);
  }

  _drawCompatMatrixFooter(ctx, x0, y0, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 15, 24, 0.94)';
    ctx.fillRect(x0 + 10, y0 + 4, w - 20, h - 10);
    ctx.strokeStyle = 'rgba(244, 196, 90, 0.36)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 10, y0 + 4, w - 20, h - 10);

    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#f4c45a';
    ctx.textAlign = 'left';
    ctx.fillText('CLOSED-BOLT MAGAZINE SEATING MATRIX  ·  U.S. Pat. 11,204,208 B1', x0 + 20, y0 + 20);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('Stripped carrier only · Fit depends on your magazine.', x0 + w - 20, y0 + 20);

    const cardW = (w - 44 - 24) / 4;
    LAB_MAG_MATRIX.forEach((m, i) => {
      const cx = x0 + 20 + i * (cardW + 8);
      const cy = y0 + 28;
      const active = m.id === this.magId;
      ctx.fillStyle = active ? 'rgba(56, 214, 245, 0.12)' : 'rgba(15, 23, 42, 0.72)';
      ctx.strokeStyle = active ? '#38d6f5' : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = active ? 1.5 : 1;
      ctx.fillRect(cx, cy, cardW, 42);
      ctx.strokeRect(cx, cy, cardW, 42);

      ctx.textAlign = 'left';
      ctx.font = '700 10px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(m.label, cx + 8, cy + 14, cardW - 14);

      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = m.flatPass ? '#4ade80' : '#f87171';
      ctx.fillText(`FLAT: ${m.flatPass ? 'SEATS' : 'BLOCKS'}`, cx + 8, cy + 28, cardW * 0.5 - 6);

      ctx.fillStyle = m.patPass ? '#4ade80' : '#fbbf24';
      ctx.fillText(`S-TAC: ${m.patPass ? 'SEATS' : 'CHECK MAG'}`, cx + cardW * 0.5, cy + 28, cardW * 0.5 - 6);
    });
    ctx.restore();
  }

  _drawRigColumn(ctx, x0, y0, w, h, p, isPatented, elapsed) {
    const kin = this._computeKinematics(p, isPatented);
    const cx = x0 + Math.round(w * 0.44);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, w, h);
    ctx.clip();

    ctx.fillStyle = isPatented ? 'rgba(16, 48, 40, 0.65)' : 'rgba(52, 18, 20, 0.65)';
    ctx.fillRect(x0 + 10, y0 + 10, w - 20, 44);
    ctx.strokeStyle = isPatented ? '#34d399' : '#f87171';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0 + 10, y0 + 10, w - 20, 44);

    ctx.font = '700 12.5px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = isPatented ? '#6ee7b7' : '#fca5a5';
    ctx.textAlign = 'left';
    ctx.fillText(
      isPatented
        ? 'SPEED-TAC CARRIER · TWO RELIEF POCKETS'
        : 'STANDARD CARRIER · FLAT UNDERSIDE',
      x0 + 20,
      y0 + 28
    );
    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(
      isPatented
        ? `Left & Right Relief Pockets Clear Top Round • ${kin.magSpec.label}`
        : `Top Round Hits Flat Steel · No Clearance • ${kin.magSpec.label}`,
      x0 + 20,
      y0 + 45
    );

    const carrierY = y0 + 70;
    const carrierH = 50;
    const carrierW = Math.min(196, w * 0.56);
    const pocketDepthPx = 15;

    ctx.fillStyle = isPatented ? '#1e293b' : '#334155';
    ctx.strokeStyle = isPatented ? '#38d6f5' : '#94a3b8';
    ctx.lineWidth = 2;

    ctx.beginPath();
    if (isPatented) {
      // Schematic front-section showing LEFT and RIGHT relief pockets separated by center rib
      const pSpan = 26;
      const ribHalf = 5;
      ctx.moveTo(cx - carrierW * 0.5, carrierY);
      ctx.lineTo(cx + carrierW * 0.5, carrierY);
      ctx.lineTo(cx + carrierW * 0.5, carrierY + carrierH);
      // Right pocket
      ctx.lineTo(cx + ribHalf + pSpan + 6, carrierY + carrierH);
      ctx.lineTo(cx + ribHalf + pSpan, carrierY + carrierH - pocketDepthPx);
      ctx.lineTo(cx + ribHalf, carrierY + carrierH - pocketDepthPx);
      ctx.lineTo(cx + ribHalf, carrierY + carrierH);
      // Center guide rib
      ctx.lineTo(cx - ribHalf, carrierY + carrierH);
      // Left pocket
      ctx.lineTo(cx - ribHalf, carrierY + carrierH - pocketDepthPx);
      ctx.lineTo(cx - ribHalf - pSpan, carrierY + carrierH - pocketDepthPx);
      ctx.lineTo(cx - ribHalf - pSpan - 6, carrierY + carrierH);
      ctx.lineTo(cx - carrierW * 0.5, carrierY + carrierH);
      ctx.closePath();
    } else {
      ctx.rect(cx - carrierW * 0.5, carrierY, carrierW, carrierH);
    }
    ctx.fill();
    ctx.stroke();

    if (isPatented) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 31, carrierY + carrierH - pocketDepthPx);
      ctx.lineTo(cx - 5, carrierY + carrierH - pocketDepthPx);
      ctx.moveTo(cx + 5, carrierY + carrierH - pocketDepthPx);
      ctx.lineTo(cx + 31, carrierY + carrierH - pocketDepthPx);
      ctx.stroke();
      ctx.fillStyle = '#6ee7b7';
      ctx.font = 'bold 9.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TWO MACHINED RELIEF POCKETS', cx, carrierY + 22);
    } else {
      ctx.strokeStyle = kin.bindShock > 0.05 ? '#ef4444' : '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - carrierW * 0.45, carrierY + carrierH);
      ctx.lineTo(cx + carrierW * 0.45, carrierY + carrierH);
      ctx.stroke();
      ctx.fillStyle = '#fcd34d';
      ctx.font = 'bold 9.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('FLAT MIL-SPEC UNDERSIDE', cx, carrierY + 26);
    }

    const flatRailY = carrierY + carrierH;
    const roundRad = 9.0;
    const travelSpan = pocketDepthPx / 0.26;
    const topRoundCenterY = flatRailY + roundRad + (0.74 - kin.magRise) * travelSpan;
    const magTopY = topRoundCenterY - 8;
    const magH = Math.min(196, h - 140);
    const magW = 84;

    const targetCatchY = flatRailY + roundRad - 0.26 * travelSpan - 8 + 44;
    const currentSlotY = magTopY + 44;

    ctx.fillStyle = '#182232';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.fillRect(cx - magW * 0.5, magTopY, magW, magH);
    ctx.strokeRect(cx - magW * 0.5, magTopY, magW, magH);

    ctx.fillStyle = '#090e17';
    ctx.fillRect(cx - magW * 0.5 + 8, magTopY + 3, magW - 16, magH - 14);

    ctx.fillStyle = '#070b12';
    ctx.fillRect(cx - magW * 0.5 - 2, currentSlotY, 10, 12);

    const latchIn = kin.latched ? 8 : -5;
    ctx.fillStyle = kin.latched ? '#22c55e' : kin.bindShock > 0.05 ? '#ef4444' : '#f59e0b';
    ctx.fillRect(cx - magW * 0.5 - 26 + latchIn, targetCatchY, 26, 12);

    if (!kin.latched && p > 0.55 && !kin.magWorks) {
      const gapX = cx - magW * 0.5 - 34;
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gapX - 6, targetCatchY + 6);
      ctx.lineTo(gapX + 6, targetCatchY + 6);
      ctx.moveTo(gapX - 6, currentSlotY + 6);
      ctx.lineTo(gapX + 6, currentSlotY + 6);
      ctx.moveTo(gapX, targetCatchY + 6);
      ctx.lineTo(gapX, currentSlotY + 6);
      ctx.stroke();

      ctx.fillStyle = '#fca5a5';
      ctx.font = 'bold 10px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(this.magId === 'lancer_30' && isPatented ? 'OUT OF SPEC' : 'SHORT OF CATCH', gapX - 8, (targetCatchY + currentSlotY) * 0.5 + 9);
    } else if (kin.latched) {
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 10.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('CATCH ENGAGED!', cx - magW * 0.5 - 30, targetCatchY + 10);
    }

    const squash = !kin.magWorks && kin.bindShock > 0 ? Math.min(1.2, kin.bindShock * 1.1) : 0;
    const nRoundsVis = 8;
    for (let i = 0; i < nRoundsVis; i++) {
      const stagX = cx + (i % 2 === 0 ? -16 : 16);
      const ry = topRoundCenterY + i * (14.4 - squash * 0.65);
      if (ry > magTopY + magH - 34) break;
      ctx.beginPath();
      ctx.arc(stagX, ry, roundRad, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? '#facc15' : '#ca8a04';
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(stagX, ry, 3.0, 0, Math.PI * 2);
      ctx.fillStyle = '#fde047';
      ctx.fill();
    }

    const springTop = Math.min(magTopY + magH - 38, topRoundCenterY + nRoundsVis * 13.8 + 6);
    const springBot = magTopY + magH - 12;
    if (springBot > springTop + 8) {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const coils = 5;
      for (let c = 0; c <= coils; c++) {
        const sy = springTop + (c / coils) * (springBot - springTop);
        const sx = cx + (c === 0 || c === coils ? 0 : c % 2 ? 22 : -22);
        if (c === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }

    if (!kin.magWorks && (kin.bindShock > 0.12 || this.shockTimer > 0)) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 22);
      for (let r = 1; r <= 2; r++) {
        ctx.beginPath();
        ctx.ellipse(cx - 16, flatRailY + 2, 16 * r + pulse * 10, 8 * r + pulse * 5, 0, 0, Math.PI);
        ctx.strokeStyle = `rgba(248, 113, 113, ${0.75 - r * 0.25})`;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    }

    // 3. RIGHT-SIDE SCHEMATIC RESISTANCE READOUT (Qualitative · Zero Unverified Force Numbers)
    const tx = cx + magW * 0.5 + 16;
    const tw = Math.max(95, x0 + w - tx - 12);
    if (tw >= 92) {
      ctx.fillStyle = 'rgba(13, 19, 30, 0.92)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1;
      ctx.fillRect(tx, carrierY + 56, tw, 146);
      ctx.strokeRect(tx, carrierY + 56, tw, 146);

      ctx.textAlign = 'left';
      ctx.font = '10px ui-monospace, Menlo, monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('SEATING RESISTANCE', tx + 10, carrierY + 74);

      ctx.font = '700 16px ui-monospace, Menlo, monospace';
      ctx.fillStyle = kin.strainNorm > 0.45 ? '#f87171' : kin.latched ? '#4ade80' : '#fbbf24';
      const qualTxt = kin.strainNorm > 0.45 ? 'HIGH RESISTANCE' : kin.latched ? 'SMOOTH SEAT' : 'RISING...';
      ctx.fillText(qualTxt, tx + 10, carrierY + 98, tw - 18);

      ctx.font = 'bold 10.5px -apple-system, sans-serif';
      ctx.fillStyle = kin.latched ? '#4ade80' : kin.bindShock > 0.05 ? '#f87171' : '#e2e8f0';
      const statusTxt = kin.latched
        ? 'CLEAN CLICK-LOCK'
        : kin.bindShock > 0.05
        ? (this.magId === 'lancer_30' && isPatented ? 'MAG OUT OF SPEC' : 'BLOCKED BY FLAT STEEL')
        : 'SEATING STROKE...';
      ctx.fillText(statusTxt, tx + 10, carrierY + 118, tw - 18);

      const gx = tx + 10, gy = carrierY + 130, gw = tw - 20, gh = 60;
      ctx.fillStyle = '#05080f';
      ctx.fillRect(gx, gy, gw, gh);
      ctx.strokeStyle = 'rgba(56, 214, 245, 0.18)';
      ctx.strokeRect(gx, gy, gw, gh);

      ctx.beginPath();
      const steps = 32;
      for (let i = 0; i <= steps; i++) {
        const sp = (i / steps) * Math.max(0.02, p);
        const sk = this._computeKinematics(sp, isPatented);
        const px = gx + sp * gw;
        const py = gy + gh - Math.min(1, sk.strainNorm) * (gh - 8) - 4;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = kin.strainNorm > 0.45 ? '#ef4444' : isPatented ? '#34d399' : '#fbbf24';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    ctx.restore();
  }
}
