// A local notebook. The host supplies each result line exactly as it was displayed.
const KEY = 'ht_journal_v1';
const pad = n => String(n).padStart(2, '0');
const inksets = {
  midday: ['#799EAD', '#F7DFC0', '#F9E29B', '#A28D76', '#BD6843', '#D99454', '#31534B', '#153B33'],
  dawn: ['#8496A5', '#F1BF99', '#FCEBBA', '#9E7771', '#AC5F40', '#DA8B4A', '#3E5146', '#203A38'],
  dusk: ['#715F7D', '#E9825E', '#FFD995', '#A35549', '#7A3F39', '#CE6344', '#383F47', '#1E2C34'],
  overcast: ['#768887', '#D5CDBC', '#E8DAB6', '#827E70', '#8E7252', '#BA9A68', '#485444', '#263C39']
};

// A small screen print, painted once per page. No frame loop or remote images.
function printLandscape(canvas, theme) {
  const c = canvas.getContext('2d');
  if (!c) return;
  const [sky, haze, sun, far, mesa, sand, scrub, pine] = inksets[theme] || inksets.midday;
  let seed = 6331;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const fill = (color, points) => {
    c.fillStyle = color; c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath(); c.fill();
  };
  c.save(); c.scale(2, 2);
  const g = c.createLinearGradient(0, 0, 0, 107);
  g.addColorStop(0, sky); g.addColorStop(1, haze);
  c.fillStyle = g; c.fillRect(0, 0, 400, 160);
  c.fillStyle = sun; c.beginPath(); c.arc(285, 59, 31, 0, 2*Math.PI); c.fill();
  c.globalAlpha = .75;
  for (let i=0; i<13; i++) {
    const x = random()*400, y = 7+random()*66, w = 15+random()*70;
    fill(haze,[x,y,x+w*.55,y-2,x+w,y,x+w*.4,y+1]);
  }
  c.globalAlpha = 1;
  fill(far,[0,82,49,61,62,61,116,91,195,93,239,70,266,78,306,65,333,70,390,46,400,52,400,114,0,110]);
  fill(mesa,[0,82,33,72,72,76,102,59,112,57,118,46,122,46,124,37,147,36,152,40,165,39,169,56,182,56,188,66,200,71,209,80,247,95,285,93,331,77,338,64,361,62,375,56,400,50,400,109,0,111]);
  fill(sand,[146,37,152,40,165,39,163,45,161,46,162,58,169,56,181,57,178,60,165,63,154,83,154,58,149,64,151,44]);
  fill(sand,[110,58,118,46,123,46,120,50,121,58,103,68]);
  fill(scrub,[0,75,61,88,105,80,139,90,195,89,238,100,304,92,358,75,400,80,400,117,0,119]);
  fill(sand,[0,94,133,101,237,100,315,94,400,90,400,160,0,160]);
  for (let i=0; i<125; i++) {
    const x = random()*400, y = 101+random()*39;
    c.fillStyle = random()>.6 ? mesa : haze; c.fillRect(x, y, random()*24, 1);
  }
  for (let i=0; i<110; i++) {
    const x = random()*400, y = 107+random()*34, r = (y-102)*.115;
    c.fillStyle = scrub;
    c.beginPath(); c.ellipse(x,y,r*1.7,r*.68,0,Math.PI,Math.PI*2); c.fill();
  }
  fill(pine,[0,119,42,128,104,133,166,148,218,151,274,143,337,129,400,117,400,160,0,160]);
  function cactus(x,y,s) {
    c.save(); c.translate(x,y); c.scale(s,s);
    c.strokeStyle = pine; c.lineCap='round'; c.lineWidth=10;
    c.beginPath(); c.moveTo(0,2); c.lineTo(0,-87); c.stroke();
    c.lineWidth=7;
    c.beginPath(); c.moveTo(-2,-34); c.quadraticCurveTo(-18,-34,-18,-49); c.lineTo(-18,-60);
    c.moveTo(2,-49); c.quadraticCurveTo(16,-49,16,-61); c.lineTo(16,-72); c.stroke();
    c.strokeStyle = scrub; c.lineWidth=1.5;
    c.beginPath(); c.moveTo(2,-10); c.lineTo(2,-84); c.stroke(); c.restore();
  }
  cactus(54,135,1.21); cactus(86,137,.41); cactus(341,135,.62); cactus(384,127,.81);
  for (let i=0; i<120; i++) {
    const x = random()*400, y = 132+Math.sin(x/123)*18-random()*4;
    fill(pine,[x,y+4,x+random()*14-7,y-random()*12,x+5,y+6]);
  }
  c.globalAlpha = .12; c.fillStyle = '#fff3cf';
  for (let i=0; i<8500; i++) c.fillRect(random()*400, random()*160, .9,.7);
  c.restore();
}

function displayDate(value) {
  const d = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(value + 'T12:00:00') : new Date(value ?? Date.now());
  return (Number.isNaN(+d) ? new Date() : d).toLocaleDateString('en-US', {month:'short',day:'numeric',year:'numeric'});
}
function elapsed(value) {
  if (typeof value === 'string') return value;
  if (!Number.isFinite(value) || value < 0) return '';
  return Math.floor(value/60) + ':' + pad(Math.floor(value%60));
}

