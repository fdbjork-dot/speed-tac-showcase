import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        for q in ['?fast=1','?fast=1&light=dusk','?fast=1&photo=0','?fast=1&light=dawn#rd']:
            pg = await b.new_page(viewport={'width':390,'height':844})
            errs=[]
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
            await pg.goto('http://127.0.0.1:8661/tools/holdtrace/index.html'+q); await pg.wait_for_timeout(1000)
            r = await pg.evaluate("""async()=>{const L=window.__LAB; try{ L.startGame && L.startGame('practice'); }catch(e){return 'sg '+e}; await new Promise(r=>setTimeout(r,1500)); try{ L.startRun && L.startRun(); }catch(e){return 'sr '+e}; return 'ok'}""")
            await pg.wait_for_timeout(9000)
            info = await pg.evaluate("()=>{try{return JSON.stringify(window.__LAB.info())}catch(e){return 'info '+e}}")
            await pg.screenshot(path='err_%d.png'%len(q))
            print(q, r, info[:160], 'ERRS', errs[:4])
            await pg.close()
        await b.close()
asyncio.run(main())
