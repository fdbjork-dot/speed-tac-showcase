import { createClub } from './club.js';
import { createSky } from './sky.js';
import { createJournal } from './journal.js';

const byId = id => document.getElementById(id);
const icons = {
  journal: 'M4 5Q4 3 6 3H20V21H6Q4 21 4 19ZM4 19Q4 17 6 17H20M8 3V17M12 7H16',
  gear: 'M9 4L10 2H14L15 4L17 5L19 5L21 8L20 11V13L21 16L19 19L16 19L15 20L14 22H10L9 20L7 19L5 19L3 16L4 13V11L3 8L5 5L7 5Z M15.5 12A3.5 3.5 0 1 1 8.5 12A3.5 3.5 0 1 1 15.5 12',
  arrow:'M3 12H21M14 5L21 12L14 19',
  lock:'M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17',
  x:'M5 5L19 19M19 5L5 19', skip:'M5 5L15 12L5 19ZM19 5V19',
  wind:'M3 8H12A3 3 0 1 0 9 5 M3 12H19A2.5 2.5 0 1 0 16.5 9.5 M3 16H13A2.5 2.5 0 1 1 10.5 18.5',
  calendar:'M3 5H21V21H3ZM3 10H21M8 3V7M16 3V7M8 15H10M14 15H16',
  sunrise:'M1 17L7 11L11 15L15 10L23 17H1M4 20H20M8 9A4 4 0 0 1 16 9M12 1V2M4 5L5 6M20 5L19 6',
  streak:'M12 22C4 22 2 15 7 9L9 12Q14 8 11 2Q21 8 19 16Q18 21 12 22Z',
  practice:'M5 22V3M5 4Q9 2 13 4T21 4V14Q17 16 13 14T5 14',
  user:'M16 8A4 4 0 1 1 8 8A4 4 0 1 1 16 8M4 21Q4 15 12 15T20 21',
  board:'M3 21V13H7V21ZM10 21V4H14V21ZM17 21V9H21V21Z'
};
function paintIcons(){
  for(const el of document.querySelectorAll('#app i[data-icon]')){
    const cv = document.createElement('canvas');
    cv.width = cv.height = 72;
    el.setAttribute('aria-hidden','true');
    el.replaceChildren(cv);
    const g = cv.getContext('2d');
    g.scale(3,3); g.strokeStyle = getComputedStyle(el).color;
    g.lineWidth = 1.75; g.lineCap=g.lineJoin='round';
    g.stroke(new Path2D(icons[el.dataset.icon]));
  }
}

export function createField({store,fast,audio}){
  const menu = byId('menu'), prefs = byId('preferences'), intro = byId('skipScene');
  const journal = createJournal(), sky = createSky(byId('atmos'));
  const nav = [...menu.querySelectorAll('.jump button')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let first = true, introTimer, started = null, light = 'dusk';
  paintIcons();
  const club = createClub({store, journal, settings, goRange(){
    openMode('mToday');
    skyState();
    nav[0].focus({preventScroll:true});
  }});
  const clubObserver = new MutationObserver(skyState);
  clubObserver.observe(byId('club'),{attributes:true,attributeFilter:['hidden']});
  function skyState(){
    if (club.visible() || menu.hidden || document.hidden || document.querySelector('dialog[open]')) sky.stop();
    else sky.start(light);
  }
  const observer = new MutationObserver(skyState);
  observer.observe(menu,{attributes:true,attributeFilter:['hidden']});
  for(const el of document.querySelectorAll('dialog'))observer.observe(el,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',skyState);
  function endIntro(){
    clearTimeout(introTimer);
    menu.classList.remove('arriving');
    intro.hidden=true;
  }
  function arrive(){
    endIntro();
    menu.scrollTop=0;
    if (reduce.matches || fast) return;
    intro.hidden=false;
    if(audio.unlocked)audio.arrival();
    menu.classList.add('arriving');
    introTimer=setTimeout(endIntro,4100);
  }
  function openMode(id){
    endIntro();
    for(const btn of nav){
      const selected=btn.dataset.to===id;
      byId(btn.dataset.to).hidden=!selected;
      if(selected)btn.setAttribute('aria-current','page');
      else btn.removeAttribute('aria-current');
    }
    menu.dataset.mode=id;
    byId('corkCard').hidden=true;
    menu.scrollTop=0;
    menu.querySelector('.panes').scrollTop=0;
  }
  nav.forEach((btn,i)=>{
    btn.onclick=()=>openMode(btn.dataset.to);
    btn.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      const next=nav[(i+(e.key==='ArrowLeft'?-1:1)+nav.length)%nav.length];
      next.click(); next.focus();
    };
  });
  byId('toPractice').onclick=()=>{openMode('pracCard');nav[1].focus({preventScroll:true});};
  byId('jCork').onclick=()=>{
    const c=byId('corkCard');
    c.hidden=!c.hidden;
    if(!c.hidden)c.scrollIntoView({block:'nearest',behavior:reduce.matches?'instant':'smooth'});
  };
  byId('replay').onclick=()=>{openMode('mToday');arrive();};
  intro.onclick=endIntro;
  menu.addEventListener('pointerdown',e=>{if(!intro.hidden && !intro.contains(e.target))endIntro();},{capture:true});
  menu.addEventListener('keydown',endIntro);
  function settings(guide){
    endIntro();
    prefs.querySelector('details').open=guide;
    prefs.showModal(); prefs.scrollTop=0;
  }
  byId('settingsOpen').onclick=()=>settings(false);
  byId('guideOpen').onclick=()=>settings(true);
  byId('settingsClose').onclick=()=>prefs.close();
  prefs.onclick=e=>{if(e.target===prefs){
    const b=prefs.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)prefs.close();
  }};
  for(const b of document.querySelectorAll('#openJournal,.readJournal'))b.onclick=()=>{endIntro();audio.paper();journal.open();};
  function identify(){
    const name=byId('nm').value.trim();
    byId('who').textContent=name||'Add callsign';
    byId('who').nextElementSibling.textContent=name?'Edit':'Optional';
  }
  byId('nm').addEventListener('input',identify);
  return {
    enter(theme,used){
      started=null;
      light=theme;
      identify();
      menu.querySelector('.oneTry').textContent=used?'Used today':'One try';
      endIntro();
      if(first){
        openMode('mToday');
        if(!fast && !new URLSearchParams(location.search).has('beat'))club.show();
        first=false;
      }
      skyState();
    },
    begin(){club.hide();started=performance.now();endIntro();sky.stop();},
    complete(title, summary, theme){
      if(started===null)return;
      const duration=Math.round((performance.now()-started)/1000);
      started=null;
      journal.record({title,summary,theme:theme.toLowerCase(),duration,date:new Date()});
    }
  };
}
