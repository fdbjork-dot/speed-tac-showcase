// Screen-space touch translation. No game state, world geometry, timers or inertial motion.
// CSS pixels are deliberate. Device pixel ratio only affects the backing canvas.
export const STANDARD = Object.freeze({response:'direct', percent:100});

export function thumbProfile(value) {
  const n = value?.percent;
  return {
    response: value?.response === 'variable' ? 'variable' : 'direct',
    percent: Number.isFinite(n) ? Math.max(65, Math.min(135, Math.round(n/5)*5)) : 100
  };
}

function ease(lo, hi, value) {
  const t = Math.max(0, Math.min(1, (value-lo)/(hi-lo)));
  return t*t*(3-2*t);
}

// Only speed is filtered. Positions never wait in a queue for the next draw.
export function gainAt(speed, magnified, profile=STANDARD) {
  const relative = profile.response === 'variable';
  if (magnified) {
    // The standing view scales travel back by 4. Match its existing slow and fast endpoints.
    const start=relative ? 1 : 1.3;
    return Math.min(4,(start+(4-start)*ease(.05,.30,speed))*profile.percent/100);
  }
  const gain=relative ? .68 + .32*ease(.10,.40,speed) + .70*ease(.40,1.20,speed) : 1;
  return gain*profile.percent/100;
}

export function createTravel() {
  let speed=0, vx=0, vy=0, ready=false;
  return {
    reset() { speed=vx=vy=0; ready=false; },
    scale(dx,dy,ms,magnified,profile=STANDARD) {
      if(!magnified && profile.response==='direct') return profile.percent/100;
      const distance = Math.hypot(dx,dy);
      if (!distance) return gainAt(speed,magnified,profile);
      // Privacy rounding can put several physical samples in the same millisecond.
      // A direction change still ends the previous stroke's acceleration.
      if (ready && dx*vx+dy*vy<=0) {ready=false;speed=0;}
      if (!(ms>0)) return gainAt(speed,magnified,profile);
      const sample=Math.min(2.5,distance/ms);
      // Reset on reversal or recontact. Fast movement cannot boost the next tiny correction.
      if(!ready || ms>80 || sample<=.05) speed=sample;
      else if(sample<speed) speed=Math.min(sample+.035, sample+(speed-sample)*Math.exp(-ms/6));
      else {
        // Apply the gain at the midpoint of this sample, not its fastest endpoint.
        // Two half steps are one exponential update with a 9 ms time constant.
        const half=Math.exp(-ms/18);
        const mid=sample+(speed-sample)*half;
        speed=sample+(mid-sample)*half;
        vx=dx; vy=dy;
        return gainAt(mid,magnified,profile);
      }
      ready=true; vx=dx; vy=dy;
      return gainAt(speed,magnified,profile);
    }
  };
}

// One owner per gesture. Capturing the original surface lets a drag cross buttons
// without turning into a press. Canceling never consumes a final coordinate.
export function bindDrag(root, {surface, start, change, finish, enabled=()=>true}) {
  let owner=null, element=null, x=0, y=0, time=0, distance=0;
  const travel=createTravel();
  const events=[];
  function listen(target, type, callback, capture=false) {
    target.addEventListener(type,callback,{passive:true,capture});
    events.push(()=>target.removeEventListener(type,callback,capture));
  }
  function down(e) {
    if(owner===e.pointerId) cancel();
    if(owner!==null || e.button!==0 || !enabled()) return;
    const found=surface(e);
    if(!found) return;
    owner=e.pointerId; element=found;
    x=e.clientX; y=e.clientY; time=e.timeStamp;
    distance=0; travel.reset();
    try { element.setPointerCapture(owner); } catch { /* Window listeners still track this pointer. */ }
    start?.(element,x,y,owner);
  }
  function take(e) {
    if(e.timeStamp<time || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    const dx=e.clientX-x, dy=e.clientY-y;
    if(!dx&&!dy) return;
    const ms=Math.max(0,e.timeStamp-time);
    time=Math.max(time,e.timeStamp); x=e.clientX; y=e.clientY;
    distance+=Math.hypot(dx,dy);
    change(dx,dy,ms,travel,x,y,distance);
  }
  function move(e) {
    if(e.pointerId!==owner) return;
    if(!enabled() || (e.pointerType==='mouse' && !(e.buttons&1))) { cancel();return; }
    // Use either the physical samples or the dispatch endpoint. Never count both twice.
    const group=e.getCoalescedEvents?.();
    if(group?.length) for(const pt of group) {
      if(pt.timeStamp>=time && pt.timeStamp<=e.timeStamp) take(pt);
    }
    take(e);
  }
  function end(canceled) {
    if(owner===null) return;
    const id=owner, old=element;
    element=null; owner=null; travel.reset();
    try { if(old.hasPointerCapture(id)) old.releasePointerCapture(id); } catch { /* Already detached. */ }
    finish?.(canceled,distance,old);
  }
  function up(e) {
    if(e.pointerId!==owner) return;
    if(!enabled()) { cancel();return; }
    // A mobile UA may report the last pixel only on pointerup. Ignore rounding on
    // a stationary tap and the empty coordinate pair sent by some interrupted views.
    if((distance>0 || Math.hypot(e.clientX-x,e.clientY-y)>2) &&
        !(e.clientX===0 && e.clientY===0 && Math.hypot(x,y)>32)) take(e);
    end(false);
  }
  function cancel(){end(true);}
  function loss(e){if(e.pointerId===owner)cancel();}
  listen(root,'pointerdown',down);
  listen(window,'pointermove',move,true);
  listen(window,'pointerup',up,true);
  listen(window,'pointercancel',loss,true);
  listen(window,'lostpointercapture',loss,true);
  listen(window,'blur',cancel);
  listen(window,'pagehide',cancel);
  listen(window,'resize',cancel);
  listen(window,'orientationchange',cancel);
  listen(document,'visibilitychange',()=>{if(document.hidden)cancel();});
  return {cancel, get active(){return owner!==null;}, destroy(){cancel();for(const off of events)off();}};
}
