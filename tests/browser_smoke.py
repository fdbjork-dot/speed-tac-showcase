import asyncio, sys, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
        pg = await b.new_page(viewport={'width':1400,'height':860})
        errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERROR '+str(e)))
        pg.on('console', lambda m: errs.append('CONSOLE '+m.text) if m.type=='error' else None)
        pg.on('requestfailed', lambda r: errs.append('REQFAIL '+r.url))
        await pg.goto('http://127.0.0.1:8640/', wait_until='load')
        await pg.wait_for_timeout(9000)
        await pg.screenshot(path='/home/claude/smoke/1_land.png')
        await pg.click('#btn-cin-bench'); await pg.wait_for_timeout(2500)
        await pg.screenshot(path='/home/claude/smoke/2_bench.png')
        txt = await pg.inner_text('#build-bench-dock')
        print('BENCH:', ' | '.join(txt.split('\n')[-40:]))
        await pg.click('#bb-btn-shoot-range'); await pg.wait_for_timeout(3500)
        for k in ['Space','Space','KeyR','Space','Space','Space']:
            await pg.keyboard.press(k); await pg.wait_for_timeout(900)
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/home/claude/smoke/3_results.png')
        try: print('RESULTS:', ' | '.join((await pg.inner_text('.rr-card')).split('\n')))
        except Exception as e: print('no results card', e)
        await pg.click('#rr-btn-swap-bench'); await pg.wait_for_timeout(2000)
        await pg.click('#btn-cin-marvel'); await pg.wait_for_timeout(2500)
        await pg.screenshot(path='/home/claude/smoke/4_marvel.png')
        print('TITLE:', await pg.inner_text('#mvl-cycle-ms-title'))
        print('ERRORS:', json.dumps(errs[:20], indent=1))
        await b.close()
asyncio.run(main())
