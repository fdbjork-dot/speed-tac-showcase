"""Walking down to your own paper after a practice group. paperwalk.py [red_dot|chevron_bdc] [light] [wide|small]"""
import sys
from playwright.sync_api import sync_playwright
A = sys.argv[1:]; O = next((a for a in A if a in ('red_dot', 'chevron_bdc', 'irons')), 'red_dot'); L = next((a for a in A if a in ('dusk', 'dawn', 'overcast', 'midday')), 'midday'); Z = 'wide' if 'wide' in A else 'small' if 'small' in A else ''; G2 = {'insert': 'up', 'release': 'tapg'}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); W, H = {'wide': (844, 390), 'small': (320, 568)}.get(Z, (390, 844)); pg = b.new_page(viewport=dict(width=W, height=H)); pg.set_default_timeout(90000); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' or 'zero lane is off' in m.text else None); T = f'pw_{O}_{L}_{Z}'
    pg.goto(f'http://127.0.0.1:8661/tools/holdtrace/index.html?fast=1&seed=7&fp=1&light={L}'); pg.wait_for_timeout(700); pg.evaluate("o=>document.querySelector(`#pOptic [data-optic=${o}]`).click()", O)
    if pg.evaluate("document.querySelector('#pFpv').getAttribute('aria-pressed')") == 'true': pg.evaluate("document.querySelector('#pFpv').click()")
    pg.evaluate("__LAB.startGame(false)"); pg.wait_for_function('__LAB.zlane.ready')
    for _ in range(200):
        s = pg.evaluate("(()=>{const L=__LAB;return {m:L.G.mode,p:L.padMode,s:L.steps}})()")
        if s['m'] == 'zero': break
        if s['s'] and s['p'] not in ('trigger', 'off', 'empty'): pg.evaluate("k=>__LAB.doStep(k)", G2.get(s['s'][0], 'tapg'))
        pg.wait_for_timeout(120)
    pg.wait_for_timeout(5000)
    group = """(()=>{const L=__LAB,S=L.S,E=L.E,m=E.zeroTargetMarkMoa(S.zero,L.stats);S.group=[];for(const [x,y] of [[0,0],[.9,.4],[-.8,.6],[.3,-.9],[-.4,-.2]]){const s={impactXMoa:m.x+S.zero.errorXMoa+x,impactYMoa:m.y+S.zero.errorYMoa+y};S.group.push(s);S.holes.push({x:s.impactXMoa,y:s.impactYMoa,g:S.groupNo})}L.offerWalk()})()"""
    left = lambda: pg.evaluate("__LAB.G.zeroT0-__LAB.S.t"); txt = lambda q: pg.inner_text(q)
    pg.evaluate(group); pg.wait_for_timeout(600); t0 = left(); assert txt('#zAdjust') == 'Walk down'; pg.screenshot(path=T + '0ask.png'); pg.evaluate("document.querySelector('#zAdjust').click()")
    for n, at in (('1up', .5), ('2mid', 2.9), ('3near', 5.0)):
        pg.wait_for_function("t=>__LAB.S.walk.t>=t", arg=at); pg.evaluate("t=>{__LAB.S.walk.t=t;__LAB.S.walk.hold=true}", at); pg.wait_for_timeout(1500); pg.screenshot(path=T + n + '.png'); pg.evaluate("__LAB.S.walk.hold=false")
    pg.wait_for_function("__LAB.S.walk.phase==='look'"); pg.wait_for_timeout(1500); pg.screenshot(path=T + '4look.png'); print(txt('#ctext')); assert ' in ' in txt('#ctext b'); assert abs(left() - t0) < 1.2, 'the clock waits'
    assert pg.evaluate("__LAB.ppm") > 9; pg.click('#zAdjust'); pg.wait_for_function("!__LAB.S.walk"); pg.wait_for_function("!document.querySelector('#turrets').hidden"); pg.wait_for_timeout(5000); pg.screenshot(path=T + '5dials.png'); assert pg.is_visible('#zLeave')
    pg.evaluate("document.querySelector('#zAdjust').click()"); pg.wait_for_function("!__LAB.S.pending"); pg.evaluate(group); pg.evaluate("document.querySelector('#zLeave').click()"); pg.wait_for_timeout(500); assert not pg.evaluate("!!__LAB.S.walk") and pg.is_visible('#zLeave'), 'read it from here goes straight to the dials'
    print('OK paper walk', O, L, Z, 'errs', errs[:3]); assert not errs; b.close()
