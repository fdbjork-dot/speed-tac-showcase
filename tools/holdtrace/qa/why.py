import asyncio, sys
from playwright.async_api import async_playwright
G2 = {'drop':'down','insert':'up','release':'tapg','tap':'tapg','rack':'downlong','lock':'hold','strip':'down','clear':'down','show':'tapg'}
OFF = [(0.5,-0.5),(9,3),(-1,6)]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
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
        Q = """(()=>{const L=window.__LAB,G=L.G,rt=L.S.t-G.t0,ev=G.course.events.find(e=>rt>=e.upS+0.5&&rt<=e.downS-2.2);if(!ev)return null;const t=ev.targets.find(t=>!G.scored.has(t.id));return t?{x:t.x??t.xMoa,y:t.yMoa,d:t.distanceM}:null})()"""
        box = await pg.locator('#trig').bounding_box(); x = box['x']+box['width']/2; y0 = box['y']+box['height']*0.3
        shots=0
        for n in range(3):
            t=None
            for _ in range(900):
                t = await pg.evaluate(Q)
                if t: break
                await pg.wait_for_timeout(50)
            if not t: print('no target'); break
            dx,dy = OFF[n]
            await pg.evaluate("(a)=>{const S=window.__LAB.S;S.aim={x:a[0],y:a[1]}}", [t['x']+dx, t['y']+dy]); await pg.wait_for_timeout(500)
            need = await pg.evaluate("window.__LAB.info().needPx")
            await pg.mouse.move(x, y0); await pg.mouse.down()
            fast = n==1
            for i in range(1, 21): await pg.mouse.move(x, y0 + need*1.15*i/20); await pg.wait_for_timeout(8 if fast else 35)
            await pg.wait_for_timeout(1500)
            vis = await pg.evaluate("(()=>{const w=document.getElementById('why');return {hidden:w.hidden,n:w.querySelector('.n').textContent,l:w.querySelector('.l').textContent}})()")
            print(n, t, vis); await pg.screenshot(path=f'why{n}.png', clip={'x':0,'y':380,'width':390,'height':260})
            if n==0: await pg.screenshot(path='whyfull.png')
            await pg.mouse.up(); await pg.wait_for_timeout(700)
        print('log', await pg.evaluate("JSON.stringify(window.__LAB.G.log.map(e=>[e.tape&&e.tape.ok,e.tape&&e.tape.total,e.lesson]))")); print('errs', errs); await b.close()
asyncio.run(main())
