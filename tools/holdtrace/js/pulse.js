// Holdtrace: your real pulse. Three ways to read it, best first:
//   live   - a fingertip over the back camera while you play (needs camera access; not in every viewer)
//   clip   - record a 10 second video with a fingertip over the lens, the page reads it afterwards
//   tap    - two fingers on your neck, tap the pad on every beat
// The page only gathers brightness or tap times. The engine (pulse.js) turns them into a heart rate.
// Not a medical device.
export function createPulse(E) {
  const st = { bpm: null, quality: 0, source: null, at: 0, live: false, finger: false, status: '' };
  const listeners = new Set(), emit = () => listeners.forEach((f) => { try { f(st); } catch (_) {} });
  const cv = document.createElement('canvas'); cv.width = 24; cv.height = 24; const g = cv.getContext('2d', { willReadFrequently: true });
  function meanRgb(video) { try { g.drawImage(video, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; } const n = d.length / 4; return { r: r / n, g: gg / n, b: b / n }; } catch (_) { return null; } }
  const now = () => performance.now() / 1000;
  // ---- live
  let stream = null, video = null, buf = [], raf = 0, lastEst = 0;
  const liveSupported = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  async function startLive() {
    if (!liveSupported) { st.status = 'This viewer does not allow the camera. Use the clip or tap along.'; emit(); return false; }
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 30 } }, audio: false }); }
    catch (_) { st.status = 'Camera not allowed here. Use the clip or tap along.'; emit(); return false; }
    const track = stream.getVideoTracks()[0]; try { await track.applyConstraints({ advanced: [{ torch: true }] }); } catch (_) {}
    video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = stream; try { await video.play(); } catch (_) {}
    st.live = true; st.status = 'Cover the back camera with a fingertip. Light pressure.'; buf = []; emit();
    const tick = () => { if (!st.live) return; raf = requestAnimationFrame(tick); const c = meanRgb(video); if (!c) return; const t = now();
      st.finger = E.fingerOnLens(c); if (!st.finger) { buf = []; if (st.status.indexOf('Cover') !== 0) { st.status = 'Cover the back camera with a fingertip.'; emit(); } return; }
      buf.push({ t, v: c.r + c.g * 0.3 }); while (buf.length && buf[0].t < t - 10) buf.shift();
      if (t - lastEst > 1) { lastEst = t; const r = E.estimatePulse(buf); if (r.ok) { st.bpm = r.bpm; st.quality = r.quality; st.source = 'live'; st.at = t; st.status = 'Reading your pulse.'; } else st.status = buf.length < 180 ? 'Hold still. Reading.' : 'Weak signal. Press a little lighter.'; emit(); } };
    tick(); return true;
  }
  function stopLive() { st.live = false; cancelAnimationFrame(raf); try { stream && stream.getTracks().forEach((t) => t.stop()); } catch (_) {} stream = null; video = null; emit(); }
  // A live reading is only trusted while it is fresh.
  const liveBpm = () => (st.live && st.source === 'live' && st.finger && now() - st.at < 4 ? st.bpm : null);
  // ---- clip
  function analyzeClip(file, onProgress) {
    return new Promise((resolve) => {
      const v = document.createElement('video'), url = URL.createObjectURL(file), samples = []; let done = false, red = 0, frames = 0;
      const finish = () => { if (done) return; done = true; try { v.pause(); } catch (_) {} URL.revokeObjectURL(url);
        const r = E.estimatePulse(samples); const finger = frames ? red / frames > 0.6 : false;
        if (r.ok && finger) { st.bpm = Math.round(r.bpm); st.quality = r.quality; st.source = 'clip'; st.at = now(); st.status = 'Read from your clip.'; }
        else st.status = !finger ? 'That clip does not look like a fingertip over the lens. Cover it fully, flash on if you can.' : r.reason === 'too_short' ? 'Too short. Record about 10 seconds.' : 'Could not find a steady beat. Hold still and try again.';
        emit(); resolve({ ...r, finger }); };
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
      const grab = () => { if (done) return; const c = meanRgb(v); if (c && v.currentTime > 0) { samples.push({ t: v.currentTime, v: c.r + c.g * 0.3 }); frames++; if (E.fingerOnLens(c)) red++; if (onProgress && v.duration) onProgress(Math.min(1, v.currentTime / Math.min(v.duration, 20))); }
        if (v.ended || v.currentTime >= 20) { finish(); return; }
        if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(grab); else requestAnimationFrame(grab); };
      v.onended = finish; v.onerror = () => { st.status = 'This phone could not open that clip. Try tap along.'; done = true; emit(); resolve({ ok: false, reason: 'unreadable' }); };
      v.onloadeddata = () => { v.play().then(grab, () => { st.status = 'Could not play the clip. Try tap along.'; done = true; emit(); resolve({ ok: false, reason: 'unplayable' }); }); };
      setTimeout(finish, 30000);
    });
  }
  // ---- tap along
  let taps = [];
  function tap() { const t = now(); if (taps.length && t - taps[taps.length - 1] > 3) taps = []; taps.push(t); if (taps.length > 16) taps.shift();
    const r = E.tapPulse(taps); if (r.ok) { st.bpm = r.bpm; st.quality = r.quality; st.source = 'tap'; st.at = t; st.status = 'Got it. Keep tapping to refine.'; } else st.status = `Tap on every beat: ${Math.max(0, E.PULSE.min_taps - taps.length)} more.`; emit(); return r; }
  function reset() { st.bpm = null; st.quality = 0; st.source = null; st.status = ''; taps = []; buf = []; emit(); }
  return { state: st, liveSupported, startLive, stopLive, liveBpm, analyzeClip, tap, reset, onChange: (f) => { listeners.add(f); return () => listeners.delete(f); } };
}
