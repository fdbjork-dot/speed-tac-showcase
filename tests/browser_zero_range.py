# Headless walk through the Zero Range: boresight, fire groups, apply the recommended clicks,
# reach a zero, confirm at 300. Serve the repo on port 8640 first.
import asyncio, json, sys
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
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
        await pg.evaluate("window.__SPEEDTAC_DEBUG__.buildBench.setBuildPatch({optic:'optic_prism4x', trigger:'trig_enhanced'},{recordPrev:false})")
        await pg.click('#bb-btn-shoot-range'); await pg.wait_for_timeout(3000)
        await pg.click('#lr-btn-zero'); await pg.wait_for_timeout(600)
        await pg.screenshot(path=f'{OUT}/z0_setup.png')
        await pg.click('[data-zr-start="bore"]'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'{OUT}/z1_range.png')
        zeroed = False
        for g in range(5):
            for i in range(5):
                await pg.keyboard.press('Space'); await pg.wait_for_timeout(700)
            await pg.wait_for_timeout(1400)
            txt = await pg.inner_text('.zr-card')
            print(f'GROUP {g+1}:', ' | '.join(t for t in txt.split('\n') if t.strip())[:420])
            await pg.screenshot(path=f'{OUT}/z2_group{g+1}.png')
            if await pg.query_selector('[data-zr-act="confirm300"]'):
                zeroed = True
                await pg.click('[data-zr-act="confirm300"]'); break
            await pg.click('[data-zr-act="apply"]'); await pg.wait_for_timeout(1200)
        print('ZEROED:', zeroed)
        await pg.wait_for_timeout(1500)
        for i in range(5):
            await pg.keyboard.press('Space'); await pg.wait_for_timeout(700)
        await pg.wait_for_timeout(1500)
        try: print('CONFIRM 300:', ' | '.join((await pg.inner_text('.rr-card')).split('\n'))[:700])
        except Exception as e: print('no results card', e)
        await pg.screenshot(path=f'{OUT}/z3_confirm300.png')
        print('ZERO LABEL:', await pg.inner_text('#lr-lbl-zero'))
        print('ERRORS:', json.dumps(errs[:20], indent=1))
        await b.close()
asyncio.run(main())
