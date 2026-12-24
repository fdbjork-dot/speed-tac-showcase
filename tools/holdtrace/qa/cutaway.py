"""Look inside the trigger, in the two lessons. cutaway.py [wide|small]"""
import sys
from playwright.sync_api import sync_playwright
W = sys.argv[1] if len(sys.argv) > 1 else ''; SIZE = {'wide': (844, 390), 'small': (320, 568)}.get(W, (390, 844))
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport=dict(width=SIZE[0], height=SIZE[1]), device_scale_factor=2); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&fast=1&light=midday'); pg.wait_for_timeout(700); pg.evaluate("__LAB.startDrill('reset')"); pg.wait_for_selector('#cut:not([hidden])'); pg.wait_for_timeout(900); word = lambda: pg.evaluate('__LAB.cutaway.word'); T = f'cut{W}_'
    bx = pg.locator('#trig').bounding_box(); x, y = bx['x'] + bx['width'] / 2, bx['y'] + bx['height'] * .22; pg.screenshot(path=T + '0rest.png'); pg.mouse.move(x, y); pg.mouse.down(); seen = [word()]; shot = {}
    def to(dy, stop):
        global y
        for _ in range(140):
            y += dy; pg.mouse.move(x, y); pg.wait_for_timeout(16); w = word()
            if w != seen[-1]: seen.append(w)
            if w in ('wall', 'press') and w not in shot: shot[w] = 1; pg.screenshot(path=T + f'1{w}.png')
            if stop(): return
    n = pg.evaluate('__LAB.G.shots'); to(4, lambda: pg.evaluate('__LAB.G.shots') > n); pg.wait_for_timeout(130); pg.screenshot(path=T + '2break.png'); seen.append(word()); pg.wait_for_function("__LAB.cutaway.word==='caught'"); pg.wait_for_timeout(400); seen.append(word()); pg.screenshot(path=T + '3caught.png')
    to(-3, lambda: word() != 'caught'); pg.wait_for_timeout(60); print(seen); assert [w for i, w in enumerate(seen) if i == 0 or w != seen[i - 1]][:6] in (['rest', 'slack', 'wall', 'press', 'break', 'caught'],), seen; pg.mouse.up(); pg.wait_for_timeout(400)
    pg.click('#cut button'); assert pg.evaluate("document.querySelector('#cut').classList.contains('shut')"); pg.screenshot(path=T + '4shut.png'); pg.click('#cut button')
    pg.evaluate("__LAB.startDrill('first')"); pg.wait_for_selector('#cut:not([hidden])'); pg.wait_for_timeout(700); pg.screenshot(path=T + '5first.png'); pg.evaluate("__LAB.G.free.ls.idx=1"); pg.wait_for_selector('#cut', state='hidden')
    pg.goto('http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&fast=1'); pg.wait_for_timeout(700); pg.evaluate("__LAB.startGame(true)"); pg.wait_for_timeout(500); assert not pg.is_visible('#cut'), 'never on the record run'
    print('OK look inside', W, 'errs', errs); assert not errs; b.close()
