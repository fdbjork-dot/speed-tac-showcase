# Panel gate for the Trigger Lab. Robot thumbs and hard measurements on a 390x844 phone.
# usage: panel_gate.py <bar 0-100> <out.json>     (serve the lab on 127.0.0.1:8651 first)
# GO = no blockers AND every seat at or above the bar. The seats are measurement proxies, not people.
import asyncio, json, os, sys, re
from playwright.async_api import async_playwright
BAR = float(sys.argv[1]); OUT = sys.argv[2]; LEVEL = int(sys.argv[3]) if len(sys.argv) > 3 else 0
LAB_URL = os.environ.get('LAB_URL', 'http://127.0.0.1:8651/index.html')
def lin(v, bad, good): return max(0.0, min(100.0, (v - bad) / (good - bad) * 100.0))
JARGON = ['MOA', 'zero', 'group', 'click', 'hold', 'press', 'follow-through', 'pause', 'prone', 'two-stage', 'boresight', 'sight']

async def press(pg, box, start=60, travel=None, dur=900, drift=0, hold=550, shape=None, steps=26, cancel=False):
    if travel is None: travel = (await pg.evaluate('window.__LAB.info().needPx')) * 1.2
    x = box['x'] + box['width'] / 2; y = box['y'] + start
    await pg.mouse.move(x, y); await pg.mouse.down()
    for i in range(1, steps + 1):
        u = i / steps; f = shape(u) if shape else u
        await pg.mouse.move(x + drift * u, y + travel * f); await pg.wait_for_timeout(dur / steps)
    await pg.wait_for_timeout(hold)
    await pg.mouse.up(); await pg.wait_for_timeout(120)
info = lambda pg: pg.evaluate('window.__LAB.info()')
async def wait_pause(pg):
    for _ in range(400):
        if (await info(pg))['inPause']: return
        await pg.wait_for_timeout(25)
async def fresh(b, vw=390, vh=844):
    pg = await b.new_page(viewport={'width': vw, 'height': vh}, device_scale_factor=2, has_touch=False)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(f'{LAB_URL}?seed=11'); await pg.wait_for_timeout(700)
    return pg, errs
async def lane(pg, l): await pg.evaluate("(l)=>window.__LAB.setLane(l)", l); await pg.wait_for_timeout(150)
async def set_trig(pg, t):
    await pg.evaluate("""(t)=>{const s=document.getElementById('selTrig'); s.value=t; s.dispatchEvent(new Event('change'));}""", t); await pg.wait_for_timeout(150)

