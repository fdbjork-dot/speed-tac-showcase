"""The zero dials with a real pointer. turret.py [wide|small]"""
import sys
from playwright.sync_api import sync_playwright
W = sys.argv[1] if len(sys.argv) > 1 else ''
SIZE = {'wide': (844, 390), 'small': (360, 640)}.get(W, (390, 844))
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport=dict(width=SIZE[0], height=SIZE[1]), device_scale_factor=2)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    G2 = {'insert': 'up', 'release': 'tapg'}
    def to_group(tight=True):
        for _ in range(600):
            st = pg.evaluate("(()=>{const L=__LAB;return {m:L.G.mode,p:L.padMode,s:L.steps}})()")
            if st['m'] == 'zero' and st['p'] == 'trigger': break
            if st['s'] and st['p'] not in ('trigger', 'off', 'empty'): pg.evaluate("g=>__LAB.doStep(g)", G2.get(st['s'][0], 'tapg'))
            pg.wait_for_timeout(100)
        # Put five holes on the paper where this rifle's own zero error sends them, then read the group.
        pg.evaluate("""k=>{const L=__LAB,S=L.S,E=L.E,m=E.zeroTargetMarkMoa(S.zero,L.stats);S.group=[];
          for(const [x,y] of [[0,0],[.4,.2],[-.4,.3],[.2,-.4],[-.2,-.1]]){const s={impactXMoa:m.x+S.zero.errorXMoa+S.zero.clicksX*S.zero.clickMoa+x*k,impactYMoa:m.y+S.zero.errorYMoa+S.zero.clicksY*S.zero.clickMoa+y*k};S.group.push(s);S.holes.push({x:s.impactXMoa,y:s.impactYMoa,g:S.groupNo})}
          L.readGroup()}""", 1 if tight else 6); pg.wait_for_timeout(300)
    def turn(axis, px):
        bx = pg.locator(f'[data-axis={axis}] canvas').bounding_box(); x, y = bx['x'] + bx['width'] / 2, bx['y'] + bx['height'] / 2
        pg.mouse.move(x, y); pg.mouse.down(); n = max(1, int(abs(px) / 4))
        for i in range(1, n + 1): pg.mouse.move(x + (px * i / n if axis == 'x' else 0), y - (px * i / n if axis == 'y' else 0)); pg.wait_for_timeout(12)
        pg.mouse.up(); pg.wait_for_timeout(250)
    Z = "(()=>{const z=__LAB.S.zero;return [z.clicksX,z.clicksY]})()"
    R = "(()=>{const r=__LAB.S.pending.a.recommend;return [r.clicksX,r.clicksY]})()"
    pg.goto('http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&fast=1&light=midday'); pg.wait_for_timeout(700)
    pg.evaluate("document.querySelector('#pOptic [data-optic=chevron_bdc]').click()"); pg.evaluate("__LAB.startGame(false)")
    to_group(); rec = pg.evaluate(R); before = pg.evaluate(Z); print('recommended L+/up+', rec)
    pg.screenshot(path=f'turret{W}_1_read.png')
    turn('y', rec[1] * 16); half = pg.evaluate("__LAB.S.dial"); assert half and half['leftY'] == 0, half
    pg.screenshot(path=f'turret{W}_2_elevation.png'); assert pg.evaluate(Z) == before, 'nothing moves until it is locked in'
    turn('x', -rec[0] * 16); d = pg.evaluate("__LAB.S.dial"); assert d['leftX'] == 0 and d['onMark'], d
    pg.screenshot(path=f'turret{W}_3_set.png')
    pg.click('#zLeave'); pg.wait_for_function("y=>!!__LAB.S.pending && __LAB.S.dial.leftY===y", arg=rec[1], timeout=15000)   # put it back, however slow this machine draws
    pg.wait_for_function("document.querySelector('#zLeave').textContent.startsWith('Leave')", timeout=15000)
    turn('y', rec[1] * 16); turn('x', -rec[0] * 16); pg.click('#zAdjust'); pg.wait_for_timeout(200)
    assert pg.evaluate(Z) == [before[0] + rec[0], before[1] + rec[1]], pg.evaluate(Z); assert pg.evaluate("__LAB.S.groupNo") == 2
    assert not pg.is_visible('#turrets'); to_group(False); pg.screenshot(path=f'turret{W}_4_loose.png')
    assert pg.is_visible('#zAdjust') == any(pg.evaluate(R))
    r2, z2 = pg.evaluate(R), pg.evaluate(Z); pg.click('#zAdjust' if any(r2) else '#zLeave'); pg.wait_for_function("!__LAB.S.pending", timeout=15000)
    assert pg.evaluate(Z) == [z2[0] + r2[0], z2[1] + r2[1]], 'the button turns them for you'; assert not pg.evaluate("!!__LAB.S.pending")
    print('OK dials', 'errs', errs); b.close()
