// Lane 07 visitor card. The date on each souvenir belongs to the clubhouse in Arizona.
const portraits = ['Coyote', 'Owl', 'Jackrabbit', 'Quail'];
const patches = ['Saguaro', 'Mesa', 'Monsoon', 'Moonrise'];
const seasons = ['Winter', 'Spring', 'Summer', 'Autumn'];
const skies = {dawn:'First light', noon:'High noon', gold:'Golden hour', storm:'Monsoon', rain:'Evening rain', night:'Midnight'};
const D = '#162d29', W = '#fff0cb', R = '#bf512f', Y = '#ffbb55', S = '#8ca79e';
const TAU = Math.PI*2;
const two = n => String(n).padStart(2,'0');
const sanitize = name => String(name || '').toUpperCase().replace(/[^A-Z0-9 _.\-]/g, '').trim().slice(0,16);
function art(canvas, width = 100, height = 100) {
  canvas.width = width * 2; canvas.height = height * 2;
  const c = canvas.getContext('2d');
  c.scale(2,2); c.lineJoin = c.lineCap = 'round';
  const path = (color, d, weight = 0) => {
    const p = new Path2D(d);
    if(weight){c.lineWidth=weight; c.strokeStyle=color; c.stroke(p);}
    else {c.fillStyle=color; c.fill(p);}
  };
  const dot = (color,x,y,r,h=r,rot=0) => {
    c.fillStyle=color; c.beginPath(); c.ellipse(x,y,r,h,rot,0,TAU); c.fill();
  };
  const rect = (color,x,y,w,h) => { c.fillStyle=color; c.fillRect(x,y,w,h); };
  const circle = (r) => {c.beginPath(); c.arc(50,50,r,0,TAU); c.clip();};
  const mirror = (fn) => { fn(); c.save(); c.translate(100,0); c.scale(-1,1); fn(); c.restore(); };
  return {c,path,dot,rect,circle,mirror};
}
export function drawPortrait(canvas, portrait) {
  const {c,path:p,dot:o,rect:r,circle,mirror} = art(canvas);
  circle(50);
  r(['#ebb060','#76a69e','#b8caba','#f0aa75'][Math.max(0,portraits.indexOf(portrait))],0,0,100,100);
  o('#ffe2a3',76,24,13);
  p('#ffffff47','M0 32H14L32 34H0ZM64 27H92L100 30H59Z');
  p('#5d69694f','M0 49L14 40L22 44L42 29L90 53L100 44V100H0Z');
  o(D,51,101,41,25);
  if(portrait==='Quail'){
    o('#546e76',53,87,31,37);
    o('#d7ae6f',65,88,20,26);
    for(let i=0;i<8;i++)p(D,'M'+(43+i%3*11)+' '+(78+~~(i/3)*8)+'l4 3 3-4',1.8);
    p('#f4e9c7','M20 49Q27 19 56 25Q79 30 77 49Q72 56 55 69L37 72Q17 68 20 49Z');
    p('#983b25','M20 47Q26 11 61 24L72 37Q41 29 20 47');
    p(D,'M26 49Q41 35 62 37L76 44L64 54Q47 75 33 62Z');
    p(D,'M70 44L91 51L74 55L64 53Z');
    o(W,56,45,4.3); o(D,57,45,3); o(W,58,44,1);
    p(D,'M44 25Q39 11 59 11',3); o(D,60,11,9,5,.4);
    p('#334b54','M23 74Q53 76 58 101L23 103Z');
    for(let i=0;i<3;i++)p(W,'M'+(22+i*7)+' 79l11 15',2);
  } else if(portrait==='Owl'){
    o('#85432e',50,69,38,45);
    p('#643929','M50 28L12 18L22 62H80L88 18Z');
    p('#edce93','M50 42Q16 21 17 52Q14 70 50 82Q86 70 83 52Q84 23 50 42');
    mirror(()=>{
      o('#a6552f',34,52,15);o(D,35,52,13);o(Y,35,52,9);o(D,35,52,5);o(W,37,50,2);
      p(D,'M50 49Q34 39 21 40L15 32L40 36Z');
      for(let i=0;i<3;i++)p(W,'M'+(22+i*9)+' 81l4 4 3-3',2.2);
    });
    p(D,'M43 61L50 56L57 61L50 73Z');
  } else if(portrait==='Jackrabbit'){
    mirror(()=>{
      o('#7e6450',33,31,9,31,-.36);o('#e7b995',34,34,5,25,-.36);
    });
    o('#8c7460',50,69,25,31); o(W,50,83,17,20);
    mirror(()=>{
      o('#af8f6a',36,68,12,13);
      o(D,35,62,4,6); o(W,36,60,1.5);
      o('#fae0b7',42,77,10,8);
      for(let i=0;i<3;i++)p(D,'M39 '+(74+3*i)+'L13 '+(70+6*i),1);
    });
    p('#744b3c','M44 72Q50 69 56 72L50 78Z');p(D,'M50 77V80M45 82L50 80L55 82',1.5);
  } else {
    p('#963e26','M13 7L37 32L63 32L87 7L80 48L91 66L79 65L83 73L54 91H46L17 73L21 65L9 66L20 48Z');
    mirror(()=>{
      p(D,'M15 10L31 34L21 46Z');
      p('#e88a42','M23 45L37 32L50 28V88L21 65L15 63Z');
      p(W,'M12 56Q38 60 50 73V100L28 77L30 74L14 66L22 64Z');
      p('#a84322','M23 47L41 51L47 63L33 54Z');
      p(D,'M27 49L42 52L37 56L31 55Z');
      o(W,36,53,1);
      p(D,'M37 78Q42 84 50 78',1.6);
    });
    p('#f7c688','M50 48L59 71L41 71Z');
    p(D,'M40 70Q50 66 60 70L55 77L50 80L45 77Z');
    o(W,47,71,3,1);
  }
  c.strokeStyle='#f9ecd184'; c.lineWidth=3;c.beginPath();c.arc(50,50,49,0,TAU);c.stroke();
}
function cactus(p,color,x,y,s){
  p(color,'M'+x+' '+y+'v-'+(s*1.25)+'M'+x+' '+(y-s*.48)+'q-'+(s*.32)+' 0 -'+s*.32+' -'+s*.22+'v-'+s*.26+'M'+x+' '+(y-s*.32)+'q'+s*.31+' 0 '+s*.31+' -'+s*.2+'v-'+s*.23,s*.14);
}
export function drawPatch(canvas, patch) {
  const {c,path:p,dot:o,rect:r} = art(canvas);
  const i = Math.max(0,patches.indexOf(patch));
  const edge = [W,Y,'#a7e3cf','#fcca80'][i];
  const shape = new Path2D([
    'M50 2A48 48 0 1 1 49.99 2Z',
    'M50 3L91 26V74L50 97L9 74V26Z',
    'M50 4Q78 5 91 16V57Q88 82 50 97Q12 82 9 57V16Q22 5 50 4Z',
    'M50 2A48 48 0 1 1 49.99 2Z'
  ][i]);
  c.save();c.clip(shape);
  r([R,'#844023','#405f64','#263853'][i],0,0,100,100);
  if (i===2) {
    for(let n=0;n<5;n++)o('#96beb8',24+n*13,36-(n%3)*6,12);
    p(W,'M50 29L31 56H49L37 80L72 45H53L65 29Z');
    p('#a7e3cf','M22 52L18 60M27 63L23 71M74 62L70 70M81 50L78 57',3);
  } else if(i===3) {
    o(W,53,35,22);o('#263853',62,29,21);
    for(let n=0;n<10;n++)o(W,15+(n*27)%69,17+(n*17)%38,n%2?1:1.8);
    p(S,'M0 76L21 54L33 61L47 54L75 67L83 53L100 62V100H0Z');
    p(D,'M0 71Q60 82 100 57V100H0Z'); cactus(p,D,28,80,24);
  } else if(i===1){
    o('#ffe1a2',64,37,17);
    p('#f08e41','M8 55L23 48L25 28H45L46 43L57 55L70 46L76 53H95V91H9Z');
    p('#81371f','M23 50L27 30L31 30L35 52L53 58H8Z');
    p(D,'M4 59Q37 55 104 64V100H5Z');
    p('#eabb6e','M62 57Q39 63 52 66T40 88L29 78Q59 72 43 68T62 57');
  } else {
    o(Y,54,46,34);
    for(let j=0;j<4;j++)r(R,10,37+j*7,80,2.2);
    p('#86422d','M0 65L20 54L40 66L80 49L110 73V100H0Z');
    p(D,'M0 73Q37 61 100 80V100H0Z');cactus(p,D,49,78,41);
  }
  for(let n=0;n<160;n+=1.65)p(n%2<1?'#ffffff45':'#1c100739','M0 '+n+'l100 -50',.6);
  c.lineWidth=15;c.strokeStyle=D;c.stroke(shape);
  c.lineWidth=10;c.strokeStyle=edge;c.stroke(shape);
  c.lineWidth=10;c.strokeStyle='#1b1f234d';c.setLineDash([.65,1.5]);c.lineCap='butt';c.stroke(shape);
  c.restore();
  c.lineWidth=2;c.strokeStyle=D;c.stroke(shape);
}

