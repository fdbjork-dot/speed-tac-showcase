// Solana. All music and interference are generated in the device's audio context.
// Each fictional broadcast has its own arrangement, tempo and announcer copy.
const programs = [
  {
    band: 460, name: 'Cactus Club', song: 'Copper Morning', bpm: 74,
    intro: 'This is Cactus Club, four point six. Coffee’s hot. Pull up a chair.',
    chords: [[41,52,55,57,60],[38,48,52,53,57],[43,53,57,58,62],[36,52,55,58,62]],
    notes: [[69,72,76,74],[72,69,65,67],[70,74,72,69],[67,64,62,64]]
  },
  {
    band: 680, name: 'Mesa Road', song: 'Slow Train West', bpm: 88,
    intro: 'From the last porch light in the valley, this is Mesa Road. Six point eight.',
    chords: [[38,50,54,57,64],[43,47,50,55,62],[35,47,50,54,57],[33,49,52,57,62]],
    notes: [[66,69,74,76],[74,71,69,67],[66,62,66,69],[64,61,59,61]]
  },
  {
    band: 940, name: 'Night Bloom', song: 'Above the Wash', bpm: 60,
    intro: 'Night Bloom, nine point four. A little music for the long way home.',
    chords: [[40,50,54,55,59],[36,48,52,55,59],[43,47,50,57,59],[38,50,52,57,62]],
    notes: [[78,76,71,69],[67,71,74,76],[79,76,74,71],[69,64,66,69]]
  }
];

const dispatches = {
  dawn: 'First light on the ridge. Someone left two mugs on the porch. I saved you the warm one.',
  noon: 'The shade is getting short. Even the porch lizard has moved under the cooler.',
  gold: 'The sun just caught the rails out west. For half a minute, they looked like two strings of gold.',
  storm: 'A curtain of violet over the peaks. The old screen door is keeping time with us tonight.',
  rain: 'There’s a smell of creosote coming in through the open window. Desert rain, at last.',
  night: 'The last truck has gone down the hill. Just us, the crickets and the stars tonight.'
};

const clamp = (n, min, max) => Math.max(min, Math.min(max,n));
const mhz = n => (n / 100).toFixed(2);
const freq = n => 440 * 2 ** ((n - 69) / 12);
const stateKey = 'ht_solana_v1';

