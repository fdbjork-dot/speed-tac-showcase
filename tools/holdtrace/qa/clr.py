import asyncio, sys
from playwright.async_api import async_playwright
G2 = {'drop':'down','insert':'up','release':'tapg','tap':'tapg','rack':'downlong','lock':'hold','strip':'down','clear':'down','show':'tapg'}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name,vp in [('p',{'width':390,'height':844}),('l',{'width':844,'height':390})]:
            pg = await b.new_page(viewport=vp, device_scale_factor=2)
            errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto("http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&fast=1"); await pg.wait_for_timeout(700)
            await pg.evaluate("window.__LAB.startGame(false)")
            for it in range(600):
                st = await pg.evaluate("(()=>{const L=window.__LAB;return {mode:L.G.mode,pad:L.padMode,steps:L.steps}})()")
                if st['pad'] not in ('trigger','off','empty') and st['steps']:
                    await pg.evaluate("(g)=>window.__LAB.doStep(g)", G2[st['steps'][0]]); await pg.wait_for_timeout(150); continue
                if st['mode']=='zero': await pg.evaluate("window.__LAB.startRun()")
                if st['mode']=='run': break
                await pg.wait_for_timeout(100)
            await pg.wait_for_timeout(2500); await pg.screenshot(path=f'run_{name}.png')
            print(name, await pg.evaluate("(()=>{const L=window.__LAB;return JSON.stringify({assist:L.G.assist,size:L.G.sizeDiff,hw300:L.G.course.emplacements.find(e=>e.distanceM===300).halfWidthMoa, ppm:L.info().ppm, mags:document.getElementById('mags').textContent})})()"))
            await pg.evaluate("(()=>{const L=window.__LAB;L.G.mode='cease';L.startUnload()})()"); await pg.wait_for_timeout(400); await pg.screenshot(path=f'clr_{name}.png')
            for g in ['down','hold']: await pg.evaluate("(g)=>window.__LAB.doStep(g)", g); await pg.wait_for_timeout(250)
            await pg.screenshot(path=f'clr2_{name}.png'); await pg.evaluate("window.__LAB.doStep('tapg')"); await pg.wait_for_timeout(300); await pg.screenshot(path=f'clr3_{name}.png')
            print('errs', errs[:3]); await pg.close()
        await b.close()
asyncio.run(main())
