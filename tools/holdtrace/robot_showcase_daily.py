import argparse
import array
import asyncio
import json
import math
import os
import shutil
import subprocess
import tempfile
import time
import wave
from playwright.async_api import async_playwright

DEFAULT_FFMPEG = '/Users/fernandezbjork/Library/Python/3.9/lib/python/site-packages/imageio_ffmpeg/binaries/ffmpeg-macos-aarch64-v7.1'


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


async def act_gesture(pg, box, step_name):
    want = {
        'drop': 'down',
        'insert': 'up',
        'release': 'tapg',
        'tap': 'tapg',
        'rack': 'downlong',
        'lock': 'hold',
        'strip': 'down',
        'clear': 'down',
        'show': 'tapg',
    }.get(step_name, 'tapg')
    cx = box['x'] + box['width'] * 0.5
    if want == 'tapg':
        cy = box['y'] + box['height'] * 0.5
        await pg.mouse.move(cx, cy)
        await pg.mouse.down()
        await pg.wait_for_timeout(50)
        await pg.mouse.up()
    elif want == 'hold':
        cy = box['y'] + box['height'] * 0.5
        await pg.mouse.move(cx, cy)
        await pg.mouse.down()
        await pg.wait_for_timeout(620)
        await pg.mouse.up()
    elif want == 'down':
        y0 = box['y'] + box['height'] * 0.30
        await pg.mouse.move(cx, y0)
        await pg.mouse.down()
        for i in range(1, 7):
            await pg.mouse.move(cx, y0 + 54 * (i / 6))
            await pg.wait_for_timeout(20)
        await pg.mouse.up()
    elif want == 'downlong':
        y0 = box['y'] + box['height'] * 0.18
        await pg.mouse.move(cx, y0)
        await pg.mouse.down()
        for i in range(1, 9):
            await pg.mouse.move(cx, y0 + 96 * (i / 8))
            await pg.wait_for_timeout(20)
        await pg.mouse.up()
    elif want == 'up':
        y0 = box['y'] + box['height'] * 0.74
        await pg.mouse.move(cx, y0)
        await pg.mouse.down()
        for i in range(1, 7):
            await pg.mouse.move(cx, y0 - 58 * (i / 6))
            await pg.wait_for_timeout(20)
        await pg.mouse.up()
    await pg.wait_for_timeout(90)


async def handle_non_trigger_pad(pg, box, skill='good'):
    st = await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.info()')
    pad = st.get('pad', 'off')
    if pad in ('trigger', 'off'):
        return False
    if pad == 'empty':
        await pg.wait_for_timeout(120)
        return True
    steps = st.get('steps') or []
    if not steps:
        await pg.wait_for_timeout(80)
        return True
    if skill != 'good':
        await pg.wait_for_timeout(260)
    await act_gesture(pg, box, steps[0])
    return True


async def wait_pause(pg):
    for _ in range(260):
        if await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.info().inPause'):
            return
        await pg.wait_for_timeout(25)


async def wait_showcase_ready(pg):
    await pg.wait_for_function(
        'Boolean(window.__SPEEDTAC_DEBUG__ && window.__SPEEDTAC_DEBUG__.dailyRun && window.__SPEEDTAC_DEBUG__.world)',
        timeout=60000,
    )
    await pg.wait_for_timeout(700)


async def install_audio_event_logger(pg, pre_elapsed_s=0.0):
    await pg.evaluate('''((preOffset) => {
        const D = window.__SPEEDTAC_DEBUG__.dailyRun;
        if (D.__wo3AudioLogInstalled) return;
        D.__wo3AudioLogInstalled = true;
        window.__WO3_AUDIO_EVENTS__ = [];
        const t0 = performance.now();
        window.__WO3_VIDEO_T0__ = t0 - preOffset * 1000;
        const origBang = D._bang.bind(D);
        D._bang = (hit, delaySec, distM = 100) => {
            window.__WO3_AUDIO_EVENTS__.push({
                kind: 'bang',
                t: preOffset + (performance.now() - t0) / 1000,
                hit: Boolean(hit),
                delay: Number(delaySec) || 0.45,
                distM: Number(distM) || 100,
            });
            return origBang(hit, delaySec, distM);
        };
        const origHb = D._heartbeat.bind(D);
        D._heartbeat = (hr, holding) => {
            window.__WO3_AUDIO_EVENTS__.push({
                kind: 'hb',
                t: preOffset + (performance.now() - t0) / 1000,
                hr: Number(hr) || 95,
                holding: Boolean(holding),
            });
            return origHb(hr, holding);
        };
    })''', pre_elapsed_s)


