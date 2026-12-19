# First shots: the menu card, each step (which controls are lit), and the result card.
# Usage: python3 first.py [miss]   (miss = fire everything wide to check the lesson still ends)
import asyncio, sys, json
from playwright.async_api import async_playwright
MISS = 'miss' in sys.argv[1:]
URL = "http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&light=midday"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto(URL); await pg.wait_for_timeout(1200)
        await pg.evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(x=>/open range/i.test(x.textContent));b&&b.click()})()"); await pg.wait_for_timeout(1500)
        print('card visible', await pg.evaluate("!document.getElementById('firstCard').hidden"))
        await pg.screenshot(path='f_menu.png')
        await pg.evaluate("document.querySelector('#menu .jump [data-to=pracCard]').click()"); await pg.wait_for_timeout(200)
        print('card hidden on practice tab', await pg.evaluate("document.getElementById('firstCard').hidden"))
        await pg.goto(URL.replace('?', '?fast=1&')); await pg.wait_for_timeout(800)
        await pg.evaluate("window.__LAB.startDrill('first')"); await pg.wait_for_timeout(700)
        box = await pg.locator('#trig').bounding_box(); x = box['x']+box['width']/2; y0 = box['y']+box['height']*0.3
        seen = set()
        for n in range(40):
            ok=False
            for _ in range(80):
                st = await pg.evaluate("(()=>{const L=window.__LAB;return {mode:L.G.mode,pad:L.padMode}})()")
                if st['mode']=='done': break
                if st['mode']=='fam' and st['pad']=='trigger': ok=True; break
                await pg.wait_for_timeout(100)
            if not ok: break
            info = await pg.evaluate("(()=>{const L=window.__LAB,F=L.G.free;return {idx:F.first.idx,aimLocked:document.getElementById('thumbPan').classList.contains('locked'),breathLocked:document.getElementById('breath').classList.contains('locked')}})()")
            if info['idx'] not in seen:
                seen.add(info['idx']); await pg.wait_for_timeout(500); await pg.screenshot(path=f"f_step{info['idx']}.png"); print('step', json.dumps(info))
            t = await pg.evaluate("(()=>{const L=window.__LAB,t=L.G.famT[0],F=L.G.free,b=L.E.longShotBallistics({distanceYd:t.distanceYd,muzzleVelFps:L.stats.muzzleVelFps,air:F.air,windMph:0}),z=L.E.zeroShiftMoa(L.S.zero,L.stats).y;return {x:t.xMoa,y:t.yMoa-(b.dropMoa+z)}})()")
            off = 60 if MISS else 0
            await pg.evaluate("(a)=>{const S=window.__LAB.S;S.aim={x:a[0],y:a[1]};S.breath.holding=true}", [t['x']+off, t['y']]); await pg.wait_for_timeout(900)
            need = await pg.evaluate("window.__LAB.info().needPx")
            await pg.mouse.move(x, y0); await pg.mouse.down()
            for k in range(1, 21): await pg.mouse.move(x, y0 + need*1.15*k/20); await pg.wait_for_timeout(30)
            await pg.wait_for_timeout(500); await pg.mouse.up(); await pg.evaluate("window.__LAB.S.breath.holding=false"); await pg.wait_for_timeout(400)
        for _ in range(60):
            if not await pg.evaluate("document.getElementById('labDone').hidden"): break
            await pg.wait_for_timeout(100)
        await pg.screenshot(path='f_result.png')
        print(await pg.evaluate("JSON.stringify({head:document.getElementById('lrHead').textContent, lines:[...document.querySelectorAll('#lrLines li')].map(x=>x.textContent), stored:localStorage.getItem('ht_first')})"))
        print('errs', errs[:5]); await b.close()
asyncio.run(main())
