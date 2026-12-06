// Try-it lab result: the two groups side by side. Draws only; the groups and the verdict are the
// engine's (labGroup, compareLab).
export function drawLabResult(cv, { E, sides }) {
  const a = sides[0], b = sides[1] || null, list = sides.slice(0, 2);
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, pw = W / list.length;
  g.clearRect(0, 0, W, H);
  list.forEach((s, i) => {
    // Each side on its own scale: the target fills the panel, so a far target is not a speck.
    const target = s.target; let ext = Math.max(target.halfHeightMoa, target.halfWidthMoa) * 1.15;
    for (const q of s.shots) ext = Math.max(ext, Math.abs(q.x) + 1, Math.abs(q.y) + 1);
    ext = Math.min(ext, Math.max(target.halfHeightMoa, target.halfWidthMoa) * 2.4); const k = (Math.min(pw, H - 70) / 2 - 14) / ext;
    const cx = pw * i + pw / 2, cy = 44 + (H - 70) / 2, X = (x) => cx - x * k, Y = (y) => cy - y * k;   // +x is left, +y is up
    g.fillStyle = '#f2a93b'; g.font = '800 30px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.fillText(`${s.tag} · ${s.name}`.toUpperCase(), cx, 34, pw - 16);
    const poly = E.SILHOUETTES[target.type] || E.SILHOUETTES.full;
    g.beginPath(); poly.forEach(([fx, fy], j) => { const px = X(fx * target.halfWidthMoa), py = Y(target.halfHeightMoa - fy * 2 * target.halfHeightMoa); j ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath();
    g.fillStyle = 'rgba(96,112,80,.6)'; g.fill(); g.strokeStyle = 'rgba(236,232,220,.4)'; g.lineWidth = 2; g.stroke();
    const G = s.group;
    if (G.n) { g.strokeStyle = 'rgba(242,193,75,.9)'; g.lineWidth = 2; g.setLineDash([6, 6]); g.beginPath(); g.arc(X(G.centerX), Y(G.centerY), Math.max(3, G.meanRadiusMoa * k), 0, 6.283); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.moveTo(X(G.centerX) - 8, Y(G.centerY)); g.lineTo(X(G.centerX) + 8, Y(G.centerY)); g.moveTo(X(G.centerX), Y(G.centerY) - 8); g.lineTo(X(G.centerX), Y(G.centerY) + 8); g.stroke(); }
    for (const q of s.shots) { const px = Math.max(pw * i + 10, Math.min(pw * (i + 1) - 10, X(q.x))), py = Math.max(50, Math.min(H - 30, Y(q.y)));
      g.fillStyle = '#0b0d0a'; g.beginPath(); g.arc(px, py, 6, 0, 6.283); g.fill(); g.strokeStyle = q.hit ? '#8fe39a' : '#ff6b55'; g.lineWidth = 3; g.stroke(); }
    g.fillStyle = 'rgba(236,232,220,.7)'; g.font = '600 20px "Barlow", sans-serif'; g.fillText(G.n ? `${G.hits} of ${G.n} hits · ${G.meanRadiusMoa.toFixed(1)} MOA` : 'no rounds', cx, H - 10, pw - 16);
  });
  if (b) { g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2; g.beginPath(); g.moveTo(pw, 12); g.lineTo(pw, H - 12); g.stroke(); }
}
