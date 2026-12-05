import asyncio, json, sys
from playwright.async_api import async_playwright
async def press(pg, box, start=60, travel=None, dur=900, drift=0, hold=550, steps=26):
    if travel is None: travel = (await pg.evaluate('window.__LAB.info().needPx')) * 1.2
    x = box['x'] + box['width'] / 2; y = box['y'] + start
    await pg.mouse.move(x, y); await pg.mouse.down()
    for i in range(1, steps + 1):
        u = i / steps
        await pg.mouse.move(x + drift * u, y + travel * u); await pg.wait_for_timeout(dur / steps)
    await pg.wait_for_timeout(hold)
    await pg.mouse.up(); await pg.wait_for_timeout(120)
async def wait_pause(pg):
    for _ in range(400):
        if (await pg.evaluate('window.__LAB.info().inPause')): return
        await pg.wait_for_timeout(25)
SKILL = sys.argv[1] if len(sys.argv) > 1 else 'good'   # good | sloppy
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto('http://127.0.0.1:8661/tools/holdtrace/index.html?seed=7'); await pg.wait_for_timeout(600)
        await pg.screenshot(path='menu.png')
        await pg.fill('#nm', 'robot <b>x'); await pg.click('#goRec'); await pg.wait_for_timeout(300)
        box = await pg.locator('#trig').bounding_box()
        if SKILL == 'drag':
            await pg.evaluate("window.__LAB.startRun()"); await pg.wait_for_timeout(200); bb = await pg.locator('#breath').bounding_box()
            x = bb['x'] + 60; y = bb['y'] + 100; await pg.mouse.move(x, y); await pg.mouse.down()
            for i in range(20): await pg.mouse.move(x + i * 1, y); await pg.wait_for_timeout(16)
            slow = await pg.evaluate("window.__LAB.S.aim.x"); 
            for i in range(8): await pg.mouse.move(x + 20 + i * 12, y); await pg.wait_for_timeout(16)
            fast = await pg.evaluate("window.__LAB.S.aim.x"); hold = await pg.evaluate("window.__LAB.S.breath.holding"); await pg.mouse.up()
            print('drag: 20px slow ->', slow, ' then 96px fast ->', fast, 'holding', hold, 'ppm', await pg.evaluate("window.__LAB.info().ppm")); await pg.wait_for_timeout(3600); await pg.evaluate("window.__LAB.S.aim={x:0,y:0}"); await pg.wait_for_timeout(200); await pg.screenshot(path='drag.png'); print(errs); await b.close(); return
        # zero
        shot = False
        while await pg.evaluate("window.__LAB.G.mode") == 'zero':
            if await pg.evaluate("!!window.__LAB.S.pending"):
                if not shot: await pg.screenshot(path='zero.png'); shot = True
                await pg.click('#zAdjust'); await pg.wait_for_timeout(150); continue
            await pg.evaluate("window.__LAB.S.aim={x:0,y:0}")
            await wait_pause(pg); await press(pg, box, dur=650, hold=450); await pg.wait_for_timeout(250)
        z = await pg.evaluate("(()=>{const L=window.__LAB;return {t:L.S.t-L.G.zeroT0, shift:L.E.zeroShiftMoa(L.S.zero, L.E.evaluateBuildStats({...L.E.DEFAULT_BUILD})), rounds:L.S.zero.roundsFired}})()")
        print('zero', json.dumps(z))
        # run
        n = 0
        while await pg.evaluate("window.__LAB.G.mode") == 'run':
            t = await pg.evaluate("""(()=>{const L=window.__LAB,G=L.G,rt=L.S.t-G.t0,ev=G.course.events.find(e=>rt>=e.upS&&rt<=e.downS);
              if(!ev||G.rounds<=0) return null; const t=ev.targets.find(t=>!G.scored.has(t.id)); return t?{x:t.xMoa,y:t.yMoa,size:ev.size,m:t.distanceM}:null})()""")
            if not t: await pg.wait_for_timeout(40); continue
            if n == 3: await pg.screenshot(path='run.png')
            await pg.wait_for_timeout(350 if SKILL != 'sloppy' else 600)
            err = {'good': 1.5, 'rush': 1.5, 'sloppy': 6}[SKILL]
            off = {'x': 0, 'y': 0}
            if SKILL == 'good':   # a shooter who holds the breath and puts the dot where it needs to be
                await pg.evaluate("window.__LAB.S.breath.holding=true"); await pg.wait_for_timeout(280)
                off = await pg.evaluate("(()=>{const S=window.__LAB.S,p=S.buf[S.buf.length-1];return {x:p.x-S.aim.x,y:p.y-S.aim.y}})()")
            await pg.evaluate("(a)=>{window.__LAB.S.aim={x:a.x+a.e*(Math.random()-0.5),y:a.y+a.e*(Math.random()-0.5)}}", {'x': t['x'] - off['x'], 'y': t['y'] - off['y'] + ({250: 2.0, 300: 3.6}.get(t['m'], 0) if SKILL == 'good' else 0), 'e': err})
            await press(pg, box, dur=420 if SKILL != 'sloppy' else 200, hold=180, steps=12, drift=0 if SKILL != 'sloppy' else 14); n += 1
            if SKILL == 'good': await pg.evaluate("window.__LAB.S.breath.holding=false"); await pg.wait_for_timeout(60)
        await pg.wait_for_timeout(400); await pg.screenshot(path='done.png')
        print('result', json.dumps(await pg.evaluate("(()=>{const r=window.__LAB.G.result;return {score:r.score,hits:r.hits,center:r.centerHits,edge:r.edgeHits,pairs:r.pairsCleared,triples:r.triplesCleared,bonus:r.speedBonus,max:r.maxScore,rounds:r.roundsFired,code:r.code}})()")))
        print('name', await pg.evaluate("window.__LAB.G.name"), 'errs', errs)
        await pg.click('#dMenu'); await pg.wait_for_timeout(200); await pg.screenshot(path='menu2.png')
        print('rec disabled', await pg.evaluate("document.getElementById('goRec').disabled"))
        await b.close()
asyncio.run(main())