// A warm, narrow-band tabletop speaker. Noise runs through a separate bandpass.
// The brief look-ahead keeps the beat independent of visual frame rate.
function receiver(ac) {
  const gain = (v, out) => {
    const g = ac.createGain();
    g.gain.value=v; g.connect(out); return g;
  };
  const filter = (type, f, out) => {
    const node = ac.createBiquadFilter();
    node.type=type; node.frequency.value=f; node.connect(out); return node;
  };
  const master = gain(0, ac.destination);
  const speaker = filter('lowpass', 4100, filter('highpass', 94, master));
  const hiss = gain(0, filter('bandpass', 1420, speaker));
  const samples = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d=samples.getChannelData(0);
  let seed=3259;
  for(let j=0;j<d.length;j++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    d[j]=seed/2147483648-1;
  }
  const noise = ac.createBufferSource();
  noise.buffer=samples; noise.loop=true; noise.connect(hiss); noise.start();
  const wave = (...parts) => ac.createPeriodicWave(new Float32Array(parts.length+1),new Float32Array([0,...parts]));
  const tine=wave(1,.11,.24,.02,.04), twang=wave(1,.56,.2,.12,.02,.03), glass=wave(1,.09,.035,.08);
  const voices=[tine,twang,glass];
  const delay=ac.createDelay(.6);
  delay.delayTime.value=.337;
  delay.connect(gain(.18,speaker));
  delay.connect(gain(.24,delay));
  let music, hats, station=-1, bar=0, time=0, timer=0, nextID=0;
  function note(key,start,length,level,voice,attack=.018,bend=0) {
    const o=ac.createOscillator();
    if(voice)o.setPeriodicWave(voice);
    const f=freq(key);
    o.frequency.setValueAtTime(f*(1+bend),start);
    if(bend) o.frequency.exponentialRampToValueAtTime(f,start+.074);
    const e=gain(0,music);
    e.gain.setValueAtTime(0,start);
    e.gain.linearRampToValueAtTime(level,start+attack);
    e.gain.exponentialRampToValueAtTime(.0001,start+length);
    o.connect(e); o.start(start); o.stop(start+length+.02);
  }
  function brush(t,vol,decay){
    const e=gain(0,hats);
    noise.connect(e);
    e.gain.setValueAtTime(0,t);
    e.gain.linearRampToValueAtTime(vol,t+.006);
    e.gain.exponentialRampToValueAtTime(.0001,t+decay);
    setTimeout(()=>{ noise.disconnect(e); e.disconnect(); },Math.max(0,t+decay-ac.currentTime)*1000+100);
  }
  function measure(t){
    const s=programs[station], b=60/s.bpm, section=bar%4;
    const [root,...chord]=s.chords[section], melody=s.notes[section];
    const style=voices[station];
    note(root,t,b*2.8,.176);
    if(station!==2)note(root+7,t+b*2.5,b*1.4,.10);
    chord.forEach((k,i)=>note(k,t+i*(station===1?.045:.011),b*(station===2?6:3.8),.052,style,station===2?.34:.014));
    const times=station===1?[.5,1,2.5,3]:station===2?[.15,1.55,2.8,3.65]:[.6,1,2.1,3.6];
    times.forEach((offset,i)=>{
      if ((bar%2 && i===3) || (bar%8===7 && i===2))return;
      const k=melody[(bar%8>=4 ? 3-i : i)];
      note(k,t+b*offset,b*(station===2?2.8:1.46),.086,style,station===2?.12:.013,station===1 && i===2?-.061:0);
    });
    if(station!==2){
      for(const i of [0,1,2,3]){
        if(i%2===0)note(35,t+i*b,.24,.175,null,.004,.9);
        else brush(t+i*b,.043,.245);
        brush(t+(i+.57)*b,.022,.105);
      }
    }
    bar++;
  }
  function stop(){
    clearInterval(timer);
    if(music){
      const old=music, bus=hats;
      old.gain.setTargetAtTime(0,ac.currentTime,.018);
      setTimeout(()=>{old.disconnect();bus.disconnect()},150);
    }
    music=null; station=-1;
  }
  function tune(i,signal,onID){
    const now=ac.currentTime;
    if(station!==i){
      stop();
      if(i!==-1){
        station=i; bar=0; music=gain(0,speaker); music.connect(delay);
        hats=filter('highpass',3600,music);
        time=now+.07; nextID=now+31;
        const schedule=()=>{
          if(ac.state!=='running')return;
          const t=ac.currentTime;
          if(time<t-.2) time=t+.04;
          if(time<t+.22){measure(time);time+=240/programs[i].bpm;}
          if(t>nextID){onID();nextID=t+31;}
        };
        schedule();timer=setInterval(schedule,105);
      }
    }
    if(music)music.gain.setTargetAtTime(signal*.78,now,.045);
    hiss.gain.setTargetAtTime(.003 + (1-signal)*.088,now,.035);
  }
  return {
    tune, stop, level(n){ master.gain.setTargetAtTime(n,ac.currentTime,.024); },
    destroy(){stop();noise.stop();delay.disconnect();master.disconnect();}
  };
}

// A full cabinet grain drawn once, then scaled by the box. No active texture loop.
function veneer(canvas) {
  const w=canvas.width=260, h=canvas.height=600;
  const c=canvas.getContext('2d'), im=c.createImageData(w,h);
  let s=182;
  const rand=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)-.5;
  const bands=Float32Array.from({length:h+64},()=>rand()*24);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const v=25+y+4*Math.sin(x*.025+y*.027)+2*Math.sin(x*.066-y*.017)+3*Math.sin(x*.013+y*.042);
    const r=bands[Math.floor(v)] + Math.cos(v*.21)*6 + Math.sin(v*.051)*11+rand()*17;
    const off=(y*w+x)*4;
    im.data[off]=127+r;
    im.data[off+1]=61+r*.72;
    im.data[off+2]=29+r*.46;
    im.data[off+3]=255;
  }
  c.putImageData(im,0,0);
}

function drawScale(canvas) {
  const w=canvas.width=900, h=canvas.height=188;
  const c=canvas.getContext('2d');
  c.fillStyle='#342815';c.textAlign='center';
  for(let i=0;i<=60;i++){
    const x=54+i*13.2, size=i%10===0 ? 29:i%5===0?21:12;
    c.fillRect(x-1,18,2,size);
    if(i%10===0){ c.font='bold 42px Georgia, serif'; c.fillText(4+i/10,x,90); }
    c.fillRect(x-1,165-size,2,size);
  }
  c.fillRect(30,108,840,2);
  for(const p of programs){
    const x=54+(p.band-400)*1.32;
    c.fillStyle='#9e3416'; c.beginPath(); c.arc(x,109,7,0,7);c.fill();
  }
}


