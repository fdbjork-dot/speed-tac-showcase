"""The load-and-snap start button: hold, slide off, tap, key, reduced motion. snap.py [wide|small]"""
import sys
from playwright.sync_api import sync_playwright
W = sys.argv[1] if len(sys.argv) > 1 else ''; SIZE = {'wide': (844, 390), 'small': (320, 568)}.get(W, (390, 844))
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def brief(record=False, **kw):
        pg = b.new_page(viewport=dict(width=SIZE[0], height=SIZE[1]), device_scale_factor=2, **kw); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7'); pg.wait_for_timeout(700)
        pg.click('#chRange'); pg.wait_for_selector('#club', state='hidden'); pg.evaluate("r=>__LAB.startGame(r)", record); pg.locator('#goLine').scroll_into_view_if_needed(); pg.wait_for_timeout(500); return pg
    kit = lambda pg: pg.evaluate("document.querySelectorAll('#kit [data-k]').forEach(q=>q.click())")
    up = lambda pg: pg.evaluate("!document.querySelector('#brief').hidden")
    for rec in (False, True):
        pg = brief(rec); assert pg.is_disabled('#goLine'); pg.screenshot(path=f'snap{W}_0off.png'); kit(pg); pg.wait_for_timeout(200); assert pg.is_enabled('#goLine')
        assert pg.eval_on_selector('#goLine', 'q=>q.scrollWidth<=q.clientWidth+1'); pg.screenshot(path=f'snap{W}_1ready.png')
        x = pg.locator('#goLine').bounding_box(); cx, cy = x['x'] + x['width'] / 2, x['y'] + x['height'] / 2
        pg.mouse.move(cx, cy); pg.mouse.down(); pg.wait_for_timeout(1500); pg.screenshot(path=f'snap{W}_2held.png'); assert up(pg), 'holding starts nothing'
        assert float(pg.evaluate("document.querySelector('#goLine').style.getPropertyValue('--load')")) == 1
        pg.mouse.move(cx, 5); pg.mouse.up(); pg.wait_for_timeout(700); assert up(pg), 'sliding off starts nothing'
        pg.click('#goLine'); pg.wait_for_selector('#goLine.set', timeout=3000); W or pg.screenshot(path='snap_3set.png'); pg.wait_for_function("document.querySelector('#brief').hidden && __LAB.G.mode==='load'"); pg.close()
    pg = brief(); kit(pg); pg.focus('#goLine'); pg.keyboard.press('Enter'); pg.wait_for_function("document.querySelector('#brief').hidden"); pg.close()
    pg = brief(); kit(pg); pg.click('#goLine'); pg.evaluate("document.querySelector('#bBack').click()"); pg.wait_for_timeout(900); assert pg.is_visible('#menu'), 'Back wins over a snap in progress'; pg.close()
    pg = brief(reduced_motion='reduce'); kit(pg); pg.click('#goLine'); assert not up(pg), 'no wait with reduced motion'
    print('OK snap', W, 'errs', errs); assert not errs; b.close()
