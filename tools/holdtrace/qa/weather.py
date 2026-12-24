"""The weather dial and the difficulty lever with a real pointer. weather.py [wide|small]"""
import sys, math
from playwright.sync_api import sync_playwright
W = sys.argv[1] if len(sys.argv) > 1 else ''; SIZE = {'wide': (844, 390), 'small': (320, 568)}.get(W, (390, 844))
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport=dict(width=SIZE[0], height=SIZE[1]), device_scale_factor=2); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('response', lambda r: errs.append(r.url) if r.status > 399 else None)
    pg.goto('http://127.0.0.1:8661/tools/holdtrace/index.html?fast=1&seed=7'); pg.wait_for_timeout(900); pg.evaluate("document.querySelector('#menu .jump [data-to=pracCard]').click()"); pg.wait_for_timeout(500); pg.screenshot(path=f'weather{W}_0top.png')
    see = lambda q: (pg.evaluate("q=>document.querySelector(q).scrollIntoView({block:'center'})", q), pg.wait_for_timeout(900)); on = lambda r, k: pg.evaluate("([r,k])=>document.querySelector(`#${r} [aria-pressed=true]`).dataset[k]", [r, k])
    see('.lever'); pg.click('#pDiff [data-diff=medium]'); pg.wait_for_timeout(400); bx = pg.locator('.lever').bounding_box(); x, y = bx['x'] + bx['width'] / 2, bx['y'] + bx['height'] - 40
    def drag(dx):
        pg.mouse.move(x, y); pg.mouse.down(); [(pg.mouse.move(x + dx * i / 12, y), pg.wait_for_timeout(8)) for i in range(1, 13)]; pg.mouse.up(); pg.wait_for_timeout(500)
    drag(40); assert on('pDiff', 'diff') == 'medium', 'half a push falls back'; drag(75); assert on('pDiff', 'diff') == 'hard'; pg.screenshot(path=f'weather{W}_1hard.png'); drag(-170); assert on('pDiff', 'diff') == 'easy'
    pg.focus('.lever'); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(200); assert on('pDiff', 'diff') == 'medium'
    see('.wdial'); pg.click('#pCond [data-cond=clear]'); pg.wait_for_timeout(700); pg.screenshot(path=f'weather{W}_2clear.png'); bx = pg.locator('.wdial').bounding_box(); R = min(bx['height'] / 2 - 6, bx['width'] * .31); cx, cy = bx['x'] + R + 12, bx['y'] + bx['height'] / 2
    at = lambda a, r=.92: (cx + math.sin(math.radians(a)) * R * r, cy - math.cos(math.radians(a)) * R * r)
    def turn(a, d):
        pg.mouse.move(*at(a)); pg.mouse.down(); [(pg.mouse.move(*at(a + d * i / 20)), pg.wait_for_timeout(8)) for i in range(1, 21)]; pg.mouse.up(); pg.wait_for_timeout(900)
    turn(0, 40); assert on('pCond', 'cond') == 'clear', 'not far enough'; turn(20, 80); assert on('pCond', 'cond') == 'night'; pg.screenshot(path=f'weather{W}_3night.png'); turn(100, 170); assert on('pCond', 'cond') == 'rain', on('pCond', 'cond'); pg.screenshot(path=f'weather{W}_4rain.png')
    turn(270, 80); assert on('pCond', 'cond') == 'clear', 'all the way round'; pg.mouse.click(*at(180, .55)); pg.wait_for_timeout(900); assert on('pCond', 'cond') == 'dust', 'a tap on a window'; pg.screenshot(path=f'weather{W}_5dust.png'); pg.focus('.wdial'); pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(300); assert on('pCond', 'cond') == 'night'
    assert pg.evaluate("[...document.querySelectorAll('#pracCard')].every(q=>q.scrollWidth<=q.clientWidth+1)"); pg.evaluate("__LAB.startGame(false)"); pg.wait_for_timeout(300); assert pg.evaluate("[__LAB.G.cond,__LAB.G.diff]") == ['night', 'medium']; pg.evaluate("document.querySelector('#quit').click();document.querySelector('#quit').click()"); pg.evaluate("__LAB.startGame(true)"); assert pg.evaluate("[__LAB.G.cond,__LAB.G.diff]") == ['clear', 'hard'], 'never on the record run'
    print('OK weather and lever', W, 'errs', errs); assert not errs; b.close()
