import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
        pg = await b.new_page(viewport={'width':1400,'height':860})
        errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERROR '+str(e)))
        pg.on('console', lambda m: errs.append('CONSOLE '+m.text) if m.type=='error' else None)
        await pg.goto('http://127.0.0.1:8640/', wait_until='load')
        await pg.wait_for_timeout(9000)
        await pg.click('#btn-cin-bench'); await pg.wait_for_timeout(1500)
        await pg.click('#bb-btn-shoot-range'); await pg.wait_for_timeout(3000)
        shots=[('optic_reddot',1,0),('optic_reddot',1,1),('optic_irons',1,1),('optic_prism4x',4,1),('optic_prism4x',4,2),('optic_lpvo',1,0),('optic_lpvo',6,2),('optic_lpvo',8,2)]
        for optic,zoom,lane in shots:
            await pg.evaluate(f"(()=>{{const d=window.__SPEEDTAC_DEBUG__; d.buildBench.setBuildPatch({{optic:'{optic}',lpvoZoom:{zoom}}},{{recordPrev:false}}); d.liveRange.selectTargetLane({lane}); d.liveRange.startNewString();}})()")
            await pg.wait_for_timeout(1800)
            await pg.keyboard.press('Space'); await pg.wait_for_timeout(1200)
            await pg.keyboard.press('Space'); await pg.wait_for_timeout(1200)
            await pg.screenshot(path=f'/home/claude/smoke/s_{optic}_{zoom}_{lane}.png')
        print('ERRORS:', json.dumps(errs[:20], indent=1))
        await b.close()
asyncio.run(main())
