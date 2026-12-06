// Speed-Tac Synced 42s "Radio-Chat" Guided Story Director (Real-Time WebGL2 + Vintage Radio VO)
// Choreographs the live 3D engine, CNC Dual-Relief cut, ST2/ST3 finishes, Miniature Joyride,
// and "Transfer Your Own Parts" exploded assembly in sync with ./assets/audio/story_radio_vo.mp3!

import * as THREE from '../vendor/three.module.js';

export const STORY_DURATION = 42.0;

export const STORY_CAPTIONS = [
  { t0: 0.2,  t1: 4.5,  chap: 'CHAPTER 01 · THE PROBLEM', quote: '“There are two ways to make a thing better. You can add to it…”', sub: 'On a closed bolt, a full 30-round magazine presses directly against a standard flat carrier underside.' },
  { t0: 4.6,  t1: 9.3,  chap: 'CHAPTER 01 · SUBTRACTION', quote: '“…or, once in a great while, you can take something away.”', sub: 'Standard flat steel leaves zero clearance · blocking catch lockup on a full 30-round stack.' },
  { t0: 9.4,  t1: 14.0, chap: 'CHAPTER 02 · DUAL-RELIEF MACHINING', quote: '“So we went the other way.”', sub: 'Speed-Tac machines two precision relief pockets underneath the carrier (U.S. Pat. 11,204,208 B1).' },
  { t0: 14.1, t1: 18.2, chap: 'CHAPTER 02 · CLOSED-BOLT SEATING', quote: 'Seat all 30 on a closed bolt.', sub: 'Left & right relief pockets clear the top cartridge so spec 30-round magazines click cleanly home.' },
  { t0: 18.3, t1: 26.2, chap: 'CHAPTER 03 · MINIATURE JOYRIDE', quote: '“An older book counts thirty spokes on a wheel, and says it is the empty place at the center that makes the wheel of use.”', sub: 'Flying inside Speed-Tac’s recessed relief pocket & down the helical rifled barrel.' },
  { t0: 26.3, t1: 31.4, chap: 'CHAPTER 03 · HOROLOGICAL KINEMATICS', quote: 'Purposeful negative space in live 8-cycle motion.', sub: 'Direct-impingement gas pulse, 7-lug breech lockup, and right-hand brass ejection.' },
  { t0: 31.5, t1: 35.7, chap: 'CHAPTER 04 · TRANSFER YOUR OWN PARTS', quote: '“As if you could kill time, Thoreau said, without injuring eternity.”', sub: 'Stripped 8620 steel carrier (ST2 Blacknitride™ / ST3 NP3+) · transfer your bolt, cam pin, firing pin & cotter pin.' },
  { t0: 35.8, t1: 42.0, chap: 'SPEED-TAC · U.S. PAT. 11,204,208 B1', quote: '“This is Speed-Tac. Thank you for your time. We know what it is worth.”', sub: 'Try All 30. Closed Bolt.  •  Stripped carrier only  •  Fit depends on your magazine.' },
];

export class GuidedStoryDirector {
  constructor({ camera, world, joyride, onStateChange = null, onUpdate = null, onStop = null }) {
    this.camera = camera;
    this.world = world;
    this.joyride = joyride;
    this.onStateChange = onStateChange;
    this.onUpdate = onUpdate;
    this.onStop = onStop;

    this.active = false;
    this.playing = false;
    this.t = 0.0;

    this.audioEl = new Audio('./assets/audio/story_radio_vo.mp3');
    this.audioEl.preload = 'auto';
    this._audioPlayingOk = false;

    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();
  }

