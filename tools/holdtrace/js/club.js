import {createLocker, drawPortrait, drawPatch} from './locker.js';
import {createAmbient} from './ambient.js';
import {createClubRadio} from './clubradio.js';
import {createDesert} from './desert.js';
import {createInstall} from './install.js';

const skies={dawn:'First light',noon:'High noon',gold:'Golden hour',storm:'Monsoon',rain:'Evening rain',night:'Midnight'};
const seasons=['winter','spring','summer','autumn'];
const titles={radio:'Radio',journal:'Journal',range:'Range',history:'Postcards',locker:'Locker',weather:'Weather',mug:'Coffee break',fan:'Ceiling fan',window:'Window view',settings:'Settings'};
const pins=[
  ['fan',50,8.9,37,12],['window',38,30,74,21],['locker',88,23,17,12],
  ['history',89,36.8,18,12],['radio',25,49.8,49,16],['mug',64,51.8,21,13],
  ['weather',88,54,20,9],['journal',25,72.6,42,25],['range',73,72.6,46,26]
];
const symbols={
  gear:'M10 2h4l1 3 2 1 3-.2 2 3-2 2v3l2 2-2 3-3-.5-2 1-1 3h-4l-1-3-2-1-3 .5-2-3 2-2v-3l-2-2 2-3 3 .2 2-1z M15.5 12a3.5 3.5 0 1 0-7 0a3.5 3.5 0 1 0 7 0',
  quiet:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q6 7 0 14',
  menu:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  cross:'M6 6l12 12M18 6L6 18', arrow:'M3 12h18m-7-7 7 7-7 7',back:'M21 12H3m7-7-7 7 7 7',
  sun:'M16 12a4 4 0 1 0-8 0a4 4 0 1 0 8 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  moon:'M21 15A9 9 0 0 1 9 3a9.4 9.4 0 1 0 12 12Z',
  storm:'M6 15a5 5 0 0 1 0-10 7 7 0 0 1 13 3 4 4 0 0 1 0 8h-2M12 10l-4 7h5l-2 6 5-8h-5',
  rain:'M6 14a4.5 4.5 0 0 1 0-9 7 7 0 0 1 13 3 4 4 0 0 1 0 8M6 18l-1 2m7-3-2 5m7-3-1 2',
  down:'M6 9l6 6 6-6',house:'M2 11L12 3l10 8M5 9v12h5v-7h4v7h5V9',
  dial:'M2 17V8h20v11H2zM4 8l13-6M6 12h6M6 15h6M19 13a1.5 1.5 0 1 0-3 0a1.5 1.5 0 1 0 3 0'
};
const icon=id=>'<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[id]+'"/></svg>';
const skyIcon=k=>icon(({night:'moon',storm:'storm',rain:'rain'})[k]||'sun');
const $=id=>document.getElementById(id);
const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/Phoenix',month:'short',day:'numeric',weekday:'short'});
const zone=()=>Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Phoenix',month:'numeric',hour:'numeric',hourCycle:'h23'}).formatToParts(new Date()).map(p=>[p.type,+p.value]));
const localLight=()=>{const h=zone().hour;return h<5||h>=20?'night':h<9?'dawn':h<16?'noon':'gold';};
const localSeason=()=>seasons[Math.floor((zone().month%12)/3)];

