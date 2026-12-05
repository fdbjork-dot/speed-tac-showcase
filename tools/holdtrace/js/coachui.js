// Holdtrace: the coach's read. The engine (coachRun, analyzeTape) finds what happened; this file shows
// it, lets you look at any shot's tape, and, where the viewer offers it, has Claude say it out loud
// like a line coach. Claude only words the engine's findings. It never scores anything.
const POS = (p) => String(p || '').replace(/_/g, ' ');
export function renderCoach(root, { E, log, ctx, result, cap, name }) {
  const read = E.coachRun(log, ctx); root.innerHTML = '';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  root.append(el('div', 'lab', "The coach's read"));
  const said = el('p', 'coachSay'); root.append(said);
  const list = el('ol', 'coachList'); for (const f of read.top) list.append(el('li', '', f.line)); if (read.top.length) root.append(list);
  else root.append(el('p', 'fine', read.shots < 5 ? 'Not enough rounds on target to read.' : 'Nothing kept costing you. That string was clean.'));
  root.append(el('p', 'coachDrill', read.drill));
  // ---- the shot tape
  const shots = log.filter((s) => s.tape && s.tape.ok);
  if (shots.length) {
    root.append(el('div', 'lab', 'Shot tape: where your sights were'));
    const cv = el('canvas'); cv.width = 640; cv.height = 400; cv.className = 'tapeCv'; root.append(cv);
    const cap2 = el('p', 'tapeCap'); root.append(cap2);
    const row = el('div', 'row'); const prev = el('button', 'ghost', 'Prev'), worst = el('button', 'ghost', 'Worst'), next = el('button', 'ghost', 'Next'); row.append(prev, worst, next); root.append(row);
    let i = shots.reduce((b, s, k) => (s.tape.total < shots[b].tape.total ? k : b), 0);
    const draw = () => { const s = shots[i], t = s.tape, g = cv.getContext('2d'), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
      const ext = Math.max(2, Math.min(s.halfWMoa * 1.25, 9), ...t.trace.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y)) * 1.6), Math.abs(s.dxMoa) * 1.15, Math.abs(s.dyMoa) * 1.15), k = Math.min(W, H) / 2 / ext * 0.92, X = (x) => W / 2 - x * k, Y = (y) => H / 2 - y * k;
      // The target, drawn from the engine's own outline.
      const pts = (E.SILHOUETTES[s.type] || E.SILHOUETTES.full); g.beginPath(); pts.forEach(([fx, fy], j) => { const px = X(fx * s.halfWMoa), py = Y(s.halfHMoa - fy * 2 * s.halfHMoa); j ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath();
      g.fillStyle = 'rgba(86,104,60,0.55)'; g.fill(); g.strokeStyle = 'rgba(200,210,170,0.5)'; g.lineWidth = 1.5; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.moveTo(X(0) - 8, Y(0)); g.lineTo(X(0) + 8, Y(0)); g.moveTo(X(0), Y(0) - 8); g.lineTo(X(0), Y(0) + 8); g.stroke();
      const col = { hold: '#7fb2e6', press: '#f2c14b', follow: '#ff6b55' }; g.lineWidth = 2.5; g.lineJoin = 'round';
      for (const ph of ['hold', 'press', 'follow']) { const seg = t.trace.filter((p) => p.phase === ph); if (seg.length < 2) continue; g.strokeStyle = col[ph]; g.beginPath(); seg.forEach((p, j) => (j ? g.lineTo(X(p.x), Y(p.y)) : g.moveTo(X(p.x), Y(p.y)))); g.stroke(); }
      const br = t.trace.filter((p) => p.phase === 'press').pop(); if (br) { g.fillStyle = '#fff'; g.beginPath(); g.arc(X(br.x), Y(br.y), 5, 0, 6.283); g.fill(); }
      g.strokeStyle = s.hit ? '#8fe39a' : '#ff6b55'; g.lineWidth = 3; const ix = X(s.dxMoa), iy = Y(s.dyMoa); g.beginPath(); g.moveTo(ix - 8, iy - 8); g.lineTo(ix + 8, iy + 8); g.moveTo(ix + 8, iy - 8); g.lineTo(ix - 8, iy + 8); g.stroke();
      g.font = '600 15px "Barlow Condensed", sans-serif'; let lx = 12; for (const [c, lab] of [[col.hold, 'hold'], [col.press, 'press'], [col.follow, 'follow-through'], ['#fff', 'break'], [s.hit ? '#8fe39a' : '#ff6b55', 'impact']]) { g.fillStyle = c; g.fillRect(lx, H - 20, 10, 10); g.fillStyle = 'rgba(241,235,219,.8)'; g.fillText(lab, lx + 14, H - 11); lx += 26 + g.measureText(lab).width; }
      cap2.textContent = `Round ${s.n + 1} of ${log.length} · ${s.distanceM} m · ${POS(s.position)} · ${s.hit ? (s.zone === 'edge' ? 'edge hit' : 'center hit') : 'miss'} · heart ${Math.round(s.bpm)} · tape ${t.total}/100 (hold ${t.parts.hold}, aim ${t.parts.aim}, press ${t.parts.press}, breath ${t.parts.breath}, follow ${t.parts.follow}). ${t.line}`; };
    prev.onclick = () => { i = (i - 1 + shots.length) % shots.length; draw(); }; next.onclick = () => { i = (i + 1) % shots.length; draw(); };
    worst.onclick = () => { const order = shots.map((s, k) => k).sort((a, b) => shots[a].tape.total - shots[b].tape.total), at = order.indexOf(i); i = order[(at + 1) % Math.min(5, order.length)]; draw(); };
    draw();
  }
  // ---- Claude as the line coach (only where the viewer offers it)
  const talk = el('div', 'coachTalk'); talk.hidden = true; root.append(talk);
  const btn = el('button', 'cta', 'Hear it from the coach'); const small = el('small', '', 'Claude reads your shot tape and talks you through it'); btn.append(small);
  const ask = el('div', 'row'); const inp = el('input'); inp.placeholder = 'Ask the coach a question'; inp.maxLength = 160; inp.className = 'coachAsk'; const send = el('button', 'ghost', 'Ask'); ask.append(inp, send); ask.hidden = true;
  talk.append(btn, ask);
  const facts = { shooter: name, score: result.score, hits: `${result.hits}/${result.of}`, optic: ctx.optic, difficulty: ctx.difficulty, findings: read.findings.slice(0, 6).map((f) => ({ what: f.key, line: f.line })), drill: read.drill, numbers: read.facts,
    worst_shots: shots.slice().sort((a, b) => a.tape.total - b.tape.total).slice(0, 4).map((s) => ({ round: s.n + 1, m: s.distanceM, position: POS(s.position), hit: s.hit, tape: s.tape.total, weakest: s.tape.call, press: s.pressCall, in_pause: s.inPause, heart: Math.round(s.bpm) })) };
  const SYSTEM = 'You are a calm, experienced rifle marksmanship coach debriefing one shooter right after a 40 target pop-up course in Holdtrace, a phone game and simulation. It is not official training and you never call it official or Army anything. Use ONLY the facts in the JSON. Do not invent numbers. Talk to the shooter directly, plain words, short sentences, like a coach on the line. No lists, no headings, no markdown, no em dashes.';
  const convo = [];
  let sample = null, tts = null; cap('sample').then((s) => { sample = s; if (s) talk.hidden = false; }); cap('tts').then((t) => { tts = t; });
  async function run(q) {
    if (!sample) return; btn.disabled = send.disabled = true; said.classList.add('on'); said.textContent = 'The coach is looking at your tape.';
    convo.push({ role: 'user', content: q });
    try { const r = await sample(convo, { modelTier: 'quick', cache: false, onText: ({ text }) => { said.textContent = text; } }); const text = String(r.text || '').replace(/—/g, ', ');
      said.textContent = text; convo.push({ role: 'assistant', content: text }); btn.hidden = true; ask.hidden = false; if (tts) tts.speak(text, { rate: 1.05, voice: 'rounded' }).catch(() => {}); }
    catch (e) { convo.pop(); said.textContent = e && e.code === 'rate_limited' ? 'The coach is busy. Try again in a minute.' : ''; if (e && e.code === 'not_granted') talk.hidden = true; if (!said.textContent) said.classList.remove('on'); }
    btn.disabled = send.disabled = false;
  }
  btn.onclick = () => run(`${SYSTEM}\n\nGive the debrief in 5 sentences or fewer: one thing that went right, the biggest problem with its numbers, the next one if there is one, and the one drill to run next.\n\nFACTS:\n${JSON.stringify(facts)}`);
  const go = () => { const q = inp.value.trim(); if (!q) return; inp.value = ''; run(`Shooter asks: ${q}\nAnswer in 3 sentences or fewer, only from the facts you were given. If the facts do not cover it, say what to practice to find out.`); };
  send.onclick = go; inp.onkeydown = (e) => { if (e.key === 'Enter') go(); };
  return read;
}
