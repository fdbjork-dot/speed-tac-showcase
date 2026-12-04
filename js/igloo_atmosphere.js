// Speed-Tac "Igloo + Oryzo" Atmospheric & Scroll-Cinema Engine
// Inspired by igloo.inc, oryzo.ai, and ciechanow.ski/mechanical-watch:
// 1. 960 custom-shader crystalline dust motes suspended in the spotlight that swirl & part around the 3D cursor ray
// 2. Soft additive volumetric spotlight cones ("God-Rays") descending onto the West Proving Spine
// 3. Weighted spring-damped mouse-parallax camera breathing so idle scenes feel alive and liquid
// 4. Continuous 0..1 "Scroll Cinema" controller (works both full-screen and driven by parent page scroll!)

import * as THREE from '../vendor/three.module.js';

export class IglooAtmosphereAndScroll {
  constructor({ scene, camera, world, audio }) {
    this.scene = scene;
    this.camera = camera;
    this.world = world;
    this.audio = audio;

    this.root = new THREE.Group();
    this.root.name = 'ObsidianHall_IglooAtmosphere';
    this.scene.add(this.root);

    // Normalized pointer (-1..+1) + smoothed spring state for liquid parallax & 3D cursor repulsion
    this.ptrTarget = new THREE.Vector2(0, 0);
    this.ptrSmooth = new THREE.Vector2(0, 0);
    this.cursorWorld = new THREE.Vector3(0, 2.35, 6.6);
    this._ray = new THREE.Raycaster();
    this._focusPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 6.6);

    // Continuous Scroll-Cinema state (0..1)
    this.scrollModeActive = false;
    this.scrollTarget = 0.0;
    this.scrollSmooth = 0.0;
    this._lastDetentTick = -1;

    this.particleMat = null;
    this.volCones = [];