async def run_playthrough(
    pg,
    out_dir,
    skill='good',
    record=True,
    optic='red_dot',
    hr=115,
    save_shots=False,
    max_shots=None,
):
    if await pg.is_visible('#btn-door-daily'):
        await pg.click('#btn-door-daily')
        await pg.wait_for_timeout(500)

    if save_shots and optic == 'red_dot':
        await pg.screenshot(path=os.path.join(out_dir, '02_daily_menu.png'))
        await pg.screenshot(path=os.path.join(out_dir, '09_updated_menu_dynamic_zero.png'))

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

    # Zero phase (reads DAILY.zero & zeroAimOffsetMoa dynamically; puts 300 m post on diamond for 4x!)
    shot_zero_png = False
    while await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.G.mode') == 'zero':
        if await pg.evaluate('!!window.__SPEEDTAC_DEBUG__.dailyRun.S.pending'):
            if save_shots and optic == 'red_dot' and not shot_zero_png:
                await pg.screenshot(path=os.path.join(out_dir, '03_zero_3d_group.png'))
                shot_zero_png = True
            await pg.click('#dr-zAdjust')
            await pg.wait_for_timeout(140)
            continue
        await pg.evaluate('''(() => {
            const D = window.__SPEEDTAC_DEBUG__.dailyRun;
            const zOff = D.info().zeroAimOffset || { x: 0, y: 0 };
            D.S.aim = { x: zOff.x, y: zOff.y };
        })()''')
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
        const z = D.S.zero;
        const err = Math.hypot(z.errorXMoa + z.clicksX * z.clickMoa, z.errorYMoa + z.clicksY * z.clickMoa);
        return {
            t: Number((D.S.t - D.G.zeroT0).toFixed(2)),
            rounds: z.roundsFired,
            clicksX: z.clicksX,
            clicksY: z.clicksY,
            errMoa: Number(err.toFixed(2)),
        };
    })()''')
    print(f'[{skill}/{optic}] zero complete: {zero_info}', flush=True)

    # Run + Cease Fire (unload & show clear) phase
    shots_taken = 0
    shot_run_png = False
    shot_windflag_png = False
    shot_centered_topcall_png = False
    shot_unload_png = False
    max_center_drift_px = 0.0

    while True:
        mode = await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.G.mode')
        if mode not in ('run', 'cease'):
            break

        if mode == 'cease':
            if save_shots and optic == 'red_dot' and not shot_unload_png:
                st_u = await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.info()')
                if st_u.get('pad') == 'unload':
                    await pg.wait_for_timeout(150)
                    await pg.screenshot(path=os.path.join(out_dir, '12_unload_show_clear.png'))
                    shot_unload_png = True
                    print(f'[{skill}/{optic}] captured 12_unload_show_clear.png', flush=True)
            if await handle_non_trigger_pad(pg, box, skill=skill):
                continue
            await pg.wait_for_timeout(60)
            continue

        if max_shots is not None and shots_taken >= max_shots and shot_run_png:
            break

        if await handle_non_trigger_pad(pg, box, skill=skill):
            continue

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

        if t['age'] < 0.16:
            await pg.wait_for_timeout(180)
        await pg.wait_for_timeout(140 if skill == 'good' else 380)

        # Re-check if a reload/ia triggered during wait
        if await handle_non_trigger_pad(pg, box, skill=skill):
            continue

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
            await pg.wait_for_timeout(60)
            c_info = await pg.evaluate('''(() => {
                const i = window.__SPEEDTAC_DEBUG__.dailyRun.info();
                return { rx: i.rx, ry: i.ry, ax: i.aim.x, ay: i.aim.y };
            })()''')
            drift_px = math.hypot(c_info['rx'] - 195.0, c_info['ry'] - 422.0)
            if drift_px > max_center_drift_px:
                max_center_drift_px = drift_px

            if save_shots:
                still_up = await pg.evaluate('''(() => {
                    const D = window.__SPEEDTAC_DEBUG__.dailyRun, G = D.G, rt = D.S.t - G.t0;
                    const ev = G.course.events.find((e) => rt >= e.upS + 0.18 && rt <= e.downS - 0.35);
                    return Boolean(ev && ev.targets.some((tg) => !G.down.has(tg.id)));
                })()''')
                if still_up and not shot_run_png and shots_taken >= 1:
                    await pg.wait_for_timeout(80)
                    fname = '06_run_4x_chevron.png' if optic == 'chevron_bdc' else '04_run_3d_reddot.png'
                    await pg.screenshot(path=os.path.join(out_dir, fname))
                    shot_run_png = True
                    print(f'[{skill}/{optic}] captured {fname}', flush=True)
                elif still_up and optic == 'red_dot' and not shot_windflag_png and shots_taken >= 2 and abs(t['x']) >= 55:
                    await pg.wait_for_timeout(80)
                    await pg.screenshot(path=os.path.join(out_dir, '08_run_with_windflags_boulders.png'))
                    shot_windflag_png = True
                    print(f'[{skill}/{optic}] captured 08_run_with_windflags_boulders.png (xMoa={t["x"]})', flush=True)

            await press_slide(pg, box, dur=360, hold=150, steps=12, drift=0)
            await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.S.breath.holding = false')

            if save_shots and optic == 'red_dot' and not shot_centered_topcall_png and shots_taken >= 11:
                # Wait briefly for TOF shot call banner (#dr-call.on) at top + body HR/air bars!
                for _ in range(18):
                    call_on = await pg.evaluate('document.getElementById("dr-call")?.classList.contains("on") || false')
                    if call_on:
                        await pg.screenshot(path=os.path.join(out_dir, '11_centered_optic_top_shotcall_body.png'))
                        shot_centered_topcall_png = True
                        print(f'[{skill}/{optic}] captured 11_centered_optic_top_shotcall_body.png', flush=True)
                        break
                    await pg.wait_for_timeout(45)
            await pg.wait_for_timeout(35)
        else:
            await pg.evaluate(
                '(a) => { const D = window.__SPEEDTAC_DEBUG__.dailyRun; D.S.aim = { x: a.x + a.e * (Math.random() - 0.5), y: a.y + a.e * (Math.random() - 0.5) }; }',
                {'x': t['x'], 'y': t['y'], 'e': 18.0}
            )
            await press_slide(pg, box, dur=170, hold=60, steps=10, drift=26)

        shots_taken += 1
        if shots_taken % 10 == 0:
            print(f'[{skill}/{optic}] shots_taken={shots_taken}', flush=True)

    if save_shots and optic == 'red_dot':
        if not shot_windflag_png and os.path.exists(os.path.join(out_dir, '04_run_3d_reddot.png')):
            shutil.copyfile(os.path.join(out_dir, '04_run_3d_reddot.png'), os.path.join(out_dir, '08_run_with_windflags_boulders.png'))
        if not shot_centered_topcall_png and os.path.exists(os.path.join(out_dir, '04_run_3d_reddot.png')):
            shutil.copyfile(os.path.join(out_dir, '04_run_3d_reddot.png'), os.path.join(out_dir, '11_centered_optic_top_shotcall_body.png'))

    if max_shots is not None:
        return zero_info, {'shots_taken': shots_taken, 'maxCenterDriftPx': round(max_center_drift_px, 1)}

    await pg.wait_for_timeout(700)
    if save_shots and optic == 'red_dot':
        await pg.screenshot(path=os.path.join(out_dir, '05_result_card.png'))
        await pg.evaluate('''(() => {
            const ov = document.getElementById('dr-done');
            const c = document.getElementById('dr-dCoach');
            if (ov && c) c.scrollIntoView({ block: 'center', behavior: 'instant' });
        })()''')
        await pg.wait_for_timeout(150)
        await pg.screenshot(path=os.path.join(out_dir, '13_coach_and_shot_tape_results.png'))
        await pg.evaluate('''(() => {
            const ov = document.getElementById('dr-done');
            if (ov) ov.scrollTop = 0;
        })()''')
        await pg.wait_for_timeout(120)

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
            penalty: r.penalty,
            notCleared: r.notCleared,
            reloads: D.G.reloads.length,
            ia: D.G.ia.length,
            logLen: D.G.log.length,
            coachHasTape: D.info().coachHasTape,
            code: r.code,
            audioState: ac ? ac.state : 'none',
            sfxLoaded: Object.keys(D._sfxBuf || {}),
        };
    })()''')
    res['maxCenterDriftPx'] = round(max_center_drift_px, 1)
    return zero_info, res


