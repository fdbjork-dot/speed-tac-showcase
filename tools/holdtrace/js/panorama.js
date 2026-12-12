// Three cached screen-print separations. One repeat is two view widths.
// Only draw() runs during a drag, using integer source pixels at the wrap seam.
const ink = '#142932', green = '#315359', gold = '#f7a34b';

function print(c, seed) {
  const rand = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  function path(col,d) {
    c.fillStyle=col;
    c.fill(typeof d==='string'?new Path2D(d):d, 'evenodd');
  }
  function line(col,w,d) {
    c.strokeStyle=col;c.lineWidth=w;c.stroke(new Path2D(d));
  }
  function dot(col,x,y,w,h=w) {
    c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
  }
  function grad(y0,y1,...colors) {
    const g=c.createLinearGradient(0,y0,0,y1);
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
    return g;
  }
  function at(x,y,w,h,fn) {
    c.save();c.translate(x,y);c.scale(w,h);fn();c.restore();
  }
  return {rand,path,line,dot,grad,at};
}

// A single ink-speckle plate in display space. It stays put as the art slides.
function paper(c,r) {
  const edge=Math.round(64*r);
  const tile=document.createElement('canvas');tile.width=tile.height=edge;
  const t=tile.getContext('2d'), {rand}=print(c,462);
  const pixels=t.createImageData(edge,edge), rgba=pixels.data;
  for(let p=0;p<rgba.length;p+=4){
    if(rand()>.39)continue;
    const light=rand()<.52;
    rgba[p]=light?255:30;
    rgba[p+1]=light?236:12;
    rgba[p+2]=light?183:32;
    rgba[p+3]=rand()*30;
  }
  t.putImageData(pixels,0,0);
  return c.createPattern(tile,'repeat');
}

function sky(c,aspect) {
  const {path,grad,dot,rand,at}=print(c,84);
  c.fillStyle=grad(-14,130,'#453553','#aa4766','#ee6552','#ff9f53','#ffd682');
  c.fillRect(0,-120,800,500);
  for(let i=0;i<72;i++)dot('#f9deb991',rand()*800,rand()*43-7,rand()*.62);
  for(const x of [145,649]){
    const h=x===145?91:104, r=x===145?30:21;
    for(let j=3;j>0;j--)dot('#ffdf731f',x,h,(r+j*14)*aspect,r+j*14);
    dot('#fff0b3',x,h,r*aspect,r);
  }
  function cloud(){
    path('#ffb467','M0 4L17 2L25 -1L41 -2L49 -7L61 -8L70 -6L81 -6L90 -2L109 -1L118 2L157 3L99 5L44 4Z');
    path('#ffe291','M4 5L42 3L86 4L77 6L42 7ZM91 9L138 8L124 10Z');
    path('#e96551','M33 1L56 -2L59 -6L69 -4L81 -3L79 0Z');
  }
  for(const [x,y,w,h] of [[-20,34,.94,1.2],[306,36,-.8,.64],[323,48,1.03,1.55],[390,77,1,.52],[548,27,-.9,.83],[606,55,1.33,1.2],[780,34,.94,1.2]]){
    at(x,y,w,h,cloud);
  }
  for(let i=0;i<55;i++){
    const x=2+rand()*733,y=38+rand()*69;
    dot(i%3?'#ffe59980':'#e85d456b',x,y,Math.min(x,12+rand()*43),.27+rand()*.68);
  }
  path('#ffa948','M106 98L159 97L174 99L123 100ZM142 102L204 101L170 103Z');
  const mountains=(base,amp,color)=>{
    // Periodic ridges keep the horizon continuous.
    const ridge=new Path2D();
    ridge.moveTo(0,290);
    for(let i=0;i<=200;i++){
      const a=i*Math.PI/100;
      ridge.lineTo(i*4,base+amp*(.44*Math.sin(a*3)+.26*Math.sin(a*8)+.18*Math.sin(a*15)+.11*Math.sin(a*34))+(i&&i<200?rand()*3:1));
    }
    ridge.lineTo(800,290);path(color,ridge);
  };
  mountains(114,19,'#ed8051');mountains(124,18,'#cb5550');mountains(134,17,'#99445a');
  for (const [x,y,s] of [[197,56,.8],[212,48,.46],[190,46,.35],[473,77,.6],[455,73,.45],[468,65,.35]]){
    at(x,y,s,s,()=>path('#592c40','M-10 -3Q-3 -3 0 0Q4 -5 11 -4Q4 -3 0 3Q-3 -1 -10 -3'));
  }
}

