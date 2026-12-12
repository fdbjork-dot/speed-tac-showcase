import asyncio, sys
from playwright.async_api import async_playwright
G2 = {'drop':'down','insert':'up','release':'tapg'}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto("http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&fast=1&light=midday"); await pg.wait_for_timeout(900)
        await pg.evaluate("document.getElementById('freeCard').scrollIntoView()"); await pg.wait_for_timeout(200); await pg.screenshot(path='freemenu.png')
        await pg.evaluate("document.querySelector('.jump [data-to=freeCard]').click()"); await pg.click('#fWind'); await pg.select_option('#fDist','300'); await pg.click('#goFree'); await pg.wait_for_timeout(700)
        box = await pg.locator('#trig').bounding_box(); x = box['x']+box['width']/2; y0 = box['y']+box['height']*0.3
        async def shoot(n, tag):
            for i in range(n):
                for _ in range(80):
                    st = await pg.evaluate("(()=>{const L=window.__LAB;return {mode:L.G.mode,pad:L.padMode,steps:L.steps}})()")
                    if st['pad'] in ('reload',) and st['steps']: await pg.evaluate("(g)=>window.__LAB.doStep(g)", G2[st['steps'][0]]); await pg.wait_for_timeout(200); continue
                    if st['pad']=='trigger': break
                    await pg.wait_for_timeout(100)
                t = await pg.evaluate("(()=>{const L=window.__LAB,t=L.G.famT[0],F=L.G.free,b=L.E.longShotBallistics({distanceYd:t.distanceYd,muzzleVelFps:L.stats.muzzleVelFps,air:F.air,windMph:L.windNow()});return {x:t.xMoa-b.windXMoa,y:t.yMoa+F.brief.holdMoa,hold:F.brief.holdMoa,w:b.windXMoa,hh:t.halfHeightMoa}})()")
                await pg.evaluate("(a)=>{const S=window.__LAB.S;S.aim={x:a[0],y:a[1]}}", [t['x'], t['y']]); await pg.wait_for_timeout(1200)
                need = await pg.evaluate("window.__LAB.info().needPx")
                await pg.mouse.move(x, y0); await pg.mouse.down()
                for k in range(1, 21): await pg.mouse.move(x, y0 + need*1.15*k/20); await pg.wait_for_timeout(30)
                await pg.wait_for_timeout(1500 if tag=='far' else 800)
                if i==1: await pg.screenshot(path=f'free_{tag}.png'); print(tag, t)
                await pg.mouse.up(); await pg.wait_for_timeout(400)
        await shoot(4,'near')
        for _ in range(6): await pg.click('#fbMore'); await pg.wait_for_timeout(120)
        await pg.wait_for_timeout(600); await shoot(5,'far')
        await pg.click('#fbDone'); await pg.wait_for_timeout(700); await pg.screenshot(path='freeres.png')
        print(await pg.evaluate("JSON.stringify({head:document.getElementById('lrHead').textContent, lines:[...document.querySelectorAll('#lrLines li')].map(x=>x.textContent), coach:document.querySelector('#ctext b').textContent})"))
        await pg.click('#lrMenu'); await pg.wait_for_timeout(400); await pg.evaluate("document.getElementById('corkCard').scrollIntoView()"); await pg.wait_for_timeout(200); await pg.screenshot(path='cork.png')
        print('errs', errs[:5]); await b.close()
asyncio.run(main())
