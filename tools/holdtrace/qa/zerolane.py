"""The practice zero as a place. zerolane.py [red_dot|chevron_bdc|irons] [light] [wide]"""
import sys
from playwright.sync_api import sync_playwright
A = sys.argv[1:]; O = next((a for a in A if a in ('red_dot', 'chevron_bdc', 'irons')), 'red_dot'); L = next((a for a in A if a in ('dusk', 'dawn', 'overcast', 'midday')), 'midday'); W = 'wide' in A; G2 = {'insert': 'up', 'release': 'tapg'}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(viewport=dict(width=844 if W else 390, height=390 if W else 844)); pg.set_default_timeout(90000); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' or 'zero lane is off' in m.text else None)
    T = f'zl_{O}_{L}{"_w" if W else ""}'; ppm = lambda: pg.evaluate('__LAB.ppm')
    def to_zero(rec):
        pg.goto(f'http://127.0.0.1:8661/tools/holdtrace/index.html?fast=1&seed=7&fp=1&light={L}'); pg.wait_for_timeout(700); pg.evaluate("o=>document.querySelector(`#pOptic [data-optic=${o}]`).click()", O)
        if pg.evaluate("document.querySelector('#pFpv').getAttribute('aria-pressed')") == 'true': pg.evaluate("document.querySelector('#pFpv').click()")
        pg.evaluate("r=>__LAB.startGame(r)", rec)
        if not rec: pg.wait_for_function('__LAB.zlane.ready'); pg.wait_for_timeout(2500); pg.screenshot(path=T + '_0back.png')
        back = ppm()
        for _ in range(200):
            s = pg.evaluate("(()=>{const L=__LAB;return {m:L.G.mode,p:L.padMode,s:L.steps}})()")
            if s['m'] == 'zero': break
            if s['s'] and s['p'] not in ('trigger', 'off', 'empty'): pg.evaluate("k=>__LAB.doStep(k)", G2.get(s['s'][0], 'tapg'))
            pg.wait_for_timeout(120)
        pg.wait_for_timeout(8000); return back
    back = to_zero(False); settled = ppm(); pg.screenshot(path=T + '_1settled.png'); pg.evaluate('__LAB.S.breath.holding=true'); pg.wait_for_timeout(4500); held = ppm(); pg.screenshot(path=T + '_2held.png'); pg.evaluate('__LAB.S.breath.holding=false')
    pg.evaluate("""(()=>{const L=__LAB,S=L.S,E=L.E,m=E.zeroTargetMarkMoa(S.zero,L.stats);S.group=[];for(const [x,y] of [[0,0],[.4,.2],[-.4,.3],[.2,-.4],[-.2,-.1]]){const s={impactXMoa:m.x+S.zero.errorXMoa+x,impactYMoa:m.y+S.zero.errorYMoa+y};S.group.push(s);S.holes.push({x:s.impactXMoa,y:s.impactYMoa,g:S.groupNo})}L.readGroup()})()"""); pg.wait_for_timeout(6000); paper = ppm(); pg.screenshot(path=T + '_3paper.png')
    print('px per MOA: back %.2f settled %.2f held %.2f at the paper %.2f' % (back, settled, held, paper)); assert back < 0.6 < 3 < settled < held < paper, 'the eye moves in'; assert held < settled * 1.27
    to_zero(True); assert pg.evaluate("__LAB.zlane.state") == 'idle', 'the record run never loads it'; assert ppm() > 10; print('OK zero lane', O, L, 'errs', errs[:3]); b.close()
