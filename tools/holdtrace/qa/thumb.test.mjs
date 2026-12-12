import test from 'node:test';
import assert from 'node:assert/strict';
import { STANDARD, bindDrag, createTravel, gainAt, thumbProfile } from '../js/thumb.js';

const variable = thumbProfile({response:'variable', percent:100});
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-8, `${a} != ${b}`);

test('invalid preferences fall back, and scaling uses bounded 5% steps', () => {
  for (const value of [null, {}, {response:'other',percent:Infinity}, {percent:'75'}])
    assert.deepEqual(thumbProfile(value), STANDARD);
  assert.deepEqual([-10,67,68,102,104,200].map(percent=>thumbProfile({percent}).percent),
    [65,65,70,100,105,135]);
});

test('direct motion preserves fractional travel and optional curves stay bounded', () => {
  const drag=createTravel();
  for (const ms of [0,1,16,250]) assert.equal(drag.scale(-.25,.125,ms,false),1);
  close(drag.scale(6,8,5,false,thumbProfile({percent:85})),.85);
  for (const [speed,expected] of [[0,.68],[.10,.68],[.40,1],[.8,1.35],[1.2,1.7],[99,1.7]])
    close(gainAt(speed,false,variable),expected);
  for (const [speed,expected] of [[0,1.3],[.05,1.3],[.175,2.65],[.30,4],[99,4]])
    close(gainAt(speed,true),expected);
  close(gainAt(5,true,thumbProfile({percent:135})),4);
});

test('same 200 ms diagonal gesture gives equal travel at 30 to 240 Hz', () => {
  for (const profile of [STANDARD,variable]) for (const zoom of [false,true]) {
    for (const hz of [30,60,90,120,240]) {
      const drag=createTravel(), dt=1000/hz;
      let x=0,y=0;
      for (let i=0;i<hz/5;i++) {
        const k=drag.scale(.3*dt,-.4*dt,dt,zoom,profile);
        x+=.3*dt*k; y-=.4*dt*k;
      }
      close(x,60*gainAt(.5,zoom,profile));
      close(y,-80*gainAt(.5,zoom,profile));
    }
  }
});

test('a fast sample does not amplify a slow reversal, pause or fresh contact', () => {
  const drag=createTravel();
  for (const [dx,ms,reset] of [[-.25,8,false],[-.25,0,false],[.25,100,false],[.25,8,true],[.25,8,false]]) {
    drag.reset();
    close(drag.scale(32,0,10,true),4);
    if (reset) drag.reset();
    close(drag.scale(dx,0,ms,true),1.3);
  }
  close(drag.scale(0,0,0,true),1.3);
});

test('one owner, coalesced motion, final coordinate and interrupted gestures', t => {
  const root=new EventTarget(), win=new EventTarget(), doc=new EventTarget();
  globalThis.window=win; globalThis.document=doc;
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  const moves=[], ends=[];
  const binding=bindDrag(root,{
    surface:()=>root,
    change:(x,y,ms)=>moves.push([x,y,ms]),
    finish:(canceled,length)=>ends.push([canceled,length])
  });
  const send=(type,clientX,pointerId=1,extra={})=>{
    const e=Object.assign(new Event(type),{pointerId,clientX,clientY:50,button:0,...extra});
    Object.defineProperty(e,'timeStamp',{value:clientX});
    (type==='pointerdown'?root:win).dispatchEvent(e);
  };
  send('pointerdown',50);send('pointerdown',80,2);send('pointermove',90,2);send('pointerup',91,2);
  send('pointermove',60,1,{getCoalescedEvents:()=>[48,54,60,65].map(n=>({clientX:n,clientY:50,timeStamp:n}))});
  send('pointerup',62);
  assert.deepEqual(moves,[[4,0,4],[6,0,6],[2,0,2]]);
  assert.deepEqual(ends.pop(),[false,12]);
  for (const cause of ['pointercancel','lostpointercapture','blur','pagehide','resize','orientationchange','visibilitychange']) {
    send('pointerdown',50);
    if (cause==='visibilitychange') {doc.hidden=true;doc.dispatchEvent(new Event(cause));doc.hidden=false;}
    else send(cause,80);
    send('pointermove',88);send('pointerup',90);
    assert.equal(binding.active,false,cause);
    assert.deepEqual(ends.pop(),[true,0],cause);
  }
  send('pointerdown',50);send('pointerup',51);
  assert.deepEqual(ends.pop(),[false,0]);
  assert.equal(moves.length,3);
  // A swallowed up event cannot connect two contacts with a reused pointer ID.
  send('pointerdown',55); send('pointermove',60);
  send('pointerdown',105); send('pointermove',110); send('pointerup',110);
  assert.deepEqual(moves.slice(-2),[[5,0,5],[5,0,5]]);
  assert.deepEqual(ends,[[true,5],[false,5]]);
  binding.destroy();send('pointerdown',50);
  assert.equal(binding.active,false);
});

