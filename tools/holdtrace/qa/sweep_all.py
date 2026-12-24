"""Every light, ground and condition, and every screen size and hand, in one go.
sweep_all.py [tone|layout] [320x568] with nothing it does both. Fails on a target too close in tone to what is behind it,
on boxes that sit on top of each other, and on anything that hangs off the screen. Pictures only of what fails."""
import sys
from playwright.sync_api import sync_playwright
A = sys.argv[1:]; ONLY = [tuple(map(int, a.split('x'))) for a in A if 'x' in a and a[0].isdigit()]; TONE = not A or 'tone' in A; LAYOUT = not A or 'layout' in A; URL = 'http://127.0.0.1:8661/tools/holdtrace/index.html?fast=1&seed=7'
LIGHTS, GROUNDS, CONDS = ('midday', 'dusk', 'dawn', 'overcast'), ('dry', 'damp', 'pale', 'red'), ('clear', 'night', 'dust', 'rain')
SIZES = ((320, 568), (360, 640), (390, 844), (412, 915), (568, 320), (667, 375), (844, 390)); MIN_DE = 5.5
G2 = {'insert': 'up', 'release': 'tapg', 'drop': 'down', 'tap': 'tapg', 'rack': 'downlong', 'lock': 'hold', 'strip': 'down', 'clear': 'down', 'show': 'tapg'}
# Tone: the upper half of each raised target against what is just outside it, in Lab, away from the optic and from other targets.
MEASURE = """()=>{const L=__LAB,cv=document.querySelector('#scope'),w=cv.clientWidth,h=cv.clientHeight,k=cv.width/w,g=cv.getContext('2d'),p=L.ppm,all=L.upTargets(),T=[...all].sort((a,b)=>a.distanceM-b.distanceM),out=[];
  const box=(t)=>({x:w/2-t.xMoa*p,y:h/2-t.yMoa*p,a:t.halfWidthMoa*p,b:t.halfHeightMoa*p}),bx=T.map(box),lab=(r,g,b)=>{const f=(v)=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4},R=f(r),G=f(g),B=f(b),q=(t)=>t>.008856?Math.cbrt(t):7.787*t+16/116,x=q((.4124*R+.3576*G+.1805*B)/.95047),y=q(.2126*R+.7152*G+.0722*B),z=q((.0193*R+.1192*G+.9505*B)/1.08883);return [116*y-16,500*(x-y),200*(y-z)]};
  const mean=(P)=>{if(P.length<3)return null;let r=0,gg=0,b=0;for(const [x,y] of P){const d=g.getImageData(Math.round(x*k),Math.round(y*k),1,1).data;r+=d[0];gg+=d[1];b+=d[2]}return lab(r/P.length,gg/P.length,b/P.length)};
  const ok=(x,y,i)=>x>2&&x<w-2&&y>96&&Math.hypot(x-w/2,y-h/2)>Math.min(w,h)*.27&&!(Math.abs(x-w/2)<34&&y>h/2)&&bx.every((q,j)=>j===i||Math.abs(x-q.x)>q.a+2||y<q.y-q.b-2||y>q.y+q.b+4);
  bx.forEach((q,i)=>{const I=[],O=[];for(let u=-.35;u<=.35;u+=.14)for(let v=.30;v<=.62;v+=.05){const x=q.x+u*q.a,y=q.y-q.b+v*2*q.b;if(ok(x,y,i))I.push([x,y])}for(let v=.02;v<=.62;v+=.05)for(const s of [-1,1])for(const e of [1.25,1.5,1.8]){const x=q.x+s*(e*q.a+1),y=q.y-q.b+v*2*q.b;if(ok(x,y,i))O.push([x,y])}const a=mean(I),b=mean(O);if(a&&b)out.push([T[i].distanceM,+Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]).toFixed(1),Math.round(q.x),Math.round(q.y)])});return out}"""
BOXES = """()=>{const v=(q)=>{const s=getComputedStyle(q);let o=1;for(let e=q;e&&e.id!=='app';e=e.parentElement){const c=getComputedStyle(e);if(c.display==='none'||c.visibility==='hidden')return false;o*=+c.opacity}return o>.35};
  const out=[];for(const s of ['#hPhase','#hScore','#hSub','#hClock','#mags','#hWind','#tally','#radio','#quit','#famSkip','#coachTab','#coach','#why','#clear','#call','#freeBar','#breath','#thumbPan','#trig']){const q=document.querySelector(s);if(!q||!v(q))continue;let r=q.getBoundingClientRect();if(s==='#call'&&!q.classList.contains('on'))continue;if(/^#h[A-Z]/.test(s)){const R=document.createRange();R.selectNodeContents(q);r=R.getBoundingClientRect()}if(r.width<4||r.height<4)continue;out.push([s,r.left,r.top,r.right,r.bottom])}return out}"""