function postcard(canvas,season,day){
  const {path:p,dot:o,rect:r,c}=art(canvas,340,146);
  const i=Math.max(0,seasons.indexOf(season));
  const [top,low,sun,far,near,soil] = [
    ['#286283','#ebd5b2','#ffedbb','#a76453','#585362','#273f47'],
    ['#42868d','#ffde9d','#ffe188','#cc8361','#995541','#516244'],
    ['#558796','#ffd277','#fff1ad','#de7138','#9b3921','#662e20'],
    ['#893833','#eca759','#ffdd85','#c76534','#863525','#482434']
  ][i];
  let u=Number(day.replaceAll('-',''));
  const rand=()=>((u=(Math.imul(u,1664525)+1013904223)>>>0)/4294967296);
  const sky=c.createLinearGradient(0,0,0,104);
  sky.addColorStop(0,top);sky.addColorStop(1,low);r(sky,0,0,340,146);
  o(sun,195+rand()*28,58,30);
  for(let n=0;n<10;n++) {
    const x=rand()*300,y=23+rand()*42;
    p('#fff6d244','M'+x+' '+y+'l16 -2 21 1 13 2Z');
  }
  p(far,'M0 89L29 70L59 79L99 62L110 66L116 62L170 84L209 65L240 73L262 52L281 64L304 55L355 76V140H0Z');
  if(!i)p(W,'M74 72L99 62L110 66L116 62L138 71L115 67L110 70L100 66ZM252 61L262 52L282 64L263 57Z');
  p(near,'M0 68L40 82L89 86L112 79L150 83L166 78L170 59L191 59L195 74L203 72L208 47L222 47L225 39L244 39L246 69L262 73L265 60L273 60L274 80L314 69L353 83V140H0Z');
  p('#f6ae6955','M202 74L210 47L218 47L214 71L225 78L232 40L237 41L238 70L250 87L175 98Z');
  p(soil,'M0 75Q95 105 190 92Q282 83 350 93V151H0Z');
  p(low,'M118 94Q216 100 173 110T176 131H145Q134 118 166 110T118 94');
  for(let n=0;n<125;n++)o('#efce942f',rand()*340,94+rand()*38,rand()*6,.7);
  p(D,'M0 95Q48 106 130 134Q221 122 340 87V160H0Z');
  cactus(p,D,34,122,50);cactus(p,D,305,112,70);cactus(p,D,277,118,31);cactus(p,D,65,122,18);
  for(let n=0;n<62;n++) {
    const x=rand()*340,y=140-Math.abs(x-161)*.15+rand()*16;
    p('#738068','M'+x+' '+y+'l-6 -7 6 4 2 -8 1 7 5 -4 -5 8Z');
    if(i===1||(i===3&&n%5===0))o(n%2?'#f18c72':Y,x,y-8,2.1);
  }
  for(let n=0;n<2000;n++)r('#fff4cd2b',340*rand(),146*rand(),1,.6);
}
const azDate = new Intl.DateTimeFormat('en-US',{timeZone:'America/Phoenix',year:'numeric',month:'2-digit',day:'2-digit'});
function today(){
  const parts=Object.fromEntries(azDate.formatToParts(new Date()).map(p=>[p.type,p.value]));
  return [parts.year,parts.month,parts.day].join('-');
}
function displayDate(key, opts={day:'numeric',month:'short',year:'numeric'}){
  return new Date(key+'T12:00:00Z').toLocaleDateString('en-US',{...opts,timeZone:'UTC'});
}
const keyName='ht_locker_v1';
export function createLocker({onChange=()=>{}}={}){
  let writable=true;
  function get(key,fallback){
    try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}
  }
  function save(key,item){
    try{localStorage.setItem(key,JSON.stringify(item));}catch{writable=false;}
  }
  const saved=get(keyName,{});
  const profile={
    portrait:portraits.includes(saved.portrait)?saved.portrait:portraits[0],
    patch:patches.includes(saved.patch)?saved.patch:patches[0],
    stamps:{}
  };
  for(const [key,item] of Object.entries(saved.stamps||{})){
    if(/^\d{4}-\d{2}-\d{2}$/.test(key)&&item&&seasons.includes(item.season)&&Object.hasOwn(skies,item.weather)&&Number.isSafeInteger(item.visits)&&item.visits>0)profile.stamps[key]=item;
  }
  const nm=document.getElementById('nm');
  let name=sanitize(nm?.value||get('ht_name',''));
  let sessionKey='', selected=today(), month=selected.slice(0,7);
  const dates=()=>Object.keys(profile.stamps).sort();
  function snapshot(){
    const keys=dates();
    return {name,visits:keys.reduce((n,key)=>n+profile.stamps[key].visits,0),days:keys.length,
      portrait:profile.portrait,patch:profile.patch,firstDate:keys[0]||''};
  }
  function commit(){save(keyName,profile);onChange(snapshot());}
  function visit(weather='gold',season=''){
    const key=today();
    if(sessionKey===key)return snapshot();
    sessionKey=key;
    const m=+key.slice(5,7);
    const normalized=String(season).toLowerCase().replace('fall','autumn');
    if(!profile.stamps[key])profile.stamps[key]={
      weather:Object.hasOwn(skies,weather)?weather:'gold',
      season:seasons.find(s=>normalized===s.toLowerCase())||seasons[Math.floor(m%12/3)], visits:0
    };
    profile.stamps[key].visits++;
    selected=key;month=key.slice(0,7);
    if(dlg.open) render();
    commit();
    return snapshot();
  }

  const dlg=document.createElement('dialog');
  dlg.id='htLocker';
  dlg.setAttribute('aria-labelledby','lkTitle');
  dlg.innerHTML=`
    <div class="lk-tray">
      <header><span class="lk-grille" aria-hidden="true"></span><h2 id="lkTitle">Locker 07</h2><button type="button" class="lk-close" aria-label="Close locker" autofocus>×</button></header>
      <nav aria-label="Locker sections"><button type="button" data-view="profile">Visitor card</button><button type="button" data-view="history">Visits <span class="lk-total"></span></button></nav>
      <div class="lk-view" data-panel="profile">
        <article class="lk-card">
          <div class="lk-title"><b>Holdtrace</b><small>Arizona &nbsp; / &nbsp; Visitor</small></div>
          <div class="lk-identity">
            <canvas class="lk-avatar" aria-hidden="true"></canvas>
            <div class="lk-id"><small>Callsign</small><strong class="lk-name"></strong><div class="lk-since"></div></div>
          </div>
          <div class="lk-strip"><span class="lk-barcode"></span><span class="lk-serial"></span></div>
          <canvas class="lk-badge" aria-hidden="true"></canvas>
        </article>
        <label class="lk-label" for="lkCall">Callsign <span>16 characters</span></label>
        <input type="text" id="lkCall" maxlength="16" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Your callsign">
        <div class="lk-label" id="lkPortrait">Portrait <span></span></div>
        <div class="lk-options" role="group" aria-labelledby="lkPortrait"></div>
        <div class="lk-label" id="lkPatch">Stitched patch <span></span></div>
        <div class="lk-options" role="group" aria-labelledby="lkPatch"></div>
      </div>
      <div class="lk-view" data-panel="history" hidden>
        <div class="lk-history"></div>
        <button class="lk-print" type="button" aria-label="Turn postcard over" aria-pressed="false">
          <span class="lk-front">
            <canvas class="lk-print-art" aria-hidden="true"></canvas>
            <b>ARIZONA</b><span class="lk-stamp"></span>
          </span>
          <span class="lk-back" hidden><b>Lane 07</b><span class="lk-message"></span></span>
          <span class="lk-caption"><b></b><span>Flip card &#8635;</span></span>
        </button>
        <section class="lk-calendar" aria-label="Arizona visit calendar">
          <div class="lk-month"><button type="button" aria-label="Previous month">‹</button><strong></strong><button type="button" aria-label="Next month">›</button></div>
          <div class="lk-dates"></div>
          <p class="lk-help">Tap a stamped date to see its postcard.</p>
        </section>
      </div>
      <footer class="lk-status" role="status"></footer>
    </div>`;
  document.body.append(dlg);
  const q=s=>dlg.querySelector(s);
  const all=s=>Array.from(dlg.querySelectorAll(s));
  const input=q('#lkCall'), card=q('.lk-print');
  function status(){
    q('.lk-status').textContent=writable?'Saved in this browser':'Storage unavailable. Changes last until you close this page.';
  }
  function updateName(){
    q('.lk-name').textContent=name||'Visitor';
    q('.lk-name').style.fontSize=name.length>11?'18px':name.length>8?'22px':'27px';
  }
  input.oninput=()=>{
    name=sanitize(input.value);
    const allowed=input.value.toUpperCase().replace(/[^A-Z0-9 _.\-]/g,'');
    if(allowed!==input.value.toUpperCase())input.value=allowed;
    updateName();
    save('ht_name',name);
    if(nm){nm.value=name;nm.dispatchEvent(new Event('input',{bubbles:true}));}
    status();onChange(snapshot());
  };
  input.onblur=()=>input.value=name;
  input.onkeydown=e=>{if(e.key==='Enter')input.blur();};
  nm?.addEventListener('input',()=>{
    const value=sanitize(nm.value);
    if(value===name)return;
    name=value;save('ht_name',name);updateName();onChange(snapshot());
  });
  const options=[
    ['portrait',portraits,drawPortrait,'#lkPortrait','.lk-avatar'],
    ['patch',patches,drawPatch,'#lkPatch','.lk-badge']
  ];
  for(const [id,values,draw,label] of options){
    const row=q(label).nextElementSibling;
    values.forEach(value=>{
      const b=document.createElement('button');
      b.type='button';b.dataset.choice=value;
      b.setAttribute('aria-label',value);
      b.title=value;
      const canvas=document.createElement('canvas');
      canvas.setAttribute('aria-hidden','true');
      b.append(canvas);row.append(b);draw(canvas,value);
      b.onclick=()=>{profile[id]=value;commit();customize();};
    });
  }
  function customize(){
    for(const [id,,draw,label,current] of options){
      const value=profile[id];
      draw(q(current),value);q(label+' span').textContent=value;
      for(const b of q(label).nextElementSibling.children)b.setAttribute('aria-pressed',String(b.dataset.choice===value));
    }
    status();
  }
  function flip(showBack){
    card.setAttribute('aria-pressed',String(showBack));
    q('.lk-front').hidden=showBack;
    q('.lk-back').hidden=!showBack;
  }
  card.onclick=()=>flip(!q('.lk-front').hidden);
  function print(){
    const entry=profile.stamps[selected];
    flip(false);card.hidden=!entry;
    if(!entry)return;
    postcard(q('.lk-print-art'),entry.season,selected);
    const date=displayDate(selected);
    q('.lk-stamp').textContent=date;
    q('.lk-caption b').textContent=entry.season+' · '+skies[entry.weather];
    card.setAttribute('aria-label',date+' postcard. Turn over.');
    const line={
      Winter:'Cool air moves through the desert. A little sunlight still warms the wood.',
      Spring:'The desert has put on its colors. Wildflowers line the path to the clubhouse.',
      Summer:'Long shadows under the saguaros. The horizon shimmers in the heat.',
      Autumn:'The air turns clear. Red rock catches the last of the light.'
    };
    q('.lk-message').textContent=line[entry.season]+' '+date+' · '+entry.visits+(entry.visits===1?' visit':' visits');
  }
  function calendar(){
    const [y,m]=month.split('-').map(Number);
    const list=q('.lk-dates');
    list.replaceChildren();
    for(const letter of 'SMTWTFS'){
      const l=document.createElement('b');l.textContent=letter;list.append(l);
    }
    const start=month+'-01';
    q('.lk-month strong').textContent=displayDate(start,{month:'long',year:'numeric'});
    const [back,next]=all('.lk-month button');
    const keys=dates();
    back.disabled=month<=keys[0]?.slice(0,7)||!keys.length;
    next.disabled=month>=today().slice(0,7);
    function jump(offset){
      month=new Date(Date.UTC(y,m-1+offset,1)).toISOString().slice(0,7);
      const day=dates().find(k=>k.startsWith(month));
      if(day){selected=day;print();}
      calendar();
    }
    back.onclick=()=>jump(-1);next.onclick=()=>jump(1);
    const count=new Date(Date.UTC(y,m,0)).getUTCDate();
    for(let i=1;i<=count;i++){
      const key=month+'-'+two(i), has=!!profile.stamps[key];
      const el=document.createElement(has?'button':'span');
      el.textContent=i;
      if(i===1)el.style.gridColumnStart=1+new Date(Date.UTC(y,m-1,1)).getUTCDay();
      if(key===today())el.className='lk-today';
      if(has){
        el.type='button';el.setAttribute('aria-pressed',key===selected);
        el.setAttribute('aria-label',displayDate(key));
        el.onclick=()=>{
          selected=key;
          for(const b of list.querySelectorAll('button'))b.setAttribute('aria-pressed',el===b);
          print();
          if(card.getBoundingClientRect().top<0)card.scrollIntoView({block:'start'});
        };
      }
      list.append(el);
    }
    q('.lk-help').textContent=keys.some(k=>k.startsWith(month))?'Tap a stamped date to see its postcard.':'No visits this month.';
  }
  function render(){
    const {firstDate,days,visits}=snapshot();
    q('.lk-total').textContent=visits;
    q('.lk-history').textContent=visits+(visits===1?' visit':' visits')+' · '+days+(days===1?' day':' days')+' in Arizona';
    q('.lk-since').textContent=firstDate?'Since '+displayDate(firstDate):'First visit';
    q('.lk-serial').textContent='AZ 07 / '+String(days).padStart(4,'0');
    input.value=name;
    updateName();customize();calendar();print();status();
  }
  function section(id){
    for(const b of all('[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===id);
    for(const panel of all('[data-panel]'))panel.hidden=panel.dataset.panel!==id;
    dlg.scrollTop=0;
  }
  function open(id='profile'){
    if(writable)name=sanitize(nm?.value||get('ht_name',name));
    selected=dates().at(-1)||today();month=selected.slice(0,7);
    render();section(id==='history'?'history':'profile');
    if(!dlg.open)dlg.showModal();
    dlg.scrollTop=0;
  }
  function close(){if(dlg.open)dlg.close();}
  for(const b of all('[data-view]'))b.onclick=()=>section(b.dataset.view);
  q('.lk-close').onclick=close;
  return {open,close,visit,snapshot};
}
