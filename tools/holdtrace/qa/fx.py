import asyncio
from playwright.async_api import async_playwright
G2 = {'drop':'down','insert':'up','release':'tapg','tap':'tapg','rack':'downlong','lock':'hold','strip':'down','clear':'down','show':'tapg'}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto("http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&fast=1&light=midday#rd"); await pg.wait_for_timeout(700)
        await pg.evaluate("window.__LAB.startGame(false)")
        for it in range(600):
            st = await pg.evaluate("(()=>{const L=window.__LAB;return {mode:L.G.mode,pad:L.padMode,steps:L.steps}})()")
            if st['pad'] not in ('trigger','off','empty') and st['steps']:
                await pg.evaluate("(g)=>window.__LAB.doStep(g)", G2[st['steps'][0]]); await pg.wait_for_timeout(150); continue
            if st['mode']=='zero': await pg.evaluate("window.__LAB.startRun()")
            if st['mode']=='run': break
            await pg.wait_for_timeout(100)
        box = await pg.locator('#trig').bounding_box(); x = box['x']+box['width']/2; y0 = box['y']+box['height']*0.3
        await pg.evaluate("(()=>{const S=window.__LAB.S;S.aim={x:6,y:-22}})()"); await pg.wait_for_timeout(600)
        for n in range(7):
            need = await pg.evaluate("window.__LAB.info().needPx")
            await pg.mouse.move(x, y0); await pg.mouse.down()
            for i in range(1, 11): await pg.mouse.move(x, y0 + need*1.2*i/10); await pg.wait_for_timeout(12)
            await pg.wait_for_timeout(170 if n<6 else 260); 
            if n in (0,3,6): await pg.screenshot(path=f'fx{n}.png')
            await pg.wait_for_timeout(250 if n==0 else 60)
            if n==0: await pg.screenshot(path='fx0b.png')
            await pg.mouse.up(); await pg.wait_for_timeout(260)
        await pg.evaluate("(()=>{const L=window.__LAB,S=L.S;S.heat=0.8;S.fx.push({kind:'mdust',t0:S.t,dur:5,sx:0,big:1,wind:0.6});S.fx.push({kind:'dirt',x:10,y:-14,distM:100,near:0.8,layer:'front',t0:S.t,dur:6,drift:1.2,parts:[{vx:1,vy:2,r:1}]});S.fx.push({kind:'scar',x:-12,y:-14,distM:100,near:0.8,layer:'front',t0:S.t,dur:22})})()")
        await pg.wait_for_timeout(450); await pg.screenshot(path='fxhold.png')
        need = await pg.evaluate("window.__LAB.info().needPx")
        await pg.mouse.move(x, y0); await pg.mouse.down()
        for i in range(1, 11): await pg.mouse.move(x, y0 + need*1.2*i/10); await pg.wait_for_timeout(12)
        for k in range(8): await pg.screenshot(path=f'brass{k}.png', clip={'x':0,'y':300,'width':390,'height':260}); 
        await pg.mouse.up()
        print(await pg.evaluate("JSON.stringify({heat:window.__LAB.S.heat, pos:window.__LAB.S.position, fx:window.__LAB.S.fx.map(f=>f.kind)})"))
        print('errs', errs[:5]); await b.close()
asyncio.run(main())
