# Direct aim check: the same drag must move the sights the same distance at any thumb speed (1x),
# and the sights must stop when the thumb stops. Through the 4x a slow drag is fine work (about a third
# of the thumb on screen) and a brisk one moves the sight as far as the thumb (120 px for 120 px).
import asyncio
from playwright.async_api import async_playwright
G2 = {'drop':'down','insert':'up','release':'tapg','tap':'tapg','rack':'downlong','lock':'hold','strip':'down','clear':'down','show':'tapg'}
async def run(pg, hashv):
    await pg.goto("http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&fast=1&light=midday"+hashv); await pg.wait_for_timeout(700)
    await pg.evaluate("document.querySelector('#pOptic [data-optic=%s]').click()" % ('red_dot' if hashv else 'chevron_bdc'))
    await pg.evaluate("window.__LAB.startGame(false)")
    for it in range(600):
        st = await pg.evaluate("(()=>{const L=window.__LAB;return {mode:L.G.mode,pad:L.padMode,steps:L.steps}})()")
        if st['pad'] not in ('trigger','off','empty') and st['steps']:
            await pg.evaluate("(g)=>window.__LAB.doStep(g)", G2[st['steps'][0]]); await pg.wait_for_timeout(150); continue
        if st['mode']=='zero': await pg.evaluate("window.__LAB.startRun()")
        if st['mode']=='run': break
        await pg.wait_for_timeout(100)
    out=[]
    for wait in (30, 4):
        await pg.evaluate("(()=>{const S=window.__LAB.S;S.aim={x:0,y:-10}})()"); await pg.wait_for_timeout(200)
        await pg.mouse.move(120, 300); await pg.mouse.down()
        for i in range(1, 21): await pg.mouse.move(120+i*6, 300); await pg.wait_for_timeout(wait)
        await pg.wait_for_timeout(150); a = await pg.evaluate("window.__LAB.S.aim.x")
        await pg.wait_for_timeout(300); b = await pg.evaluate("window.__LAB.S.aim.x"); await pg.mouse.up()
        ppm = await pg.evaluate("window.__LAB.info().ppm"); out.append((round(-a*ppm,1), round(abs(b-a)*ppm,2)))
    return out
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':390,'height':844}, has_touch=False)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        print('red dot  (px moved for a 120 px drag, drift after stop): slow, fast =', await run(pg, '#rd'))
        print('4x       :', await run(pg, ''))
        print('errs', errs); await b.close()
asyncio.run(main())
