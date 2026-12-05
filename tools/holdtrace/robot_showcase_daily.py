import asyncio
import json
import os
import sys
from playwright.async_api import async_playwright

OUT_DIR = sys.argv[1] if len(sys.argv) > 1 else '/tmp/speedtac-wo3-proofs'
BASE_URL = sys.argv[2] if len(sys.argv) > 2 else 'http://127.0.0.1:8662'
os.makedirs(OUT_DIR, exist_ok=True)


async def press_slide(pg, box, start=42, travel=None, dur=420, drift=0, hold=200, steps=14):
    if travel is None:
        travel = (await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.info().needPx')) * 1.25
    x = box['x'] + box['width'] / 2
    y = box['y'] + start
    await pg.mouse.move(x, y)
    await pg.mouse.down()
    for i in range(1, steps + 1):
        u = i / steps
        await pg.mouse.move(x + drift * u, y + travel * u)
        await pg.wait_for_timeout(dur / steps)
    await pg.wait_for_timeout(hold)
    await pg.mouse.up()
    await pg.wait_for_timeout(70)


async def wait_pause(pg):
    for _ in range(260):
        if await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.info().inPause'):
            return
        await pg.wait_for_timeout(25)


async def wait_showcase_ready(pg):
    await pg.wait_for_function('Boolean(window.__SPEEDTAC_DEBUG__ && window.__SPEEDTAC_DEBUG__.dailyRun)', timeout=30000)
    await pg.wait_for_timeout(700)


async def run_playthrough(pg, skill='good', record=True, optic='red_dot', hr=115, save_shots=False, max_shots=None):
    if await pg.is_visible('#btn-door-daily'):
        await pg.click('#btn-door-daily')
        await pg.wait_for_timeout(450)

    if save_shots and optic == 'red_dot':
        await pg.screenshot(path=os.path.join(OUT_DIR, '02_daily_menu.png'))

    await pg.fill('#dr-nm', 'ROBOT ' + skill.upper())
    if record:
        await pg.click('#dr-goRec')
    else:
        await pg.click(f'#dr-pDiff [data-hr="{hr}"]')
        await pg.click(f'#dr-pOptic [data-optic="{optic}"]')
        await pg.click('#dr-goPrac')
    await pg.wait_for_timeout(500)

    box = await pg.locator('#dr-trig').bounding_box()
    assert box is not None, 'Trigger pad bounding box missing'

    # Zero phase (3 groups of 3)
    shot_zero_png = False
    while await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.G.mode') == 'zero':
        if await pg.evaluate('!!window.__SPEEDTAC_DEBUG__.dailyRun.S.pending'):
            if save_shots and optic == 'red_dot' and not shot_zero_png:
                await pg.screenshot(path=os.path.join(OUT_DIR, '03_zero_3d_group.png'))
                shot_zero_png = True
            await pg.click('#dr-zAdjust')
            await pg.wait_for_timeout(140)
            continue
        await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.S.aim = {x: 0, y: 0}')
        if skill == 'good':
            await wait_pause(pg)
            await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.S.breath.holding = true')
            await press_slide(pg, box, dur=500, hold=340)
            await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.S.breath.holding = false')
        else:
            await press_slide(pg, box, dur=220, hold=100, drift=12)
        await pg.wait_for_timeout(160)

    zero_info = await pg.evaluate('''(() => {
        const D = window.__SPEEDTAC_DEBUG__.dailyRun;
        return {
            t: Number((D.S.t - D.G.zeroT0).toFixed(2)),
            rounds: D.S.zero.roundsFired,
            clicksX: D.S.zero.clicksX,
            clicksY: D.S.zero.clicksY
        };
    })()''')
    print(f'[{skill}/{optic}] zero complete: {zero_info}', flush=True)

    # Run phase
    shots_taken = 0
    shot_run_png = False
    while await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.G.mode') == 'run':
        if max_shots is not None and shots_taken >= max_shots and shot_run_png:
            break
        t = await pg.evaluate('''(() => {
            const D = window.__SPEEDTAC_DEBUG__.dailyRun, G = D.G;
            const rt = D.S.t - G.t0;
            const ev = G.course.events.find((e) => rt >= e.upS && rt <= e.downS);
            if (!ev || G.rounds <= 0) return null;
            const tg = ev.targets.find((t) => !G.scored.has(t.id));
            return tg ? { x: tg.xMoa, y: tg.yMoa, m: tg.distanceM, size: ev.size, age: rt - ev.upS, rem: ev.downS - rt } : null;
        })()''')
        if not t:
            await pg.wait_for_timeout(35)
            continue

        # Ensure target is fully risen before aiming & taking proof shot
        if t['age'] < 0.16:
            await pg.wait_for_timeout(180)
        await pg.wait_for_timeout(160 if skill == 'good' else 420)

        off = {'x': 0, 'y': 0}
        if skill == 'good':
            await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.S.breath.holding = true')
            await pg.wait_for_timeout(160)
            off = await pg.evaluate('''(() => {
                const S = window.__SPEEDTAC_DEBUG__.dailyRun.S;
                const p = S.buf[S.buf.length - 1];
                return p ? { x: p.x - S.aim.x, y: p.y - S.aim.y } : { x: 0, y: 0 };
            })()''')
            hold_drop = ({250: 2.0, 300: 3.6}.get(t['m'], 0)) if optic == 'red_dot' else ({200: 1.45, 250: 3.0, 300: 4.7}.get(t['m'], 0))
            await pg.evaluate(
                '(a) => { const D = window.__SPEEDTAC_DEBUG__.dailyRun; D.S.aim = { x: a.x + a.e * (Math.random() - 0.5), y: a.y + a.e * (Math.random() - 0.5) }; D.S.aimVel = 0; }',
                {'x': t['x'] - off['x'], 'y': t['y'] - off['y'] + hold_drop, 'e': 1.2}
            )
            if save_shots and not shot_run_png and shots_taken >= 1:
                still_up = await pg.evaluate('''(() => {
                    const D = window.__SPEEDTAC_DEBUG__.dailyRun, G = D.G, rt = D.S.t - G.t0;
                    const ev = G.course.events.find((e) => rt >= e.upS + 0.18 && rt <= e.downS - 0.35);
                    return Boolean(ev && ev.targets.some((tg) => !G.down.has(tg.id)));
                })()''')
                if still_up:
                    await pg.wait_for_timeout(80)
                    fname = '06_run_4x_chevron.png' if optic == 'chevron_bdc' else '04_run_3d_reddot.png'
                    await pg.screenshot(path=os.path.join(OUT_DIR, fname))
                    shot_run_png = True
                    print(f'[{skill}/{optic}] captured {fname}', flush=True)
            await press_slide(pg, box, dur=380, hold=160, steps=12, drift=0)
            await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.S.breath.holding = false')
            await pg.wait_for_timeout(40)
        else:
            await pg.evaluate(
                '(a) => { const D = window.__SPEEDTAC_DEBUG__.dailyRun; D.S.aim = { x: a.x + a.e * (Math.random() - 0.5), y: a.y + a.e * (Math.random() - 0.5) }; }',
                {'x': t['x'], 'y': t['y'], 'e': 8.5}
            )
            await press_slide(pg, box, dur=170, hold=60, steps=10, drift=16)

        shots_taken += 1
        if shots_taken % 10 == 0:
            print(f'[{skill}/{optic}] shots_taken={shots_taken}', flush=True)

    if max_shots is not None:
        return zero_info, {'shots_taken': shots_taken}

    await pg.wait_for_timeout(500)
    if save_shots and optic == 'red_dot':
        await pg.screenshot(path=os.path.join(OUT_DIR, '05_result_card.png'))

    res = await pg.evaluate('''(() => {
        const D = window.__SPEEDTAC_DEBUG__.dailyRun;
        const r = D.G.result;
        const ac = D._getAudioContext();
        return {
            score: r.score,
            hits: r.hits,
            of: r.of,
            center: r.centerHits,
            edge: r.edgeHits,
            pairs: r.pairsCleared,
            triples: r.triplesCleared,
            bonus: r.speedBonus,
            rounds: r.roundsFired,
            code: r.code,
            audioState: ac ? ac.state : 'none',
            sfxLoaded: Object.keys(D._sfxBuf || {}),
        };
    })()''')
    return zero_info, res


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(
            args=[
                '--use-gl=angle',
                '--use-angle=swiftshader',
                '--enable-unsafe-swiftshader',
                '--ignore-gpu-blocklist',
                '--no-sandbox',
            ]
        )
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True)
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERROR: ' + str(e)))
        pg.on('console', lambda m: errs.append('CONSOLE: ' + m.text) if m.type == 'error' else None)
        pg.on('requestfailed', lambda r: errs.append('REQFAIL: ' + r.url))

        # 1. Doors screen on 390x844
        await pg.goto(f'{BASE_URL}/?seed=7&doors=1', wait_until='load')
        await wait_showcase_ready(pg)
        await pg.screenshot(path=os.path.join(OUT_DIR, '01_doors_mobile.png'))
        assert await pg.is_visible('#btn-cin-scopecam') and await pg.is_visible('#btn-door-daily')

        # 2. Careful Record Run (Hard, 115 BPM, Red Dot)
        z_good, r_good = await run_playthrough(pg, skill='good', record=True, optic='red_dot', hr=115, save_shots=True)
        print('GOOD RECORD:', json.dumps({'zero': z_good, 'result': r_good}), flush=True)
        assert r_good['rounds'] == 40, f"Expected 40 rounds fired, got {r_good['rounds']}"

        await pg.click('#dr-dMenu')
        await pg.wait_for_timeout(200)
        rec_disabled = await pg.evaluate('document.getElementById("dr-goRec").disabled')
        assert rec_disabled, 'Expected Record run button disabled after today record run'
        print('REC DISABLED AFTER RUN:', rec_disabled, flush=True)

        # 3. Sloppy Practice Run (Hard, 115 BPM, Red Dot)
        z_sloppy, r_sloppy = await run_playthrough(pg, skill='sloppy', record=False, optic='red_dot', hr=115, save_shots=False)
        print('SLOPPY PRACTICE (HARD 115):', json.dumps({'zero': z_sloppy, 'result': r_sloppy}), flush=True)
        assert r_good['score'] > r_sloppy['score'], f"Careful ({r_good['score']}) must out-score sloppy ({r_sloppy['score']})!"

        # 4. 4x Chevron Both-Eyes-Open Practice Run (verify zero + 4x tube screenshot)
        await pg.click('#dr-dMenu')
        await pg.wait_for_timeout(200)
        z_4x, r_4x = await run_playthrough(pg, skill='good', record=False, optic='chevron_bdc', hr=95, save_shots=True, max_shots=5)
        print('4X CHEVRON CHECK:', json.dumps({'zero': z_4x, 'run': r_4x}), flush=True)

        # 5. Challenge Link (?beat=1240&by=CARL) check
        await pg.goto(f'{BASE_URL}/?beat=1240&by=CARL', wait_until='load')
        await wait_showcase_ready(pg)
        chall_text = await pg.inner_text('#dr-mChall')
        print('CHALLENGE BANNER:', chall_text, flush=True)
        assert 'Beat CARL: 1240' in chall_text

        print('ERRORS:', json.dumps(errs), flush=True)
        assert len(errs) == 0, f'Console/Page errors occurred: {errs}'
        await b.close()


asyncio.run(main())