import {createSwipeTest} from '../js/swipe-test.js';

test('six paired swipes measure time including regrips but exclude interruptions', () => {
  const test=createSwipeTest(STANDARD);
  assert.deepEqual(test.profiles,[STANDARD,variable]);
  test.start(0);
  test.move(-78,120);
  test.finish(20,true);
  assert.equal(test.index,0);
  assert.equal(test.x,68);
  const pairs=[[],[]];
  for(let i=0;i<6;++i){
    pairs[test.which].push(test.x);
    const ms=i%3===0?300:i%3===1?400:200;
    test.start(100);
    if(i===0){
      test.move(-82,120);    // One overshoot and one extra lift.
      test.finish(160,false);
      assert.equal(test.index,0);
      test.start(190);
    }
    test.move(-test.x+5,120);
    assert.equal(test.x,5); // Never snap to the center.
    test.finish(100+ms,false);
  }
  assert.deepEqual(pairs,[[68,-40,100],[68,-40,100]]);
  assert.equal(test.done,true);
  assert.deepEqual(test.results(),[
    {ms:300,lifts:1,overshoots:1},{ms:200,lifts:0,overshoots:0}
  ]);
});

test('the comparison mirrors the working hand and uses the current draft', () => {
  const draft=thumbProfile({response:'direct',percent:115});
  const check=createSwipeTest(draft,true);
  assert.deepEqual(check.profiles,[STANDARD,draft]);
  assert.equal(check.x,-68);
  check.start(0);
  assert.equal(check.move(-200,150),-82);
  assert.equal(check.x,-150);
  assert.equal(check.move(144,150),144);
  assert.ok(check.aligned);
});

test('a pause, a flick and a speed change stay within 3 CSS px across 60 to 240 Hz', () => {
  const ease=t=>.5-.5*Math.cos(Math.PI*t);
  const paths=[
    [300,t=>157*ease(t)],
    [100,t=>124*(1-(1-t)**3)],
    [400,t=>t<=.5?118*ease(t*2):118-24*ease((t-.5)*2)],
    [800,t=>38*ease(t)],
    [300,t=>t<.33?110*ease(t*3):t<.67?110:110+20*ease((t-.67)*3)],
    [500,t=>t<.2?75*t*5:75+(t-.2)*50],
    [300,t=>4*ease(t)],
    [300,t=>t<.61?0:98*ease((t-.61)/.39)],
    [300,t=>t<=.5?97*ease(t*2):97*ease(2-2*t)]
  ];
  for(const [ms,position] of paths)for(const profile of [STANDARD,variable])for(const mag of [false,true]){
    const values=[60,90,120,240].map(hz=>{
      const travel=createTravel(), steps=Math.round(hz*ms/1000);
      let time=0, x=0, total=0;
      for(let j=1;j<=steps;++j){
        const at=j*ms/steps, next=position(j/steps), delta=next-x;
        if(Math.abs(delta)<.0001)continue;
        // Match the standing view's screen projection in main.js.
        total+=delta*travel.scale(delta,0,at-time,mag,profile)/(mag?4:1);
        time=at; x=next;
      }
      return total;
    });
    assert.ok(Math.max(...values)-Math.min(...values)<3,values.join(', '));
  }
});
