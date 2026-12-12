// A shaded porch, the disturbed air above the sand and a corrugated roof.
// All synthesis stays in this module. Its clock and random stream are private.
const CLIMATES = {
  // wind, wind color, rain, bird activity, insects
  dawn:  [.64, 510, 0,   1,   .14],
  noon:  [1,   840, 0,   .28, .07],
  gold:  [.83, 640, 0,   .57, .46],
  storm: [2.2, 410, .21, 0,   0],
  rain:  [1.1, 550, 1,   0,   .05],
  night: [.53, 380, 0,   0,   1]
};
const SEASONS = {
  spring: [1.1, 1.36, .85], summer: [1, .78, 1.4],
  autumn: [.9, 1, .64], winter: [1.22, .67, .10]
};

export function createAmbient() {
  let weather = 'gold', season = 'autumn';
  let enabled = false, active = false, ducked = false, destroyed = false;
  let ac, out, bus, breeze, roof, noise, cricket, timer, pauseTimer;
  let seed = (Date.now() ^ 0x79da04cf) >>> 0;
  const random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
  const range = (a,b) => a + random() * (b-a);
  const sources = new Set();
  const ready = () => ac && bus && active && enabled && !destroyed && !document.hidden;
  const now = () => ac.currentTime + .012;

  function glide(param, to, tau) {
    param.cancelScheduledValues(ac.currentTime);
    param.setTargetAtTime(to, ac.currentTime, tau);
  }
  function track(src, t, duration) {
    sources.add(src);
    src.onended = () => { sources.delete(src); src.disconnect(); };
    src.start(t);
    if (duration) src.stop(t + duration);
  }
  function stereo(src, pan, destination) {
    if (ac.createStereoPanner) {
      const p = ac.createStereoPanner();
      p.pan.value = pan; src.connect(p); p.connect(destination);
    } else src.connect(destination);
  }
  function gain(value, dest) {
    const g = ac.createGain(); g.gain.value = value; g.connect(dest); return g;
  }
  function filter(type, freq, q) {
    const f = ac.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    return f;
  }
  function samples(seconds, synth) {
    // The top octave is intentionally quiet. A small mono buffer serves both ears.
    const rate = 24000, b = ac.createBuffer(1, Math.ceil(seconds*rate), rate);
    const pcm = b.getChannelData(0);
    for(let i = 0; i < pcm.length; i++) pcm[i] = synth(i/rate);
    return b;
  }
  function build() {
    noise = samples(2.73, () => random()*2-1);
    // Four wing strokes per trill. Shape the ends so quiet nights have no clicks.
    cricket = samples(.166, t => {
      const u = t % .041;
      if (u > .025) return 0;
      return Math.sin(Math.PI*u/.025)**2 * Math.sin(Math.PI*2*u*(4050 + u*6800)) * .82;
    });
    out = gain(0, ac.destination);
  }

  function mix() {
    if (!ready()) return;
    const [wind, hue, rain] = CLIMATES[weather];
    const [seasonWind] = SEASONS[season];
    glide(breeze.gain, wind * seasonWind, .52);
    glide(roof.gain, rain, .54);
    for(const band of breeze.colors) glide(band.frequency, hue*band.ratio, .65);
    glide(out.gain, ducked ? .23 : .69, .1);
  }
  function bed() {
    // The breeze fades up separately. First-tap effects should stay audible.
    out.gain.cancelScheduledValues(ac.currentTime);
    out.gain.setValueAtTime(ducked ? .23 : .69, ac.currentTime);
    bus = gain(1, out);
    breeze = gain(0, bus); breeze.colors = [];
    roof = gain(0, bus);
    // Async loop lengths, filter centers and modulation keep both channels moving.
    for(const side of [-1,1]){
      const src = ac.createBufferSource();
      src.buffer = noise; src.loop = true;
      src.playbackRate.value = side < 0 ? .821 : .979;
      const f = filter('bandpass', 420, .81);
      f.ratio = side < 0 ? .7 : 1.18;
      breeze.colors.push(f);
      const level = ac.createGain(); level.gain.value = .085;
      src.connect(f); f.connect(level); stereo(level, side*.78, breeze);
      const wave = ac.createOscillator();
      wave.frequency.value = side < 0 ? .093 : .141;
      wave.connect(gain(.036, level.gain));
      const mist = filter('bandpass',side < 0 ? 2420 : 3320,.86);
      src.connect(mist);
      const fine = ac.createGain(); fine.gain.value=.066;
      mist.connect(fine); stereo(fine, -side*.69, roof);
      track(wave, now()); track(src, now());
    }
    mix();
    const t = now();
    next = {bird:t+.55, insect:t+.35, board:t+range(7,14), rain:t+.2, gust:t+1.5};
    schedule();
  }

  function envelope(src,t,level,attack,tail,pan) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t+attack);
    g.gain.exponentialRampToValueAtTime(.00001,t+attack+tail);
    src.connect(g); stereo(g,pan,bus);
  }
  function note(t, start, end, level, attack, decay, pan) {
    const tone=ac.createOscillator();
    tone.frequency.setValueAtTime(start,t);
    tone.frequency.exponentialRampToValueAtTime(end,t+attack+decay*.52);
    envelope(tone,t,level,attack,decay,pan);
    track(tone,t,attack+decay+.02);
  }
  function rush(t,freq,q,level,attack,decay,pan,end=freq) {
    const src = ac.createBufferSource();
    src.buffer = noise; src.loop = true; src.playbackRate.value=range(.83,1.2);
    const f=filter('bandpass',freq,q);
    f.frequency.setValueAtTime(freq,t);
    f.frequency.exponentialRampToValueAtTime(end,t+attack+decay*.6);
    src.connect(f); envelope(f,t,level,attack,decay,pan);
    track(src,t,attack+decay+.02);
  }
  function birds(t) {
    const pan=range(-.89,.89), pitch=range(1230,2130);
    const pattern = random()<.52
      ? [[0,1,1.36,.18],[.157,1.32,.82,.2],[.39,1.27,1.05,.22]]
      : [[0,1.18,.86,.23],[.29,.87,1.14,.24]];
    for(const [dt,a,b,d] of pattern){
      const volume=range(.005,.014);
      note(t+dt,pitch*a,pitch*b,volume,.022,d,pan);
      note(t+dt,pitch*a*2.01,pitch*b*2.01,volume*.13,.013,d*.72,pan);
    }
  }
  function trill(t, pan, rate, loudness) {
    const src=ac.createBufferSource();
    src.buffer=cricket; src.playbackRate.value=rate;
    const g=ac.createGain(); g.gain.value=loudness;
    src.connect(g); stereo(g,pan,bus); track(src,t);
  }
  function creak(t, pan, amplitude=1) {
    rush(t,415,3,.055*amplitude,.03,.54,pan,215);
    for(let j=0;j<4;j++){
      const f = 405-j*46;
      note(t+j*.042,f,f*.84,.012*amplitude,.013,.124,pan);
    }
  }
  let next;
  function schedule() {
    if(!ready()) return;
    const t=now(), [,hue,rain,avian,song]=CLIMATES[weather];
    const [,birdFactor,insectFactor]=SEASONS[season];
    const insects = song*insectFactor;
    // A short lookahead avoids relying on frame timing or a per-frame audio update.
    if(t+.16>=next.bird) {
      if(avian>0) birds(Math.max(t,next.bird));
      next.bird=t+(avian ? range(3.4,7.5)/(avian*birdFactor) : 2);
    }
    if(t+.16>=next.insect){
      const start = Math.max(t,next.insect);
      if(insects>.03) {
        const side=random()>.5 ? .73 : -.62;
        const scale=side>0?1:.889;
        const vol=Math.min(.012,insects*.007)*range(.65,1.15);
        trill(start,side,scale,vol);
        if (insects > .3) trill(start+range(.23,.32),side,scale*.993,vol*.8);
      }
      next.insect=start+range(.54,.95)/Math.max(.23,insects);
    }
    if(t+.16>=next.board) {
      creak(Math.max(t,next.board),range(-.65,.65),.53);
      next.board=t+range(18,52);
    }
    if(t+.16>=next.rain){
      if(rain) {
        for(let k=0;k<4;k++){
          const pan=range(-.95,.95), time=t+range(0,.22);
          const f=range(1180,3520), v=range(.25,1)*rain;
          rush(time,f,2.7,.089*v,.002,.078,pan);
          note(time,f*.43,f*.41,.016*v,.002,.105,pan);
        }
      }
      next.rain=t+.31;
    }
    if(t+.16>=next.gust) {
      const wet = weather==='storm';
      rush(t,hue*.7,2.2,wet ? .23 : .048,range(.5,1.2),range(1.8,3.4),range(-.8,.8),hue*1.44);
      next.gust=t+range(3.5,9);
    }
    timer=setTimeout(schedule,150);
  }
  function thunder() {
    if(!ready())return;
    const t=now(), p=range(-.58,.58);
    // Low rounded attack followed by two quieter reflections in the hills.
    rush(t,162,.61,.86,.09,2.4,p,56);
    rush(t+.32,104,1.45,.75,.25,3.9,-p,73);
    rush(t+.95,224,.88,.29,.2,2.5,p*.5,105);
  }
  function foley(kind) {
    if(!ready())return;
    const t=now();
    switch(kind){
      case 'mug':
        rush(t,358,1,.54,.003,.15,-.25);
        for(const [pitch,vol] of [[755,.06],[1424,.032],[2364,.011]])
          note(t+.009,pitch,pitch*.998,vol,.003,.37,-.25);
        break;
      case 'page':
      case 'postcard':
        rush(t,880,.7,.11,.039,.16,-.28,2900);
        rush(t+.066,2800,1.8,.094,.054,.22,.17,640);
        if(kind==='postcard') rush(t+.23,465,1,.28,.003,.13,.21);
        break;
      case 'footsteps':
        for(let j=0;j<3;j++){
          const at=t+j*.38, pan=(j-1)*.43;
          rush(at,180,.89,.48,.014,.24,pan);
          rush(at+.018,1760,1.8,.112,.014,.2,pan,760);
          for(let i=0;i<4;i++)rush(at+range(.01,.11),range(720,3700),3,.07,.002,.068,pan);
        }
        break;
      case 'fan':
        rush(t,1250,1.6,.21,.003,.074,.26);
        rush(t+.065,1830,1.8,.14,.003,.051,.26);
        rush(t+.1,132,1.2,.103,.44,1.45,.22,315);
        break;
      case 'door':
        creak(t,-.42);
        rush(t+.32,175,.93,.71,.008,.28,.15);
        rush(t+.344,640,2.7,.32,.003,.13,.14);
        break;
    }
  }
  function stop() {
    clearTimeout(timer); clearTimeout(pauseTimer);
    if(!ac || ac.state==='closed') return;
    if(bus) {
      const retired=bus;
      glide(retired.gain,0,.008);
      for(const src of sources) {
        try {src.stop(ac.currentTime+.045);} catch {}
      }
      sources.clear(); bus=null;
      setTimeout(()=>retired.disconnect(),65);
    }
    pauseTimer=setTimeout(()=>{
      pauseTimer=null;
      if(!ready() && ac.state==='running') ac.suspend().catch(()=>{});
    },90);
  }
  function sync(){
    if(!ac || destroyed) return;
    if(!enabled || !active || document.hidden) {
      if(bus || (!pauseTimer && ac.state==='running')) stop();
      return;
    }
    clearTimeout(pauseTimer);
    if(ac.state!=='running') ac.resume().catch(()=>{});
    if(!bus) bed();
  }
  function unlock(){
    if(destroyed)return;
    if(!ac) {
      const Audio=window.AudioContext || window.webkitAudioContext;
      if(!Audio)return;
      try {ac=new Audio();build();} catch {ac?.close().catch(()=>{}); ac=null;return;}
    }
    sync();
  }
  document.addEventListener('visibilitychange',sync);
  return {
    unlock, thunder, foley,
    setWeather(key){
      if(!Object.hasOwn(CLIMATES,key) || weather===key)return;
      weather=key;
      if(ready()){
        next.bird=now()+.64; next.insect=now()+.32;next.gust=now()+.77;
        mix();
      }
    },
    setSeason(key){if(Object.hasOwn(SEASONS,key)){season=key;mix();}},
    setSound(on){enabled=!!on;sync();},
    setActive(on){active=!!on;sync();},
    duck(on){ducked=!!on; if(ready())glide(out.gain,ducked ? .23 : .69,.13);},
    destroy(){
      if(destroyed)return;
      destroyed=true;document.removeEventListener('visibilitychange',sync);
      stop();clearTimeout(pauseTimer);
      if(ac && ac.state!=='closed') ac.close().catch(()=>{});
    }
  };
}