  start() {
    this.active = true;
    this.playing = true;
    this.t = 0.0;
    this._audioPlayingOk = false;

    try {
      this.audioEl.currentTime = 0;
      const p = this.audioEl.play();
      if (p && typeof p.then === 'function') {
        p.then(() => { this._audioPlayingOk = true; }).catch(() => { this._audioPlayingOk = false; });
      }
    } catch (_e) {
      this._audioPlayingOk = false;
    }

    this._applyAtTime(0.0, 0.016);
    if (this.onStateChange) this.onStateChange(true, this.getCurrentCaption());
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.playing = false;
    try {
      this.audioEl.pause();
    } catch (_e) { /* ignore */ }

    if (this.joyride?.active) {
      this.joyride.exit();
    }
    const ar = this.world?.arCycle3D;
    if (ar) {
      ar.setCncCutProgress(null);
      ar.setPartsTransferExplode?.(null);
      ar.setVariant('speedtac');
      ar.setMode('cycle');
      ar.setCycleSpeed(1.0);
      ar.setCyclePaused(false);
    }
    this.camera.near = 0.04;
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();

    if (this.onStateChange) this.onStateChange(false, null);
    if (this.onStop) this.onStop();
  }

  toggle() {
    if (this.active) this.stop();
    else this.start();
    return this.active;
  }

  togglePlay() {
    this.setPaused(this.playing);
    return this.playing;
  }

  setPaused(paused) {
    if (!this.active) return;
    this.playing = !paused;
    try {
      if (this.playing) this.audioEl.play().catch(() => {});
      else this.audioEl.pause();
    } catch (_e) { /* ignore */ }
  }

  seek(tSec) {
    if (!this.active) this.start();
    this.t = Math.max(0, Math.min(STORY_DURATION, Number(tSec) || 0));
    try {
      this.audioEl.currentTime = this.t;
    } catch (_e) { /* ignore */ }
    this._applyAtTime(this.t, 0.016);
  }

  getCurrentCaption() {
    for (const c of STORY_CAPTIONS) {
      if (this.t >= c.t0 && this.t <= c.t1) return { ...c, chapter: c.chap };
    }
    const last = STORY_CAPTIONS[STORY_CAPTIONS.length - 1];
    return { ...last, chapter: last.chap };
  }

