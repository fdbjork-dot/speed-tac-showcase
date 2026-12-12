import asyncio, sys
from playwright.async_api import async_playwright
KIND = sys.argv[1] if len(sys.argv)>1 else 'position'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto("http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&fast=1"); await pg.wait_for_timeout(900)
        await pg.wait_for_timeout(300); await pg.evaluate("document.querySelector('.jump [data-to=labCard]').click()")
        await pg.screenshot(path='labmenu.png', full_page=False)
        await pg.evaluate("document.getElementById('labCard').scrollIntoView()"); await pg.wait_for_timeout(200); await pg.screenshot(path='labmenu.png')
        await pg.click(f'#lKind [data-kind="{KIND}"]')
        if KIND=='position': await pg.select_option('#lB','standing_unsupported')
        await pg.click('#lDist [data-dist="200"]'); await pg.click('#goLab'); await pg.wait_for_timeout(600)
        box = await pg.locator('#trig').bounding_box(); x = box['x']+box['width']/2; y0 = box['y']+box['height']*0.3
        for s in range(2):
            for n in range(5):
                for _ in range(100):
                    st = await pg.evaluate("(()=>{const L=window.__LAB;return {mode:L.G.mode,pad:L.padMode,step:L.G.lab&&L.G.lab.step}})()")
                    if st['mode']=='fam' and st['pad']=='trigger' and st['step']==s: break
                    await pg.wait_for_timeout(100)
                t = await pg.evaluate("(()=>{const t=window.__LAB.G.lab.tgt;return {x:t.xMoa,y:t.yMoa}})()")
                await pg.evaluate("(a)=>{const S=window.__LAB.S;S.aim={x:a[0],y:a[1]}}", [t['x'], t['y']]); await pg.wait_for_timeout(1300)
                need = await pg.evaluate("window.__LAB.info().needPx")
                await pg.mouse.move(x, y0); await pg.mouse.down()
                for i in range(1, 21): await pg.mouse.move(x, y0 + need*1.15*i/20); await pg.wait_for_timeout(30)
                await pg.wait_for_timeout(900)
                if s==0 and n==1: await pg.screenshot(path='labrun.png')
                await pg.mouse.up(); await pg.wait_for_timeout(500)
        for _ in range(60):
            if not await pg.evaluate("document.getElementById('labDone').hidden"): break
            await pg.wait_for_timeout(100)
        await pg.wait_for_timeout(400); await pg.screenshot(path='labres.png', full_page=False)
        print(await pg.evaluate("(()=>{const L=window.__LAB.G.lab;return JSON.stringify({n:[L.shots[0].length,L.shots[1].length], head:document.getElementById('lrHead').textContent, lines:[...document.querySelectorAll('#lrLines li')].map(x=>x.textContent), cav:document.getElementById('lrCav').textContent})})()"))
        print('errs', errs[:5]); await b.close()
asyncio.run(main())
