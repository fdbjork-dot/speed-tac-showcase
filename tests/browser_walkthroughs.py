# Scripted first-use walkthroughs: 5 tasks x 5 patience budgets x 2 devices = 50 runs.
# Not real people. Each task is attempted through VISIBLE controls only; a step fails if its
# control is off-screen, covered, or smaller than a fingertip on the phone.
# Serve the repo on port 8640 first.   python3 tests/browser_walkthroughs.py out.json
import asyncio, json, os, sys
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else 'walkthroughs.json'
CHROME_BIN = '/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
ARGS = ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']
DEVICES = {
  'desktop': dict(viewport={'width':1440,'height':900}, has_touch=False, is_mobile=False),
  'phone':   dict(viewport={'width':390,'height':844}, has_touch=True, is_mobile=True, device_scale_factor=2,
                  user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'),
}
BUDGETS = {'impatient':3, 'casual':5, 'average':8, 'motivated':12, 'determined':20}
MIN_TAP = 40  # px, phone only

PROBE = """(sel) => { const el = document.querySelector(sel); if (!el) return {found:false};
  const r = el.getBoundingClientRect(); const cx = r.left + r.width/2, cy = r.top + r.height/2;
  const inView = r.width>0 && r.height>0 && cx>=0 && cy>=0 && cx<=innerWidth && cy<=innerHeight;
  const top = inView ? document.elementFromPoint(cx, cy) : null;
  const hit = !!top && (top === el || el.contains(top) || top.contains(el));
  return {found:true, w:Math.round(r.width), h:Math.round(r.height), inView, hit, cx, cy, coveredBy: top && !hit ? (top.id || top.className || top.tagName).toString().slice(0,60) : null}; }"""

async def step(pg, dev, sel, log):
    info = await pg.evaluate(PROBE, sel)
    ok = info.get('found') and info.get('inView') and info.get('hit')
    small = dev == 'phone' and ok and min(info['w'], info['h']) < MIN_TAP
    log.append({'sel': sel, **info, 'ok': bool(ok), 'tooSmall': bool(small)})
    if not ok: return False
    if dev == 'phone': await pg.touchscreen.tap(info['cx'], info['cy'])
    else: await pg.mouse.click(info['cx'], info['cy'])
    await pg.wait_for_timeout(900)
    return True

D = "window.__SPEEDTAC_DEBUG__"
async def t_first_shot(pg, dev, log):
    if not await step(pg, dev, '#btn-cin-scopecam', log): return False
    await pg.wait_for_timeout(2500)
    if not await step(pg, dev, '#lr-btn-fire', log): return False
    return await pg.evaluate(f"{D}.liveRange.shots.length >= 1")
async def t_swap_part(pg, dev, log):
    if not await step(pg, dev, '#btn-cin-bench', log): return False
    before = await pg.evaluate(f"{D}.buildBench.stats.triggerDisturbanceMoa")
    if not await step(pg, dev, '#build-bench-dock [data-bb-slot="trigger"]', log): return False
    if not await step(pg, dev, '#build-bench-dock [data-bb-pick="trig_twostage"]', log): return False
    return before != await pg.evaluate(f"{D}.buildBench.stats.triggerDisturbanceMoa")
async def t_hit_plate(pg, dev, log):
    if not await step(pg, dev, '#btn-cin-scopecam', log): return False
    await pg.wait_for_timeout(2500)
    if not await step(pg, dev, '[data-lr-lane="0"]', log): return False
    for _ in range(3):
        if not await step(pg, dev, '#lr-btn-fire', log): return False
    return await pg.evaluate(f"{D}.liveRange.shots.some(s => s.hit)")
async def slide_trigger(pg, dev, sel, log, dur_ms=720, steps=20):
    info = await pg.evaluate(PROBE, sel)
    ok = info.get('found') and info.get('inView') and info.get('hit')
    small = dev == 'phone' and ok and min(info['w'], info['h']) < MIN_TAP
    log.append({'sel': sel, **info, 'ok': bool(ok), 'tooSmall': bool(small)})
    if not ok: return False
    need_px = await pg.evaluate(f"({D}.liveRange.pressInfo ? {D}.liveRange.pressInfo().needPx : 92)")
    x = info['cx']
    y0 = info['cy'] - info['h'] * 0.28
    vh = await pg.evaluate("window.innerHeight")
    travel = min(need_px * 1.18, max(52.0, vh - y0 - 14.0))
    await pg.mouse.move(x, y0)
    await pg.mouse.down()
    for i in range(1, steps + 1):
        await pg.mouse.move(x, y0 + travel * (i / steps))
        await pg.wait_for_timeout(dur_ms / steps)
    await pg.wait_for_timeout(440)
    await pg.mouse.up()
    await pg.wait_for_timeout(260)
    return True

async def t_zero(pg, dev, log):
    if not await step(pg, dev, '#btn-cin-scopecam', log): return False
    await pg.wait_for_timeout(2500)
    if not await step(pg, dev, '#lr-btn-zero', log): return False
    if not await step(pg, dev, '[data-zr-start="bore"]', log): return False
    for g in range(5):
        for _ in range(5):
            if not await slide_trigger(pg, dev, '#lr-btn-fire', log): return False
        await pg.wait_for_timeout(1000)
        if await pg.query_selector('[data-zr-act="confirm300"]'): return True
        if not await step(pg, dev, '[data-zr-act="apply"]', log): return False
    return False
async def t_what_is_speedtac(pg, dev, log):
    if not await step(pg, dev, '#btn-door-learn', log): return False
    if not await step(pg, dev, '#btn-cin-flat', log): return False
    a = await pg.evaluate("document.body.innerText.includes('BLOCKED')")
    if not await step(pg, dev, '#btn-cin-speedtac', log): return False
    b = await pg.evaluate("document.body.innerText.includes('SEATS ALL 30') || document.body.innerText.includes('PUSH TO LATCH')")
    return bool(a and b)
TASKS = {'fire a first shot': t_first_shot, 'swap a part and see a stat move': t_swap_part, 'hit the 25 yd plate': t_hit_plate,
         'zero the rifle': t_zero, 'see what Speed-Tac does': t_what_is_speedtac}

FIRST_SCREEN = """() => { const vis = [...document.querySelectorAll('button, [role=button], input[type=range], a')].filter(el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return r.width>0 && r.height>0 && cs.visibility!=='hidden' && cs.display!=='none' && parseFloat(cs.opacity)>0.05 && r.bottom>0 && r.right>0 && r.left<innerWidth && r.top<innerHeight; });
  const sizes = vis.map(el => { const r = el.getBoundingClientRect(); return Math.min(r.width, r.height); });
  const clipped = vis.filter(el => { const r = el.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).length;
  const covered = vis.filter(el => { const r = el.getBoundingClientRect(); const cx=r.left+r.width/2, cy=r.top+r.height/2; if (cx<0||cy<0||cx>innerWidth||cy>innerHeight) return false; const t=document.elementFromPoint(cx,cy); return t && t!==el && !el.contains(t) && !t.contains(el); }).length;
  return { controlsVisible: vis.length, smallestPx: Math.round(Math.min(...sizes)), under40px: sizes.filter(s => s < 40).length, clippedOffScreen: clipped, coveredByOther: covered,
    horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1, words: document.body.innerText.trim().split(/\\s+/).length }; }"""

async def main():
    results = {'devices': {}, 'runs': []}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME_BIN, args=ARGS)
        for dev, opts in DEVICES.items():
            for tname, fn in TASKS.items():
                ctx = await b.new_context(**opts)
                pg = await ctx.new_page()
                errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
                await pg.goto('http://127.0.0.1:8640/', wait_until='load')
                await pg.wait_for_timeout(9000)
                if dev not in results['devices']:
                    fs = await pg.evaluate(FIRST_SCREEN)
                    await pg.screenshot(path=OUT.replace('.json', f'_{dev}_first.png'))
                    results['devices'][dev] = fs
                log = []
                try: ok = bool(await fn(pg, dev, log))
                except Exception as e: ok = False; log.append({'error': str(e)[:200]})
                await pg.screenshot(path=OUT.replace('.json', f'_{dev}_{tname.split()[0]}_{tname.split()[-1]}.png'))
                done = [s for s in log if s.get('ok')]
                blocked = next((s for s in log if s.get('ok') is False), None)
                small = sum(1 for s in log if s.get('tooSmall'))
                for pname, budget in BUDGETS.items():
                    results['runs'].append({'device': dev, 'task': tname, 'persona': pname, 'budget': budget,
                        'actionsNeeded': len(done), 'success': ok and len(done) <= budget and (dev != 'phone' or small == 0 or pname in ('motivated','determined')),
                        'completedByScript': ok, 'smallTargets': small,
                        'blockedAt': blocked and {k: blocked.get(k) for k in ('sel','found','inView','hit','coveredBy','w','h')}, 'pageErrors': errs[:3]})
                await ctx.close()
        await b.close()
    json.dump(results, open(OUT, 'w'), indent=1)
    print(json.dumps(results['devices'], indent=1))
    for dev in DEVICES:
        for t in TASKS:
            rs = [r for r in results['runs'] if r['device']==dev and r['task']==t]
            print(f"{dev:8} {t:34} script={'PASS' if rs[0]['completedByScript'] else 'FAIL'} actions={rs[0]['actionsNeeded']:2} small={rs[0]['smallTargets']} personasPass={sum(r['success'] for r in rs)}/5 blocked={rs[0]['blockedAt']}")
    print('TOTAL', sum(r['success'] for r in results['runs']), '/', len(results['runs']))
asyncio.run(main())
