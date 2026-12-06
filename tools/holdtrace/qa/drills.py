import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for drill in (sys.argv[1:] or ['kyl','ukd','cold','ladder','spot']):
            pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=1)
            errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
            await pg.goto("http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7&fast=1&light=midday"); await pg.wait_for_timeout(700)
            await pg.evaluate(f"window.__LAB.startDrill('{drill}')"); await pg.wait_for_timeout(600)
            box = await pg.locator('#trig').bounding_box(); x = box['x']+box['width']/2; y0 = box['y']+box['height']*0.3
            if drill=='spot':
                await pg.screenshot(path='d_spot0.png')
                for n in range(6):
                    if await pg.evaluate("window.__LAB.G.mode") != 'fam': break
                    await pg.click('#spSend'); await pg.wait_for_timeout(1500)
                    if n==0: await pg.screenshot(path='d_spot1.png')
                    await pg.evaluate("(()=>{const F=window.__LAB.G.free;if(!F)return;const s=F.spotShots[F.spotShots.length-1];if(s&&!s.hit){F.corr.x=Math.round((F.corr.x-s.x)*2)/2;F.corr.y=Math.round((F.corr.y-s.y)*2)/2;}})()")
                    if await pg.evaluate("window.__LAB.G.mode") != 'fam' or await pg.evaluate("document.getElementById('spotBar').hidden"): break
                    await pg.click('#spUp'); await pg.click('#spDown'); await pg.wait_for_timeout(300)
            else:
                for n in range(16):
                    ok=False
                    for _ in range(60):
                        st = await pg.evaluate("(()=>{const L=window.__LAB;return {mode:L.G.mode,pad:L.padMode}})()")
                        if st['mode']=='done': break
                        if st['mode']=='fam' and st['pad']=='trigger': ok=True; break
                        await pg.wait_for_timeout(100)
                    if not ok: break
                    t = await pg.evaluate("(()=>{const L=window.__LAB,t=L.G.famT[0],F=L.G.free,b=L.E.longShotBallistics({distanceYd:t.distanceYd,muzzleVelFps:L.stats.muzzleVelFps,air:F.air,windMph:L.windNow()}),z=L.E.zeroShiftMoa(L.S.zero,L.stats).y;return {x:t.xMoa-b.windXMoa,y:t.yMoa-(b.dropMoa+z),d:t.distanceM,w:t.halfWidthMoa}})()")
                    await pg.evaluate("(a)=>{const S=window.__LAB.S;S.aim={x:a[0],y:a[1]}}", [t['x'], t['y']]); await pg.wait_for_timeout(1200)
                    if n==1 or drill=='cold': await pg.screenshot(path=f'd_{drill}.png')
                    need = await pg.evaluate("window.__LAB.info().needPx")
                    await pg.mouse.move(x, y0); await pg.mouse.down()
                    for k in range(1, 21): await pg.mouse.move(x, y0 + need*1.15*k/20); await pg.wait_for_timeout(30)
                    await pg.wait_for_timeout(700); await pg.mouse.up(); await pg.wait_for_timeout(500)
            for _ in range(50):
                if not await pg.evaluate("document.getElementById('labDone').hidden"): break
                await pg.wait_for_timeout(100)
            await pg.screenshot(path=f'r_{drill}.png')
            print(drill, await pg.evaluate("JSON.stringify({head:document.getElementById('lrHead').textContent, lines:[...document.querySelectorAll('#lrLines li')].map(x=>x.textContent)})"), errs[:3])
            await pg.close()
        await b.close()
asyncio.run(main())
