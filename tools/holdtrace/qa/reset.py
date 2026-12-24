# Ride the reset: the Lessons card, each step, the coach line per round, the result and the passed mark.
# Usage: python3 reset.py [lift] [wide] [real]   (real = the page's normal timing, not ?fast; lift = come all the way off after every shot: nothing may pass)
import asyncio, sys, json
from playwright.async_api import async_playwright
LIFT, WIDE, REAL = ('lift' in sys.argv[1:]), ('wide' in sys.argv[1:]), ('real' in sys.argv[1:])
TAG = ('_lift' if LIFT else '') + ('_wide' if WIDE else '')
URL = "http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&light=midday"
MENU = "(()=>{const b=[...document.querySelectorAll('button')].find(x=>/open range/i.test(x.textContent));b&&b.click()})()"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':844,'height':390} if WIDE else {'width':390,'height':844}, device_scale_factor=2)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        async def menu(name):
            await pg.goto(URL); await pg.wait_for_timeout(1200); await pg.evaluate(MENU); await pg.wait_for_timeout(1500)
            await pg.evaluate("document.querySelector('#menu .jump [data-to=drillCard]').click()"); await pg.wait_for_timeout(400); await pg.screenshot(path=f'rs_{name}{TAG}.png')
            return await pg.evaluate("[...document.querySelectorAll('#dFirst small,#dReset small')].map(x=>x.hidden?'':x.textContent)")
        print('marks before', await menu('menu'))
        await pg.goto(URL if REAL else URL.replace('?', '?fast=1&')); await pg.wait_for_timeout(800)
        await pg.evaluate("window.__LAB.startDrill('reset')"); await pg.wait_for_timeout(700)
        box = await pg.locator('#trig').bounding_box(); x = box['x']+box['width']/2; y0 = box['y']+box['height']*0.25
        get = lambda: pg.evaluate("(()=>{const L=window.__LAB,F=L.G.free;return {mode:L.G.mode,pad:L.padMode,idx:F&&F.ls?F.ls.idx:-1,shots:L.G.shots,held:!!L.S.held,ftDone:!!(L.S.ft&&L.S.ft.done),reset:!!(L.S.brk&&L.S.brk.released!=null)}})()")
        aim = lambda: pg.evaluate("(()=>{const L=window.__LAB,t=L.G.famT[0],F=L.G.free,b=L.E.longShotBallistics({distanceYd:t.distanceYd,muzzleVelFps:L.stats.muzzleVelFps,air:F.air,windMph:0}),z=L.E.zeroShiftMoa(L.S.zero,L.stats).y;L.S.aim={x:t.xMoa,y:t.yMoa-(b.dropMoa+z)};L.S.breath.holding=true})()")
        down = False; y = y0; seen = set()
        for n in range(30):
            st = await get()
            for _ in range(120):
                if st['mode'] == 'done' or (st['mode'] == 'fam' and st['pad'] == 'trigger'): break
                if down: await pg.mouse.up(); down = False
                await pg.wait_for_timeout(50); st = await get()
            if st['mode'] != 'fam': break
            if st['idx'] not in seen: seen.add(st['idx']); await pg.wait_for_timeout(400); await pg.screenshot(path=f"rs_step{st['idx']}{TAG}.png")
            await aim(); shots = st['shots']
            if not down: y = y0; await pg.mouse.move(x, y); await pg.mouse.down(); down = True
            for _ in range(120):                                   # press, one steady speed, until it breaks
                y += 5; await pg.mouse.move(x, y); await pg.wait_for_timeout(16); st = await get()
                if st['shots'] > shots: break
            if st['shots'] == shots: await pg.mouse.up(); down = False; await pg.wait_for_timeout(200); continue   # the step changed under the thumb: lift and start over, as a person would
            for _ in range(60):                                    # hold it back until the follow-through is done
                await pg.wait_for_timeout(16); st = await get()
                if st['ftDone'] or not st['held']: break
            if n == 0: await pg.screenshot(path=f'rs_hold{TAG}.png')
            print(n, json.dumps(await pg.evaluate("(()=>{const L=window.__LAB,B=L.S.brk,F=L.G.free;return F&&B?{good:F.ls.good,idx:F.ls.idx,call:B.press.call,coach:document.getElementById('ctext').innerText.replace(/\\n+/g,' | ')}:null})()")))
            if LIFT: await pg.mouse.up(); down = False; await pg.wait_for_timeout(150); continue
            for _ in range(80):                                    # ease up only to the click
                st = await get()
                if st['reset'] or not st['held']: break
                y -= 4; await pg.mouse.move(x, y); await pg.wait_for_timeout(16)
            if n == 0: await pg.screenshot(path=f'rs_click{TAG}.png')
        if down: await pg.mouse.up()
        for _ in range(60):
            if not await pg.evaluate("document.getElementById('labDone').hidden"): break
            await pg.wait_for_timeout(100)
        await pg.wait_for_timeout(300); await pg.screenshot(path=f'rs_result{TAG}.png')
        print(await pg.evaluate("JSON.stringify({head:document.getElementById('lrHead').textContent, lines:[...document.querySelectorAll('#lrLines li')].map(x=>x.textContent)})"))
        print('marks after', await menu('menu_after')); print('errs', errs[:5]); await b.close()
asyncio.run(main())
