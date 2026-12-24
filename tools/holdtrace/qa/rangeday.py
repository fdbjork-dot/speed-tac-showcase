"""Range day from the bus to the firing line with a real pointer. rangeday.py [wide] [skip] [brief] [nobrief] [light]"""
import sys
from playwright.sync_api import sync_playwright
A = sys.argv[1:]; W = 'wide' in A; L = next((a for a in A if a in ('dawn', 'dusk', 'overcast', 'midday')), 'midday'); SIZE = (844, 390) if W else (390, 844); N = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(viewport=dict(width=SIZE[0], height=SIZE[1])); pg.set_default_timeout(90000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' or 'Range day is off' in m.text else None)
    def shot(n):
        global N; N += 1; pg.evaluate('__LAB.rangeday.freeze(true)'); pg.evaluate('__LAB.rangeday.draft(false)'); pg.wait_for_timeout(200); pg.screenshot(path=f'rangeday_{"w" if W else ""}{N}_{n}.png', timeout=90000); s = pg.evaluate('__LAB.rangeday.state'); print(n, s['calls'], 'calls', s['tris'], 'triangles', flush=True); pg.evaluate('__LAB.rangeday.draft(true)'); pg.evaluate('__LAB.rangeday.freeze(false)')
    pg.goto(f'http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&fast=1&light={L}'); pg.wait_for_timeout(700); pg.evaluate("void __LAB.startRangeDay()")
    if 'skip' in A:
        pg.wait_for_timeout(300); pg.click('#rdSkip'); pg.wait_for_function("__LAB.G.mode==='load'"); print('OK skip', errs); sys.exit()
    pg.wait_for_selector('#rdDoor.open'); pg.wait_for_timeout(3000); shot('bus')
    pg.wait_for_selector('#rdPass:not([hidden])'); pg.wait_for_timeout(300); shot('board')
    if 'nobrief' in A: pg.click('#rdPass')
    else:
        for i, t in enumerate(('Muzzle', 'Finger', 'Fire only', 'Cease fire')):
            pg.wait_for_function("a=>a.some(t=>document.querySelector('#rdSay').textContent.startsWith(t)) && !document.querySelector('#rdGo').hidden", arg=['Muzzle', 'Finger', 'Fire only', 'Cease fire', 'Eyes and ears'][i:])
            if i in (1, 3): pg.wait_for_timeout(900); shot(f'rule{i + 1}')
            if pg.evaluate("t=>document.querySelector('#rdSay').textContent.startsWith(t)", t): pg.evaluate("document.querySelector('#rdGo').click()")
    if 'brief' in A: pg.wait_for_selector('.rdPin[data-pin=muffs]:not([hidden])'); assert not pg.is_visible('#rdPass') and not pg.is_visible('#rdGo'); print('OK brief', errs[:4]); sys.exit()
    pg.wait_for_selector('.rdPin[data-pin=muffs]:not([hidden])'); pg.wait_for_timeout(1500); shot('gear'); pg.click('.rdPin[data-pin=glasses]'); pg.click('.rdPin[data-pin=muffs]')
    pg.wait_for_selector('#rdMag canvas'); pg.wait_for_timeout(1500); bx = pg.locator('#rdMag canvas').bounding_box(); x, y = bx['x'] + bx['width'] / 2, bx['y'] + 40
    for n in range(4):
        pg.mouse.move(x, y); pg.mouse.down()
        for i in range(1, 9): pg.mouse.move(x, y + i * 7)
        if n == 3: shot('mag_half')
        for i in range(9, 16): pg.mouse.move(x, y + i * 7)
        pg.mouse.up(); pg.wait_for_timeout(120)
    n = pg.evaluate("__LAB.rangeday.state.n"); assert n == 4, n; pg.wait_for_timeout(400); shot('mag'); pg.click('#rdRest')
    pg.wait_for_selector('#rdGo:has-text("Hold to walk")'); pg.wait_for_timeout(500); shot('walk0'); pg.click('#rdGo'); seen = set()
    for _ in range(900):
        s = pg.evaluate("(()=>{const s=__LAB.rangeday.state;return {z:s.eye.z,c:s.calls,t:s.tris,go:document.querySelector('#rdGo').textContent}})()")
        for z in (-9, -22, -34):
            if s['z'] < z and z not in seen: seen.add(z); shot(f'walk{-z}')
        if pg.evaluate("document.querySelector('#rdSay').textContent.startsWith('Lane 8')"): pg.wait_for_timeout(1800); shot('lane8'); break
        pg.wait_for_timeout(60)
    pg.wait_for_selector('#rdGo:has-text("Get down")'); pg.wait_for_timeout(2500); shot('lane'); pg.click('#rdGo'); pg.wait_for_timeout(3500)
    if pg.is_visible('#rangeday'): shot('down')
    pg.wait_for_function("__LAB.G.mode==='load'"); assert not pg.is_visible('#rangeday'); pg.wait_for_timeout(500); shot('line'); assert pg.evaluate('__LAB.G.walkedIn'), 'the ride home is waiting at the end'; print('OK range day', 'errs', errs[:4]); b.close()