function valley(c) {
  const {rand,path,dot,at,grad,line}=print(c,944);
  // The light catches the cap and vertical ribs on one face of every bluff.
  function butte(){
    path(grad(-94,0,'#602f50','#7d3648','#b3493b'),'M-87 0L-60 -12L-47 -23L-41 -25L-37 -35L-32 -39L-31 -58L-28 -61L-27 -83L-22 -85L-20 -90L-6 -91L-4 -93L13 -92L16 -88L19 -57L22 -54L24 -43L32 -39L35 -32L43 -30L46 -22L55 -18L74 -5L96 0Z');
    path('#d95435','M-87 0L-59 -12L-47 -23L-41 -25L-37 -35L-32 -39L-31 -58L-28 -61L-27 -83L-22 -85L-20 -90L-6 -91L-4 -93L11 -92L-10 -88L-6 -84L-9 -58L-13 -48L-14 -37L-1 -29L-13 -29L-17 -23L1 -24L-7 -21L13 -13L-20 -17L-30 -10L-14 -10L-39 -5L-21 0Z');
    path('#ff9946','M-30 -54L-27 -81L-23 -83L-22 -86L-21 -66L-24 -65L-28 -40L-42 -25L-32 -40ZM-20 -88L-19 -90L-6 -91L-4 -93L11 -92L-5 -90L-7 -87ZM-18 -83L-14 -84L-17 -62L-18 -68ZM-80 -2L-59 -12L-44 -26L-29 -31L-36 -25L-41 -24L-45 -18L-53 -16L-44 -16Z');
    path('#4a2945','M-7 -83L4 -86L2 -58L4 -44L-1 -52L-2 -47L-3 -70L-6 -65ZM12 -68L15 -56L15 -39L10 -49ZM-5 -38L18 -36L28 -29L7 -33Z');
    path('#9b353b','M-11 -68L-10 -49L-19 -34L-16 -52ZM-3 -18L3 -11L29 -8L-12 -9L-27 -4L-13 -11L-24 -15Z');
    path('#f87e40','M-36 -34L-21 -42L-24 -32L-11 -29L-30 -30ZM-49 -21L-15 -24L-41 -19ZM-59 -12L-27 -13L-42 -9Z');
  }
  // Distant formation and a freestanding rock arch in the second half of the loop.
  at(101,151,-.67,.55,butte);at(196,149,.36,.37,butte);
  at(321,143,.72,.57,butte);at(706,145,.73,.42,butte);
  at(265,153,1,1.01,butte);at(226,149,.29,.69,butte);
  at(389,151,.71,.79,butte);at(622,147,-.37,.65,butte);
  path('#743247','M447 148L486 125L500 96L507 79L540 66L561 68L576 78L586 95L593 123L610 142L629 147ZM505 127L528 103L549 92L561 93L568 102L566 125L552 140L529 140Z');
  path('#de5836','M447 148L486 125L500 96L507 79L540 66L561 68L576 78L544 75L522 84L501 118L485 132L490 140ZM556 140L566 125L568 102L573 103L576 127L569 137L599 144Z');
  path('#ff9e50','M478 131L496 104L507 79L513 78L500 102L502 93L494 122ZM511 79L540 66L561 68L537 70ZM568 108L571 116L568 125L558 139Z');
  path('#5d2a46','M533 100L549 92L561 93L568 102L569 89L549 85Z');
  // Canyons, shelves and a ribbon of water.
  c.fillStyle=grad(141,228,'#f58c46','#d0653f','#a23c40','#652741');c.fillRect(0,144,800,220);
  for(let j=0;j<4;j++){
    const y=144+j*12;
    for(let i=0;i<70;i++){
      const x=rand()*750+25;
      dot(i%3?'#782e406b':'#ffb04f8c',x,y+rand()*14,Math.min(x,800-x,5+rand()*40),.5+rand()*.9);
    }
  }
  path('#93363d','M0 137L53 136L102 144L128 153L16 156L0 155ZM186 151L224 147L254 141L312 141L365 133L416 137L455 146L494 151L400 153L320 151L275 155L201 148ZM647 154L703 147L738 141L781 136L800 137L800 155L736 154Z');
  path('#642e40','M0 135L30 134L84 157L139 166L89 174L0 166ZM231 165L283 157L330 146L365 141L397 148L451 154L525 158L541 168L476 165L288 168ZM638 177L701 158L752 143L779 136L800 135L800 166L747 163L694 170Z');
  path('#452d3e','M0 157L80 168L126 189L226 197L296 176L386 155L500 175L552 182L719 175L800 157V345H0Z');
  path('#9b4140','M44 179L118 181L138 175L181 176L184 181L258 177L311 184L245 193L95 190ZM466 184L559 176L672 183L722 177L698 195L519 191Z');
  const river=new Path2D('M149 144C207 150 101 152 158 156C218 159 289 158 227 164C182 168 99 171 161 177C231 184 297 178 274 191C253 203 171 206 183 215L226 240L132 240C64 186 264 195 229 188C206 183 100 183 126 173C145 165 242 165 234 162C222 159 150 161 140 155C130 150 188 150 149 144');
  path(grad(144,228,'#fff0ad','#ffb759','#fc8456','#8d4856'),river);
  c.save();c.clip(river);
  for(let i=0;i<90;i++){
    dot('#fff0aaa4',100+rand()*175,145+rand()*66,rand()*15,.7);
  }
  c.restore();
  // Copper windpump and a tin-roofed building.
  at(724,165,1,1,()=>{
    path('#372d39','M-10 2L0 -62L10 2L7 2L0 -50L-7 2ZM-6 -26L6 -26L6 -24L-6 -24Z');
    line('#423042',1,'M-7 -7L5 -25L-4 -39L3 -48M7 -7L-5 -25L4 -39L-3 -48M-8 -9H8M-6 -22H6M-4 -37H4M0 -60L29 -63');
    path('#542e3a','M25 -60L23 -66L35 -70L34 -59Z');
    dot('#462c38',0,-60,2.9);
    at(0,-60,1,1,()=>{
      for(let i=0;i<15;i++){
        path('#663643','M0 0L1 6L2 8L5 18L0 19L0 8Z');c.rotate(Math.PI*2/15);
      }
    });
    path('#ffc066','M-52 0V-15L-34 -15L-28 -22L-23 -13V0Z');
    path('#432939','M-25 0V-17L-6 -14V0ZM-59 -14L-52 -23L-29 -22L-38 -13ZM-36 -7H-31V0H-36Z');
    path('#9f3130','M-28 -22L-12 -22L-3 -14L-22 -14Z');
  });
}