export function createJournal() {
  let data = {entries:[], note:''}, writable = true, at = 0, resumeFocus;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const loaded = JSON.parse(raw);
      if (!Array.isArray(loaded?.entries) || loaded.entries.some(row => !row || typeof row !== 'object')) throw new Error('Unsupported journal');
      data = loaded;
    }
  } catch { writable = false; }
  const dlg = document.createElement('dialog');
  dlg.id = 'htJournal';
  dlg.setAttribute('aria-labelledby', 'htJournalName');
  dlg.innerHTML = `
    <div class="htj-desk">
      <header>
        <svg aria-hidden="true" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">
          <path d="M3 5a2 2 0 0 1 2-2h15v15H5a2 2 0 0 0 0 4h15M3 5v15M18 18v4M7 3v15M10 8h7M10 11h5"/>
        </svg>
        <h2 id="htJournalName">Range journal</h2>
        <button class="htj-close" type="button" aria-label="Close journal" autofocus>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" stroke="currentColor" stroke-width="2"><path d="M4 4l14 14M4 18L18 4"/></svg>
        </button>
      </header>
      <div class="htj-cover">
        <div class="htj-leaf">
          <div class="htj-paper">
            <div class="htj-index"><span>Holdtrace</span><span class="htj-num"></span></div>
            <figure>
              <canvas width="800" height="320" aria-hidden="true"></canvas>
              <figcaption>Arizona <span></span></figcaption>
            </figure>
            <div class="htj-when"></div>
            <h3 aria-live="polite" aria-atomic="true"></h3>
            <p class="htj-summary"></p>
            <label for="htjNote"><span class="htj-label"></span><span class="htj-char"></span></label>
            <textarea id="htjNote" rows="3" maxlength="500" spellcheck="true" placeholder="Write a note…"></textarea>
            <div role="status" class="htj-save"></div>
          </div>
        </div>
        <div class="htj-wire" aria-hidden="true">${'<i></i>'.repeat(7)}</div>
      </div>
      <footer>
        <button type="button" class="htj-back" aria-label="Previous page"><span aria-hidden="true">‹</span> Prev</button>
        <span class="htj-counter"></span>
        <button type="button" class="htj-next" aria-label="Next page">Next <span aria-hidden="true">›</span></button>
      </footer>
    </div>`;
  document.body.appendChild(dlg);
  const find = s => dlg.querySelector(s);
  const note = find('textarea'), paper = find('.htj-paper'), leaf = find('.htj-leaf');
  const count = () => data.entries.length;
  const status = () => {
    find('.htj-save').textContent = writable ? 'Saved in this browser' : 'Storage unavailable. Changes last until you close this page.';
  };
  const save = () => {
    if (writable) {
      try { localStorage.setItem(KEY, JSON.stringify(data)); }
      catch { writable = false; }
    }
    status();
  };
  function show(dir = 0) {
    const item = data.entries[at-1];
    const theme = Object.hasOwn(inksets,item?.theme) ? item.theme : 'midday';
    printLandscape(find('canvas'),theme);
    find('figcaption span').textContent = item ? theme : 'Field notes';
    find('.htj-num').textContent = item ? 'No. ' + pad(at) : 'Inside cover';
    find('.htj-when').textContent = item ? [item.date,item.duration].filter(Boolean).join('   /   ') : 'Personal copy';
    find('h3').textContent = item ? item.title : 'Field notes';
    find('.htj-summary').textContent = item ? item.summary : count() ? 'Turn the page to read your first entry.' : 'Each finished session gets a page. Write a note here anytime.';
    find('.htj-label').textContent = item ? 'Session notes' : 'Cover notes';
    note.value = (item || data).note || '';
    counter(); status();
    find('.htj-back').disabled = at === 0;
    find('.htj-next').disabled = at === count();
    find('.htj-counter').textContent = at ? 'Page ' + pad(at) + ' / ' + pad(count()) : count() ? 'Cover' : 'No entries yet';
    leaf.scrollTop = 0;
    if (dir && paper.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      paper.getAnimations().forEach(a => a.cancel());
      paper.animate([
        { transform: 'translateX('+dir*18+'px) skewY('+dir*1.4+'deg)', opacity: .28 },
        { transform: 'translateX(0) skewY(0deg)', opacity: 1 }
      ],{duration:270, easing:'cubic-bezier(.22,1,.36,1)'});
    }
  }
  function counter() { find('.htj-char').textContent = note.value.length + ' / 500'; }
  function step(dir) {
    if (at + dir < 0 || at + dir > count()) return;
    const active = document.activeElement;
    at += dir;
    show(dir);
    if (active?.disabled) find(dir > 0 ? '.htj-back' : '.htj-next').focus({ preventScroll:true });
  }
  function open() {
    if (dlg.open) return;
    resumeFocus = document.activeElement;
    at = count(); show(); dlg.showModal(); dlg.scrollTop = 0;
  }
  function close() { if (dlg.open) dlg.close(); }
  function record({ title='Session', summary='', theme, date, duration } = {}) {
    data.entries.push({ title, summary, theme, date:displayDate(date), duration:elapsed(duration), note:'' });
    save();
    if (dlg.open) { at = count(); show(1); }
  }
  note.addEventListener('input', () => {
    (data.entries[at-1] || data).note = note.value;
    counter(); save();
  });
  find('.htj-back').onclick = () => step(-1);
  find('.htj-next').onclick = () => step(1);
  find('.htj-close').onclick = close;
  let swipe;
  leaf.addEventListener('pointerdown', e => {
    swipe = e.isPrimary && e.pointerType === 'touch' && !e.target.closest('label, textarea')
      ? { id:e.pointerId, x:e.clientX, y:e.clientY } : null;
  });
  leaf.addEventListener('pointercancel', () => { swipe = null; });
  leaf.addEventListener('pointerup', e => {
    if (swipe?.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.8)) step(dx < 0 ? 1 : -1);
  });
  dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
  dlg.addEventListener('close', () => resumeFocus?.focus?.({ preventScroll:true }));
  dlg.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.target === note || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); }
  });
  return {open, close, record, count};
}