  _lerpCam(p0, l0, p1, l1, u, fov = 44) {
    const s = u * u * (3 - 2 * u);
    this._camPos.set(
      THREE.MathUtils.lerp(p0[0], p1[0], s),
      THREE.MathUtils.lerp(p0[1], p1[1], s),
      THREE.MathUtils.lerp(p0[2], p1[2], s)
    );
    this._camLook.set(
      THREE.MathUtils.lerp(l0[0], l1[0], s),
      THREE.MathUtils.lerp(l0[1], l1[1], s),
      THREE.MathUtils.lerp(l0[2], l1[2], s)
    );
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);
    this.camera.near = 0.04;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  _applyAtTime(t, dt) {
    const ar = this.world?.arCycle3D;
    if (!ar) return;

    if (t < 9.4) {
      // Chapter 1: Right-Side Overview -> Standard Flat Closed-Bolt Mag Block!
      if (this.joyride?.active) this.joyride.exit();
      ar.setPartsTransferExplode?.(null);
      ar.setCncCutProgress(null);
      ar.setFinish?.('st2');
      ar.setMagazine('pmag_30');
      if (t < 3.6) {
        ar.setVariant('flat');
        ar.setMode('cycle');
        ar.setCycleSpeed(0.55);
        this._lerpCam([-3.35, 3.20, 12.2], [0.8, 2.15, 6.2], [-2.15, 2.15, 7.25], [0.0, 2.08, 6.58], t / 3.6, 44);
      } else {
        if (ar.mode !== 'mag_test' || ar.variant !== 'flat') {
          ar.setVariant('flat');
          ar.setMode('mag_test');
          ar.restartMagTestCycle();
        }
        const u = (t - 3.6) / 5.8;
        this._lerpCam([-2.15, 2.15, 7.25], [0.0, 2.08, 6.58], [-1.55, 2.02, 6.95], [0.0, 2.16, 6.58], u, 38);
      }
    } else if (t < 18.2) {
      // Chapter 2: 5-Axis CNC Dual-Relief Cut (9.4..13.8s) -> Clean 30/30 Closed-Bolt Click-Lock (13.8..18.2s)
      if (this.joyride?.active) this.joyride.exit();
      ar.setPartsTransferExplode?.(null);
      if (t < 13.8) {
        const u = (t - 9.4) / 4.4;
        ar.setVariant('speedtac');
        ar.setFinish?.('st3');
        ar.setMode('cnc_cut');
        ar.setCncCutProgress(u);
        this._lerpCam([-2.85, 2.86, 7.45], [-0.92, 2.42, 6.52], [-2.45, 2.68, 7.08], [-0.92, 2.38, 6.48], u, 41);
      } else {
        ar.setCncCutProgress(null);
        if (ar.mode !== 'mag_test' || ar.variant !== 'speedtac') {
          ar.setVariant('speedtac');
          ar.setMagazine('pmag_30');
          ar.setMode('mag_test');
          ar.restartMagTestCycle();
        }
        const u = (t - 13.8) / 4.4;
        this._lerpCam([-1.95, 2.08, 7.12], [0.0, 2.12, 6.58], [-1.45, 2.05, 6.85], [0.0, 2.18, 6.58], u, 38);
      }
    } else if (t < 31.4) {
      // Chapter 3: Miniature Joyride Inside Dual-Relief Pocket & Down 1:7" Helical Rifled Barrel!
      ar.setCncCutProgress(null);
      ar.setPartsTransferExplode?.(null);
      ar.setVariant('speedtac');
      ar.setFinish?.('st3');
      ar.setMode('cycle');
      ar.setCycleSpeed(0.32);
      if (this.joyride) {
        if (!this.joyride.active) {
          this.joyride.enter(0);
          this.joyride.setViewMode('chase');
        }
        // Map 18.2..31.4s (13.2s) smoothly across Stop 1 -> Stop 2 -> Stop 3 (t = 1.0 .. 22.0s of Joyride spline!)
        const ju = (t - 18.2) / 13.2;
        this.joyride.setTourTime(1.0 + ju * 20.8);
        this.joyride.update(dt, t, null);
      }
    } else if (t < 36.2) {
      // Chapter 4A: "Transfer Your Own Parts" Interactive Exploded View!
      if (this.joyride?.active) this.joyride.exit();
      ar.setCncCutProgress(null);
      ar.setVariant('speedtac');
      const u = (t - 31.4) / 4.8;
      // Switch ST3 -> ST2 halfway so viewer sees both finishes, while parts explode out & glide cleanly back in!
      ar.setFinish?.(u < 0.5 ? 'st3' : 'st2');
      const explodeBell = Math.sin(Math.min(1, u) * Math.PI);
      ar.setMode('parts_transfer');
      ar.setPartsTransferExplode?.(explodeBell);
      this._lerpCam([-2.25, 2.62, 8.15], [-0.25, 2.42, 6.85], [-2.05, 2.55, 5.85], [-0.25, 2.42, 6.75], u, 42);
    } else {
      // Chapter 4B: Final Speed-Tac Hero Pullback ("This is Speed-Tac. Thank you for your time. We know what it is worth.")
      if (this.joyride?.active) this.joyride.exit();
      ar.setPartsTransferExplode?.(null);
      ar.setCncCutProgress(null);
      ar.setVariant('speedtac');
      ar.setFinish?.('st3');
      ar.setMode('cycle');
      ar.setCycleSpeed(0.45);
      const u = (t - 36.2) / 5.8;
      this._lerpCam([-2.45, 2.65, 9.45], [0.4, 2.25, 6.8], [-3.35, 3.35, 12.6], [1.45, 2.05, 5.8], u, 47);
    }
  }

  update(dt) {
    if (!this.active) return false;
    if (this.playing) {
      if (this._audioPlayingOk && !this.audioEl.paused && Number.isFinite(this.audioEl.currentTime)) {
        this.t = this.audioEl.currentTime;
      } else {
        this.t += dt;
      }
      if (this.t >= STORY_DURATION) {
        this.stop();
        return false;
      }
    }
    this._applyAtTime(this.t, dt);
    if (this.onUpdate) this.onUpdate(this.t, this.getCurrentCaption());
    return true;
  }
}