async def main():
    M, blockers, notes = {}, [], {}
    async with async_playwright() as p:
        launch_kw = {'args': ['--no-sandbox']}
        for cbin in ('/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'):
            if os.path.exists(cbin):
                launch_kw['executable_path'] = cbin
                break
        b = await p.chromium.launch(**launch_kw)
        # ---------------- OPEN: what the first screen asks of a stranger
        pg, errs = await fresh(b)
        first = await pg.evaluate("""()=>{
          const vis=(e)=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&r.bottom>0&&r.top<innerHeight&&!e.closest('[hidden]')};
          const ctl=[...document.querySelectorAll('button,select,[role=slider]')].filter(vis);
          const words=document.body.innerText.trim().split(/\\s+/).filter(Boolean).length;
          const v=document.getElementById('view').getBoundingClientRect();
          return {controls:ctl.length, minTap:Math.min(...ctl.map(e=>{const r=e.getBoundingClientRect();return Math.min(r.width,r.height)})), words, share:(v.width*v.height)/(innerWidth*innerHeight),
                  text:document.body.innerText, overflow:document.documentElement.scrollWidth>innerWidth+1, feat:window.__LAB.features}}""")
        M['open_words'] = lin(first['words'], 110, 18); M['open_controls'] = lin(first['controls'], 14, 4)
        M['open_target_share'] = lin(first['share'], 0.20, 0.60); M['open_min_tap'] = lin(first['minTap'], 30, 56)
        notes['first'] = {k: first[k] for k in ('words', 'controls', 'minTap', 'share')}
        feat = first['feat']
        # tapping the trigger instead of sliding: does the app say what to do?
        box = await pg.locator('#trig').bounding_box()
        before = await pg.inner_text('#ctext'); await pg.mouse.click(box['x'] + 59, box['y'] + 60); await pg.wait_for_timeout(250)
        tap_hint = (await pg.inner_text('#ctext')) != before and 'lide' in (await pg.inner_text('#ctext'))
        if not tap_hint: blockers.append('first-run: tapping the trigger gives no hint that it is a slide')
        # ---------------- PRESS: robot thumbs
        profiles = {'normal': dict(), 'low start': dict(start=box['height'] - 70), 'fast': dict(dur=300), 'very slow': dict(dur=2200),
                    'diagonal': dict(drift=35), 'short stroke': dict(travel=None), 'long stroke': dict(travel=230), 'top start': dict(start=20)}
        fires, tries, worst = 0, 0, ('', 1.0)
        for trig in ('trig_milspec', 'trig_twostage', 'trig_cassette'):
            await set_trig(pg, trig)
            for name, kw in profiles.items():
                ok = 0
                for rep in range(3):
                    await lane(pg, 'yd25'); i0 = await info(pg); kw2 = dict(kw)
                    if 'travel' in kw2 and kw2['travel'] is None: kw2['travel'] = i0['needPx'] + 6
                    kw2.setdefault('travel', i0['needPx'] * 1.25)
                    if kw2.get('start', 60) + kw2['travel'] > box['height'] + 40: kw2['travel'] = box['height'] + 40 - kw2.get('start', 60)   # the screen ends
                    await press(pg, box, **kw2); await pg.wait_for_timeout(250); i1 = await info(pg)
                    ok += 1 if i1['holes'] + (0) > 0 or i1['shots'] > 0 else 0
                    tries += 1
                fires += ok
                if ok / 3 < worst[1]: worst = (f'{trig} / {name}', ok / 3)
        M['press_fire_rate'] = lin(fires / tries, 0.70, 1.0)
        notes['press'] = {'fired': fires, 'of': tries, 'worst': worst}
        if worst[1] < 0.95: blockers.append(f'feel: a robot thumb fails to fire ({worst[0]}: {int(worst[1]*100)}%)')
        # stuck trigger: cancel a press mid-way, then press again
        await lane(pg, 'yd25'); x = box['x'] + 59; y = box['y'] + 60
        await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x, y + 40); await pg.evaluate("document.getElementById('trig').dispatchEvent(new PointerEvent('pointercancel',{pointerId:1,bubbles:true}))"); await pg.mouse.up()
        await press(pg, box); await pg.wait_for_timeout(300)
        if (await info(pg))['shots'] < 1: blockers.append('feel: trigger stays dead after an interrupted press')
        # thumb travel for the heaviest trigger, and does the judge call presses correctly
        await set_trig(pg, 'trig_milspec'); await lane(pg, 'yd25'); need = (await info(pg))['needPx']
        M['press_travel'] = lin(need, 190, 85); notes['needPx'] = need
        calls = {'clean': dict(dur=1000), 'slapped': dict(dur=110, steps=6), 'jerked': dict(dur=1000, shape=lambda u: u * 0.35 if u < 0.8 else 0.28 + (u - 0.8) * 3.6), 'pushed': dict(dur=1000, drift=-60)}
        right = 0
        for want, kw in calls.items():
            for rep in range(3):
                await lane(pg, 'yd25'); await press(pg, box, **kw); await pg.wait_for_timeout(200)
                lp = (await info(pg))['lastPress'] or {}
                right += 1 if str(lp.get('call', '')).startswith(want) else 0
        M['judge_accuracy'] = lin(right / 12, 0.5, 1.0); notes['judge'] = f'{right}/12'
        # ---------------- BREATHE / AIM
        i = await info(pg)
        M['breath_pause_real'] = 100.0 if 2.0 <= i['pauseS'] <= 3.0 else lin(i['pauseS'], 0.5, 2.0); notes['pauseS'] = round(i['pauseS'], 2)
        jump = await pg.evaluate("""()=>{const {E,S}=window.__LAB, st=E.evaluateBuildStats(E.DEFAULT_BUILD); let m=0;
          for(let ph=0.02;ph<1;ph+=0.02){const a=E.computeSwayAndBreathMoa(1,st,{holding:false,holdElapsed:0,exhausted:0,fatigueAccum:0,breathPhase:ph,position:'prone_supported'});
            const b=E.computeSwayAndBreathMoa(1,st,{holding:true,holdElapsed:0.001,exhausted:0,fatigueAccum:0,breathPhase:ph,position:'prone_supported'}); m=Math.max(m,Math.hypot(a.swayXMoa-b.swayXMoa,a.swayYMoa-b.swayYMoa));} return m}""")
        M['breath_hold_no_jump'] = lin(jump, 2.0, 0.05); notes['holdJumpMoa'] = round(jump, 3)
        await lane(pg, 'yd300'); i = await info(pg); vb = await pg.locator('#view').bounding_box()
        a0 = await pg.evaluate('({...window.__LAB.S.aim})'); await pg.mouse.move(vb['x'] + 100, vb['y'] + 100); await pg.mouse.down(); await pg.mouse.move(vb['x'] + 140, vb['y'] + 100, steps=5); await pg.mouse.up()
        a1 = await pg.evaluate('({...window.__LAB.S.aim})'); moa_per_px = abs(a1['x'] - a0['x']) / 40
        M['aim_fineness'] = lin(moa_per_px, 0.5, 0.06); notes['moaPerPx300'] = round(moa_per_px, 3)
        # ---------------- IMPACT: the shot as a moment (300 yd so the flight time is visible)
        await lane(pg, 'yd300'); x = box['x'] + 59; y = box['y'] + 60; n0 = (await info(pg))['holes']
        await pg.mouse.move(x, y); await pg.mouse.down()
        sawFlash = False; holesAtFire = None; kickPeak = 0.0
        nd = (await info(pg))['needPx'] * 1.2
        for k in range(1, 40):
            await pg.mouse.move(x, y + nd * min(1, k / 26)); await pg.wait_for_timeout(22); st = await info(pg)
            if not sawFlash and (st['flash'] > 0 or st['kick'] > 0.5): sawFlash = True; holesAtFire = st['holes']
            if sawFlash: kickPeak = max(kickPeak, st['kick'])
        await pg.wait_for_timeout(600); late = (await info(pg))['holes']; await pg.mouse.up(); await pg.wait_for_timeout(1300); settled = (await info(pg))['kick'] < 0.4
        moment = [sawFlash and holesAtFire == n0 and late > n0, kickPeak > 1.0, settled, sawFlash, feat.get('soundDelay', False)]
        M['shot_moment'] = sum(moment) / len(moment) * 100; notes['moment'] = moment
        # ---------------- COACH: brevity, explanations, the zero loop end to end
        pg2, errs2 = await fresh(b); box2 = await pg2.locator('#trig').bounding_box(); lens = []; zeroed = False; rounds = 25; decide_ok = True
        for g in range(5):
            for r in range(5):
                await wait_pause(pg2); await press(pg2, box2, dur=950, hold=500); await pg2.wait_for_timeout(200)
                lens.append(len((await pg2.inner_text('#ctext')).split()))
            st = await info(pg2)
            if st['pending'] is None: decide_ok = False; break
            zb = await pg2.evaluate("""()=>[...document.querySelectorAll('#zbtns button')].map(e=>{const r=e.getBoundingClientRect();return {h:r.height,in:r.bottom<=innerHeight&&r.top>=0}})""")
            decide_ok = decide_ok and all(z['h'] >= 44 and z['in'] for z in zb) and 'DECIDE' in (await pg2.inner_text('#knob')).upper()
            lens.append(len((await pg2.inner_text('#ctext')).split()))
            if st['pending'] == 'zeroed': zeroed = True; rounds = st['rounds']; break
            rec = pg2.locator('#zbtns button.rec'); await (rec.first if await rec.count() else pg2.locator('#zLeave')).click(); await pg2.wait_for_timeout(150)
        M['coach_brevity'] = lin(sum(lens) / max(1, len(lens)), 40, 9); notes['coachWords'] = round(sum(lens) / max(1, len(lens)), 1)
        M['zero_loop'] = lin(rounds, 25, 10) if zeroed else 0.0; notes['zero'] = {'zeroed': zeroed, 'rounds': rounds}
        if not zeroed: blockers.append('doctrine: a clean-shooting robot cannot zero the rifle in 25 rounds')
        if not decide_ok: blockers.append('coach: the adjust / leave decision is not clear or not reachable')
        alltext = (first['text'] + ' ' + await pg2.inner_text('body')).lower(); used = [j for j in JARGON if j.lower() in alltext]; gl = [g.lower() for g in feat.get('glossary', [])]
        cov = sum(1 for j in used if j.lower() in gl) / max(1, len(used))
        M['terms_explained'] = cov * 100; notes['jargon'] = {'used': used, 'explained': [j for j in used if j.lower() in gl]}
        if cov < 0.5: blockers.append(f'doctrine: {len(used) - int(cov * len(used))} of {len(used)} terms on screen are never explained')
        # ---------------- REALISM checklist (declared by the page; the ones marked * are also measured here)
        ratio = await pg.evaluate("""()=>{const {E}=window.__LAB; const run=(t)=>{const st=E.evaluateBuildStats({...E.DEFAULT_BUILD,trigger:t}), tr=E.triggerTrack(st), smp=[...Array(7)].map((_,i)=>({t:i*0.015,y:i/6,x:0})), pr=E.evaluatePress(smp,tr), rng=E.createSeededRng(3); let a=0;
          for(let i=0;i<400;i++){const s=E.resolveShot({stats:st,lane:E.getLane('yd100'),aimOffsetXMoa:0,aimOffsetYMoa:0,barrelHeat:0,rng,press:pr}); a+=Math.hypot(s.parts.pressX,s.parts.pressY);} return a;}; return run('trig_milspec')/run('trig_twostage')}""")
        real = {'real sight picture (not a crosshair)': feat.get('reticle') != 'crosshair', 'rifle in the view': bool(feat.get('rifleLayer')), 'impact sound arrives late*': moment[0] and feat.get('soundDelay', False),
                'triggers differ in the hand* (x%.1f)' % ratio: ratio >= 3, 'recoil follows the build': bool(feat.get('recoilScales')), 'barrel heat opens groups': bool(feat.get('heat')), 'brass leaves the rifle': bool(feat.get('brass')),
                'breath pause is the real length*': 2.0 <= i['pauseS'] <= 3.0}
        M['realism_checklist'] = sum(real.values()) / len(real) * 100; notes['realism'] = real
        if feat.get('reticle') == 'crosshair': blockers.append('gunsmith: the sight is a generic crosshair, not a sight a shooter would recognize')
        if errs or errs2: blockers.append(f'robust: page errors {(errs + errs2)[:2]}')
        if first['overflow']: blockers.append('first-run: the page scrolls sideways')
        # ================= harder rounds: each level adds checks a tougher panel would run =================
        layout_js = """()=>{const vis=(e)=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&!e.closest('[hidden]')};
          const ctl=[...document.querySelectorAll('button,select,[role=slider]')].filter(vis).map(e=>{const r=e.getBoundingClientRect();return {id:e.id||e.textContent.trim().slice(0,10),min:Math.min(r.width,r.height),inside:r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1}});
          const v=document.getElementById('view').getBoundingClientRect();
          return {ctl, share:(v.width*v.height)/(innerWidth*innerHeight), overflow:document.documentElement.scrollWidth>innerWidth+1||document.documentElement.scrollHeight>innerHeight+1}}"""
        if LEVEL >= 1:   # sloppy thumbs, and nothing smaller than a fingertip
            import random; rnd = random.Random(5); fired = 0; n = 12; await set_trig(pg, 'trig_milspec')
            for k in range(n):
                await lane(pg, 'yd25'); x = box['x'] + 59 + rnd.uniform(-20, 20); y = box['y'] + rnd.uniform(30, 120)
                await pg.mouse.move(x, y); await pg.mouse.down()
                nd = (await info(pg))['needPx'] * 1.3
                for q in range(1, 23):
                    await pg.mouse.move(x + rnd.uniform(-5, 5), y + nd * q / 22 + rnd.uniform(-4, 4)); await pg.wait_for_timeout(35 if q != 9 else 260)
                await pg.wait_for_timeout(450); await pg.mouse.up(); await pg.wait_for_timeout(250); fired += 1 if (await info(pg))['shots'] > 0 else 0
            notes['sloppy'] = f'{fired}/{n}'
            if fired / n < 0.95: blockers.append(f'L1 feel: a shaky, hesitant thumb only fires {fired} of {n}')
            await lane(pg, 'yd25'); x = box['x'] + 59; y = box['y'] + 50; await pg.mouse.move(x, y); await pg.mouse.down()
            nd = (await info(pg))['needPx'] * 1.2
            for q in range(1, 23): await pg.mouse.move(x, y + nd * q / 22); await pg.wait_for_timeout(35 if q != 9 else 420)
            await pg.wait_for_timeout(450); await pg.mouse.up(); await pg.wait_for_timeout(200); call = ((await info(pg))['lastPress'] or {}).get('call')
            if call == 'clean': blockers.append('L1 gunsmith: a stop-and-go press on a single-stage trigger is scored clean')
            lay = await pg.evaluate(layout_js); small = [c['id'] for c in lay['ctl'] if c['min'] < 44]
            if small: blockers.append(f'L1 first-run: controls under 44 px: {small}')
        if LEVEL >= 2:   # a first-timer, and a phone turned sideways
            pn, _e = await fresh(b); import time; t0 = time.time(); bx = await pn.locator('#trig').bounding_box()
            await pn.mouse.click(bx['x'] + 59, bx['y'] + 60); await pn.wait_for_timeout(1500)
            if 'lide' in await pn.inner_text('#ctext'): await press(pn, bx, dur=900)
            await pn.wait_for_timeout(300); took = time.time() - t0; ok = (await info(pn))['rounds'] > 0
            notes['firstTimer'] = {'fired': ok, 'seconds': round(took, 1)}
            if not ok or took > 12: blockers.append('L2 first-run: a first-timer who taps the trigger does not get a shot off inside 12 s')
            pl, _e = await fresh(b, 844, 390); lay = await pl.evaluate(layout_js); bad = [c['id'] for c in lay['ctl'] if not c['inside'] or c['min'] < 40]
            notes['landscape'] = {'share': round(lay['share'], 2), 'bad': bad, 'overflow': lay['overflow']}
            if bad or lay['overflow'] or lay['share'] < 0.25: blockers.append(f"L2 first-run: sideways phone is broken (clipped or tiny: {bad}, target share {lay['share']:.2f})")
            else:
                bl = await pl.locator('#trig').bounding_box(); await press(pl, bl, start=30); await pl.wait_for_timeout(300)
                if (await info(pl))['rounds'] < 1: blockers.append('L2 feel: the trigger cannot be fired on a sideways phone')
        if LEVEL >= 3:   # the smallest phone people still carry
            ps, _e = await fresh(b, 320, 568); lay = await ps.evaluate(layout_js); bad = [c['id'] for c in lay['ctl'] if not c['inside'] or c['min'] < 40]
            notes['small'] = {'share': round(lay['share'], 2), 'bad': bad, 'overflow': lay['overflow']}
            if bad or lay['overflow'] or lay['share'] < 0.28: blockers.append(f"L3 first-run: small phone is broken (clipped or tiny: {bad}, target share {lay['share']:.2f})")
            else:
                bs = await ps.locator('#trig').bounding_box(); await press(ps, bs, start=bs['height'] * 0.45); await ps.wait_for_timeout(300)
                if (await info(ps))['rounds'] < 1: blockers.append('L3 feel: the trigger cannot be fired from mid-panel on a small phone')
        if LEVEL >= 4:   # the judge has to be steady, and no single measure may be weak
            await set_trig(pg, 'trig_milspec'); qs = []
            for k in range(14):
                await lane(pg, 'yd25'); await press(pg, box, start=40 + (k % 4) * 20, dur=850 + (k % 5) * 90); await pg.wait_for_timeout(150); qs.append(((await info(pg))['lastPress'] or {}).get('quality', 0))
            notes['cleanScores'] = qs
            if min(qs) < 85: blockers.append(f'L4 gunsmith: the same clean press scores between {min(qs)} and {max(qs)}')
            weak = [k for k, v in M.items() if v < 60]
            if weak: blockers.append(f'L4 panel: measures under 60: {weak}')
        if LEVEL >= 5:   # the toughest panel: every screen size, every seed, the whole journey, nothing unlabeled
            for vw, vh in ((430, 932), (768, 1024), (360, 640)):
                px, _e = await fresh(b, vw, vh); lay = await px.evaluate(layout_js); bad = [c['id'] for c in lay['ctl'] if not c['inside'] or c['min'] < 44]
                if bad or lay['overflow'] or lay['share'] < 0.4: blockers.append(f"L5 first-run: {vw}x{vh} is broken (clipped or tiny: {bad}, share {lay['share']:.2f})")
                await px.close()
            used = []
            for seed in (3, 29, 71):
                pz = await b.new_page(viewport={'width': 390, 'height': 844}); await pz.goto(f'{LAB_URL}?seed={seed}'); await pz.wait_for_timeout(600); bz = await pz.locator('#trig').bounding_box(); done = False
                for g in range(5):
                    for r in range(5): await wait_pause(pz); await press(pz, bz, dur=950, hold=500); await pz.wait_for_timeout(200)
                    st = await info(pz)
                    if st['pending'] == 'zeroed': done = True; used.append(st['rounds']); break
                    rec = pz.locator('#zbtns button.rec'); await (rec.first if await rec.count() else pz.locator('#zLeave')).click(); await pz.wait_for_timeout(150)
                if not done: used.append(99)
                if seed == 71 and done:   # the journey on: zero, then out to 100, hit steel, back to setup
                    await pz.locator('#zbtns button.rec').first.click(); await pz.wait_for_timeout(300); await wait_pause(pz); await press(pz, bz, dur=950); await pz.wait_for_timeout(700)
                    st = await info(pz); ok1 = st['distanceYd'] == 100 and st['shots'] == 1
                    await pz.click('#setupBtn'); await pz.wait_for_timeout(200); ok2 = await pz.locator('#sheet').is_visible(); await pz.click('[data-lane="zero"]'); await pz.click('#sheetDone'); await pz.wait_for_timeout(200)
                    ok3 = (await info(pz))['distanceYd'] < 30 and not await pz.locator('#sheet').is_visible()
                    if not (ok1 and ok2 and ok3): blockers.append(f'L5 journey: zero, out to 100, back through Setup does not hold together {[ok1, ok2, ok3]}')
                await pz.close()
            notes['zeroSeeds'] = used
            if max(used) > 15: blockers.append(f'L5 doctrine: a clean-shooting robot needs {used} rounds to zero across three rifles (limit 15)')
            unnamed = await pg.evaluate("""()=>[...document.querySelectorAll('button,select,[role=slider]')].filter(e=>!(e.getAttribute('aria-label')||e.textContent.trim()||(e.labels&&e.labels.length))).map(e=>e.id)""")
            if unnamed: blockers.append(f'L5 access: controls a screen reader cannot name: {unnamed}')
        await b.close()
    seats = {'First-run designer': ['open_words', 'open_controls', 'open_target_share', 'open_min_tap'],
             'Game-feel designer': ['press_fire_rate', 'press_travel', 'aim_fineness', 'shot_moment'],
             'Marksmanship coach': ['breath_pause_real', 'breath_hold_no_jump', 'coach_brevity', 'zero_loop', 'terms_explained'],
             'Gunsmith': ['judge_accuracy', 'realism_checklist']}
    S = {k: round(sum(M[m] for m in v) / len(v), 1) for k, v in seats.items()}
    go = not blockers and all(s >= BAR for s in S.values())
    res = {'bar': BAR, 'go': go, 'seats': S, 'metrics': {k: round(v, 1) for k, v in M.items()}, 'blockers': blockers, 'notes': notes}
    json.dump(res, open(OUT, 'w'), indent=1, default=str)
    print(('GO' if go else 'NO-GO'), 'bar', BAR, '|', '  '.join(f'{k.split()[0]} {v}' for k, v in S.items()))
    for bl in blockers: print('  BLOCKER', bl)
    low = sorted(M.items(), key=lambda kv: kv[1])[:6]; print('  lowest:', ', '.join(f'{k} {v:.0f}' for k, v in low))
asyncio.run(main())
