// Holdtrace — sound. Recorded 5.56 shots (CC0), synthesized mechanics, an outdoor tail, and the fixes
// that make it play on an iPhone:
//   1. navigator.audioSession.type = 'playback' (Safari 16.4+): plays with the ringer switch on silent.
//   2. A silent <audio> element started on the first touch: older iOS switches to the playback category.
//   3. The AudioContext is created and resumed inside the first touch, with a one-sample buffer played.
// If the recordings fail to load, every sound falls back to a synthesized one, so it is never silent.

export function createAudio(urls) {
  let ac = null, ears = null, master = null, verb = null, verbIn = null, on = true, unlocked = false, flip = 0, rub = null;
  const raw = {}, buf = {};
  for (const [k, u] of Object.entries(urls)) fetch(u).then((r) => (r.ok ? r.arrayBuffer() : null)).then((ab) => { if (ab) { raw[k] = ab; decode(); } }).catch(() => {});
  function decode() { if (!ac) return; for (const k of Object.keys(raw)) { if (buf[k] || !raw[k]) continue; ac.decodeAudioData(raw[k].slice(0)).then((b) => { buf[k] = b; raw[k] = null; }).catch(() => {}); } }

  // ~0.2 s of near-silence as a WAV data URI for the <audio> trick.
  function silentWav() {
    const n = 4410, b = new Uint8Array(44 + n * 2), dv = new DataView(b.buffer), s = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
    s(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, 22050, true); dv.setUint32(28, 44100, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); s(36, 'data'); dv.setUint32(40, n * 2, true);
    let str = ''; for (let i = 0; i < b.length; i++) str += String.fromCharCode(b[i]); return 'data:audio/wav;base64,' + btoa(str);
  }
  let tag = null;
  function unlock() {
    if (document.documentElement.dataset.club) return;
    if (!on) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) {}
    try {
      if (!tag) { tag = document.createElement('audio'); tag.setAttribute('playsinline', ''); tag.src = silentWav(); tag.loop = true; tag.volume = 0.01; }
      const p = tag.play(); if (p && p.catch) p.catch(() => {});
    } catch (_) {}
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = 0.9; ears = ac.createBiquadFilter(); ears.type = 'lowpass'; ears.frequency.value = 20000; ears.Q.value = 0.4; master.connect(ears).connect(ac.destination);
        // Outdoor tail: a long, dark decay, the sound rolling off the berms and hills.
        const len = Math.floor(ac.sampleRate * 2.2), ir = ac.createBuffer(2, len, ac.sampleRate);
        for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) { const t = i / ac.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * (t < 0.03 ? t / 0.03 : 1) * (0.6 + 0.4 * Math.sin(t * 9 + c)); } }
        verb = ac.createConvolver(); verb.buffer = ir; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
        verbIn = ac.createGain(); verbIn.gain.value = 0.32; verbIn.connect(lp).connect(verb).connect(master);
        // The faint scrape of the trigger taking up.
        const n = ac.sampleRate, nb = ac.createBuffer(1, n, n), dd = nb.getChannelData(0); for (let i = 0; i < n; i++) dd[i] = Math.random() * 2 - 1;
        const src = ac.createBufferSource(), f = ac.createBiquadFilter(); rub = ac.createGain(); src.buffer = nb; src.loop = true; f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 1.2;
        rub.gain.value = 0; src.connect(f).connect(rub).connect(master); src.start();
      }
      if (ac.state !== 'running') ac.resume();
      const b = ac.createBuffer(1, 1, 22050), s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); s.start(0);
      unlocked = true; decode();
    } catch (_) {}
  }
  for (const ev of ['touchstart', 'pointerdown', 'touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(ev, unlock, { passive: true, capture: true });

  const ok = () => ac && on && ac.state === 'running';
  const out = (pan = 0, wet = 0.5) => {
    const g = ac.createGain(); let node = g;
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); node = p; }
    node.connect(master); if (wet > 0) { const s = ac.createGain(); s.gain.value = wet; g.connect(s).connect(verbIn); }
    return g;
  };
  function noiseBurst(t, dur, f, q, gain, pan = 0, curve = 6, wet = 0.4) {
    const n = Math.max(1, Math.floor(ac.sampleRate * dur)), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, curve);
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = out(pan, wet); s.buffer = b; fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; g.gain.value = gain;
    s.connect(fl).connect(g); s.start(t);
  }
  function tone(t, f0, f1, dur, gain, type = 'square', pan = 0, wet = 0.15) {
    const o = ac.createOscillator(), g = out(pan, wet); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); o.start(t); o.stop(t + dur + 0.02);
  }
  function sample(name, t, gain, rate = 1, pan = 0, wet = 0.3) {
    const b = buf[name]; if (!b) return false; const s = ac.createBufferSource(), g = out(pan, wet); s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g); s.start(t); return true;
  }

  // Your shot: the recording, its echo off the backstop and the hills, then the round arriving.
  function shot({ hit = false, delay = 0.5, distM = 100 } = {}) {
    if (!ok()) return; const t = ac.currentTime; takeup(0);
    const name = (flip++ & 1) ? 'shot2' : 'shot1';
    if (!sample(name, t, 1.0, 0.985 + Math.random() * 0.03, 0, 0.55)) { noiseBurst(t, 0.45, 900, 0.5, 1.1, 0, 7, 0.6); tone(t, 140, 38, 0.3, 0.8, 'sine', 0, 0.3); }
    // Echo off the backstop (it comes back after the round has gone there and the sound has come back).
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    if (buf[name]) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[name]; g.gain.value = 0.16; s.connect(lp).connect(g).connect(master); s.start(t + 1.9); }
    // Brass hitting the ground is played by the page when its case actually lands (brass()).
    if (hit) { const at = t + delay, near = Math.max(0.28, 1 - (distM - 50) / 360);
      noiseBurst(at, 0.09, 950 + near * 700, 0.9, 0.5 * near, 0, 3.4, 0.2); tone(at, 260 + near * 120, 160, 0.12, 0.18 * near, 'triangle', 0, 0.1); }
  }
  // A shot on another lane: same rifle, off to the side, quieter and duller.
  function neighbourShot(pan, lane) {
    if (!ok()) return; const t = ac.currentTime + 0.01, g = Math.abs(lane) === 1 ? 0.42 : 0.24;
    // Two lanes over and beyond: the real far-field recording, crack then the long roll.
    if (Math.abs(lane) > 1 && buf.shotfar) { const s2 = ac.createBufferSource(), o2 = out(pan, 0.45); s2.buffer = buf.shotfar; s2.playbackRate.value = 0.97 + Math.random() * 0.06; o2.gain.value = 0.5; s2.connect(o2); s2.start(t); return; }
    // The next lane over: a real AR-15 recorded from beside the shooter (the side recording), panned to its side.
    if (Math.abs(lane) === 1 && buf.shotside) { const s1 = ac.createBufferSource(), o1 = out(pan, 0.6); s1.buffer = buf.shotside; s1.playbackRate.value = 0.97 + Math.random() * 0.06; o1.gain.value = 0.62; s1.connect(o1); s1.start(t); return; }
    const b = buf[(flip++ & 1) ? 'shot2' : 'shot1'];
    if (b) { const s = ac.createBufferSource(), lp = ac.createBiquadFilter(), o = out(pan, 0.6); lp.type = 'lowpass'; lp.frequency.value = Math.abs(lane) === 1 ? 4200 : 2600; s.buffer = b; s.playbackRate.value = 0.96 + Math.random() * 0.06; o.gain.value = g; s.connect(lp).connect(o); s.start(t); }
    else noiseBurst(t, 0.35, 800, 0.5, g, pan, 7, 0.6);
  }
  const click = () => { if (!ok()) return; const t = ac.currentTime; if (sample('dryfire', t, 0.9, 1, 0, 0.05)) return; if (!sample('hammer', t, 0.7, 1, 0, 0)) { tone(t, 2200, 900, 0.03, 0.25, 'square', 0, 0); noiseBurst(t, 0.02, 3000, 2, 0.3, 0, 3, 0); } };
  // Mechanics. Where a recording exists it is used; the rest is shaped noise. A lowpassed thud for
  // things hitting the ground, a short bright scrape for metal sliding on metal.
  function thud(t, gain, pan = 0) { const o = ac.createOscillator(), fl = ac.createBiquadFilter(), g = out(pan, 0.15); o.type = 'sine'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16); fl.type = 'lowpass'; fl.frequency.value = 300; o.connect(fl).connect(g); o.start(t); o.stop(t + 0.2);
    noiseBurst(t, 0.06, 420, 0.8, gain * 0.6, pan, 4, 0.1); }
  function scrape(t, dur, f, gain, pan = 0) { noiseBurst(t, dur, f, 3.5, gain, pan, 0.6, 0.05); }
  // Mag release button, the magazine sliding out of the well, then landing on the dirt.
  const magOut = () => { if (!ok()) return; const t = ac.currentTime; if (sample('magdetach', t, 0.9, 1, -0.1, 0.08)) { thud(t + 0.62, 0.4, -0.25); noiseBurst(t + 0.63, 0.14, 900, 0.6, 0.1, -0.25, 3, 0.1); return; } if (!sample('hammer', t, 0.18, 1.6, -0.1, 0)) tone(t, 2400, 1600, 0.02, 0.08);
    scrape(t + 0.03, 0.11, 2600, 0.22, -0.15); thud(t + 0.42, 0.45, -0.25); noiseBurst(t + 0.43, 0.14, 900, 0.6, 0.12, -0.25, 3, 0.1); };
  const magIn = (seated = true) => { if (!ok()) return; const t = ac.currentTime; if (sample('maginsert', t, seated ? 0.95 : 0.5, seated ? 1 : 0.92, 0, 0.08)) return; scrape(t, 0.07, 2200, 0.16);
    if (!sample('magseat', t + 0.06, seated ? 0.85 : 0.35, seated ? 1 : 0.85)) { noiseBurst(t + 0.06, 0.05, 1500, 1, 0.4, 0, 3, 0.05); if (seated) tone(t + 0.1, 1800, 1200, 0.03, 0.22); } };
  const boltRelease = () => { if (!ok()) return; const t = ac.currentTime; if (sample('boltdrop', t, 1.0, 1, 0, 0.12)) return; tone(t, 3000, 2200, 0.012, 0.06, 'square', 0, 0); if (!sample('bolt', t + 0.02, 0.95)) { noiseBurst(t, 0.07, 2400, 1, 0.6, 0, 3, 0.1); tone(t, 500, 220, 0.06, 0.3, 'square'); } };
  // Charging handle: pulled back (spring and scrape), let go, the bolt slams home.
  const rack = () => { if (!ok()) return; const t = ac.currentTime; if (sample('fullrack', t, 1.0, 1, 0.05, 0.12)) return; scrape(t, 0.16, 1700, 0.26, 0.1); tone(t + 0.02, 900, 1500, 0.14, 0.03, 'sawtooth', 0.1, 0);
    noiseBurst(t + 0.17, 0.03, 3200, 2, 0.25, 0.1, 3, 0); if (!sample('bolt', t + 0.24, 1.0)) { noiseBurst(t + 0.24, 0.06, 2600, 1, 0.55, 0, 3, 0.1); tone(t + 0.24, 600, 260, 0.05, 0.25); } };
  // One step of sear creep: a tiny dry tick, rougher on a gritty trigger.
  const grit = (amount = 0.5) => { if (!ok()) return; noiseBurst(ac.currentTime, 0.012, 3400 + Math.random() * 1400, 4, 0.05 + 0.09 * amount, 0, 1, 0); };
  // One sight click: the ball dropping into its notch, then the drum ringing. Clicks made in the same instant are spread out so each is heard.
  let detentAt = 0;
  const detent = (dir = 1) => { if (!ok()) return; const t = detentAt = Math.max(ac.currentTime, Math.min(ac.currentTime + 0.3, detentAt + 0.026)), j = 1 + (Math.random() - 0.5) * 0.05;
    noiseBurst(t, 0.009, 3900 * j, 3, 0.34, 0, 2, 0); tone(t, (dir > 0 ? 2350 : 2180) * j, 1500, 0.016, 0.07, 'triangle', 0, 0); tone(t + 0.003, 430 * j, 300, 0.022, 0.12, 'sine', 0, 0); };
  // A heavy wheel dropping into its notch: the catch, the weight arriving, a short ring.
  const clunk = () => { if (!ok()) return; const t = ac.currentTime, j = 1 + (Math.random() - 0.5) * 0.06; noiseBurst(t, 0.012, 2600 * j, 2.4, 0.4, 0, 2, 0); tone(t + 0.004, 165 * j, 82, 0.075, 0.34, 'sine', 0, 0); noiseBurst(t + 0.006, 0.045, 620 * j, 1.4, 0.3, 0, 3, 0); tone(t + 0.008, 1480 * j, 1390, 0.07, 0.035, 'triangle', 0, 0); };
  // Range day: boots on gravel or dirt, grass against your legs, a round pushed into a magazine, the bus door.
  const step = (gravel = 0) => { if (!ok()) return; const t = ac.currentTime, v = 0.8 + Math.random() * 0.4, pan = (stepL = -stepL) * 0.12; noiseBurst(t, 0.07, 190 * v, 0.8, 0.5, pan, 3, 0); noiseBurst(t + 0.015, 0.10, (gravel ? 2300 : 1150) * v, 0.7, gravel ? 0.2 : 0.09, pan, 2, 0); if (gravel) for (let i = 0; i < 3; i++) noiseBurst(t + 0.03 + Math.random() * 0.07, 0.014, 2600 + Math.random() * 2600, 3, 0.12, pan, 1, 0); };
  let stepL = 1;
  const rustle = (a = 1) => { if (!ok()) return; const t = ac.currentTime; noiseBurst(t, 0.24, 3600 + Math.random() * 1500, 0.6, 0.05 * a, Math.random() - 0.5, 1.2, 0); noiseBurst(t + 0.09, 0.2, 5200, 0.8, 0.03 * a, Math.random() - 0.5, 1.4, 0); };
  const seatRound = (n = 1) => { if (!ok()) return; const t = ac.currentTime, f = 1 + n * 0.02; noiseBurst(t, 0.05, 1700 * f, 1.6, 0.12, 0, 1, 0); tone(t + 0.035, 2100 * f, 1500, 0.03, 0.10, 'triangle', 0, 0); noiseBurst(t + 0.035, 0.014, 3300 * f, 3, 0.4, 0, 2, 0); tone(t + 0.037, 330, 210, 0.05, 0.16, 'sine', 0, 0); };
  const busDoor = () => { if (!ok()) return; const t = ac.currentTime; noiseBurst(t, 0.75, 4200, 0.5, 0.34, 0.1, 1.1, 0.1); noiseBurst(t + 0.18, 0.4, 900, 1, 0.12, 0.1, 1, 0.1); tone(t + 0.72, 190, 90, 0.10, 0.22, 'sine', 0.1, 0.1); noiseBurst(t + 0.72, 0.05, 700, 1, 0.3, 0.1, 3, 0.1); };
  // The bus on the road: a low diesel hum and tire noise, on while you ride.
  let bus = null;
  const engine = (go) => { if (bus) { const b = bus; bus = null; try { b.g.gain.setTargetAtTime(0, ac.currentTime, 0.25); setTimeout(() => b.stop.forEach((q) => { try { q.stop(); } catch (_) {} }), 1200); } catch (_) {} } if (!go || !ok()) return;
    const g = ac.createGain(), lp = ac.createBiquadFilter(), n = ac.createBufferSource(), nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = nb.getChannelData(0); let v = 0; for (let i = 0; i < d.length; i++) { v = v * 0.985 + (Math.random() * 2 - 1) * 0.12; d[i] = v; } n.buffer = nb; n.loop = true; lp.type = 'lowpass'; lp.frequency.value = 240; g.gain.value = 0; g.gain.setTargetAtTime(0.22, ac.currentTime, 0.6); n.connect(lp).connect(g); const o = [41, 82.6].map((f, i) => { const q = ac.createOscillator(), a = ac.createGain(); q.type = 'triangle'; q.frequency.value = f; a.gain.value = i ? 0.10 : 0.26; q.connect(a).connect(g); q.start(); return q; }); g.connect(master); n.start(); bus = { g, stop: [n, ...o] }; };
  // One case landing: every one a little different in pitch, the skip quieter than the first strike.
  const brass = (tone = 0.5, vol = 1) => { if (!ok()) return; const t = ac.currentTime, rate = 0.86 + tone * 0.3, pan = 0.3 + tone * 0.3; if (!sample('clink', t, 0.2 * vol, rate, pan, 0.05)) { tone2(t, 3100 + tone * 1400, vol); } };
  const tone2 = (t, f, vol) => { tone(t, f, f, 0.07, 0.035 * vol, 'sine', 0.35, 0); tone(t + 0.07, f * 1.48, f * 1.48, 0.05, 0.018 * vol, 'sine', 0.35, 0); };
  // Under stress hearing dulls: 0 is clear, 1 is heavily muffled. Smoothed so it never clicks.
  const muffle = (k) => { if (!ac || !ears) return; const f = 20000 * Math.pow(900 / 20000, Math.max(0, Math.min(1, k))); try { ears.frequency.setTargetAtTime(f, ac.currentTime, 0.25); } catch (_) {} };
  const lockBack = () => { if (!ok()) return; if (!sample('pullback', ac.currentTime, 0.95, 1, 0.05, 0.1)) rack(); };
  const safety = () => { if (!ok()) return; if (!sample('safety', ac.currentTime, 0.7, 1, 0, 0.03)) tick(900, 0.03, 0.08); };
  const trigReset = () => { if (!ok()) return; sample('trigreset', ac.currentTime, 0.35, 1, 0, 0); };
  // Palm slapping the magazine base: a dull hit, then the catch clicking if it was not seated.
  const tap = () => { if (!ok()) return; const t = ac.currentTime; thud(t, 0.5); sample('magseat', t + 0.01, 0.35, 0.8, 0, 0.05); };
  const tick = (f = 1300, d = 0.04, g = 0.12) => { if (!ok()) return; tone(ac.currentTime, f, f, d, g, 'square', 0, 0); };
  function heartbeat(hr, holding) {
    if (!ok()) return; const t = ac.currentTime, lvl = (0.05 + Math.max(0, hr - 70) / 45 * 0.14) * (holding ? 1.25 : 1), gap = Math.max(0.12, 0.18 * (75 / Math.max(60, hr)));
    for (const [dt, f0, f1, m] of [[0, 108, 52, 1], [gap, 128, 60, 0.68]]) { const o = ac.createOscillator(), fl = ac.createBiquadFilter(), g = ac.createGain(), t0 = t + dt;
      o.type = 'triangle'; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + 0.085); fl.type = 'lowpass'; fl.frequency.value = 175;
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(lvl * m, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11); o.connect(fl).connect(g).connect(master); o.start(t0); o.stop(t0 + 0.12); }
  }
  function takeup(speed) { if (rub && ac) try { rub.gain.setTargetAtTime(on ? Math.min(0.05, speed * 0.035) : 0, ac.currentTime, 0.03); } catch (_) {} }
  // Wind you can hear: filtered noise that rises and falls with the gusts. mph: crosswind speed.
  let windSrc = null, windGain = null, windFilt = null;
  function wind(mph) {
    if (!ok()) return;
    if (!windSrc) { const n = ac.sampleRate * 2, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let last = 0;
      for (let i = 0; i < n; i++) { last = 0.97 * last + 0.03 * (Math.random() * 2 - 1); d[i] = last * 6; }
      windSrc = ac.createBufferSource(); windSrc.buffer = b; windSrc.loop = true; windFilt = ac.createBiquadFilter(); windFilt.type = 'lowpass'; windFilt.frequency.value = 400; windGain = ac.createGain(); windGain.gain.value = 0;
      windSrc.connect(windFilt).connect(windGain).connect(master); windSrc.start(); }
    const m = Math.min(14, Math.abs(mph)); windGain.gain.setTargetAtTime(0.012 + m * 0.009, ac.currentTime, 0.4); windFilt.frequency.setTargetAtTime(250 + m * 70, ac.currentTime, 0.4);
  }
  // Separate menu foley. Neither sound uses the simulation RNG or requests recording access.
  function paper() {
    if (!ok()) return;
    const length = .19, n = Math.floor(ac.sampleRate * length);
    const buf = ac.createBuffer(1,n,ac.sampleRate), x = buf.getChannelData(0);
    let seed = 321;
    for(let i=0; i<n; ++i){
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      const u=i/n;
      x[i]=(seed/2147483648-1)*Math.sin(u*Math.PI)*(.6+.3*Math.cos(u*17));
    }
    const src=ac.createBufferSource(), f=ac.createBiquadFilter(), g=ac.createGain();
    src.buffer=buf;
    f.type='bandpass'; f.frequency.setValueAtTime(2300,ac.currentTime);
    f.frequency.exponentialRampToValueAtTime(550,ac.currentTime+length);
    g.gain.value=.075; src.connect(f).connect(g).connect(master); src.start();
  }
  function arrival(){
    if (!ok()) return;
    const t=ac.currentTime;
    for(const [offset,from,to] of [[0,2050,2670],[.17,2400,1750],[.41,2180,2650]])
      tone(t+offset,from,to,.115,.009,'sine',0,.0);
  }
  // The tower loudspeaker: a megaphone-ish beep before a command.
  const tower = () => { if (!ok()) return; const t = ac.currentTime; tone(t, 880, 880, 0.12, 0.07, 'sine', 0, 0.4); tone(t + 0.14, 660, 660, 0.16, 0.07, 'sine', 0, 0.4); };

  return {
    quietMenu(){ if (windGain && ac) windGain.gain.setTargetAtTime(0,ac.currentTime,.04); },
    paper, arrival, unlock, wind, shot, brass, muffle, neighbourShot, click, magOut, magIn, boltRelease, rack, lockBack, safety, trigReset, grit, detent, clunk, step, rustle, seatRound, busDoor, engine, tap, tick, heartbeat, takeup, tower,
    set on(v) { on = !!v; if (on) unlock(); if (master) master.gain.value = on ? 0.9 : 0; }, get on() { return on; },
    get state() { return !ac ? 'locked' : ac.state; }, get unlocked() { return unlocked; }, get loaded() { return Object.keys(buf); },
  };
}