export function createClub({store,journal,settings,goRange}){
  const club=document.createElement('section');
  club.id='club'; club.className='ov';club.hidden=true;club.setAttribute('aria-label','Lane 07 clubhouse');
  document.body.appendChild(club);
  club.innerHTML=`
  <div class="ch-layout">
    <header class="ch-header">
      <div class="ch-logo">HOLD<em>TRACE</em><small>Arizona &nbsp; / &nbsp; Clubhouse 07</small></div>
      <button id="chSound" class="ch-circle" aria-label="Clubhouse sound"></button>
      <button class="ch-circle" data-item="settings" aria-label="Settings">${icon('gear')}</button>
    </header>
    <div class="ch-frame">
      <div id="chArt">
        <img class="ch-plate" id="chDesk" src="./art/desk.jpg" alt="An Arizona clubhouse overlooking the desert" fetchpriority="high">
        <img class="ch-plate" id="chStorm" src="./art/storm.jpg" alt="" fetchpriority="low">
        <img class="ch-plate" id="chNight" src="./art/night.jpg" alt="" fetchpriority="low">
        <div class="ch-light"></div>
        <canvas id="chFx" aria-hidden="true"></canvas>
        <div class="ch-wear" aria-hidden="true"></div>
        <span id="chCover"></span>
        <canvas id="chPatch" aria-hidden="true"></canvas>
        <span id="chStamp" aria-hidden="true"></span>
        ${pins.map(([k,x,y,w,h])=>'<button tabindex="0" aria-label="'+titles[k]+'" class="ch-pin" data-item="'+k+'" style="left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%"><i></i><span>'+titles[k]+'</span></button>').join('')}
      </div>
      <button id="chWeather" data-item="weather"></button>
      <button id="chListen" data-item="radio" hidden>${icon('dial')} On air</button>
      <button id="chBack" hidden></button>
      <output id="chToast" aria-live="polite" hidden></output>
    </div>
    <div class="ch-bottom">
      <div class="ch-line"><span id="chToday"></span><span id="chVisits"></span></div>
      <div class="ch-main">
        <button id="chIdentity" data-item="locker"><canvas id="chAvatar"></canvas><span>Locker</span></button>
        <button id="chRange" data-item="range">Open range ${icon('arrow')}</button>
        <button id="chExplore" data-item="explore">${icon('menu')}<span>Explore</span></button>
      </div>
    </div>
    <div class="ch-wide">
      <h2>On the desk</h2>
      <div>${['journal','radio','history','mug'].map(k=>'<button data-item="'+k+'">'+titles[k]+icon('arrow')+'</button>').join('')}</div>
      <button class="ch-wide-wx" data-item="weather"></button>
    </div>
  </div>`;
  const card=document.createElement('dialog');card.id='chPanel';card.setAttribute('aria-labelledby','chPanelTitle');
  card.innerHTML=`<div class="ch-sheet"><header><div><small>Holdtrace &nbsp; / &nbsp; 07</small><h2 id="chPanelTitle"></h2></div><button id="chClose" aria-label="Close" class="ch-circle">${icon('cross')}</button></header><div id="chPanelBody"></div></div>`;
  document.body.appendChild(card);
  const home=document.createElement('button');home.id='clubHome';home.setAttribute('aria-label','Back to clubhouse');home.innerHTML=icon('house')+'<span>Clubhouse</span>';
  $('vista').appendChild(home);
  const ambient=createAmbient(),desert=createDesert($('chFx'),()=>ambient.thunder());
  let choice=store.get('ht_sky','gold'),calendar=store.get('ht_season','auto');
  if(!Object.hasOwn(skies,choice)&&choice!=='auto')choice='gold';
  if(!seasons.includes(calendar))calendar='auto';
  let weather,season,fan=store.get('ht_fan',true),cups=Number(store.get('ht_cups',0))||0;
  let sound=!!store.get('ht_club_sound',false),labels=!!store.get('ht_club_labels',true);
  let breakTimer,toastTimer,first=true,opening=false,pending,focusMode=false;
  const radio=createClubRadio({onChange(on){
    if(on&&!sound)setSound(true);
    ambient.duck(on);refresh();
  }});
  const locker=createLocker({onChange:profile});
  createInstall($('installPanel'));
  function profile(info){
    drawPortrait($('chAvatar'),info.portrait);drawPatch($('chPatch'),info.patch);
    $('chCover').textContent=info.name||'HOLDTRACE';
    $('chStamp').textContent=String(info.days).padStart(2,'0')+' DAYS';
    $('chStamp').hidden=info.days<2;
    $('chVisits').textContent='Visit '+String(info.visits).padStart(3,'0');
    const index=document.querySelector('#htJournal .htj-index span');
    if(index)index.textContent=info.name||'Holdtrace';
    club.style.setProperty('--wear',Math.min(.76,info.days*.035));
    $('chIdentity').title=info.name||'My locker';
  }
  function setSound(v){
    sound=v;store.set('ht_club_sound',v);
    $('chSound').setAttribute('aria-pressed',String(v));
    $('chSound').innerHTML=icon(v?'sound':'quiet');
    ambient.setSound(v);radio.setSound(v);if(v)ambient.unlock();
    refresh();
  }
  function refresh(){
    $('chListen').hidden=!(sound&&radio.isOn());
    club.classList.toggle('ch-labels',labels);
    desert.render(weather,season,fan,sound&&radio.isOn(),cups);
    const on=!club.hidden&&!document.hidden;
    radio.setActive(on);ambient.setActive(on);
    desert.setActive(on&&!document.querySelector('dialog[open]'));
    $('chToday').textContent=fmt.format(new Date())+'   /   '+season;
  }
  function update(){
    weather=choice==='auto'?localLight():choice;
    season=calendar==='auto'?localSeason():calendar;
    club.dataset.weather=weather;club.dataset.season=season;
    const txt=skyIcon(weather)+skies[weather]+icon('down');
    $('chWeather').innerHTML=txt;club.querySelector('.ch-wide-wx').innerHTML=txt;
    ambient.setWeather(weather);ambient.setSeason(season);radio.setWeather(weather);
    if(!club.hidden&&!document.hidden)locker.visit(weather,season);
    refresh();
  }
  function toast(text){
    clearTimeout(toastTimer);
    $('chToast').textContent=text;$('chToast').hidden=false;
    toastTimer=setTimeout(()=>$('chToast').hidden=true,1800);
  }
  function focus(coffee){
    clearInterval(breakTimer);focusMode=true;
    $('chArt').getAnimations().forEach(a=>a.cancel());
    club.classList.toggle('ch-window',!coffee);
    club.classList.add('ch-focus');$('chBack').hidden=false;
    const end=Date.now()+30000;
    const set=()=>{
      const remaining=Math.max(0,Math.ceil((end-Date.now())/1000));
      $('chBack').textContent=coffee&&remaining?'Coffee break · '+remaining+'s  /  End':'Back to desk';
      if(!remaining){clearInterval(breakTimer);leaveFocus();}
    };
    if(coffee){cups++;store.set('ht_cups',cups);ambient.foley('mug');desert.coffee();breakTimer=setInterval(set,500);}
    set();refresh();$('chBack').focus({preventScroll:true});
  }
  function leaveFocus(){
    clearInterval(breakTimer);focusMode=false;club.classList.remove('ch-focus','ch-window');$('chBack').hidden=true;
    $('chExplore').focus({preventScroll:true});
  }
  $('chBack').onclick=leaveFocus;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&focusMode)leaveFocus();});
  function panel(title,body){
    $('chPanelTitle').textContent=title;
    $('chPanelBody').innerHTML=body;
    if(!card.open)card.showModal();card.scrollTop=0;
  }
  function weatherSheet(){
    panel('Desert weather',`
      <div class="ch-selections">${Object.entries(skies).map(([key,title])=>'<button data-sky="'+key+'" aria-pressed="'+(choice===key)+'">'+skyIcon(key)+title+'</button>').join('')}</div>
      <button class="ch-widebtn" data-sky="auto" aria-pressed="${choice==='auto'}">Follow Arizona time<span>${skies[localLight()]}</span></button>
      <h3>Season</h3><div class="ch-seasons">${['auto',...seasons].map(k=>'<button data-season="'+k+'" aria-pressed="'+(calendar===k)+'">'+k+'</button>').join('')}</div>
      <p>Changes the clubhouse only. Daily conditions stay the same for everyone.</p>
      <button class="ch-done" data-finish>Back to desk</button>`);
  }
  function directory(){
    panel('Explore the clubhouse',`
      <div class="ch-list">${['radio','journal','history','locker','weather','mug','window','fan','settings'].map(k=>'<button data-item="'+k+'">'+titles[k]+(k==='fan'?(fan?' · On':' · Off'):'')+icon('arrow')+'</button>').join('')}</div>
      <button class="ch-widebtn" id="chLabels" aria-pressed="${labels}">Object labels<span>${labels?'On':'Off'}</span></button>
      <button class="ch-widebtn" data-item="replay">Replay arrival${icon('arrow')}</button>`);
  }
  function arrive(){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    $('chArt').getAnimations().forEach(a=>a.cancel());
    $('chArt').animate([{transform:'scale(1.18) translateY(5%)',opacity:.22},{transform:'scale(1)',opacity:1}],{duration:1400,easing:'cubic-bezier(.18,.67,.24,1)'});
    ambient.foley('footsteps');
  }
  const doors={
    range(){ambient.foley('door');hide();goRange();},
    radio(){radio.open();},locker(){ambient.foley('door');locker.open();},
    history(){ambient.foley('postcard');locker.open('history');},
    journal(){ambient.foley('page');journal.open();},
    weather:weatherSheet, explore:directory,settings:()=>settings(false),
    mug:()=>focus(true),window:()=>focus(false),replay:arrive,
    fan(){fan=!fan;store.set('ht_fan',fan);ambient.foley('fan');refresh();toast(fan?'Fan on':'Fan off');}
  };
  function item(e){
    const b=e.target.closest('button[data-item]');if(!b||opening||focusMode)return;
    if(card.open)card.close();
    const key=b.dataset.item;
    const point=club.querySelector('.ch-pin[data-item="'+key+'"]');
    if(point&&['radio','history','range','journal','locker'].includes(key)&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const art=$('chArt');
      art.getAnimations().forEach(a=>a.cancel());
      const tx=(50-parseFloat(point.style.left))*.1,ty=(50-parseFloat(point.style.top))*.1;
      const fly=art.animate([{transform:'scale(1)'},{transform:'translate('+tx+'%,'+ty+'%) scale(1.11)'}],{duration:235,easing:'cubic-bezier(.22,.64,.29,1)',fill:'forwards'});
      opening=true;
      pending=setTimeout(()=>{opening=false;doors[key]();setTimeout(()=>fly.cancel(),180);},218);
    }else doors[key]();
  }
  club.addEventListener('click',item);
  card.addEventListener('click',e=>{
    if(e.target===card||e.target.closest('[data-finish]')){card.close();return;}
    const btn=e.target.closest('button');if(!btn)return;
    if(btn.dataset.sky){choice=btn.dataset.sky;store.set('ht_sky',choice);update();
      // Stay open: the season is right below, and you can see the desk change behind the sheet.
      for(const b of card.querySelectorAll('[data-sky]'))b.setAttribute('aria-pressed',String(b.dataset.sky===choice));return;}
    if(btn.dataset.season){
      calendar=btn.dataset.season;store.set('ht_season',calendar);update();
      for(const b of card.querySelectorAll('[data-season]'))b.setAttribute('aria-pressed',String(b.dataset.season===calendar));
      return;
    }
    if(btn.id==='chLabels'){labels=!labels;store.set('ht_club_labels',labels);refresh();btn.setAttribute('aria-pressed',String(labels));btn.querySelector('span').textContent=labels?'On':'Off';return;}
    item(e);
  });
  $('chClose').onclick=()=>card.close();
  $('chSound').onclick=()=>{setSound(!sound);toast(sound?'Desert sound on':'Clubhouse muted');};
  function show(){
    $('app').inert=true;club.hidden=false;document.documentElement.dataset.club='open';
    update();profile(locker.snapshot());
    if(first){first=false;arrive();}
    else $('chRange').focus({preventScroll:true});
    if(sound&&navigator.userActivation?.hasBeenActive)ambient.unlock();
  }
  function hide(){
    clearTimeout(pending);opening=false;
    club.hidden=true;delete document.documentElement.dataset.club;$('app').inert=false;refresh();
  }
  const observation=new MutationObserver(refresh);
  for(const dlg of document.querySelectorAll('dialog'))observation.observe(dlg,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',update);
  document.addEventListener('pointerdown',()=>{if(!club.hidden&&sound)ambient.unlock();},{capture:true,passive:true});
  setInterval(()=>{if(!club.hidden&&!document.hidden)update();},60000);
  home.onclick=show;
  update();setSound(sound);
  return {show,hide,visible:()=>!club.hidden};
}