    this._buildCursorReactiveParticles();
    this._buildVolumetricLightCones();
  }

  _buildCursorReactiveParticles() {
    const count = 960;
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3);
    const scaleArr = new Float32Array(count);

    // Concentrate 70% around the West Proving Spine spotlight (-3.5..+2.5, 0.6..5.4, 3.2..11.5)
    // and 30% drifting through the wider dark obsidian vault for deep Z-parallax!
    for (let i = 0; i < count; i++) {
      const hero = i < count * 0.70;
      const rx = hero ? (Math.random() * 6.4 - 3.4) : (Math.random() * 24.0 - 8.0);
      const ry = hero ? (0.65 + Math.random() * 4.5) : (0.4 + Math.random() * 6.8);
      const rz = hero ? (3.0 + Math.random() * 8.8) : (-10.0 + Math.random() * 24.0);
      pos[i * 3] = rx;
      pos[i * 3 + 1] = ry;
      pos[i * 3 + 2] = rz;

      seed[i * 3] = Math.random() * Math.PI * 2;
      seed[i * 3 + 1] = 0.35 + Math.random() * 0.95;
      seed[i * 3 + 2] = Math.random(); // color mix 0=cool ice-cyan, 1=warm gold-amber
      scaleArr[i] = 0.55 + Math.random() * 1.65;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scaleArr, 1));

    this.particleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uCursor: { value: new THREE.Vector3(0, 2.35, 6.6) },
        uPixelRatio: { value: Math.min(2.0, window.devicePixelRatio || 1) },
        uOpacity: { value: 0.38 },
      },
      vertexShader: `
        attribute vec3 aSeed;
        attribute float aScale;
        uniform float uTime;
        uniform vec3 uCursor;
        uniform float uPixelRatio;
        varying float vColorMix;
        varying float vAlpha;

        void main() {
          vec3 p = position;
          float t = uTime * 0.28 * aSeed.y + aSeed.x;
          // Gentle convection drift in warm spotlight updraft
          p.x += sin(t * 1.3 + p.z * 0.45) * 0.14;
          p.y += mod(uTime * 0.055 * aSeed.y + aSeed.x, 2.4) - 1.2;
          p.z += cos(t * 1.1 + p.x * 0.40) * 0.14;

          // Igloo-style 3D cursor vortex & magnetic parting!
          vec3 diff = p - uCursor;
          float dist = length(diff);
          float repel = smoothstep(1.65, 0.05, dist);
          if (repel > 0.001) {
            vec3 dir = normalize(diff + vec3(0.0001, 0.0001, 0.0));
            vec3 swirl = cross(dir, vec3(0.0, 1.0, 0.25));
            p += (dir * 0.48 + swirl * 0.34) * repel;
          }

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          float viewDist = max(0.35, -mvPosition.z);
          gl_PointSize = clamp((9.0 * aScale * uPixelRatio) / viewDist, 1.0, 5.2);
          gl_Position = projectionMatrix * mvPosition;

          // Spotlight proximity luminance + cursor shimmer boost
          float spotDist = length(p.xz - vec2(-0.2, 6.6));
          float inSpot = smoothstep(7.5, 0.8, spotDist) * smoothstep(0.2, 1.8, p.y) * smoothstep(6.2, 2.2, p.y);
          vAlpha = (0.06 + 0.58 * inSpot + repel * 0.48) * smoothstep(24.0, 1.2, viewDist);
          vColorMix = clamp(0.35 + aSeed.z * 0.65 + repel * 0.25, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform float uOpacity;
        varying float vColorMix;
        varying float vAlpha;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          // Crisp crystalline core + soft optical halo
          float core = smoothstep(0.5, 0.04, d);
          core = pow(core, 2.35);
          vec3 iceCol = vec3(0.56, 0.84, 1.0);
          vec3 goldCol = vec3(0.98, 0.80, 0.42);
          vec3 col = mix(iceCol, goldCol, vColorMix);
          gl_FragColor = vec4(col, core * vAlpha * uOpacity);
        }
      `,
    });

    const pts = new THREE.Points(geo, this.particleMat);
    pts.name = 'ObsidianHall_CrystallineMotes';
    pts.frustumCulled = false;
    this.root.add(pts);
  }

  _buildVolumetricLightCones() {
    // Custom Fresnel-faded volumetric light shafts (vanish cleanly when viewed head-on or up close!)
    const makeVolShaft = (topR, botR, h, posArr, rotArr, hexCol, peakOpacity) => {
      const geo = new THREE.CylinderGeometry(topR, botR, h, 32, 1, true);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(hexCol) },
          uOpacity: { value: peakOpacity },
          uTime: { value: 0 },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormalW;
          varying vec3 vViewDirW;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vViewDirW = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          precision mediump float;
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uTime;
          varying vec2 vUv;
          varying vec3 vNormalW;
          varying vec3 vViewDirW;
          void main() {
            // Soft grazing edge fade so cylinder walls never look hard-edged
            float ndv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
            float edgeSoft = pow(ndv, 1.65);
            // Smooth vertical falloff from ceiling fixture down to rifle pedestal
            float vFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
            float shimmer = 0.90 + 0.10 * sin(uTime * 0.9 + vUv.x * 12.566);
            gl_FragColor = vec4(uColor, edgeSoft * vFade * uOpacity * shimmer);
          }
        `,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'ObsidianHall_VolumetricShaft';
      mesh.position.set(...posArr);
      mesh.rotation.set(...rotArr);
      this.root.add(mesh);
      this.volCones.push(mat);
    };

    // Primary warm tungsten spotlight beam descending onto West Proving Spine rifle
    makeVolShaft(0.42, 2.35, 6.2, [-1.15, 5.15, 6.65], [0.04, 0, -0.24], 0xffe6ba, 0.048);
    // Cool ice-blue rim shaft catching carrier tail & East CNC alcove
    makeVolShaft(0.32, 1.85, 5.8, [1.05, 5.10, 5.65], [-0.05, 0, 0.22], 0x7dd3fc, 0.032);
  }

  handlePointerMove(clientX, clientY, width, height) {
    if (!(width > 0 && height > 0)) return;
    this.ptrTarget.x = (clientX / width) * 2 - 1;
    this.ptrTarget.y = -(clientY / height) * 2 + 1;
  }

  // Continuous 0..1 Oryzo + Ciechanowski Scroll Choreography!
  setScrollProgress(u01, enableScrollMode = false) {
    this.scrollTarget = Math.max(0, Math.min(1, Number(u01) || 0));
    if (enableScrollMode) this.scrollModeActive = true;
  }

  applyScrollChoreography(u) {
    const ar = this.world?.arCycle3D;
    if (!ar) return;

    // Subtle Swiss-watch detent audio tick every 5% of scroll travel
    const tickBucket = Math.floor(u * 20);
    if (tickBucket !== this._lastDetentTick) {
      if (this._lastDetentTick !== -1) {
        this.audio?.playScrollDetent?.(0.35 + (tickBucket % 4) * 0.08);
      }
      this._lastDetentTick = tickBucket;
    }

    // 5 Seamless Continuous Chapters across u in [0, 1]:
    // [0.00..0.22] Ch 1: Oryzo Macro Approach -> Standard Flat Closed-Bolt Push (0% -> 85% Wall!)
    // [0.22..0.44] Ch 2: 5-Axis Subtraction Sweep -> Speed-Tac Dual-Relief 100% Click-Home!
    // [0.44..0.66] Ch 3: Ciechanowski 4-Layer Progressive Peel (0% -> 92% Peel) while Slow-Mo Cycling!
    // [0.66..0.84] Ch 4: Stripped Carrier Exploded Parts Transfer (Bolt, Cam Pin, Firing Pin, Cotter Pin)
    // [0.84..1.00] Ch 5: ST2 Blacknitride vs ST3 NP3+ Oiled-Steel Close-Up Orbit
    const lerp = THREE.MathUtils.lerp;
    const smooth = (a, b, x) => {
      const k = Math.max(0, Math.min(1, (x - a) / Math.max(1e-5, b - a)));
      return k * k * (3 - 2 * k);
    };

    let camP = [-3.10, 3.05, 11.4];
    let camL = [0.35, 2.15, 6.4];
    let fov = 45;

    if (u < 0.22) {
      const k = smooth(0.0, 0.22, u);
      ar.setPeelDepth?.(0.0);
      ar.setPartsTransferExplode?.(null);
      ar.setCncCutProgress?.(null);
      ar.setVariant('flat');
      ar.setMagazine('pmag_30');
      ar.setMode('mag_test');
      ar.setManualMagPush?.(Math.min(0.92, k * 1.05));
      camP = [lerp(-2.95, -1.62, k), lerp(2.85, 2.04, k), lerp(10.6, 6.96, k)];
      camL = [lerp(0.25, 0.0, k), lerp(2.18, 2.12, k), lerp(6.45, 6.58, k)];
      fov = lerp(45, 37, k);
    } else if (u < 0.44) {
      const k = smooth(0.22, 0.44, u);
      ar.setPeelDepth?.(0.18 * k);
      ar.setPartsTransferExplode?.(null);
      if (k < 0.48) {
        const ck = k / 0.48;
        ar.setVariant('speedtac');
        ar.setFinish?.('st3');
        ar.setManualMagPush?.(null);
        ar.setMode('cnc_cut');
        ar.setCncCutProgress?.(ck);
        camP = [lerp(-2.85, -2.72, ck), lerp(3.48, 3.36, ck), lerp(7.05, 6.92, ck)];
        camL = [-0.92, 2.18, 6.28];
        fov = 43;
      } else {
        const mk = (k - 0.48) / 0.52;
        ar.setCncCutProgress?.(null);
        ar.setVariant('speedtac');
        ar.setMagazine('pmag_30');
        ar.setMode('mag_test');
        ar.setManualMagPush?.(0.55 + mk * 0.45);
        camP = [lerp(-1.75, -1.42, mk), lerp(2.12, 2.02, mk), lerp(7.02, 6.84, mk)];
        camL = [0.0, 2.16, 6.58];
        fov = 36;
      }
    } else if (u < 0.66) {
      // Ciechanowski Watch-Style Progressive Peel while Horological 8-Cycle Runs!
      const k = smooth(0.44, 0.66, u);
      ar.setManualMagPush?.(null);
      ar.setCncCutProgress?.(null);
      ar.setPartsTransferExplode?.(null);
      ar.setVariant('speedtac');
      ar.setMode('cycle');
      ar.setCycleSpeed?.(0.32);
      ar.setCyclePaused?.(false);
      ar.setPeelDepth?.(0.20 + k * 0.76);
      camP = [lerp(-1.55, -1.95, k), lerp(2.32, 2.46, k), lerp(7.25, 8.25, k)];
      camL = [0.0, 2.34, lerp(6.85, 7.45, k)];
      fov = lerp(37, 41, k);
    } else if (u < 0.84) {
      // Stripped Carrier Exploded Parts Transfer!
      const k = smooth(0.66, 0.84, u);
      ar.setManualMagPush?.(null);
      ar.setCncCutProgress?.(null);
      ar.setPeelDepth?.(0.0);
      ar.setVariant('speedtac');
      ar.setMode('parts_transfer');
      const bell = Math.sin(Math.min(1, k * 1.15) * Math.PI * 0.82);
      ar.setPartsTransferExplode?.(Math.max(0.15, bell));
      camP = [lerp(-2.35, -2.05, k), lerp(2.62, 2.52, k), lerp(8.25, 6.15, k)];
      camL = [-0.45, 2.44, 6.65];
      fov = 39;
    } else {
      // Oryzo Close-Up Oiled Steel Finish Showcase (ST3 -> ST2 -> Hero Pullback)
      const k = smooth(0.84, 1.00, u);
      ar.setManualMagPush?.(null);
      ar.setCncCutProgress?.(null);
      ar.setPartsTransferExplode?.(null);
      ar.setPeelDepth?.(0.0);
      ar.setVariant('speedtac');
      ar.setFinish?.(k < 0.52 ? 'st2' : 'st3');
      ar.setMode('cycle');
      ar.setCycleSpeed?.(0.45);
      camP = [lerp(-1.45, -2.85, k), lerp(2.44, 2.95, k), lerp(6.95, 10.8, k)];
      camL = [lerp(-0.10, 0.55, k), lerp(2.38, 2.18, k), lerp(6.35, 6.25, k)];
      fov = lerp(34, 45, k);
    }

    // Apply subtle Igloo pointer parallax on top of scroll camera!
    this.camera.position.set(
      camP[0] + this.ptrSmooth.x * 0.14,
      camP[1] + this.ptrSmooth.y * 0.10,
      camP[2]
    );
    this.camera.lookAt(camL[0], camL[1], camL[2]);
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  getScrollChapterInfo() {
    const u = this.scrollSmooth;
    if (u < 0.22) {
      return {
        step: '01 / 05 · THE CLOSED-BOLT WALL',
        title: 'Full 30-Round Stack Meets Flat Steel',
        sub: 'Scroll down to push a full 30-round magazine into a closed flat carrier — watch it bind at 85% short of the catch.',
      };
    }
    if (u < 0.44) {
      return {
        step: '02 / 05 · SUBTRACTION ENGINEERING',
        title: 'Take Something Away — All 30 Click Home',
        sub: 'Twin underside relief pockets (U.S. Pat. 11,204,208 B1) clear the top cartridge so the catch snaps home.',
      };
    }
    if (u < 0.66) {
      return {
        step: '03 / 05 · PROGRESSIVE X-RAY PEEL',
        title: 'Peeling Back Forged Aluminum & 8620 Steel',
        sub: 'Outer receiver and carrier shells dissolve layer-by-layer to expose the 7-lug bolt, cam pin, gas rings, and firing pin in motion.',
      };
    }
    if (u < 0.84) {
      return {
        step: '04 / 05 · IN THE BOX',
        title: 'Stripped Carrier Only — Transfer Your Parts',
        sub: 'Keep your broken-in bolt, cam pin, firing pin, and retaining pin. Drop them straight into the Speed-Tac carrier.',
      };
    }
    return {
      step: '05 / 05 · TWO FINISHES',
      title: 'ST2 Blacknitride™ & ST3 NP3+®',
      sub: 'Studio-lit 8620 steel in deep obsidian nitride or slick electroless nickel-PTFE. Fit depends on your magazine.',
    };
  }

  update(dt, elapsed, canApplyIdleParallax = false) {
    const sdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    // Liquid exponential spring smoothing on pointer
    const kPtr = 1.0 - Math.exp(-sdt * 6.5);
    this.ptrSmooth.lerp(this.ptrTarget, kPtr);

    // Project cursor ray onto Z=6.6 plane for 3D particle parting
    this._ray.setFromCamera(this.ptrSmooth, this.camera);
    this._ray.ray.intersectPlane(this._focusPlane, this.cursorWorld);

    if (this.particleMat) {
      this.particleMat.uniforms.uTime.value = elapsed;
      this.particleMat.uniforms.uCursor.value.copy(this.cursorWorld);
    }
    for (const cm of this.volCones) {
      cm.uniforms.uTime.value = elapsed;
    }

    if (this.scrollModeActive) {
      const kScr = 1.0 - Math.exp(-sdt * 8.5);
      this.scrollSmooth = THREE.MathUtils.lerp(this.scrollSmooth, this.scrollTarget, kScr);
      this.applyScrollChoreography(this.scrollSmooth);
      return true;
    }

    // Subtle Igloo idle breathing + mouse parallax sway on Orbit camera
    if (canApplyIdleParallax) {
      const breatheY = Math.sin(elapsed * 0.85) * 0.018;
      this.camera.position.x += this.ptrSmooth.x * 0.11;
      this.camera.position.y += this.ptrSmooth.y * 0.08 + breatheY;
    }
    return false;
  }
}
