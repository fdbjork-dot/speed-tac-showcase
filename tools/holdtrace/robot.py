# Plays the full Holdtrace flow headless: load, zero, load, 40-target run with reloads and the dummy round.
import asyncio, json, sys
from playwright.async_api import async_playwright
SKILL = sys.argv[1] if len(sys.argv) > 1 else 'good'
MODE = sys.argv[2] if len(sys.argv) > 2 else 'record'
BASE = sys.argv[3] if len(sys.argv) > 3 else 'http://127.0.0.1:8661/tools/holdtrace/index.html'
G2 = {'drop': 'down', 'insert': 'up', 'release': 'tapg', 'tap': 'tapg', 'rack': 'downlong', 'lock': 'hold', 'strip': 'down', 'clear': 'down', 'show': 'tapg'}
async def press(pg, box, dur=420, hold=180, steps=12, drift=0):
    travel = (await pg.evaluate('window.__LAB.info().needPx')) * 1.2
    x = box['x'] + box['width'] / 2; y = box['y'] + 60
    await pg.mouse.move(x, y); await pg.mouse.down()
    for i in range(1, steps + 1):
        u = i / steps; await pg.mouse.move(x + drift * u, y + travel * u); await pg.wait_for_timeout(dur / steps)
    await pg.wait_for_timeout(hold); await pg.mouse.up(); await pg.wait_for_timeout(120)
async def wait_pause(pg):
    for _ in range(300):
        if await pg.evaluate('window.__LAB.info().inPause'): return
        await pg.wait_for_timeout(25)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []; pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(BASE + '?seed=7&fast=1'); await pg.wait_for_timeout(800)
        # The clubhouse covers the range menu, so set the name and press the buttons directly.
        await pg.evaluate("(n)=>{document.getElementById('nm').value=n}", 'robot ' + SKILL)
        if MODE == 'drill': await pg.evaluate("document.getElementById('pDrill').click()")
        await pg.evaluate("(id)=>document.getElementById(id).click()", 'goRec' if MODE == 'record' else 'goPrac'); await pg.wait_for_timeout(300)
        box = await pg.locator('#trig').bounding_box(); shots = {}
        log = {'steps': 0, 'clicks': 0}
        for it in range(4000):
            st = await pg.evaluate("(()=>{const L=window.__LAB;return {mode:L.G.mode,pad:L.padMode,steps:L.steps,pending:!!L.S.pending}})()")
            if st['mode'] == 'done': break
            if st['pad'] in ('ia', 'remedial') and 'ia' not in shots: await pg.screenshot(path='r_ia.png'); shots['ia'] = 1
            if st['pad'] == 'remedial': log['remedial'] = log.get('remedial', 0) + 1
            # Nobody calls the reload on hard: a careful shooter sees the bolt lock back and reaches for a magazine.
            if st['mode'] == 'run' and st['pad'] == 'trigger' and SKILL != 'sloppy' and await pg.evaluate("(()=>{const L=window.__LAB;return !!(L.S.weapon&&L.E.weaponStatus(L.S.weapon).boltLocked)})()"):
                await pg.wait_for_timeout(350); await pg.evaluate("window.__LAB.reachForMag()"); continue
            if st['pad'] not in ('trigger', 'off', 'empty') and st['steps']:
                await pg.wait_for_timeout(260 if SKILL != 'sloppy' else 520)
                await pg.evaluate("(g)=>window.__LAB.doStep(g)", G2[st['steps'][0]]); log['steps'] += 1; continue
            if st['mode'] == 'zero':
                if st['pending']:
                    if await pg.evaluate("!!window.__LAB.S.walk"):   # the walk down to the paper is offered first: read it from the rifle
                        await pg.evaluate("(()=>{const z=document.getElementById('zLeave'),a=document.getElementById('zAdjust');(z.hidden?a:z).click()})()"); await pg.wait_for_timeout(300); continue
                    if 'zero' not in shots: await pg.screenshot(path='r_zero.png'); shots['zero'] = 1
                    await pg.evaluate("(document.getElementById('zAdjust').hidden?document.getElementById('zLeave'):document.getElementById('zAdjust')).click()")
                    await pg.wait_for_function("!window.__LAB.S.pending", timeout=5000); continue   # the dials take a moment to turn
                await pg.evaluate("window.__LAB.S.aim={x:0,y:0}"); await wait_pause(pg); await press(pg, box, dur=650, hold=450, steps=20); await pg.wait_for_timeout(200); continue
            if st['mode'] == 'run' and st['pad'] == 'trigger':
                t = await pg.evaluate("""(()=>{const L=window.__LAB,G=L.G,rt=L.S.t-G.t0,ev=G.course.events.find(e=>rt>=e.upS&&rt<=e.downS);
                  if(!ev) return null; const t=ev.targets.find(t=>!G.scored.has(t.id)); return t?{x:t.xMoa,y:t.yMoa,m:t.distanceM,wd:L.E.windDriftMoa(t.distanceYd,L.windNow(),L.stats.muzzleVelFps)}:null})()""")
                if not t: await pg.wait_for_timeout(40); continue
                if 'run' not in shots and await pg.evaluate("window.__LAB.G.shots") >= 3: await pg.screenshot(path='r_run.png'); shots['run'] = 1
                await pg.wait_for_timeout(350 if SKILL != 'sloppy' else 600)
                err = {'good': 1.5, 'rush': 1.5, 'sloppy': 6}[SKILL]; off = {'x': 0, 'y': 0}
                if SKILL == 'good':
                    await pg.evaluate("window.__LAB.S.breath.holding=true"); await pg.wait_for_timeout(280)
                    off = await pg.evaluate("(()=>{const S=window.__LAB.S,p=S.buf[S.buf.length-1];return {x:p.x-S.aim.x,y:p.y-S.aim.y}})()")
                hold = {250: 2.0, 300: 3.6}.get(t['m'], 0) if SKILL == 'good' else 0
                await pg.evaluate("(a)=>{window.__LAB.S.aim={x:a.x+a.e*(Math.random()-0.5),y:a.y+a.e*(Math.random()-0.5)}}", {'x': t['x'] - off['x'] - (t['wd'] if SKILL == 'good' else 0), 'y': t['y'] - off['y'] + hold, 'e': err})
                await press(pg, box, dur=420 if SKILL != 'sloppy' else 200, hold=180, steps=12, drift=0 if SKILL != 'sloppy' else 14)
                if SKILL == 'good': await pg.evaluate("window.__LAB.S.breath.holding=false"); await pg.wait_for_timeout(60)
                continue
            await pg.wait_for_timeout(60)
        await pg.wait_for_timeout(600); await pg.screenshot(path='r_done.png', full_page=False)
        res = await pg.evaluate("(()=>{const r=window.__LAB.G.result;return r?{score:r.score,hits:r.hits,center:r.centerHits,edge:r.edgeHits,pen:r.penalty,reload:r.reloadAvg,ia:r.iaAvg,code:r.code}:null})()")
        print(SKILL, MODE, json.dumps(res), 'log', log, 'errs', errs[:5])
        await b.close()
asyncio.run(main())