export function createClubRadio({ onChange = ()=>{} } = {}) {
  const dlg=document.createElement('dialog');
  dlg.id='htRadio'; dlg.setAttribute('aria-labelledby','htRadioName');
  function knob(id,label,min,max) {
    return `<label class="sr-ctrl sr-knob">
      <span class="sr-boss"><span class="sr-wheel"></span></span>
      <input id="${id}" type="range" min="${min}" max="${max}" aria-label="${label}">
      <span class="sr-mark">${label}</span>
    </label>`;
  }
  dlg.innerHTML=`
    <div class="sr-page">
      <div class="sr-head">
        <h2 id="htRadioName">Club radio</h2>
        <button type="button" class="sr-close" aria-label="Close radio" autofocus>
          <svg width="22" height="22" aria-hidden="true" viewBox="0 0 22 22"><path d="M4 4L18 18M18 4L4 18" stroke="currentColor" stroke-width="2"/></svg>
        </button>
      </div>
      <div class="sr-case">
        <canvas class="sr-wood" aria-hidden="true"></canvas>
        <div class="sr-grille" aria-hidden="true">
          <span class="sr-brand"><b>Solana</b><small>Model 07</small></span>
          <i class="sr-lamp"></i>
        </div>
        <div class="sr-glass">
          <canvas aria-hidden="true"></canvas><span class="sr-needle"></span>
          <input type="range" min="400" max="1000" class="sr-linear" aria-label="Shortwave frequency">
        </div>
        <div class="sr-bank">
          ${knob('srVolume','Volume',0,100)}
          <button type="button" class="sr-ctrl sr-switch" aria-label="Radio power" aria-pressed="false">
            <span class="sr-boss"><span class="sr-rocker">
            <svg width="25" height="25" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2V12M7 5A9 9 0 1 0 17 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span></span>
            <span class="sr-mark">Power</span>
          </button>
          ${knob('srTuner','Tuning',400,1000)}
        </div>
        <div class="sr-keys" role="group" aria-label="Station presets">
          ${programs.map((p,i)=>`<button type="button" data-station="${i}" aria-label="${p.name}, ${mhz(p.band)} megahertz">${(p.band/100).toFixed(1)}</button>`).join('')}
        </div>
      </div>
      <div class="sr-listing">
        <div class="sr-meta"><span class="sr-state"></span><span class="sr-freq"></span></div>
        <h3 aria-live="polite"></h3>
        <div class="sr-track"></div>
        <p class="sr-dispatch"></p>
        <p class="sr-guide">Drag a knob or tap a station preset.</p>
      </div>
    </div>`;
  document.body.appendChild(dlg);
  let raw={};
  try{raw=JSON.parse(localStorage.getItem(stateKey)) || {};}catch{}
  let band=Number.isInteger(raw.band)?clamp(raw.band,400,1000):460;
  let volume=Number.isInteger(raw.volume)?clamp(raw.volume,0,100):46;
  let weather='gold', power=false, active=true, sound=true, failed=false, drawn=false, destroyed=false;
  let engine, ac, idTimer, suspendTimer, speaking, seq=0, audible=-1, spokenKey='', report=false;
  const q=s=>dlg.querySelector(s);
  const tuning=q('#srTuner'), linear=q('.sr-linear'), loudness=q('#srVolume');
  const powerKey=q('.sr-switch');
  const stationKeys=[...dlg.querySelectorAll('[data-station]')];
  const available=()=>power && sound && active && !document.hidden && !destroyed;
  function save(){try{localStorage.setItem(stateKey, JSON.stringify({band,volume}));}catch{}}
  function selected(){return programs.findIndex(p=>Math.abs(p.band-band)<14);}
  function line(i){return report ? dispatches[weather] : programs[i].intro;}
  function render(){
    const i=selected(), station=programs[i], playing=available();
    dlg.classList.toggle('sr-on',power);
    powerKey.setAttribute('aria-pressed',String(power));
    stationKeys.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
    q('.sr-needle').style.left=(6+(band-400)*88/600)+'%';
    q('.sr-freq').textContent=mhz(band)+' MHz';
    for(const inp of [linear,tuning]){
      inp.value=band;inp.setAttribute('aria-valuetext',mhz(band)+' MHz'+(station?', '+station.name:''));
    }
    loudness.value=volume;loudness.setAttribute('aria-valuetext',volume+' percent');
    for(const el of [loudness,tuning]){
      const turn=(+el.value-el.min)/(el.max-el.min);
      el.parentElement.style.setProperty('--sr-turn',(turn*280-140)+'deg');
    }
    const state=!power?'Power off':!sound?'Sound off':failed?'Audio unavailable':!playing?'Paused':volume===0?'Muted':station?'On air':'Searching';
    q('.sr-state').textContent=state;
    const title=station?station.name:'Between stations';
    if(q('h3').textContent!==title)q('h3').textContent=title;
    q('.sr-track').textContent=station?station.song+'  /  Instrumental':'Shortwave static';
    q('.sr-dispatch').textContent=!power?'Tap Power or a station to listen. Music continues at the desk.':
      !sound?'Tap the speaker at the desk to turn sound back on.':failed?'Audio could not start in this browser. Try the power switch again.':
      !volume?'Turn up the volume to listen.':station?'“'+line(i)+'”':'Look for the three red marks on the dial.';
  }
  function silenceVoice(){
    clearTimeout(idTimer);
    if (speaking) {speaking=null;window.speechSynthesis?.cancel();}
    spokenKey='';
  }
  function announce(){
    const i=audible;
    if(i<0||!available()||volume===0)return;
    // Never use network voices. Caption-only operation works without any speech API.
    const synth=window.speechSynthesis;
    if(!synth||synth.speaking||synth.pending||!window.SpeechSynthesisUtterance)return;
    const voice=synth.getVoices().find(v=>v.localService && /^en([-_]|$)/i.test(v.lang));
    if(!voice)return;
    const text=line(i);
    if(spokenKey===text)return;
    spokenKey=text;
    const u=new SpeechSynthesisUtterance(text);
    u.voice=voice;u.lang=voice.lang;u.rate=.96;u.pitch=.88;u.volume=Math.min(.85,volume*.009);
    speaking=u;
    u.onend=u.onerror=()=>{if(speaking===u)speaking=null;};
    try{synth.speak(u);}catch{speaking=null;}
  }
  function sync(){
    const n=++seq;
    clearTimeout(suspendTimer);
    if(!available()||!volume){
      audible=-1;silenceVoice();
      if(engine){
        engine.level(0);engine.stop();
        suspendTimer=setTimeout(()=>{if(!destroyed && n===seq)ac.suspend().catch(()=>{});},120);
      }
      render();return;
    }
    if(!engine){
      try{
        ac=new (window.AudioContext||window.webkitAudioContext)();
        engine=receiver(ac);
      }catch{failed=true;render();return;}
    }
    failed=false;
    if(ac.state!=='running')ac.resume().catch(()=>{if(n===seq){failed=true;render();}});
    const i=selected();
    if(i!==audible){
      silenceVoice();audible=i;report=false;
      if(i>=0)idTimer=setTimeout(announce,800);
    }
    const signal=i<0?0:1-Math.pow(Math.abs(band-programs[i].band)/14,1.5);
    engine.level(volume/100);
    engine.tune(i,signal,()=>{report=!report;if(dlg.open)render();announce();});
    render();
  }
  function toggle(){
    power=!power;sync();onChange(power);return power;
  }
  function tune(newBand){
    band=clamp(Math.round(newBand),400,1000);sync();
  }
  for(const el of [tuning,linear]){
    el.oninput=()=>tune(+el.value);
    el.onchange=save;
  }
  loudness.oninput=()=>{volume=+loudness.value;if(!volume)silenceVoice();sync();};
  loudness.onchange=save;
  for(const el of [loudness,tuning]){
    let start;
    el.onpointerdown=e=>{
      if(e.button!==0||start)return;
      e.preventDefault();
      el.focus({preventScroll:true});
      start={x:e.clientX,y:e.clientY,v:+el.value,id:e.pointerId};
      el.setPointerCapture(e.pointerId);
    };
    el.onpointermove=e=>{
      if(start?.id!==e.pointerId)return;
      const pct=(e.clientX-start.x + start.y-e.clientY)/170;
      el.value=Math.round(start.v+pct*(el.max-el.min));el.oninput();
    };
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
      if(start?.id===e.pointerId){start=null;save();}
    };
  }
  powerKey.onclick=toggle;
  stationKeys.forEach((el,i)=>el.onclick=()=>{tune(programs[i].band);save();if(!power)toggle();else if(!sound)onChange(true);});
  q('.sr-close').onclick=()=>dlg.close();
  dlg.onclick=e=>{if(e.target===dlg)dlg.close();};
  document.addEventListener('visibilitychange',sync);
  function open(){
    if(destroyed||dlg.open)return;
    if(!drawn){veneer(q('.sr-wood'));drawScale(q('.sr-glass canvas'));drawn=true;}
    render();dlg.showModal();dlg.scrollTop=0;
    if(available()&&ac?.state!=='running')sync();
  }
  function close(){if(dlg.open)dlg.close();}
  return { open,close,toggle,isOn:()=>power,
    setWeather(key){weather=Object.hasOwn(dispatches,key)?key:'gold';if(dlg.open)render();},
    setActive(value){if(active!==!!value){active=!!value;sync();}},
    setSound(value){if(sound!==!!value){sound=!!value;sync();}},
    destroy(){
      close();destroyed=true;seq++;clearTimeout(suspendTimer);silenceVoice();
      document.removeEventListener('visibilitychange',sync);
      engine?.destroy();ac?.close().catch(()=>{});dlg.remove();
    }
  };
}
