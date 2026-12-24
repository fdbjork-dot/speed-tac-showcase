"""The end of a range day: brass, the bus, three beats. rideout.py [wide|small] [rain]"""
import sys
from playwright.sync_api import sync_playwright
W = next((a for a in sys.argv[1:] if a in ('wide', 'small')), ''); SIZE = {'wide': (844, 390), 'small': (320, 568)}.get(W, (390, 844)); RAIN = 'rain' in sys.argv
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport=dict(width=SIZE[0], height=SIZE[1]), device_scale_factor=2); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('response', lambda r: errs.append(r.url) if r.status > 399 else None)
    st = lambda: pg.evaluate("__LAB.rideout.state")
    def run(walked):
        pg.goto('http://127.0.0.1:8661/tools/holdtrace/index.html?fast=1&seed=7&light=midday'); pg.wait_for_timeout(700)
        pg.evaluate("""([walked,rain])=>{const L=__LAB,G=L.G,E=L.E;if(rain)document.querySelector('#pCond [data-cond=rain]').click();L.startGame(false);const c=G.course;G.walkedIn=walked;Object.assign(G,{shots:38,log:[],hits:[],plot:[],scored:new Set(),zoneOf:new Map(),reloads:[1.6,1.8],ia:[2.1],byPos:{},crossLane:0,afterCease:0,notCleared:false,windCost:0});let i=0;
          for(const e of c.events)for(const t of e.targets){i++;const hit=i%4!==0;if(hit){G.scored.add(t.id);G.zoneOf.set(t.id,i%5?'center':'edge');G.hits.push({targetId:t.id,tSec:e.upS+1,zone:i%5?'center':'edge'});}
          G.log.push({distanceM:t.distanceM,hit,inPause:i%3!==0,pressCall:i%2?'clean':'slapped',cause:hit?null:'press',bpm:95,position:'prone_supported',dxMoa:0,dyMoa:-1,halfWMoa:5,halfHMoa:8,reactS:2});}
          G.mode='run';L.finish();}""", [walked, RAIN])
    run(False); pg.wait_for_selector('#done:not([hidden])'); assert not pg.evaluate("__LAB.rideout.active"), 'plain practice goes straight to the card'
    run(True); pg.wait_for_function("__LAB.rideout.state.of===38"); pg.wait_for_timeout(700); assert not pg.is_visible('#done'); T = f'ride{W}{"r" if RAIN else ""}_'; pg.screenshot(path=T + '1brass.png')
    w, h = SIZE; pg.mouse.move(w * .08, h * .3); pg.mouse.down(); [(pg.mouse.move(w * (.08 + .84 * i / 20), h * .32), pg.wait_for_timeout(12)) for i in range(21)]; pg.wait_for_timeout(150); pg.screenshot(path=T + '2sweep.png'); pg.mouse.up(); pg.wait_for_timeout(700); n = st()['got']; assert 0 < n < 38, n
    pg.click('#roGo'); pg.wait_for_timeout(4000); print(st(), pg.inner_text('#roGo')); pg.wait_for_function("__LAB.rideout.state.got===38", timeout=5000); pg.wait_for_timeout(300); pg.screenshot(path=T + '3all.png'); pg.wait_for_function("__LAB.rideout.state.mode==='bus'"); pg.wait_for_timeout(2600); seen = []
    for i in range(3):
        seen.append(pg.inner_text('#roBeat')); q = pg.evaluate("(()=>{const b=document.querySelector('#roBeat');return [b.scrollHeight,b.clientHeight]})()"); pg.screenshot(path=T + f'{4 + i}beat.png'); print(q, seen[-1].replace('\n', ' | ')[:200]); pg.click('#roGo'); pg.wait_for_timeout(2300)
    assert len(set(seen)) == 3 and '—' not in ''.join(seen); pg.wait_for_selector('#done:not([hidden])'); assert not pg.evaluate("__LAB.rideout.active")
    run(True); pg.wait_for_function("__LAB.rideout.active"); pg.click('#roSkip'); pg.wait_for_selector('#done:not([hidden])'); print('OK ride home', W, 'errs', errs); assert not errs; b.close()
