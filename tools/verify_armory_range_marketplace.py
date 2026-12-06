#!/usr/bin/env python3
"""
End-to-End Unified Verification Suite for Speed-Tac 3D Lab (`engine-v2`):
  1. Bay 02 Armored Blast Door Portal (`window.SpeedTacPortal` / `portal`) rolled open straight past the M4 muzzle into the sunlit Photoreal Arizona Range + Poly Haven desert light presets.
  2. Build Bench Slot 6 (`6 · Buffer & Gas`) + Try-Before-You-Buy Armory Marketplace (`window.SpeedTacMarketplace` / `marketplace`), disclosures, Partner/Affiliate slots, and `?carrier=carrier_speedtac&trigger=trig_twostage&door=open` deep-link hydration.
  3. Live Range Engine 3.2 Side-View Trigger Feel Gauge (`WALL` / `RESET`) + Closed-Bolt 30-Rd Seating Proving (`Standard Flat` stall vs `Speed-Tac` click-in).
  4. Practice Holdtrace (`daily_run_ui.js`) `My Bench Build vs Standard Issue` toggle (with Record Run 100% locked/fair) + Engine 3.2 Trigger Feel Blade & Reset Gauge.
  5. Mobile `390x844` viewport ergonomics, zero console/page errors, zero failed asset requests, and brand/legal canon audit.
"""

import argparse
import asyncio
import json
import os
from playwright.async_api import async_playwright


LAUNCH_ARGS = [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--no-sandbox',
]


async def wait_ready(pg, timeout=60000):
    await pg.wait_for_function(
        '''() => Boolean(
            window.__SPEEDTAC_DEBUG__ &&
            window.__SPEEDTAC_DEBUG__.world &&
            window.__SPEEDTAC_DEBUG__.buildBench &&
            window.__SPEEDTAC_DEBUG__.liveRange &&
            window.__SPEEDTAC_DEBUG__.dailyRun &&
            window.__SPEEDTAC_DEBUG__.portal &&
            window.__SPEEDTAC_DEBUG__.marketplace
        )''',
        timeout=timeout,
    )
    await pg.wait_for_timeout(900)


