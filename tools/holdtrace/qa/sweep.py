import asyncio, sys
from playwright.async_api import async_playwright
G2 = {'drop':'down','insert':'up','release':'tapg','tap':'tapg','rack':'downlong','lock':'hold','strip':'down','clear':'down','show':'tapg'}
OUT = sys.argv[1] if len(sys.argv)>1 else 'sweep'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto("http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&light=midday"); await pg.wait_for_timeout(1200)
        H = await pg.evaluate("document.getElementById('menu').scrollHeight")
        y=0; i=0
        while y < H and i < 10:
            await pg.evaluate(f"document.getElementById('menu').scrollTop={y}"); await pg.wait_for_timeout(150)
            await pg.screenshot(path=f'{OUT}/menu{i}.png'); y+=780; i+=1
        print('menu pages', i, 'height', H)
        await pg.goto("http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&fast=1&light=midday"); await pg.wait_for_timeout(700)
        await pg.evaluate("document.querySelector('#pOptic [data-optic=chevron_bdc]').click()")
        await pg.evaluate("window.__LAB.startGame(false)"); await pg.wait_for_timeout(500); await pg.screenshot(path=f'{OUT}/zero.png')
        for it in range(600):
            st = await pg.evaluate("(()=>{const L=window.__LAB;return {mode:L.G.mode,pad:L.padMode,steps:L.steps}})()")
            if st['pad'] not in ('trigger','off','empty') and st['steps']:
                await pg.evaluate("(g)=>window.__LAB.doStep(g)", G2[st['steps'][0]]); await pg.wait_for_timeout(150); continue
            if st['mode']=='zero': await pg.evaluate("window.__LAB.startRun()")
            if st['mode']=='run': break
            await pg.wait_for_timeout(100)
        Q = """(()=>{const L=window.__LAB,G=L.G,rt=L.S.t-G.t0,ev=G.course.events.find(e=>rt>=e.upS+0.4&&rt<=e.downS-1.5);if(!ev)return null;const t=ev.targets[0];return {x:t.xMoa,y:t.yMoa,d:t.distanceM}})()"""
        for k in range(2):
            t=None
            for _ in range(500):
                t = await pg.evaluate(Q)
                if t and t['d'] >= (150 if k else 0): break
                await pg.wait_for_timeout(50)
            if t: await pg.evaluate("(a)=>{const S=window.__LAB.S;S.aim={x:a[0]+1,y:a[1]}}", [t['x'], t['y']]); await pg.wait_for_timeout(600)
            await pg.screenshot(path=f'{OUT}/run{k}.png')
            # move the aim quickly to check the tube stays solid
            for j in range(6): await pg.evaluate("(()=>{const S=window.__LAB.S;S.aim.x+=1.5;S.aimVel=200})()"); await pg.wait_for_timeout(30)
            await pg.screenshot(path=f'{OUT}/move{k}.png')
        await pg.set_viewport_size({'width':844,'height':390}); await pg.wait_for_timeout(500); await pg.screenshot(path=f'{OUT}/land.png')
        await pg.set_viewport_size({'width':390,'height':844}); await pg.wait_for_timeout(300)
        await pg.evaluate("window.__LAB.finish()"); await pg.wait_for_timeout(1500)
        H2 = await pg.evaluate("(document.getElementById('done')||{}).scrollHeight||0")
        for j in range(3):
            await pg.evaluate(f"(()=>{{const d=document.getElementById('done');if(d)d.scrollTop={j*780}}})()"); await pg.wait_for_timeout(200); await pg.screenshot(path=f'{OUT}/done{j}.png')
        print('errs', errs[:5]); await b.close()
asyncio.run(main())
