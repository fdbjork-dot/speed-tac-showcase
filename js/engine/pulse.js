// Speed-Tac Simulation Engine: reading a real pulse. MODELED signal processing, not a medical device.
// The page gathers a brightness trace (a fingertip over the phone camera: blood makes the red
// channel dip on every beat) or a list of taps (two fingers on the neck, tap each beat). These
// functions turn either one into beats per minute and say how far to trust it.
import { clamp } from './util.js';

export const PULSE = { label: 'MODELED', min_bpm: 42, max_bpm: 190, fs: 30, min_seconds: 6, good_quality: 0.5, min_taps: 6 };

// samples: [{ t (seconds), v (mean red brightness, any scale) }], unevenly spaced is fine.
// Returns { ok, bpm, quality 0..1, seconds, reason }.
export function estimatePulse(samples, opts = {}) {
  const P = PULSE, fs = opts.fs || P.fs, out = { label: P.label, ok: false, bpm: null, quality: 0, seconds: 0, reason: 'too_short' };
  if (!samples || samples.length < 20) return out;
  const t0 = samples[0].t, t1 = samples[samples.length - 1].t; out.seconds = t1 - t0;
  if (out.seconds < P.min_seconds) return out;
  // Resample to a steady rate.
  const n = Math.floor(out.seconds * fs), x = new Array(n); let j = 0;
  for (let i = 0; i < n; i++) { const t = t0 + i / fs; while (j < samples.length - 2 && samples[j + 1].t < t) j++;
    const a = samples[j], b = samples[j + 1], u = clamp((t - a.t) / Math.max(1e-6, b.t - a.t), 0, 1); x[i] = a.v + (b.v - a.v) * u; }
  // Take out the slow drift (finger pressure, exposure) with a one-second moving average, then smooth.
  const w = Math.round(fs), d = new Array(n); let acc = 0; const pre = [0]; for (let i = 0; i < n; i++) { acc += x[i]; pre.push(acc); }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - (w >> 1)), b = Math.min(n, i + (w >> 1) + 1); d[i] = x[i] - (pre[b] - pre[a]) / (b - a); }
  const s = d.map((_, i) => (d[Math.max(0, i - 1)] + d[i] + d[Math.min(n - 1, i + 1)]) / 3);
  const mean = s.reduce((a, v) => a + v, 0) / n, sd = Math.sqrt(s.reduce((a, v) => a + (v - mean) ** 2, 0) / n);
  if (!(sd > 1e-9)) { out.reason = 'flat'; return out; }
  // Autocorrelation over the lags a human heart can make.
  const lo = Math.floor(fs * 60 / P.max_bpm), hi = Math.min(Math.ceil(fs * 60 / P.min_bpm), Math.floor(n / 2));
  const r = []; let best = -1;
  for (let L = lo; L <= hi; L++) { let c = 0; for (let i = 0; i + L < n; i++) c += (s[i] - mean) * (s[i + L] - mean); const v = c / ((n - L) * sd * sd); r.push(v); if (v > best) best = v; }
  if (best <= 0) { out.reason = 'no_rhythm'; return out; }
  // The shortest lag that is a local peak and nearly as strong as the best one: one beat, not two.
  let pick = -1; for (let k = 1; k < r.length - 1; k++) if (r[k] >= 0.85 * best && r[k] >= r[k - 1] && r[k] >= r[k + 1]) { pick = k; break; }
  if (pick < 0) pick = r.indexOf(best);
  const y0 = r[pick - 1] ?? r[pick], y1 = r[pick], y2 = r[pick + 1] ?? r[pick], den = y0 - 2 * y1 + y2, off = Math.abs(den) > 1e-9 ? clamp(0.5 * (y0 - y2) / den, -0.5, 0.5) : 0;
  const lag = lo + pick + off;
  out.bpm = Math.round(600 * fs / lag) / 10; out.quality = Number(clamp(r[pick], 0, 1).toFixed(2));
  out.ok = out.quality >= (opts.minQuality ?? P.good_quality); out.reason = out.ok ? 'ok' : 'noisy';
  return out;
}

// Is a fingertip really over the lens? A covered, lit lens is bright red and dark in green and blue.
export function fingerOnLens({ r, g, b }) { return r > 60 && r > g * 1.6 && r > b * 1.6; }

// tapsSec: the times (seconds) the shooter tapped, one per heartbeat. Returns { ok, bpm, quality }.
export function tapPulse(tapsSec) {
  const P = PULSE, out = { label: P.label, ok: false, bpm: null, quality: 0, taps: (tapsSec || []).length };
  if (!tapsSec || tapsSec.length < P.min_taps) return out;
  const iv = []; for (let i = 1; i < tapsSec.length; i++) iv.push(tapsSec[i] - tapsSec[i - 1]);
  const sorted = iv.slice().sort((a, b) => a - b), med = sorted[sorted.length >> 1];
  const good = iv.filter((v) => Math.abs(v - med) <= med * 0.3); if (good.length < P.min_taps - 2) return out;
  const m = good.reduce((a, v) => a + v, 0) / good.length, bpm = 60 / m;
  const spread = Math.sqrt(good.reduce((a, v) => a + (v - m) ** 2, 0) / good.length) / m;
  out.bpm = Math.round(bpm); out.quality = Number(clamp(1 - spread * 4, 0, 1).toFixed(2));
  out.ok = bpm >= P.min_bpm && bpm <= P.max_bpm && good.length / iv.length >= 0.7; return out;
}
