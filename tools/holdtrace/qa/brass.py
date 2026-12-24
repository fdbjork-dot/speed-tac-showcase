"""The brass pile on the results, for 0, 1, 18 and 40 hits, and a case in flight."""
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    for hits, size in ((0, (390, 844)), (1, (390, 844)), (18, (320, 568)), (40, (390, 844)), (33, (844, 390))):
        pg = b.new_page(viewport=dict(width=size[0], height=size[1]), device_scale_factor=2); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('http://127.0.0.1:8661/tools/holdtrace/index.html?fast=1&seed=7&light=midday'); pg.wait_for_timeout(700); pg.evaluate("__LAB.startGame(false)"); pg.wait_for_timeout(200)
        pg.evaluate("""n=>{const L=__LAB,G=L.G;L.startRun();G.mode='run';G.plot=[];G.log=[];G.shots=0;let i=0;for(const e of G.course.events)for(const t of e.targets){if(i++>=n)break;G.scored.add(t.id);G.zoneOf.set(t.id,i%5?'center':'edge');G.hits.push({targetId:t.id,tSec:e.upS+.6,zone:i%5?'center':'edge'})}G.shots=40;L.finish()}""", hits)
        pg.wait_for_timeout(600); vis = pg.is_visible('#dBrass'); assert vis == (hits > 0)
        if hits:
            pg.locator('#dBrass').scroll_into_view_if_needed(); pg.wait_for_timeout(900); pg.screenshot(path=f'brass_{hits}_pour.png')
            pg.wait_for_function("__LAB.brassPile.state?.done", timeout=25000); st = pg.evaluate("__LAB.brassPile.state"); assert st['n'] == hits, st; gold = pg.evaluate("(()=>{const c=document.querySelector('#dBrass canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>150&&d[i]>d[i+2]+50)n++;return n})()"); assert gold > hits * 150, ('no brass drawn', gold); pg.screenshot(path=f'brass_{hits}.png'); print(hits, pg.inner_text('#dBrass p'))
            pg.click('#dBrass canvas'); pg.wait_for_timeout(250); assert not pg.evaluate("__LAB.brassPile.state.done"); pg.screenshot(path=f'brass_{hits}_kick.png')
        pg.close()
    print('OK brass', 'errs', errs); b.close()
