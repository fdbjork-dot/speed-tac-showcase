import {bindDrag, thumbProfile, STANDARD} from './thumb.js';
import {createSwipeTest} from './swipe-test.js';
import {createPanorama} from './panorama.js';

const $=id=>document.getElementById(id);
const clamp=(lo,hi,value)=>Math.min(hi,Math.max(lo,value));
const key='ht_thumb_v1';
const nameOf=p=>p.response==='variable'?'Variable':'Direct';
const arrow='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5l7 7-7 7"/></svg>';
const mark='<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3 2 7l4 4M2 7h22m-4-4 4 4-4 4M10 17V8a2 2 0 0 1 4 0v6l6 1a4 4 0 0 1 3 5l-2 5H12L6 18q-1-5 4-1Z"/></svg>';

export function createThumbPanel(store,{getLeft,setLeft}) {
  let profile=thumbProfile(store.get(key)),draft,hand;
  let learned=!!store.get('ht_drag_learned',false),inPad=false,box=null,remember=false;
  const pad=$('thumbPan'), echo=pad.querySelector('.tp-echo');
  pad.classList.toggle('tp-first',!learned);
  const dialog=document.createElement('dialog');
  dialog.id='thumbPanel';
  dialog.setAttribute('aria-labelledby','tpTitle');
  dialog.innerHTML='<div class="tp-sheet">'+
    '<header><div><div class="tp-tag">Holdtrace &nbsp; / &nbsp; 07</div><h2 id="tpTitle">Thumb controls</h2></div>'+
      '<button id="tpCompare">Compare</button><button type="button" id="tpClose" aria-label="Discard changes" autofocus><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button></header>'+
    '<section class="tp-test" aria-label="Preview">'+
      '<div class="tp-view"><canvas id="tpArt" aria-label="Swipe the Arizona landscape" role="img"></canvas>'+
        '<div id="tpCursor" hidden></div><div id="tpChip" aria-hidden="true">Slide to explore</div>'+
        '<div class="tp-ticks" aria-hidden="true"></div></div>'+
      '<div id="tpRail" hidden aria-hidden="true"><i></i><b id="tpMarker"></b></div>'+
      '<div class="tp-meters"><span>Thumb <b id="tpFinger">0 px</b></span>'+arrow+'<span>View <b id="tpView">0 px</b></span></div>'+
    '</section>'+
    '<section class="tp-options" aria-label="Control settings">'+
      '<div class="tp-block"><h3>Response</h3><div class="tp-choice" role="group" aria-label="Response">'+
        '<button data-response="direct">Direct</button><button data-response="variable">Variable</button></div>'+
        '<p id="tpDescribe"></p></div>'+
      '<div class="tp-block"><h3><label for="tpScale">Sensitivity</label><output id="tpValue" for="tpScale"></output></h3>'+
        '<div class="tp-slider"><button id="tpLess" aria-label="Decrease sensitivity">−</button>'+
          '<input type="range" id="tpScale" min="65" max="135" step="5" value="100">'+
          '<button id="tpMore" aria-label="Increase sensitivity">+</button></div></div>'+
      '<div class="tp-block tp-hand"><h3>Hand</h3><div class="tp-choice" role="group" aria-label="Hand">'+
        '<button data-hand="left">Left</button><button data-hand="right">Right</button></div></div>'+
      '<p class="tp-fair">The record run always uses Direct at 100%.</p>'+
    '</section>'+
    '<section class="tp-trials" hidden aria-label="Swipe comparison">'+
      '<div id="tpSteps" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>'+
      '<div id="tpTrial" role="status"></div><div id="tpChoices"></div></section>'+
    '<div class="tp-fit"><button id="tpFit">Fit my swipe</button>'+
      '<button id="tpAgain" hidden>Try again</button><div id="tpGrip" role="group" aria-label="Drag to preview thumb controls">'+
        '<span class="tp-dots"></span><div class="tp-guide"><i aria-hidden="true"></i>'+
          '<span id="tpPrompt" role="status"></span></div><div class="tp-echo"></div></div></div>'+
    '<div id="tpNote" hidden>Six swipes. Same distances with both settings.</div>'+
    '<footer><button id="tpReset">Reset</button><button id="tpSave">Save controls</button></footer>'+
    '</div>';
  document.body.appendChild(dialog);
  const canvas=$('tpArt'),art=createPanorama(canvas), scale=$('tpScale');
  const grip=$('tpGrip'),chip=$('tpChip'),prompt=$('tpPrompt'),fit=$('tpFit');
  // The two drag surfaces never act as buttons. Suppress touch-generated clicks
  // here, particularly when the sixth lift reveals the comparison results.
  for(const el of [grip,canvas])el.addEventListener('touchstart',event=>{
    if(event.cancelable)event.preventDefault();
  },{passive:false});
  const links=[...document.querySelectorAll('button[data-thumb-open]')];
  let ax=0,ay=0,dx=0,dy=0,outputX=0,outputY=0,frame=0,rect,fitSamples=null,lastText='';
  let anchorY=0,cursor=null,trial=null,limit=0,trialCue='';
  const compare=$('tpCompare'),rail=$('tpRail'),trialView=$('tpTrial'),choices=$('tpChoices');
  const trialBox=dialog.querySelector('.tp-trials'),footer=dialog.querySelector('footer');
  function summary(){
    for(const button of links) {
      const label=button.closest('#mToday')?'Record · 100%':nameOf(profile)+' · '+profile.percent+'%';
      button.innerHTML=mark+'<span>Thumb controls</span><small>'+label+'</small>'+arrow;
    }
  }
  summary();
  function paint(){
    frame=0;
    if(!dialog.open)return;
    art.draw(ax,ay);
    if(trial && !trial.done){
      $('tpMarker').style.transform='translate3d('+trial.x+'px,0,0)';
      rail.classList.toggle('aligned',trial.aligned);
      chip.classList.toggle('tp-lift',trial.aligned);
      const label=trial.aligned?'Lift now':trialCue;
      if(chip.textContent!==label)chip.textContent=label;
      message(trial.aligned?'Lift now':'Drag here');
    }
    $('tpFinger').textContent=Math.round(Math.hypot(dx,dy))+' px';
    $('tpView').textContent=Math.round(Math.hypot(outputX,outputY))+' px';
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(paint);}
  function resize(){
    if(!dialog.open)return;
    art.resize(); schedule();
  }
  new ResizeObserver(resize).observe(canvas);
  function sync(){
    dialog.classList.toggle('tp-left',hand);
    for(const b of dialog.querySelectorAll('[data-response]'))b.setAttribute('aria-pressed',String(b.dataset.response===draft.response));
    for(const b of dialog.querySelectorAll('[data-hand]'))b.setAttribute('aria-pressed',String((b.dataset.hand==='left')===hand));
    $('tpDescribe').textContent=draft.response==='direct'?'At 1×, only drag distance matters.':'Slow for detail. Swipe fast to travel farther.';
    scale.value=draft.percent;
    $('tpValue').textContent=draft.percent+'%';
    scale.setAttribute('aria-valuetext',draft.percent+' percent');
    scale.style.setProperty('--fill',(draft.percent-65)/70*100+'%');
    $('tpLess').disabled=draft.percent<=65;
    $('tpMore').disabled=draft.percent>=135;
  }
  function message(text){if(lastText!==text)prompt.textContent=lastText=text;}
  function endFit(text='Drag here to try it'){
    fitSamples=null;
    fit.textContent='Fit my swipe';dialog.classList.remove('tp-fitting');
    chip.hidden=!!dx||!!dy;chip.classList.remove('tp-lift');chip.textContent='Slide to explore';message(text);
  }
  function cue(){
    chip.hidden=false;chip.textContent='Swipe '+(fitSamples.length+1)+' of 3';
    message('Swipe sideways');
  }
  function profileLabel(value){return nameOf(value)+' · '+value.percent+'%';}
  function trialScreen(){
    const done=trial.done;
    const which=trial.which===0?'A':'B';
    $('tpTitle').textContent=done?'Your swipes':'Swipe test';
    $('tpNote').textContent=done?'Tap a setting to try it. Save when you’re ready.':'Six swipes. Same distances with both settings.';
    rail.hidden=done;
    for(const [i,el] of [...$('tpSteps').children].entries()){
      el.className=i<trial.index?'past':i===trial.index?'current':'';
    }
    chip.hidden=done;
    if(!done){
      trialCue='Swipe '+(trial.index+1)+' of 6';
      chip.textContent=trialCue;
      trialView.innerHTML='<strong>Line up the two arrows.</strong><p>Drag the amber arrow under the white one. Lift when they turn green.</p>';
      choices.innerHTML=trial.profiles.map((p,i)=>'<div class="tp-trial-row'+(i===trial.which?' current':'')+'"><span>'+(i?'B':'A')+'</span>'+profileLabel(p)+'</div>').join('');
      trialView.setAttribute('aria-label','Swipe '+(trial.index+1)+' of 6. Setting '+which);
    } else {
      trialView.removeAttribute('aria-label');
      trialView.innerHTML='<strong>Three tries per setting</strong><p>Median time from touch to lift. Extra lifts and overshoots are totals.</p>';
      choices.replaceChildren();
      trial.results().forEach((r,i)=>{
        const button=document.createElement('button');
        button.className='tp-trial-row';
        button.innerHTML='<span>'+(i?'B':'A')+'</span><div>'+profileLabel(trial.profiles[i])+
          '<small>'+r.ms+' ms · '+r.lifts+' extra lift'+(r.lifts===1?'':'s')+' · '+r.overshoots+' overshoot'+(r.overshoots===1?'':'s')+'</small></div>'+arrow;
        button.onclick=()=>leaveTrial(trial.profiles[i]);
        choices.appendChild(button);
      });
      message('Try again');
    }
    grip.hidden=done;$('tpAgain').hidden=!done;
    schedule();
  }
  function toggleTest(show){
    dialog.classList.toggle('tp-comparing',show);
    compare.hidden=show;
    trialBox.hidden=$('tpNote').hidden=rail.hidden=!show;
    dialog.querySelector('.tp-options').inert=footer.inert=show;
    grip.hidden=false;$('tpAgain').hidden=true;
    grip.setAttribute('aria-label',show?'Drag the amber arrow':'Drag to preview thumb controls');
  }
  function beginTrial(){
    demo.cancel();resetReading();endFit();
    trial=createSwipeTest(draft,hand);
    fit.textContent='Back';
    toggleTest(true);
    trialScreen();fit.focus({preventScroll:true});
  }
  function leaveTrial(next){
    demo.cancel();trial=null;toggleTest(false);
    if(next)draft={...next};
    $('tpTitle').textContent='Thumb controls';
    sync();resetReading();endFit();
    if(dialog.open)compare.focus({preventScroll:true});
  }
  compare.onclick=beginTrial;
  $('tpAgain').onclick=beginTrial;
  fit.onclick=()=>{
    if(trial){leaveTrial();return;}
    demo.cancel();
    if(fitSamples){endFit();return;}
    fitSamples=[];fit.textContent='Cancel';dialog.classList.add('tp-fitting');cue();
  };
  function pointer(x,y) {
    cursor.style.transform='translate3d('+(x-rect.left)+'px,'+(y-rect.top)+'px,0)';
  }
  function resetReading(){
    dx=dy=outputX=outputY=0;
    schedule();
  }
  const demo=bindDrag(dialog,{
    enabled:()=>dialog.open && !trial?.done,
    surface:e=>e.target.closest('#tpGrip,#tpArt'),
    start(el,x,y){
      resetReading();rect=el.getBoundingClientRect();anchorY=ay;
      cursor=el===grip ? grip.querySelector('.tp-echo') : $('tpCursor');
      grip.classList.toggle('tp-touch',el===grip);
      pointer(x,y);cursor.hidden=false;
      if(trial){
        limit=Math.max(102,canvas.clientWidth/2-18);
        trial.start(performance.now());
      } else if(!fitSamples)chip.hidden=true;
    },
    change(mx,my,ms,travel,x,y){
      const factor=travel.scale(mx,my,ms,false,trial?.profile||draft);
      dx+=mx;dy+=my;
      const sx=trial ? trial.move(mx*factor,limit) : mx*factor;
      ax+=sx;outputX+=sx;
      ay=clamp(-32,32,ay+my*factor);outputY=ay-anchorY;
      pointer(x,y);schedule();
    },
    finish(canceled,distance){
      cursor.hidden=true;grip.classList.remove('tp-touch');
      if(trial){
        const n=trial.index;
        trial.finish(performance.now(),canceled);
        if(n!==trial.index || canceled)trialScreen();
        else {chip.hidden=false;trialCue='Keep going';schedule();}
        return;
      }
      if(canceled){resetReading();return;}
      if(!fitSamples) {
        if(distance>=10)message('Drag again here');
        return;
      }
      if(Math.abs(dx)<30 || Math.abs(dx)<distance*.78){
        message('Try a longer swipe');return;
      }
      // A comfortable horizontal stroke should scroll about a quarter of the short side.
      // The median rejects one unusually short or long swipe. Nobody is timed or scored.
      fitSamples.push(Math.abs(outputX)*100/draft.percent);
      if(fitSamples.length!==3){cue();return;}
      const span=fitSamples.sort((a,b)=>a-b)[1];
      const goal=clamp(80,110,Math.min(innerWidth,innerHeight)*.25);
      draft=thumbProfile({...draft,percent:goal*100/span});
      sync();resetReading();endFit('Try '+draft.percent+'% here');
      chip.textContent='Suggested '+draft.percent+'%';
    }
  });
  function modify(k,v){
    demo.cancel();draft=thumbProfile({...draft,[k]:v});sync();resetReading();endFit();
  }
  for(const b of dialog.querySelectorAll('[data-response]'))b.onclick=()=>modify('response',b.dataset.response);
  for(const b of dialog.querySelectorAll('[data-hand]'))b.onclick=()=>{demo.cancel();hand=b.dataset.hand==='left';sync();endFit();};
  scale.oninput=()=>modify('percent',+scale.value);
  $('tpLess').onclick=()=>modify('percent',draft.percent-5);
  $('tpMore').onclick=()=>modify('percent',draft.percent+5);
  $('tpReset').onclick=()=>{draft={...STANDARD};hand=false;ax=ay=0;modify('percent',100);};
  $('tpSave').onclick=()=>{
    profile={...draft};store.set(key,profile);setLeft(hand);
    summary();dialog.close();
  };
  $('tpClose').onclick=()=>dialog.close();
  dialog.addEventListener('cancel',e=>{if(trial){e.preventDefault();leaveTrial();}});
  dialog.addEventListener('close',()=>{
    if(trial)leaveTrial();
    demo.cancel();cancelAnimationFrame(frame);frame=0;art.destroy();
    canvas.width=canvas.height=1;
  });
  function open(){
    if(dialog.open)return;
    hand=getLeft();draft={...profile};
    ax=ay=0;resetReading();endFit();sync();
    dialog.showModal();dialog.scrollTop=0;resize();
  }
  for(const b of links)b.onclick=open;
  function echoAt(x,y){
    if(!inPad)return;
    const u=clamp(7,box.width-7,x-box.left),v=clamp(7,box.height-7,y-box.top);
    echo.style.transform='translate3d('+u+'px,'+v+'px,0)';
  }
  return {
    get profile(){return profile;},
    start(el,x,y){
      inPad=el===pad;
      if(inPad){box=pad.getBoundingClientRect();echoAt(x,y);pad.classList.add('tp-touch');}
    },
    track(x,y,distance){
      echoAt(x,y);
      if(!learned && distance>=24){
        learned=remember=true;pad.classList.remove('tp-first');
      }
    },
    stop(){
      if(inPad)pad.classList.remove('tp-touch');
      box=null;inPad=false;
      if(remember){remember=false;store.set('ht_drag_learned',true);}
    }
  };
}