function near(c) {
  const {path,rand,line,at,dot}=print(c,73);
  function saguaro() {
    path(ink,'M-6 3L-6 -45Q-27 -47 -27 -59L-28 -81Q-27 -90 -21 -88Q-17 -87 -17 -81L-17 -64Q-17 -55 -7 -55L-8 -113Q-8 -124 0 -124Q8 -124 8 -112L7 -72Q18 -71 18 -80L18 -93Q19 -100 23 -100Q29 -100 29 -91L28 -77Q28 -63 7 -61L6 3Z');
    path(green,'M0 -123Q7 -122 7 -113L4 -11L3 -99L1 -100ZM-23 -87Q-18 -88 -18 -80L-18 -62Q-20 -56 -11 -54Q-22 -54 -22 -65ZM12 -64Q26 -70 24 -81L24 -98Q28 -95 28 -88L27 -77Q27 -67 12 -64');
    line('#8d8460',.85,'M-3 -117L-2 -31M-25 -82L-25 -60Q-22 -51 -11 -51M1 -118L1 -82M21 -93L21 -80Q21 -73 13 -69');
    path(gold,'M0 -124Q8 -124 8 -112L7 -73L5 -112Q5 -121 0 -124ZM23 -100Q29 -100 29 -91L28 -77Q28 -63 7 -61L6 -23L5 -62Q26 -66 26 -77L27 -94ZM-24 -88Q-17 -89 -17 -81L-17 -64L-20 -82Z');
  }
  const ground=x=>197-26*Math.cos(x*Math.PI/200)+5*Math.sin(x*Math.PI/50);
  const plant=(x,w,h)=>at(x,ground(x)+7,w,h,saguaro);
  plant(56,1.11,1.08);plant(94,-.49,.5);
  plant(358,-.72,.68);plant(379,-.33,.36);plant(429,1.15,1.11);
  plant(611,.68,.68);plant(647,-.42,.48);plant(784,-.56,.58);
  const hill=new Path2D();hill.moveTo(0,360);
  for(let i=0;i<=400;i++){
    const x=i*2;
    hill.lineTo(x,ground(x)+(i&&i<400?rand()*3:0));
  }
  hill.lineTo(800,360);path(ink,hill);
  path('#382638','M0 205L56 198L86 200L134 221L181 230L255 224L343 196L358 203L460 199L536 218L656 232L769 201L800 205V355H0Z');
  path('#633044','M16 214L28 204L70 202L121 222L54 210ZM262 231L303 207L330 205L315 211L337 212ZM469 215L507 219L559 241L486 225Z');
  function yucca(){
    for(let i=-4;i<=4;i++){
      const x=i*5,y=rand()*8-32+i*i*1.1;
      const blade=new Path2D();blade.moveTo(0,2);blade.quadraticCurveTo(x*.5,y,x,y);
      blade.quadraticCurveTo(x*.4,y*.55,2,2);
      path(i%4===0?green:ink,blade);
    }
  }
  for(let x=14;x<790;x+=10+rand()*17){
    const s=.13+rand()*.35;
    at(x,ground(x)+5,s,s,yucca);
  }
  at(24,198,1.38,1.4,yucca);at(132,224,1.1,.85,yucca);
  at(321,203,1.46,1.3,yucca);at(495,214,1.21,1.22,yucca);
  at(689,208,1.4,1.4,yucca);at(759,193,1.2,1.3,yucca);
  for(let i=0;i<130;i++){
    const x=13+rand()*774,y=ground(x)+4+rand()*23;
    path(i%2?green:'#56333c',new Path2D('M'+x+' '+y+'l'+(rand()*14-7)+' -7l4 8Z'));
    if(i%3===0)dot(i%2?'#ff7341':gold,x,y-6,1.4,1.8);
  }
}

