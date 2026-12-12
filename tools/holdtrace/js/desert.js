// Foreground-only simulation. All coordinates use the desk plate's 1024 x 1536 artboard.
const TAU = Math.PI*2;
const {sin,cos,abs} = Math;
function random(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
const rng=random(707);
const dust=Array.from({length:45},()=>[rng()*1024,245+rng()*713,.3+rng()*2,rng()*9]);
const rain=Array.from({length:170},()=>[rng()*990,rng()*570,510+rng()*830,rng()*2]);
const glass=new Path2D('M0 243 L778 245 L780 664 L519 663 Q513 614 436 615 L91 616 Q28 622 20 665 L0 665 Z M1005 248H1024V665H1005Z');
const canopy=new Path2D('M0 243H778V469L707 488L655 500L567 443L540 435L456 465L344 475L245 505L194 490V466Q185 449 180 480L174 488V411Q153 371 137 408V455Q111 443 119 500L0 520Z');
const blade=new Path2D('M75 -30 Q82 -45 105 -46 L286 -54 Q332 -54 332 -1 Q332 48 300 55 L112 48 Q83 47 75 32Z');
// Cache the grain once and rotate its geometry with each blade.
const grain=[new Path2D(),new Path2D()];
for(let k=-6;k<=6;k++){
  const line=grain[abs(k)%2];
  line.moveTo(79,k*8);line.bezierCurveTo(163,k*8+sin(k)*9,218,k*8-12,336,k*8-2);
}
function fan(c,angle,cool) {
  c.save();c.translate(513,140);c.scale(1,.34);
  const varnish=c.createLinearGradient(42,0,310,0);
  varnish.addColorStop(0,'#422311');varnish.addColorStop(.65,cool?'#472a20':'#783e1c');varnish.addColorStop(1,cool?'#241713':'#482211');
  for(let j=0;j<4;j++){
    let a=angle+j*Math.PI/2;
    c.save();c.rotate(a);
    c.fillStyle='#29150c';c.strokeStyle='#ab6932';c.lineWidth=3;
    c.beginPath();c.roundRect(38,-15,75,30,10);c.fill();c.stroke();
    c.fillStyle=varnish;c.fill(blade);c.strokeStyle='#30190e';c.lineWidth=6;c.stroke(blade);
    c.strokeStyle=cool?'#bf85434d':'#fdb87182';c.lineWidth=2;c.stroke(blade);
    c.save();c.clip(blade);
    c.lineWidth=1.8;
    c.strokeStyle='#edb37329';c.stroke(grain[1]);
    c.strokeStyle='#18090655';c.stroke(grain[0]);
    c.restore();
    for(let k of [-1,1]){c.fillStyle='#c4924a';c.beginPath();c.arc(94,k*18,4,0,TAU);c.fill();}
    c.restore();
  }
  c.restore();
}
function steam(c,t,hot){
  c.save();c.lineCap='round';
  for(let j=0;j<5;j++){
    const p=(t*.29+j*.2)%1, x=612+j*16, y=725-p*145;
    c.strokeStyle='rgba(253,244,226,'+((hot?.23:.093)*sin(Math.PI*p))+')';
    c.lineWidth=3+11*p;
    c.beginPath();c.moveTo(x+13*sin(t+j),y);c.bezierCurveTo(x-24,y-25,x+32+17*sin(t),y-47,x+32*sin(t*.9+j),y-87);c.stroke();
  }c.restore();
}
function wildlife(c,t){
  c.save();c.lineCap='round';
  for(let i=0;i<3;i++){
    const x=((t*24+290+i*39)%1280)-145, y=338+19*sin(t*.38+i*.78)+i*11;
    const wing=Math.pow(Math.max(0,cos(.73*t+i)),4)*sin(13*t)*5;
    c.strokeStyle='#221e20c2';c.lineWidth=2.5-i*.4;
    c.beginPath();c.moveTo(x-14+i*3,y-6+wing);c.quadraticCurveTo(x-5,y-6,x,y);c.quadraticCurveTo(x+6,y-6,x+14-i*3,y-5+wing);c.stroke();
  }c.restore();
}
function seasonDetails(c,season,t,night){
  const rand=random(931);
  if(season==='spring'||season==='autumn'){
    for(let j=0;j<104;j++){
      const x=rand()*780,y=585+rand()*67;
      c.fillStyle=season==='spring'?(j%2?'#ffe57b':'#e5a6dd'):'#ec8e39';
      c.globalAlpha=(night?.17:.72)*rand();
      c.beginPath();c.ellipse(x+2*sin(t+x),y,rand()*4+1,rand()*2+1,.3,0,TAU);c.fill();
    }c.globalAlpha=1;
  }
  if(season==='summer'){
    const g=c.createLinearGradient(0,500,0,650);g.addColorStop(0,'#ffb54800');g.addColorStop(1,night?'#ca7b7914':'#ffa75236');
    c.fillStyle=g;c.fillRect(0,500,778,160);
  }
}
function lamps(c,season,t){
  if(season!=='winter'&&season!=='autumn')return;
  c.save();c.beginPath();c.moveTo(0,219);c.quadraticCurveTo(365,315,780,216);c.strokeStyle='#29170ddb';c.lineWidth=4;c.stroke();
  const colors=season==='winter'?['#ffdc8e','#ef805b','#b0d793','#ffe5bb']:['#ffa842','#fda146'];
  for(let i=0;i<13;i++){
    const p=(i+.55)/13,x=730*p+50*p*p,y=219+192*p-195*p*p;
    c.fillStyle='#382b1f';c.fillRect(x-4,y-1,8,13);
    const col=colors[i%colors.length], g=c.createRadialGradient(x,y+16,0,x,y+16,23);
    g.addColorStop(0,col+'ee');g.addColorStop(1,col+'00');c.fillStyle=g;c.fillRect(x-24,y-9,48,50);
    c.fillStyle=col;c.beginPath();c.ellipse(x,y+15,5,8,.06*sin(t+i),0,TAU);c.fill();
  }c.restore();
}
function electrical(c,strength,key){
  if(strength<=0)return;
  c.save();c.globalAlpha=strength;c.fillStyle='#b2a2ff49';c.fillRect(0,240,800,420);
  const r=random(key);c.lineJoin='round';
  const path=new Path2D();let x=340+r()*385,y=261;path.moveTo(x,y);
  for(let j=0;j<19;j++){x+=r()*44-26;y+=r()*12+6;path.lineTo(x,y);
    if(j===7||j===12){path.lineTo(x+33,y+16);path.lineTo(x+27,y+23);path.lineTo(x+50,y+42);path.moveTo(x,y);}
  }
  for(const [a,w] of [['#a284fa44',16],['#c3b9fcaa',6],['#fffffb',2]]){c.strokeStyle=a;c.lineWidth=w;c.stroke(path);}
  c.restore();
}
export function createDesert(cv,thunder){
  const c=cv.getContext('2d'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let weather='gold',season='winter',active=false,rotating=true,t=0,angle=.55,frame,last=0;
  let flashAt=2,rumble=0,flashSeed=1,hot=0,playing=false,cups=0;
  function paint(){
    const storm=weather==='storm', wet=weather==='rain', dark=weather==='night';
    c.clearRect(0,0,1024,1536);
    fan(c,angle,dark||storm||wet);
    c.save();c.clip(glass);
    if(wet||storm){
      if(storm&&!reduced.matches){
        if(t>=flashAt+.55){flashAt=t+6+Math.random()*8;flashSeed++;rumble=t+1.1;}
        const u=t-flashAt;
        if(u>=0)electrical(c,Math.max(0,1-u*2.4),flashSeed*73591);
        if(rumble&&t>=rumble){thunder();rumble=0;}
      }
      for(let j=0;j<(wet?rain.length:52);j++){
        const [x0,y0,v,k]=rain[j],y=(y0+t*v)%530+211,x=(x0+1800-(y-200)*.21)%940-55;
        c.strokeStyle='rgba(216,228,255,'+(.13+.10*k)+')';c.lineWidth=.65+k*.55;
        c.beginPath();c.moveTo(x,y);c.lineTo(x-5-k,y+16+k*8);c.stroke();
        if(y>637&&y<658&&x>520){c.beginPath();c.ellipse(x,658,(y-635)*.55,2,0,0,TAU);c.stroke();}
      }
    }else if(dark){
      c.save();c.clip(canopy);
      const r=random(1431);
      for(let i=0;i<80;i++){let x=r()*778,y=r()*265+240;c.globalAlpha=.6+.38*sin(t*1.9+i);c.fillStyle='#ffefd9';c.fillRect(x,y,2,2);}
      const p=((t+15)%24)/1.1;
      if(p<1){c.globalAlpha=sin(p*Math.PI);c.strokeStyle='#e4f9ff';c.lineWidth=2;c.beginPath();c.moveTo(570-310*p,277+94*p);c.lineTo(625-310*p,260+94*p);c.stroke();}
      c.restore();
    }else{
      c.save();c.clip(canopy);wildlife(c,t);c.restore();
      const light=c.createLinearGradient(0,250,540,460);light.addColorStop(0,'#ffc17300');light.addColorStop(.43,'#fff2d023');light.addColorStop(.94,'#ffecc400');
      c.fillStyle=light;c.fillRect(0,245,780,450);
    }
    seasonDetails(c,season,t,dark);
    c.restore();
    lamps(c,season,t);
    if(!wet&&!storm)for(let i=0;i<dust.length;i++){
      const [x,y,size,s]=dust[i];
      c.fillStyle='rgba(255,219,153,'+(.27+.21*sin(t+s))+')';
      c.beginPath();c.arc((x+t*(5+s))%1024,y+16*sin(t*.6+s),size,0,TAU);c.fill();
    }
    if(playing){
      c.fillStyle='#ff9e224d';c.fillRect(291,680,187,60);
      c.fillStyle='#fff1a5';c.fillRect(334+20*sin(t*.33),681,3,56);
    }
    steam(c,t,t<hot);
    if(cups>0){
      c.save();c.globalAlpha=.36;c.strokeStyle='#371c11';c.lineWidth=4;
      c.beginPath();c.ellipse(561,865,87,20,-.05,.94,4.72);c.stroke();c.restore();
    }
  }
  function tick(now){
    if(!active||reduced.matches)return;
    if(!last||now-last>=32){
      const dt=last?Math.min(.08,(now-last)/1000):0;last=now;t+=dt;
      if(rotating)angle+=.83*dt;
      paint();
    }
    frame=requestAnimationFrame(tick);
  }
  function refresh(){
    cancelAnimationFrame(frame);last=0;
    if(!active)return;
    const w=Math.max(320,Math.min(780,Math.round(cv.clientWidth*Math.min(1.5,devicePixelRatio||1))));
    if(cv.width!==w){cv.width=w;cv.height=Math.ceil(w*1.5);}
    c.setTransform(w/1024,0,0,cv.height/1536,0,0);paint();
    if(!reduced.matches)frame=requestAnimationFrame(tick);
  }
  new ResizeObserver(refresh).observe(cv);
  reduced.addEventListener('change',refresh);
  return {
    setActive(v){if(active!==v){active=v;refresh();}},
    render(w,s,fan,radio,count){if(weather!==w){rumble=0;flashAt=t+1.25;}weather=w;season=s;rotating=fan;playing=radio;cups=count;if(active)paint();},
    coffee(){hot=t+10;paint();},
    lightning(){if(weather==='storm'&&!reduced.matches)flashAt=t+.07;}
  };
}
