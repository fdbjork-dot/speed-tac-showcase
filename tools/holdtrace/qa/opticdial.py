"""The optic wheel with a real pointer, on Practice and Long range. opticdial.py [wide|small]"""
import sys
from playwright.sync_api import sync_playwright
W = sys.argv[1] if len(sys.argv) > 1 else ''; SIZE = {'wide': (844, 390), 'small': (320, 568)}.get(W, (390, 844))
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport=dict(width=SIZE[0], height=SIZE[1]), device_scale_factor=2); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('response', lambda r: errs.append(r.url) if r.status > 399 else None)
    pg.goto('http://127.0.0.1:8661/tools/holdtrace/index.html?fast=1&seed=7'); pg.wait_for_timeout(900)
    for tab, row in (('pracCard', 'pOptic'), ('freeCard', 'fOptic')):
        pg.evaluate("t=>document.querySelector(`#menu .jump [data-to=\"${t}\"]`).click()", tab); D = f'#{tab} .odial'; pg.locator(D).scroll_into_view_if_needed(); pg.wait_for_timeout(700)
        on = lambda: pg.evaluate("r=>document.querySelector(`#${r} [aria-pressed=true]`).dataset.optic", row)
        pg.click(f'#{row} [data-optic=red_dot]'); pg.wait_for_timeout(700); assert on() == 'red_dot'; pg.screenshot(path=f'optic{W}_{row}_1.png')
        bx = pg.locator(D).bounding_box(); x, y = bx['x'] + bx['width'] * 0.6, bx['y'] + bx['height'] - 18
        def drag(px, shot=None):
            pg.mouse.move(x, y); pg.mouse.down(); n = max(1, abs(px) // 6)
            for i in range(1, n + 1): pg.mouse.move(x + px * i / n, y); pg.wait_for_timeout(8)
            if shot: pg.wait_for_timeout(120); pg.screenshot(path=shot)
            pg.mouse.up(); pg.wait_for_timeout(600)
        drag(-46, f'optic{W}_{row}_2lean.png'); assert on() == 'red_dot', 'half a push falls back'
        drag(-80); assert on() == 'chevron_bdc', on(); pg.screenshot(path=f'optic{W}_{row}_3.png')
        drag(-80); assert on() == 'irons', on(); pg.screenshot(path=f'optic{W}_{row}_4.png'); drag(-200); assert on() == 'irons', 'stops at the end'
        pg.focus(D); pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(300); assert on() == 'chevron_bdc'
    pg.evaluate("__LAB.startGame(false)"); pg.wait_for_timeout(300); assert pg.evaluate("__LAB.S.optic") == 'chevron_bdc'; print('OK optic dial', 'errs', errs); b.close()
