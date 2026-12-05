// Holdtrace — the result card. 1080 x 1350 (4:5), made to be posted.
export function drawResultCard(cv, { E, G, S, r, code, marks, streak, challenge, reloadAvg, iaAvg, scene, band, newPb }) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, D = '"Barlow Condensed", "Arial Narrow", sans-serif', B = '"Barlow", system-ui, sans-serif';
  g.save(); g.clearRect(0, 0, W, H);
  // Hero: the range at dusk, fading into the card.
  if (scene) { g.save(); g.beginPath(); g.rect(0, 0, W, 640); g.clip(); scene.drawWorld(g, { w: W, h: 640, cx: W / 2 + 40, cy: 330, ppm: 3.4 }); g.restore(); }
  else { const sk = g.createLinearGradient(0, 0, 0, 640); sk.addColorStop(0, '#2c4466'); sk.addColorStop(0.7, '#c9b597'); sk.addColorStop(1, '#8a6a40'); g.fillStyle = sk; g.fillRect(0, 0, W, 640); }
  let gr = g.createLinearGradient(0, 260, 0, 700); gr.addColorStop(0, 'rgba(11,12,9,0)'); gr.addColorStop(1, '#0d0f0b'); g.fillStyle = gr; g.fillRect(0, 0, W, 720);
  g.fillStyle = '#0d0f0b'; g.fillRect(0, 700, W, H - 700);
  gr = g.createLinearGradient(0, 0, 0, 220); gr.addColorStop(0, 'rgba(8,9,7,0.75)'); gr.addColorStop(1, 'rgba(8,9,7,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, 220);
  // Header.
  g.fillStyle = '#f1ebdb'; g.font = `800 64px ${D}`; g.fillText('HOLD', 64, 104); const hw = g.measureText('HOLD').width; g.fillStyle = '#f2a93b'; g.fillText('TRACE', 64 + hw, 104);
  g.fillStyle = '#ffcf7a'; g.font = `700 22px ${D}`; g.letterSpacing = '6px'; g.fillText('DAILY RANGE', 66, 140); g.letterSpacing = '0px';
  g.textAlign = 'right'; g.fillStyle = '#f1ebdb'; g.font = `700 30px ${D}`;
  g.fillText(G.record ? 'RECORD RUN' : 'PRACTICE', W - 64, 92);
  g.fillStyle = '#c9c4ad'; g.font = `600 24px ${D}`;
  g.fillText(G.record ? G.key : `${E.dailyDifficulty(G.diff).name.toUpperCase()} · ${S.optic === 'chevron_bdc' ? '4X' : S.optic === 'irons' ? 'IRONS' : 'RED DOT'}`, W - 64, 126);
  if (streak > 0 && G.record) { g.fillStyle = '#8fd694'; g.font = `700 24px ${D}`; g.fillText(`${streak}-DAY STREAK`, W - 64, 160); }
  g.textAlign = 'left';
  // Score block.
  g.fillStyle = '#ffcf7a'; g.font = `700 26px ${D}`; g.letterSpacing = '5px'; g.fillText(`LANE ${E.DAILY.lane_number} · ${G.name}${G.unit ? ' · ' + G.unit : ''}`, 64, 600); g.letterSpacing = '0px';
  g.fillStyle = '#f7f1e2'; g.font = `800 230px ${D}`; g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 30; g.fillText(String(r.score), 54, 820); g.shadowBlur = 0;
  const sw = g.measureText(String(r.score)).width;
  g.fillStyle = '#a9a690'; g.font = `700 34px ${D}`; g.fillText('PTS', 70 + sw, 820);
  g.textAlign = 'right'; g.fillStyle = '#8fd694'; g.font = `800 88px ${D}`; g.fillText(`${r.hits}/${r.of}`, W - 64, 770);
  g.fillStyle = '#a9a690'; g.font = `700 26px ${D}`; g.fillText('TARGETS HIT', W - 64, 812);
  if (band && band.id !== 'unqualified') { const txt = band.name.toUpperCase(); g.font = `800 30px ${D}`; const bw2 = g.measureText(txt).width + 36, bx = W - 64 - bw2, by = 640;
    g.fillStyle = band.id === 'expert' ? '#f2a93b' : band.id === 'sharpshooter' ? '#cfd5da' : '#b98a5a'; roundRect(g, bx, by, bw2, 48, 24); g.fill(); g.fillStyle = '#16130c'; g.textAlign = 'center'; g.fillText(txt, bx + bw2 / 2, by + 35); g.textAlign = 'right'; }
  if (newPb) { g.fillStyle = '#ffcf7a'; g.font = `800 24px ${D}`; g.fillText('NEW PERSONAL BEST', W - 64, 620); }
  g.textAlign = 'left';
  // The 40 targets in course order: green center, amber edge, red miss.
  const x0 = 64, wAll = W - 128, step = wAll / 40, bw = step - 6, y0 = 880, hh = 92;
  for (let i = 0; i < 40; i++) { const m = marks[i] ?? 0, x = x0 + i * step;
    g.fillStyle = 'rgba(255,255,255,0.06)'; roundRect(g, x, y0, bw, hh, 4); g.fill();
    if (m) { g.fillStyle = m === 2 ? '#f2a93b' : '#8fd694'; const fh = m === 2 ? hh * 0.55 : hh; roundRect(g, x, y0 + hh - fh, bw, fh, 4); g.fill(); }
    else { g.fillStyle = '#e2553f'; roundRect(g, x, y0 + hh - 22, bw, 22, 4); g.fill(); } }
  g.fillStyle = '#7b7a68'; g.font = `600 20px ${D}`; g.letterSpacing = '3px'; g.fillText('40 TARGETS IN ORDER  ·  CENTER  ·  EDGE  ·  MISS', 64, y0 + hh + 40); g.letterSpacing = '0px';
  // Stats.
  const cells = [[r.centerHits, 'CENTER HITS'], [r.pairsCleared + r.triplesCleared, 'GROUPS CLEARED'], [reloadAvg != null ? reloadAvg.toFixed(1) + 's' : '—', 'AVG RELOAD'],
    [iaAvg != null ? iaAvg.toFixed(1) + 's' : '—', 'MALFUNCTION'], [r.penalty ? '−' + r.penalty : 'CLEAN', 'SAFETY'], [`+${r.speedBonus}`, 'SPEED']];
  const cw = (W - 128 - 5 * 14) / 6;
  cells.forEach(([v, l], i) => { const x = 64 + i * (cw + 14), y = 1060;
    g.fillStyle = 'rgba(255,255,255,0.05)'; roundRect(g, x, y, cw, 120, 14); g.fill(); g.strokeStyle = 'rgba(255,240,210,0.1)'; g.lineWidth = 2; g.stroke();
    g.textAlign = 'center'; g.fillStyle = '#f1ebdb'; g.font = `800 ${String(v).length > 4 ? 34 : 46}px ${D}`; g.fillText(String(v), x + cw / 2, y + 66);
    g.fillStyle = '#a9a690'; let fs = 16; g.font = `700 ${fs}px ${D}`;
    while (fs > 11 && g.measureText(l).width > cw - 14) { fs--; g.font = `700 ${fs}px ${D}`; }
    g.fillText(l, x + cw / 2, y + 98); g.textAlign = 'left'; });
  // Footer.
  g.strokeStyle = 'rgba(255,240,210,0.12)'; g.lineWidth = 2; g.beginPath(); g.moveTo(64, 1226); g.lineTo(W - 64, 1226); g.stroke();
  g.fillStyle = '#a9a690'; g.font = `700 22px ${D}`; g.letterSpacing = '4px'; g.fillText('RUN CODE', 64, 1284); const rcw = g.measureText('RUN CODE').width + 8 * 4 + 24; g.letterSpacing = '0px'; g.fillStyle = '#f2a93b'; g.font = `800 44px ${D}`; g.letterSpacing = '6px'; g.fillText(code, 64 + rcw, 1290); g.letterSpacing = '0px';
  g.textAlign = 'right';
  if (challenge) { const won = r.score > challenge.score; g.fillStyle = won ? '#8fd694' : '#f2a93b'; g.font = `800 34px ${D}`; g.fillText(won ? `BEAT ${challenge.by}'S ${challenge.score}` : `${challenge.by} STILL LEADS · ${challenge.score}`, W - 64, 1290); }
  else { g.fillStyle = '#f1ebdb'; g.font = `800 34px ${D}`; g.fillText(`BEAT ${G.name}: ${r.score}`, W - 64, 1290); }
  g.textAlign = 'left'; g.fillStyle = '#5f5e50'; g.font = `500 16px ${B}`; g.fillText('A simulation and a game. Not official training.', 64, 1324);
  g.restore();
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