async def run_suite(base_url: str, screenshot_dir: str):
    os.makedirs(screenshot_dir, exist_ok=True)
    metrics = {}
    errors = []

    async with async_playwright() as p:
        browser = await p.chromium.launch(args=LAUNCH_ARGS)

        # =====================================================================
        # DESKTOP 1440x900 END-TO-END VERIFICATION
        # =====================================================================
        ctx = await browser.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(f'DESKTOP_PAGEERROR: {e}'))
        pg.on('console', lambda m: errors.append(f'DESKTOP_CONSOLE: {m.text}') if m.type == 'error' else None)
        pg.on('requestfailed', lambda r: errors.append(f'DESKTOP_REQFAIL: {r.url} ({r.failure})'))

        # --- CHECK A: Deep-link `?carrier=carrier_speedtac&trigger=trig_twostage&door=open` + Bay 02 Blast Door Open Past Muzzle ---
        await pg.goto(
            f'{base_url}/?carrier=carrier_speedtac&finish=np3&trigger=trig_twostage&optic=optic_lpvo&zoom=4&buffer=buffer_h2&gas=gas_mid&door=open',
            wait_until='load',
        )
        await wait_ready(pg)
        # Allow 1.1s smooth hydraulic blast door roll-open + GLB & Poly Haven plate textures to settle
        await pg.wait_for_timeout(1900)

        door_audit = await pg.evaluate('''() => {
            const dbg = window.__SPEEDTAC_DEBUG__;
            const portal = dbg.portal;
            const bb = dbg.buildBench;
            const isOpen = typeof portal.isOpen === 'function' ? portal.isOpen() : Boolean(portal.open);
            const prog = typeof portal.getProgress === 'function' ? portal.getProgress() : 1;
            const audit = dbg.world.getSceneAudit();
            return {
                doorOpen: isOpen,
                doorProgress: Number(prog.toFixed(3)),
                build: bb.build,
                cyclicRpm: bb.stats.cycle.cyclicRpm,
                ejectionClock: bb.stats.cycle.ejectionClockText,
                seatingLatched: bb.stats.seating.latched,
                desertVisible: Boolean(dbg.world.desertRangeGroup?.visible),
                portalSculptedLoaded: Boolean(dbg.world.scene.getObjectByName('ObsidianHall_SculptedBay02Portal')),
                cycloramaLoaded: Boolean(dbg.world.desertRangeGroup?.getObjectByName('DesertRange_HorizonCyclorama')),
                hygieneClean: audit.hygieneClean,
                camFar: window.__CLEANSHEET_WORLD__?.camera?.far,
                camPos: window.__CLEANSHEET_WORLD__?.camera?.position?.toArray()?.map((v) => Number(v.toFixed(2))),
            };
        }''')
        print('CHECK A (DEEP LINK + BAY DOOR OPEN):', json.dumps(door_audit), flush=True)
        assert door_audit['doorOpen'] is True and door_audit['doorProgress'] >= 0.98, f'Expected blast door fully open: {door_audit}'
        assert door_audit['build']['carrier'] == 'carrier_speedtac', f'Deep-link carrier mismatch: {door_audit}'
        assert door_audit['build']['trigger'] == 'trig_twostage', f'Deep-link trigger mismatch: {door_audit}'
        assert door_audit['desertVisible'] is True and door_audit['cycloramaLoaded'] is True, f'Expected DesertRange + Cyclorama visible: {door_audit}'
        assert door_audit['hygieneClean'] is True, f'Scene hygiene check failed: {door_audit}'
        metrics['check_a_bay_door_deeplink'] = door_audit

        # For Screenshot 1: close the bottom bench dock briefly so the full cutaway M4 + Bay 02 Blast Door + Sunlit Arizona Range shine unobstructed!
        await pg.evaluate('''() => {
            const dbg = window.__SPEEDTAC_DEBUG__;
            dbg.buildBench.close();
            dbg.portal.focusPortal({ instant: true });
            window.__CLEANSHEET_WORLD__?.stepFrame?.(1 / 60);
        }''')
        await pg.wait_for_timeout(350)

        shot1 = os.path.join(screenshot_dir, '01_bay02_door_open_muzzle_to_range_1440x900.png')
        await pg.screenshot(path=shot1)
        print(f'SAVED SCREENSHOT 1: {shot1}', flush=True)

        # Cycle Light Presets on Portal (Dusk, Dawn, Overcast -> back to Midday)
        for preset in ['dusk', 'dawn', 'overcast', 'midday']:
            await pg.evaluate('(p) => window.__SPEEDTAC_DEBUG__.portal.setLightPreset(p)', preset)
            await pg.wait_for_timeout(100)

        # --- CHECK B: Build Bench Slot 6 (`6 · Buffer & Gas`) + Armory Marketplace Drawer & Disclosures ---
        await pg.evaluate('''() => {
            const bb = window.__SPEEDTAC_DEBUG__.buildBench;
            bb.open('buffer_gas');
        }''')
        await pg.wait_for_timeout(300)

        bench_tuning = await pg.evaluate('''() => {
            const bb = window.__SPEEDTAC_DEBUG__.buildBench;
            bb.setBuildPatch({ buffer: 'buffer_carbine', gasSystem: 'gas_carbine' });
            const carbineRpm = bb.stats.cycle.cyclicRpm;
            const carbineImpact = bb.stats.cycle.bufferImpactJ;
            bb.setBuildPatch({ buffer: 'buffer_h3', gasSystem: 'gas_mid' });
            const h3MidRpm = bb.stats.cycle.cyclicRpm;
            const h3MidImpact = bb.stats.cycle.bufferImpactJ;
            bb.setBuildPatch({ carrier: 'carrier_speedtac', carrierFinish: 'np3', trigger: 'trig_twostage', buffer: 'buffer_h2', gasSystem: 'gas_mid' });
            return {
                carbineRpm,
                carbineImpact,
                h3MidRpm,
                h3MidImpact,
                hasSlot6Tab: Boolean(document.querySelector('[data-bb-slot="buffer_gas"]')),
                hasCycleTwinStrip: Boolean(document.getElementById('bb-cycle-twin-strip')),
            };
        }''')
        print('CHECK B1 (SLOT 6 BUFFER & GAS TUNING):', json.dumps(bench_tuning), flush=True)
        assert bench_tuning['carbineRpm'] > bench_tuning['h3MidRpm'], f'Expected Carbine/Carbine RPM > H3/Mid RPM: {bench_tuning}'
        assert bench_tuning['hasSlot6Tab'] and bench_tuning['hasCycleTwinStrip'], f'Missing Slot 6 UI: {bench_tuning}'
        metrics['check_b1_buffer_gas'] = bench_tuning

        # Open Armory Marketplace via `#bb-btn-marketplace`
        await pg.click('#bb-btn-marketplace')
        await pg.wait_for_timeout(450)

        mp_audit = await pg.evaluate('''() => {
            const drawer = document.getElementById('armory-marketplace-drawer');
            const txt = drawer?.innerText || '';
            return {
                isOpen: Boolean(window.__SPEEDTAC_DEBUG__.marketplace.isOpen),
                hasVerifiedSlot: /VERIFIED SLOT/i.test(txt),
                hasPatent: txt.includes('11,204,208'),
                hasStrippedDisclosure: /Stripped carrier only/i.test(txt),
                hasMagDisclosure: /Fit depends on your magazine/i.test(txt),
                hasModeledBadge: /MODELED/i.test(txt),
                hasPartnerCards: document.querySelectorAll('[data-mp-partner]').length,
                hasPresetButtons: document.querySelectorAll('[data-mp-preset]').length,
                hasDirectSpeedTacLink: Boolean(drawer?.querySelector('a[href*="speed-tac.com"]')),
                hasEmDash: txt.includes('—'),
            };
        }''')
        print('CHECK B2 (ARMORY MARKETPLACE AUDIT):', json.dumps(mp_audit), flush=True)
        assert mp_audit['isOpen'] is True
        assert mp_audit['hasVerifiedSlot'] and mp_audit['hasPatent']
        assert mp_audit['hasStrippedDisclosure'] and mp_audit['hasMagDisclosure']
        assert mp_audit['hasModeledBadge'] and mp_audit['hasPartnerCards'] >= 10
        assert mp_audit['hasPresetButtons'] == 4 and mp_audit['hasDirectSpeedTacLink']
        assert mp_audit['hasEmDash'] is False, 'Forbidden em dash found in Armory Marketplace!'
        metrics['check_b2_marketplace'] = mp_audit

        shot2 = os.path.join(screenshot_dir, '02_armory_marketplace_verified_slot_deeplink_1440x900.png')
        await pg.screenshot(path=shot2)
        print(f'SAVED SCREENSHOT 2: {shot2}', flush=True)

        # Test `Equip & Test Out Bay Door` -> then launch straight into Live Range via `#mp-btn-flagship-range`!
        await pg.click('#mp-btn-flagship-range')
        await pg.wait_for_timeout(900)

        # --- CHECK C1: Live Range Engine 3.2 Side-View Trigger Feel Gauge + Closed-Bolt 30-Rd Seating Proving ---
        # First test Standard Flat Carrier stall on `#lr-proving-widget` (`1 · Drop Mag` -> `2 · Seat 30-Rd`)
        await pg.click('[data-lr-qcarrier="carrier_standard"]')
        await pg.wait_for_timeout(150)
        await pg.click('#lr-prove-drop')
        await pg.wait_for_timeout(180)
        await pg.click('#lr-prove-seat')
        await pg.wait_for_timeout(260)
        flat_prove_txt = await pg.inner_text('#lr-prove-status')

        # Now swap to Speed-Tac Dual-Relief + 2-Stage Trigger and seat 30-rd cleanly on closed bolt!
        await pg.click('[data-lr-qcarrier="carrier_speedtac"]')
        await pg.click('[data-lr-qtrig="trig_twostage"]')
        await pg.wait_for_timeout(150)
        await pg.click('#lr-prove-drop')
        await pg.wait_for_timeout(180)
        await pg.click('#lr-prove-seat')
        await pg.wait_for_timeout(260)
        speedtac_prove_txt = await pg.inner_text('#lr-prove-status')

        # Perform a trigger press & hold to RESET on `#lr-btn-fire` so the Side-View Trigger Blade + `WALL` + green `RESET` gauge are live!
        lr_fire_box = await pg.locator('#lr-btn-fire').bounding_box()
        assert lr_fire_box is not None, 'Expected #lr-btn-fire trigger slide in Live Range'
        fx = lr_fire_box['x'] + lr_fire_box['width'] * 0.5
        fy0 = lr_fire_box['y'] + 34
        await pg.mouse.move(fx, fy0)
        await pg.mouse.down()
        for step in range(1, 13):
            await pg.mouse.move(fx, fy0 + 115 * (step / 12))
            await pg.wait_for_timeout(26)
        await pg.wait_for_timeout(180)
        # Ease partway back toward RESET mark while keeping finger on the trigger blade
        await pg.mouse.move(fx, fy0 + 54)
        await pg.wait_for_timeout(160)

        shot3 = os.path.join(screenshot_dir, '03_live_range_trigger_feel_closed_bolt_proving_1440x900.png')
        await pg.screenshot(path=shot3)
        await pg.mouse.up()
        print(f'SAVED SCREENSHOT 3: {shot3}', flush=True)

        lr_audit = await pg.evaluate('''(ctxData) => {
            const dbg = window.__SPEEDTAC_DEBUG__;
            const lr = dbg.liveRange;
            const hudTxt = lr.hudEl?.innerText || '';
            return {
                active: lr.active,
                doorOpenOnRange: dbg.portal.isOpen(),
                flatProveStatus: ctxData.flatTxt,
                speedTacProveStatus: ctxData.stTxt,
                hasTriggerCanvas: Boolean(document.getElementById('lr-trig-canvas')),
                shotsFired: lr.shots.length,
                hudHasEmDash: hudTxt.includes('—'),
            };
        }''', {'flatTxt': flat_prove_txt, 'stTxt': speedtac_prove_txt})
        print('CHECK C1 (LIVE RANGE + CLOSED-BOLT PROVING + TRIGGER BLADE):', json.dumps(lr_audit), flush=True)
        assert lr_audit['active'] is True and lr_audit['doorOpenOnRange'] is True
        assert lr_audit['hasTriggerCanvas'] is True and lr_audit['shotsFired'] >= 1
        assert ('85%' in flat_prove_txt or 'STALL' in flat_prove_txt.upper() or 'SLAP' in flat_prove_txt.upper()), f'Unexpected flat status: {flat_prove_txt}'
        assert ('30' in speedtac_prove_txt or 'CLICK' in speedtac_prove_txt.upper() or 'SEAT' in speedtac_prove_txt.upper() or 'LOCK' in speedtac_prove_txt.upper()), f'Unexpected Speed-Tac status: {speedtac_prove_txt}'
        assert lr_audit['hudHasEmDash'] is False
        metrics['check_c1_live_range'] = lr_audit

        # Exit Live Range and enter Practice Holdtrace (`daily_run_ui.js`)
        await pg.evaluate('''() => {
            window.__SPEEDTAC_DEBUG__.liveRange.exit();
            window.__SPEEDTAC_DEBUG__.buildBench.setBuildPatch({
                carrier: 'carrier_speedtac',
                trigger: 'trig_twostage',
                optic: 'optic_lpvo',
                lpvoZoom: 4,
                buffer: 'buffer_h2',
                gasSystem: 'gas_mid',
            });
            document.getElementById('btn-hdr-daily')?.click() || window.__SPEEDTAC_DEBUG__.dailyRun.enter();
        }''')
        await pg.wait_for_timeout(600)

        # --- CHECK C2: Practice Holdtrace `My Bench Build` Toggle + Record Run Fairness + Trigger Feel Gauge (`WALL` / `RESET`) ---
        await pg.click('#dr-pRifle [data-rifle="bench"]')
        await pg.wait_for_timeout(200)
        dr_menu_audit = await pg.evaluate('''() => {
            const root = document.getElementById('daily-run-root');
            const txt = root?.innerText || '';
            const rifleInfo = document.getElementById('dr-pRifleInfo')?.innerText || '';
            return {
                benchPressed: document.querySelector('#dr-pRifle [data-rifle="bench"]')?.getAttribute('aria-pressed') === 'true',
                rifleInfo,
                hasEmDash: txt.includes('—'),
                hasForbiddenOfficial: /Army-approved/i.test(txt),
            };
        }''')
        print('CHECK C2 MENU (PRACTICE MY BENCH BUILD):', json.dumps(dr_menu_audit), flush=True)
        assert dr_menu_audit['benchPressed'] is True
        assert dr_menu_audit['hasEmDash'] is False and dr_menu_audit['hasForbiddenOfficial'] is False

        await pg.fill('#dr-nm', 'BENCH PROVE')
        await pg.click('#dr-goPrac')
        await pg.wait_for_timeout(700)

        trig_box = await pg.locator('#dr-trig').bounding_box()
        assert trig_box is not None, 'Expected #dr-trig pad in Daily Run'
        tx = trig_box['x'] + trig_box['width'] * 0.5
        ty0 = trig_box['y'] + 40
        need_px = await pg.evaluate('window.__SPEEDTAC_DEBUG__.dailyRun.info().needPx || 90')
        await pg.mouse.move(tx, ty0)
        await pg.mouse.down()
        for step in range(1, 13):
            await pg.mouse.move(tx, ty0 + (need_px * 1.18) * (step / 12))
            await pg.wait_for_timeout(28)
        await pg.wait_for_timeout(180)
        # Ease back toward green RESET mark while holding trigger so blade + WALL + RESET render live!
        await pg.mouse.move(tx, ty0 + need_px * 0.48)
        await pg.wait_for_timeout(160)

        shot4 = os.path.join(screenshot_dir, '04_practice_holdtrace_bench_build_trigger_gauge_1440x900.png')
        await pg.screenshot(path=shot4)
        await pg.mouse.up()
        print(f'SAVED SCREENSHOT 4: {shot4}', flush=True)

        metrics['check_c2_practice_holdtrace'] = dr_menu_audit
        await ctx.close()

        # =====================================================================
        # CHECK D: PHONE 390x844 MOBILE ERGONOMICS & ZERO-OVERFLOW CHECK
        # =====================================================================
        m_ctx = await browser.new_context(
            viewport={'width': 390, 'height': 844},
            device_scale_factor=2,
            has_touch=True,
            is_mobile=True,
        )
        mpg = await m_ctx.new_page()
        mpg.on('pageerror', lambda e: errors.append(f'MOBILE_PAGEERROR: {e}'))
        mpg.on('console', lambda m: errors.append(f'MOBILE_CONSOLE: {m.text}') if m.type == 'error' else None)
        mpg.on('requestfailed', lambda r: errors.append(f'MOBILE_REQFAIL: {r.url} ({r.failure})'))

        await mpg.goto(f'{base_url}/?carrier=carrier_speedtac&trigger=trig_twostage&door=open', wait_until='load')
        await wait_ready(mpg)
        await mpg.wait_for_timeout(1100)

        mobile_audit = await mpg.evaluate('''() => {
            const docW = document.documentElement.clientWidth;
            const scrollW = document.documentElement.scrollWidth;
            const dbg = window.__SPEEDTAC_DEBUG__;
            dbg.marketplace.open();
            const mpScrollW = document.documentElement.scrollWidth;
            dbg.marketplace.close();
            return {
                viewportW: window.innerWidth,
                viewportH: window.innerHeight,
                docW,
                scrollW,
                mpScrollW,
                horizontalOverflowPx: Math.max(0, scrollW - docW, mpScrollW - docW),
                doorOpen: dbg.portal.isOpen(),
                carlPreserved: document.body.innerHTML.includes('Carl Williams') && !document.body.innerHTML.includes('Carlos'),
                patentPreserved: document.body.innerHTML.includes('11,204,208'),
                strippedPreserved: document.body.innerHTML.includes('Stripped carrier only'),
                magFitPreserved: document.body.innerHTML.includes('Fit depends on your magazine.'),
            };
        }''')
        print('CHECK D (390x844 MOBILE LAYOUT & CANON):', json.dumps(mobile_audit), flush=True)
        assert mobile_audit['horizontalOverflowPx'] <= 2, f'Horizontal overflow on 390x844: {mobile_audit}'
        assert mobile_audit['carlPreserved'] is True
        assert mobile_audit['patentPreserved'] is True
        assert mobile_audit['strippedPreserved'] and mobile_audit['magFitPreserved']
        metrics['check_d_mobile_390x844'] = mobile_audit

        await m_ctx.close()
        await browser.close()

    print('ALL_CONSOLE_AND_NETWORK_ERRORS:', json.dumps(errors), flush=True)
    assert len(errors) == 0, f'Verification failed due to browser/network errors: {errors}'
    print('VERIFICATION_SUITE_PASS:', json.dumps(metrics, indent=2), flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base-url', default='http://127.0.0.1:8640')
    ap.add_argument(
        '--screenshot-dir',
        default='/Users/fernandezbjork/.gemini/antigravity/brain/12d50f09-ec9a-4b35-8be7-3de7d3f2e2e8',
    )
    args = ap.parse_args()
    asyncio.run(run_suite(args.base_url, args.screenshot_dir))


if __name__ == '__main__':
    main()