bad = []
with sync_playwright() as p:
    b = p.chromium.launch()
    def start(pg, q='', cond='clear', diff='hard', optic='red_dot', lefty=False):
        pg.goto(URL + q); pg.wait_for_timeout(650); pg.evaluate("""([c,d,o,l])=>{for(const s of ['#pCond [data-cond='+c+']','#pDiff [data-diff='+d+']','#pOptic [data-optic='+o+']'])document.querySelector(s).click();const f=document.querySelector('#pFpv');if(f.getAttribute('aria-pressed')==='true')f.click();const m=document.querySelector('#mLefty');if((m.getAttribute('aria-pressed')==='true')!==l)m.click();__LAB.startGame(false)}""", [cond, diff, optic, lefty])
    def go(pg, mode):
        for _ in range(300):
            s = pg.evaluate("(()=>{const L=__LAB;return {m:L.G.mode,p:L.padMode,s:L.steps}})()")
            if s['m'] == mode and s['p'] in ('trigger', 'off'): return
            if s['s'] and s['p'] not in ('trigger', 'off', 'empty'): pg.evaluate("k=>__LAB.doStep(k)", G2.get(s['s'][0], 'tapg'))
            elif s['m'] == 'zero': pg.evaluate("f=>{__LAB.G.fam=f;__LAB.startRun()}", mode == 'fam')
            pg.wait_for_timeout(60)
        raise SystemExit('never reached ' + mode)
    if TONE:
        low = {}
        for cond in CONDS:
            for light in (LIGHTS if cond in ('clear', 'dust') else ('midday',)):
                for ground in (GROUNDS if cond == 'clear' else ('dry', 'pale') if cond == 'dust' else ('dry',)):
                    pg = b.new_page(viewport=dict(width=844, height=390)); start(pg, f'&light={light}&ground={ground}', cond); go(pg, 'fam'); pg.wait_for_timeout(700); m = {}
                    for ax in (0, 90, -90):
                        pg.evaluate("x=>{__LAB.S.aim={x,y:12}}", ax); pg.wait_for_timeout(120)
                        for d, e, x, y in pg.evaluate(MEASURE): m.setdefault(d, []).append((e, x, y))
                    worst = {d: min(v)[0] for d, v in sorted(m.items())}; name = f'{cond} {light} {ground}'; print(name.ljust(24), ' '.join(f'{d}m {e:5.1f}' for d, e in worst.items()), flush=True)
                    # A dust storm hides the far ones on purpose, and night is meant to be dark: those only have to be there at all.
                    lim = lambda d: 0.8 if cond in ('dust', 'night') and d >= 150 else 3.5 if cond in ('dust', 'night') else MIN_DE
                    f = [d for d, e in worst.items() if e < lim(d)]
                    if f: bad.append(f'tone {name}: {f}'); pg.screenshot(path=f'sweep_tone_{cond}_{light}_{ground}.png')
                    pg.close()
    if LAYOUT:
        def check(pg, name):
            W, H = pg.viewport_size['width'], pg.viewport_size['height']; B = pg.evaluate(BOXES); f = []
            for i, (s, l, t, r, bt) in enumerate(B):
                if l < -1 or t < -1 or r > W + 1 or bt > H + 1: f.append(f'{s} off screen')
                for s2, l2, t2, r2, b2 in B[i + 1:]:
                    x, y = min(r, r2) - max(l, l2), min(bt, b2) - max(t, t2)
                    if x > 3 and y > 3: f.append(f'{s} on {s2} ({x:.0f}x{y:.0f})')
            if f: bad.append(f'layout {name}: ' + ', '.join(f)); pg.screenshot(path='sweep_' + name.replace(' ', '_') + '.png')
            print(('BAD ' if f else 'ok  ') + name, ', '.join(f), flush=True)
        radio = "t=>{document.querySelector('#rTxt').textContent=t;document.querySelector('#rSub').textContent='Fire only on your lane.';document.querySelector('#radio').classList.add('on')}"; hush = "document.querySelector('#radio').classList.remove('on')"
        for W, H in ONLY or SIZES:
            for lefty in (False, True):
                n = f'{W}x{H} {"left" if lefty else "right"}'; pg = b.new_page(viewport=dict(width=W, height=H)); start(pg, '&light=midday', diff='easy', lefty=lefty); pg.wait_for_timeout(300); check(pg, n + ' load')
                go(pg, 'zero'); pg.wait_for_timeout(350); pg.evaluate(hush); pg.wait_for_timeout(250); check(pg, n + ' zero')
                pg.evaluate("""(()=>{const L=__LAB,S=L.S,m=L.E.zeroTargetMarkMoa(S.zero,L.stats);S.group=[];for(const [x,y] of [[0,0],[.4,.2],[-.4,.3],[.2,-.4],[-.2,-.1]])S.group.push({impactXMoa:m.x+S.zero.errorXMoa+x,impactYMoa:m.y+S.zero.errorYMoa+y});L.readGroup()})()"""); pg.wait_for_timeout(350); check(pg, n + ' dials'); pg.evaluate("__LAB.S.pending=null;document.querySelector('#turrets').hidden=true;document.querySelector('#zbtns').style.display='none'")
                go(pg, 'fam'); pg.wait_for_timeout(300); pg.evaluate(hush); pg.wait_for_timeout(250); check(pg, n + ' fam'); pg.evaluate("document.querySelector('#famSkip').click()")
                go(pg, 'run'); pg.wait_for_timeout(300); pg.evaluate(radio, 'Lane 7, watch your lane.'); pg.wait_for_timeout(300); check(pg, n + ' tower'); pg.evaluate(hush); pg.wait_for_timeout(250); check(pg, n + ' run')
                pg.evaluate("__LAB.setPad('reload',['drop','insert','release'])"); pg.wait_for_timeout(250); check(pg, n + ' reload'); pg.evaluate("__LAB.G.mode='cease';__LAB.startUnload()"); pg.wait_for_timeout(400); check(pg, n + ' clear'); pg.close()
    b.close()
print('\n'.join(['', *bad]) if bad else 'OK, nothing hidden and nothing stacked'); sys.exit(bool(bad))