export function createPanorama(canvas) {
  const ctx=canvas.getContext('2d');
  const layers=[];
  let width=0,height=0,pad=0,ratio=1;
  function bake(illustrate,xSpeed,ySpeed) {
    const tile=document.createElement('canvas');
    tile.width=2*width;tile.height=height+2*pad;
    const c=tile.getContext('2d');
    c.setTransform(width/400,0,0,height/240,0,pad);
    illustrate(c,height*400/(240*width));
    layers.push({tile,xSpeed,ySpeed});
  }
  function resize(){
    ratio=Math.min(2,window.devicePixelRatio||1);
    const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);
    if(!w||!h||w===width&&h===height&&layers.length)return;
    destroy();width=canvas.width=w;height=canvas.height=h;pad=Math.ceil(34*ratio);
    ctx.fillStyle=paper(ctx,ratio);
    bake(sky,.12,.17);bake(valley,.58,.59);bake(near,1,1);
  }
  function draw(x=0,y=0){
    if(!layers.length)resize();
    if(!layers.length)return;
    const span=2*width;
    for(let i=0;i<layers.length;i++){
      const layer=layers[i];
      const u=((Math.round(-x*ratio*layer.xSpeed)%span)+span)%span;
      const v=pad-Math.round(Math.min(32,Math.max(-32,y))*ratio*layer.ySpeed);
      const first=Math.min(width,span-u);
      ctx.drawImage(layer.tile,u,v,first,height,0,0,first,height);
      if(first<width)ctx.drawImage(layer.tile,0,v,width-first,height,first,0,width-first,height);
    }
    ctx.fillRect(0,0,width,height);
  }
  function destroy(){
    for(const layer of layers)layer.tile.width=layer.tile.height=1;
    layers.length=0;
  }
  return {resize,draw,destroy};
}
