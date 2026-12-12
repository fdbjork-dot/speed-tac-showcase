// An optional, local A/B test on the illustrated film strip. It reads no game state.
// Time begins on contact, includes any regrips, and ends on the first aligned lift.
// Alternate which profile goes first at each matched distance.
import {STANDARD} from './thumb.js';

const order=[0,1,1,0,0,1], steps=[68,68,-40,-40,100,100], band=6;
const median=values=>values.slice().sort((a,b)=>a-b)[1];

export function createSwipeTest(draft,left=false) {
  const stock=draft.percent===100 && draft.response==='direct';
  const profiles=[STANDARD,stock ? {response:'variable',percent:100} : {...draft}];
  const stats=profiles.map(()=>({times:[],lifts:0,overshoots:0}));
  let index=0,x,start,side,overshoots,lifts;
  function reset(){
    x=steps[index]*(left?-1:1);
    side=Math.sign(x);start=null;overshoots=lifts=0;
  }
  reset();
  return {
    profiles,
    get index(){return index;},
    get which(){return order[index];},
    get profile(){return profiles[order[index]];},
    get x(){return x;},
    get aligned(){return Math.abs(x)<=band;},
    get done(){return index===order.length;},
    start(now){
      if(start===null)start=now;
    },
    move(dx,limit){
      const prev=x;
      x=Math.max(-limit,Math.min(limit,x+dx));
      if(Math.abs(x)>band && Math.sign(x)!==side){
        side=Math.sign(x);overshoots++;
      }
      return x-prev;
    },
    finish(now,canceled){
      if(canceled){reset();return;}
      if(Math.abs(x)>band){lifts++;return;}
      const row=stats[order[index++]];
      row.times.push(now-start);row.lifts+=lifts;row.overshoots+=overshoots;
      if(index<order.length)reset();
    },
    results(){
      return stats.map(row=>({ms:Math.round(median(row.times)),lifts:row.lifts,overshoots:row.overshoots}));
    }
  };
}
