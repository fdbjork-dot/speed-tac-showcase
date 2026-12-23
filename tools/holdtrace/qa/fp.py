# First person view: every hand action, both hands, both ways up, the wall, and getting up between positions.
# Usage: python3 fp.py [left] [wide]    screenshots fp_*.png; prints errors, load state and frame cost
import asyncio, sys, json
from playwright.async_api import async_playwright
from PIL import Image
LEFT, WIDE = 'left' in sys.argv[1:], 'wide' in sys.argv[1:]; TAG = ('_left' if LEFT else '') + ('_wide' if WIDE else '')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']); pg = await b.new_page(viewport={'width':844,'height':390} if WIDE else {'width':390,'height':844})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type in ('error','info') else None)
        await pg.add_init_script(f"localStorage.setItem('ht_lefty','{str(LEFT).lower()}');localStorage.setItem('ht_free_optic','\"red_dot\"')")
        await pg.goto('http://127.0.0.1:8661/tools/holdtrace/index.html?fp=1&fast=1&seed=7&light=midday&ground=dry'); await pg.wait_for_timeout(700)
        await pg.evaluate("window.__LAB.startFree()")
        for _ in range(200):
            if await pg.evaluate("window.__LAB.fpv.state") in ('ready','failed'): break
            await pg.wait_for_timeout(100)
        print('state', await pg.evaluate("window.__LAB.fpv.state")); shots=[]
        async def snap(n, ms=900): await pg.wait_for_timeout(ms); f=f'fp_{n}{TAG}.png'; await pg.screenshot(path=f); shots.append(f)
        W = "window.__LAB.S.weapon"
        await pg.evaluate(f"{W}=window.__LAB.E.createWeapon({{mags:[10,10,10]}});{W}=window.__LAB.E.weaponAct({W},'insert').w;{W}.mags[0].rounds=0;window.__LAB.setPad('reload',['drop','insert','release'])"); await snap('1_down')
        await pg.evaluate("window.__LAB.doStep('down')"); await snap('2_falling', 130); await snap('3_fresh', 700)
        await pg.evaluate("window.__LAB.doStep('up')"); await snap('4_seated', 700)
        await pg.evaluate("window.__LAB.doStep('tapg')"); await snap('5_back_up', 1200)
        await pg.evaluate("window.__LAB.setPad('ia',['tap','rack'])"); await snap('6_tap'); await pg.evaluate("window.__LAB.doStep('tapg')"); await snap('7_rack', 700)
        await pg.evaluate("window.__LAB.doStep('downlong')"); await pg.wait_for_timeout(700)
        await pg.evaluate("window.__LAB.setPad('unload',['drop','lock','show'])"); await pg.evaluate("window.__LAB.doStep('down')"); await pg.wait_for_timeout(500); await pg.evaluate("window.__LAB.doStep('hold')"); await snap('8_clear'); await pg.evaluate("document.getElementById('clear').hidden=true;window.__LAB.setPad('trigger')"); await pg.wait_for_timeout(600)
        await pg.evaluate("window.__LAB.S.position='kneeling_supported'"); await snap('9_rising', 450); await snap('A_kneeling', 1500)
        await pg.evaluate("window.__LAB.setPad('reload',['drop','insert','release'])"); await snap('B_kneel_down')
        await pg.evaluate("window.__LAB.setPad('trigger');window.__LAB.S.position='standing_supported'"); await snap('C_standing', 2200)
        print('ms per look-down frame here', await pg.evaluate("(async()=>{const L=window.__LAB;L.setPad('reload',['drop','insert','release']);const a=performance.now();let n=0;await new Promise(r=>{const f=()=>++n<30?requestAnimationFrame(f):r();f()});L.setPad('trigger');return ((performance.now()-a)/30).toFixed(0)})()"))
        ims=[Image.open(f) for f in shots]; c=4 if WIDE else 6; w,h=ims[0].size; S=Image.new('RGB',(c*(w+6),-(-len(ims)//c)*(h+6))); [S.paste(i,((k%c)*(w+6),(k//c)*(h+6))) for k,i in enumerate(ims)]; S.save(f'fp_sheet{TAG}.png')
        print('errs', errs[:6]); await b.close()
asyncio.run(main())