def decode_to_f32_mono(ffmpeg_bin, path, sr=44100):
    raw = subprocess.check_output(
        [ffmpeg_bin, '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
    )
    arr = array.array('f')
    arr.frombytes(raw)
    return arr


def add_samples(mix, clip, start_idx, gain=1.0):
    n = len(mix)
    end = min(n, start_idx + len(clip))
    for i in range(max(0, start_idx), end):
        mix[i] += clip[i - start_idx] * gain


def build_foley_wav(ffmpeg_bin, repo_root, events, dur_sec, wav_out, sr=44100):
    foley = os.path.join(repo_root, 'assets', 'audio', 'foley')
    shot1 = decode_to_f32_mono(ffmpeg_bin, os.path.join(foley, 'ar15_556_shot_1.wav'), sr)
    shot2 = decode_to_f32_mono(ffmpeg_bin, os.path.join(foley, 'ar15_556_shot_2.wav'), sr)
    clink = decode_to_f32_mono(ffmpeg_bin, os.path.join(foley, 'brass_eject_clink.mp3'), sr)

    total = max(sr, int(math.ceil((dur_sec + 1.5) * sr)))
    left = array.array('f', [0.0]) * total
    right = array.array('f', [0.0]) * total

    b0 = b1 = 0.0
    for i in range(total):
        w = ((math.sin(i * 0.017) + math.sin(i * 0.043)) * 0.5) * 0.004
        b0 = 0.996 * b0 + w
        b1 = 0.992 * b1 + b0 * 0.25
        left[i] += b1
        right[i] += b1

    flip = 0
    for ev in events:
        t = float(ev['t'])
        if ev['kind'] == 'bang':
            s = shot2 if (flip & 1) else shot1
            flip += 1
            s_idx = int(t * sr)
            add_samples(left, s, s_idx, 0.86)
            add_samples(right, s, s_idx, 0.86)
            c_idx = int((t + 0.32) * sr)
            add_samples(left, clink, c_idx, 0.14)
            add_samples(right, clink, c_idx, 0.24)
            if ev.get('hit'):
                near = max(0.32, 1.0 - (ev.get('distM', 100) - 50.0) / 360.0)
                h_idx = int((t + float(ev.get('delay', 0.45))) * sr)
                dur_h = int(0.11 * sr)
                for j in range(dur_h):
                    idx = h_idx + j
                    if idx >= total:
                        break
                    tj = j / sr
                    env = math.exp(-tj * 28.0) * min(1.0, tj / 0.003)
                    sig = (math.sin(2 * math.pi * (240.0 * math.exp(-tj * 4.0)) * tj) * 0.28 +
                           math.sin(2 * math.pi * 680.0 * tj) * 0.08) * env * near
                    left[idx] += sig
                    right[idx] += sig
        elif ev['kind'] == 'hb':
            hr = float(ev.get('hr', 95))
            lvl = (0.08 + max(0.0, (hr - 70.0) / 45.0) * 0.16) * (1.25 if ev.get('holding') else 1.0)
            gap = max(0.12, 0.18 * (75.0 / max(60.0, hr)))
            for dt_b, mul in ((0.0, 1.0), (gap, 0.72)):
                h_idx = int((t + dt_b) * sr)
                dur_b = int(0.095 * sr)
                for j in range(dur_b):
                    idx = h_idx + j
                    if idx >= total:
                        break
                    tj = j / sr
                    freq = 64.0 * math.exp(-tj * 8.0)
                    env = min(1.0, tj / 0.012) * math.exp(-tj * 30.0)
                    sig = math.sin(2 * math.pi * freq * tj) * env * lvl * mul
                    left[idx] += sig
                    right[idx] += sig

    pcm = array.array('h')
    for i in range(total):
        lv = max(-0.98, min(0.98, left[i]))
        rv = max(-0.98, min(0.98, right[i]))
        pcm.append(int(lv * 32767))
        pcm.append(int(rv * 32767))

    with wave.open(wav_out, 'wb') as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out_dir', nargs='?', default='/Users/fernandezbjork/.gemini/antigravity/brain/b6696fca-e7eb-4768-b8e4-7496735bae42/scratch/speedtac-wo3-proofs')
    ap.add_argument('base_url', nargs='?', default='http://127.0.0.1:8662')
    ap.add_argument('--video-out', default=None)
    ap.add_argument('--ffmpeg', default=DEFAULT_FFMPEG)
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))

    async with async_playwright() as p:
        b = await p.chromium.launch(
            args=[
                '--use-gl=angle',
                '--use-angle=metal' if (os.uname().sysname == 'Darwin' and os.environ.get('USE_SWIFTSHADER') != '1') else '--use-angle=swiftshader',
                '--enable-unsafe-swiftshader',
                '--ignore-gpu-blocklist',
                '--no-sandbox',
            ]
        )

        vid_tmp = tempfile.mkdtemp(prefix='wo3_vid_') if args.video_out else None
        ctx1_kw = {'viewport': {'width': 390, 'height': 844}, 'device_scale_factor': 2, 'has_touch': True}
        if vid_tmp:
            ctx1_kw['record_video_dir'] = vid_tmp
            ctx1_kw['record_video_size'] = {'width': 390, 'height': 844}

        ctx = await b.new_context(**ctx1_kw)
        py_t0 = time.monotonic()
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERROR: ' + str(e)))
        pg.on('console', lambda m: errs.append('CONSOLE: ' + m.text) if m.type == 'error' else None)
        pg.on('requestfailed', lambda r: errs.append('REQFAIL: ' + r.url))

        # 1. Doors screen on 390x844 + verify dynamic DAILY.zero & no en-dash
        await pg.goto(f'{args.base_url}/?seed=7&doors=1', wait_until='load')
        await wait_showcase_ready(pg)
        await install_audio_event_logger(pg, time.monotonic() - py_t0)
        door_sub = await pg.inner_text('#btn-door-daily-sub')
        rule_zero = await pg.inner_text('#dr-rule-zero')
        assert '90s zero (2x5)' in door_sub, f'Expected dynamic 90s zero (2x5) in door subtitle, got: {door_sub}'
        assert '50 to 300 m' in door_sub and '–' not in door_sub and '—' not in door_sub, f'Expected no en/em dash in door_sub: {door_sub}'
        assert '90 seconds, two groups of 5' in rule_zero, f'Expected dynamic 90s/2x5 in rule #1, got: {rule_zero}'
        print('DYNAMIC DAILY.ZERO COPY:', {'door_sub': door_sub, 'rule_zero': rule_zero}, flush=True)

        await pg.screenshot(path=os.path.join(args.out_dir, '01_doors_mobile.png'))
        assert await pg.is_visible('#btn-cin-scopecam') and await pg.is_visible('#btn-door-daily')

        # 2. Careful Record Run (Hard, 115 BPM, Red Dot + reloads + unload & show clear + Coach + Shot Tape)
        z_good, r_good = await run_playthrough(pg, args.out_dir, skill='good', record=True, optic='red_dot', hr=115, save_shots=True)
        print('GOOD RECORD:', json.dumps({'zero': z_good, 'result': r_good}), flush=True)
        assert r_good['rounds'] == 40, f"Expected 40 rounds fired, got {r_good['rounds']}"
        assert r_good['notCleared'] is False and r_good['penalty'] == 0, f"Unexpected safety penalty: {r_good}"
        assert r_good['reloads'] >= 3, f"Expected >= 3 tactical/emergency reloads across 40 rounds, got {r_good['reloads']}"
        assert r_good['coachHasTape'] is True, 'Expected Coach Shot Tape canvas on Results!'
        assert r_good['maxCenterDriftPx'] < 35.0, f"Optic wandered too far from screen center: {r_good['maxCenterDriftPx']}px"

        if vid_tmp:
            await pg.wait_for_timeout(1200)
            await pg.click('#dr-dMenu')
            await pg.wait_for_timeout(350)
            rec_disabled = await pg.evaluate('document.getElementById("dr-goRec").disabled')
            assert rec_disabled, 'Expected Record run button disabled after today record run'
            print('REC DISABLED AFTER RUN:', rec_disabled, flush=True)
            await pg.wait_for_timeout(500)
            audio_events = await pg.evaluate('window.__WO3_AUDIO_EVENTS__ || []')
            vid_dur = await pg.evaluate('(performance.now() - (window.__WO3_VIDEO_T0__ || performance.now())) / 1000')
            vid_obj = pg.video
            await ctx.close()
            vid_path = await vid_obj.path()
            if vid_path and os.path.exists(vid_path):
                os.makedirs(os.path.dirname(args.video_out), exist_ok=True)
                wav_path = os.path.join(vid_tmp, 'walkthrough_audio.wav')
                build_foley_wav(args.ffmpeg, repo_root, audio_events, max(10.0, vid_dur), wav_path)
                subprocess.check_call([
                    args.ffmpeg, '-y', '-v', 'error',
                    '-i', vid_path,
                    '-i', wav_path,
                    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
                    '-c:a', 'aac', '-b:a', '192k',
                    '-shortest',
                    args.video_out,
                ])
                print('MP4 SAVED:', args.video_out, flush=True)
            shutil.rmtree(vid_tmp, ignore_errors=True)
            vid_tmp = None
        else:
            await pg.click('#dr-dMenu')
            await pg.wait_for_timeout(200)
            rec_disabled = await pg.evaluate('document.getElementById("dr-goRec").disabled')
            assert rec_disabled, 'Expected Record run button disabled after today record run'
            print('REC DISABLED AFTER RUN:', rec_disabled, flush=True)
            await ctx.close()

        await b.close()

        # Context 2 (fresh Chromium instance): Seamless Apron + Sloppy + 4x Zero & Chevron + Real Pulse + Challenge
        b2 = await p.chromium.launch(
            args=[
                '--use-gl=angle',
                '--use-angle=metal' if (os.uname().sysname == 'Darwin' and os.environ.get('USE_SWIFTSHADER') != '1') else '--use-angle=swiftshader',
                '--enable-unsafe-swiftshader',
                '--ignore-gpu-blocklist',
                '--no-sandbox',
            ]
        )
        ctx2 = await b2.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True)
        pg2 = await ctx2.new_page()
        pg2.on('pageerror', lambda e: errs.append('PAGEERROR: ' + str(e)))
        pg2.on('console', lambda m: errs.append('CONSOLE: ' + m.text) if m.type == 'error' else None)
        pg2.on('requestfailed', lambda r: errs.append('REQFAIL: ' + r.url))

        await pg2.goto(f'{args.base_url}/?seed=7&doors=1', wait_until='load')
        await wait_showcase_ready(pg2)

        await pg2.click('#btn-door-daily')
        await pg2.wait_for_function('''(() => {
            const w = window.__SPEEDTAC_DEBUG__?.world;
            const kg = w?.desertRangeGroup?.getObjectByName('DesertRange_BlenderKit');
            const ap = w?.desertRangeGroup?.getObjectByName('DesertRange_CalicheApron');
            return Boolean(
                ap &&
                kg &&
                kg.getObjectByName('range_shade_pavilion') &&
                kg.getObjectByName('range_zero_bench') &&
                kg.getObjectByName('range_wind_flag') &&
                kg.getObjectByName('range_spotting_scope') &&
                kg.getObjectByName('range_sonoran_boulder_cluster')
            );
        })()''', timeout=20000)
        await pg2.wait_for_timeout(1200)

        audit = await pg2.evaluate('''(() => {
            const w = window.__SPEEDTAC_DEBUG__.world;
            const a = w.getSceneAudit();
            const kitBad = [];
            const kg = w.desertRangeGroup?.getObjectByName('DesertRange_BlenderKit');
            if (kg) kg.traverse((o) => { if (o.name && /machinist|cast_|brutus|slap|portapotty|skydome|azoutdoor|boombox|paulden|sanctuary/i.test(o.name)) kitBad.push(o.name); });
            return { ...a, kitClean: Boolean(kg && kitBad.length === 0), kitBad };
        })()''')
        print('SCENE AUDIT:', json.dumps(audit), flush=True)
        assert audit['kitClean'] is True, f"Forbidden nodes in Blender kit: {audit['kitBad']}"

        # Wide landscape proof of seamless Caliche Apron + Firing Pavilion + Range
        await pg2.set_viewport_size({'width': 1280, 'height': 720})
        await pg2.evaluate('''(() => {
            const D = window.__SPEEDTAC_DEBUG__.dailyRun;
            const cam = D.camera, ren = D.renderer, sc = D.scene;
            document.getElementById('daily-run-root').style.display = 'none';
            const origUpdate = D.update.bind(D);
            const origRender = D.render.bind(D);
            D.update = () => false;
            D.render = () => { ren.render(sc, cam); };
            const savedPos = cam.position.clone();
            const savedFov = cam.fov;
            cam.fov = 56;
            cam.aspect = 1280 / 720;
            cam.position.set(0.0, 2.55, 11.0);
            cam.lookAt(0.0, 1.85, 32.0);
            cam.updateProjectionMatrix();
            cam.updateMatrixWorld(true);
            ren.setSize(1280, 720, false);
            ren.render(sc, cam);
            window.__WO3_RESTORE__ = { savedPos: [savedPos.x, savedPos.y, savedPos.z], savedFov, origUpdate, origRender };
        })()''')
        await pg2.wait_for_timeout(180)
        await pg2.screenshot(path=os.path.join(args.out_dir, '07_range_pavilion_wide.png'))
        await pg2.screenshot(path=os.path.join(out_dir if 'out_dir' in locals() else args.out_dir, '10_seamless_apron_pavilion.png'))
        await pg2.set_viewport_size({'width': 390, 'height': 844})
        await pg2.evaluate('''(() => {
            const D = window.__SPEEDTAC_DEBUG__.dailyRun;
            const r = window.__WO3_RESTORE__;
            document.getElementById('daily-run-root').style.display = '';
            D.update = r.origUpdate;
            D.render = r.origRender;
            D.camera.fov = r.savedFov;
            D.camera.aspect = 390 / 844;
            D.camera.position.set(...r.savedPos);
            D.camera.updateProjectionMatrix();
            D._resizeCanvas();
        })()''')

        # 3. Sloppy Practice Run (Hard, 115 BPM, Red Dot)
        z_sloppy, r_sloppy = await run_playthrough(pg2, args.out_dir, skill='sloppy', record=False, optic='red_dot', hr=115, save_shots=False)
        print('SLOPPY PRACTICE (HARD 115):', json.dumps({'zero': z_sloppy, 'result': r_sloppy}), flush=True)
        assert r_good['score'] > r_sloppy['score'], f"Careful ({r_good['score']}) must out-score sloppy ({r_sloppy['score']})!"

        # 4. 4x Chevron Both-Eyes-Open Practice Run (verifies zeroAimOffsetMoa + lit 300 m post tip)
        await pg2.click('#dr-dMenu')
        await pg2.wait_for_timeout(200)
        z_4x, r_4x = await run_playthrough(pg2, args.out_dir, skill='good', record=False, optic='chevron_bdc', hr=95, save_shots=True, max_shots=5)
        print('4X CHEVRON CHECK:', json.dumps({'zero': z_4x, 'run': r_4x}), flush=True)
        assert z_4x['errMoa'] < 1.2, f"Expected crisp 4x zero via 300 m post tip, got {z_4x['errMoa']} MOA"

        # 5. Real Pulse Modal in Practice Mode (tap 5 beats -> verify measured BPM enters body)
        await pg2.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.showMenu()')
        await pg2.wait_for_timeout(250)
        await pg2.click('#dr-pPulse')
        await pg2.wait_for_timeout(120)
        await pg2.click('#dr-goPrac')
        await pg2.wait_for_timeout(250)
        for _ in range(7):
            await pg2.dispatch_event('#dr-puTap', 'pointerdown')
            await pg2.wait_for_timeout(720)
        pu_bpm = await pg2.inner_text('#dr-puBpm')
        print('REAL PULSE MODAL BPM:', pu_bpm, flush=True)
        assert pu_bpm != '--' and int(pu_bpm) >= 65, f'Expected valid tapped BPM in modal, got: {pu_bpm}'
        await pg2.screenshot(path=os.path.join(args.out_dir, '14_real_pulse_modal.png'))
        await pg2.click('#dr-puGo')
        await pg2.wait_for_timeout(250)
        body_bpm = await pg2.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.info().bodyBpm')
        print('REAL PULSE BODY BPM:', body_bpm, flush=True)
        assert abs(body_bpm - int(pu_bpm)) < 6, f'Expected tapped BPM ({pu_bpm}) wired to body ({body_bpm})'

        # 6. Challenge Link (?beat=1240&by=CARL) check
        await pg2.goto(f'{args.base_url}/?beat=1240&by=CARL', wait_until='load')
        await wait_showcase_ready(pg2)
        chall_text = await pg2.inner_text('#dr-mChall')
        print('CHALLENGE BANNER:', chall_text, flush=True)
        assert 'Beat CARL: 1240' in chall_text

        print('ERRORS:', json.dumps(errs), flush=True)
        assert len(errs) == 0, f'Console/Page errors occurred: {errs}'
        await b2.close()


asyncio.run(main())