// Range commands, spoken by the tower (speech synthesis) and shown on screen. Never claimed as official.
export function createTower(audio, show, ttsPromise = null) {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  let voice = null, queue = [], busy = false, enabled = true, tts = null, gen = 0;
  if (ttsPromise) ttsPromise.then((t) => { tts = t || null; }).catch(() => {});
  function pickVoice() {
    if (!synth) return; const vs = synth.getVoices(); if (!vs.length) return;
    voice = vs.find((v) => /en-US/i.test(v.lang) && /(Alex|Daniel|Fred|Aaron|Male|Google US English)/i.test(v.name)) || vs.find((v) => /en[-_]US/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || vs[0];
  }
  if (synth) { pickVoice(); synth.onvoiceschanged = pickVoice; }
  let synthTimer = 0;
  function next() {
    if (busy || !queue.length) return; const { text, sub, pause } = queue.shift(); busy = true; show(text, sub);
    audio.tower();
    // Each line finishes once, only for its own generation, and never hangs: a watchdog ends it
    // if the voice never reports back (iOS speech can stay silent forever).
    const my = gen; let fin = false;
    const done = () => { if (fin || my !== gen) return; fin = true; clearTimeout(dog); setTimeout(() => { if (my !== gen) return; busy = false; next(); }, pause ?? 250); };
    const dog = setTimeout(done, 2200 + text.length * 95);
    if (!enabled || !audio.on) { setTimeout(done, 400 + text.length * 45); return; }
    // A Claude voice when the page is running as an artifact, the phone's own voice otherwise.
    if (tts) { setTimeout(() => { if (my !== gen) return; tts.speak(text, { rate: 1.08, voice: 'rounded' }).then(done, (e) => { if (my !== gen) return; if (e && e.code === 'not_granted') tts = null; speakSynth(text, done, my); }); }, 240); return; }
    speakSynth(text, done, my);
  }
  function speakSynth(text, done, my) {
    if (!synth) { setTimeout(done, 400 + text.length * 45); return; }
    try { synth.cancel(); const u = new SpeechSynthesisUtterance(text); if (voice) u.voice = voice; u.rate = 1.04; u.pitch = 0.82; u.volume = 1; u.onend = done; u.onerror = done;
      clearTimeout(synthTimer); synthTimer = setTimeout(() => { if (my === gen) synth.speak(u); }, 260); }
    catch (_) { setTimeout(done, 400 + text.length * 45); }
  }
  return {
    say(text, sub = '', pause) { queue.push({ text, sub, pause }); next(); },
    now(text, sub = '') { this.clear(); this.say(text, sub, 200); },
    skip() { gen++; busy = false; clearTimeout(synthTimer); try { synth && synth.cancel(); } catch (_) {} try { tts && tts.stop(); } catch (_) {} setTimeout(next, 60); },
    clear() { gen++; queue = []; busy = false; clearTimeout(synthTimer); try { synth && synth.cancel(); } catch (_) {} try { tts && tts.stop(); } catch (_) {} },
    get idle() { return !busy && !queue.length; },
    set enabled(v) { enabled = !!v; }, get enabled() { return enabled; },
  };
}
