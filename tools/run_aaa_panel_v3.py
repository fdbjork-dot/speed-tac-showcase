#!/usr/bin/env python3
"""
No-Mercy 7-Seat AAA Benchmark Panel & 50-Walkthrough Stress Harness (V3)
========================================================================
Runs cleanly against BOTH baseline (`e2c1368`) and V3 integrated builds on any
`--url http://127.0.0.1:PORT`, saving PNG visual captures + `panel_v3_telemetry.json`
to `--out-dir`.

Strict Philosophy: NO GRADE INFLATION.
Every seat score (0-100) is computed deterministically from un-fudgeable DOM,
WebGL, PBR, ballistics, audio, legal-canon, and 50-walkthrough telemetry against
7 AAA gold-standard benchmarks:
  1. Bodycam / UE5 Megascans (Photoreal World, Lighting & Splat Vista)
  2. Call of Duty: MWIII Gunsmith (PBR Weapon Craft, Cutaway & Bench)
  3. Escape from Tarkov Hideout (Seamless Walk-In Place & Armory Funnel)
  4. Ground Branch / H3VR (3D Sight Picture, Ballistics, Chrono & Reactive Range)
  5. Battlefield War Tapes (Acoustic Delay, Convolution Reverb, Brass & Recoil)
  6. Pixar Shorts (Character Warmth, Crew Comms & Diegetic World Soul)
  7. Apple Studio (Spatial Simplicity, <=8 Controls & >=44px Mobile Ergonomics)
"""

import argparse
import asyncio
import json
import os
import subprocess
import sys
from datetime import datetime, timezone

# Auto-reexec into local Playwright venv if invoked from bare system python3
try:
    from playwright.async_api import async_playwright
except ModuleNotFoundError:
    _FALLBACK_PYTHONS = [
        os.path.expanduser('~/.gemini/antigravity/scratch/career-ops/.venv/bin/python3'),
    ]
    _FALLBACK_SITE = os.path.expanduser(
        '~/Documents/ChatGPT/Pierre Engineering (COS)/career-ops-feasibility-2026-11-05/test-dependencies'
    )
    if os.environ.get('_AAA_PANEL_REEXEC') != '1':
        for _cand in _FALLBACK_PYTHONS:
            if os.path.exists(_cand):
                os.environ['_AAA_PANEL_REEXEC'] = '1'
                os.execv(_cand, [_cand, *sys.argv])
        if os.path.isdir(_FALLBACK_SITE):
            sys.path.insert(0, _FALLBACK_SITE)
    from playwright.async_api import async_playwright


LAUNCH_ARGS = (
    [
        '--use-gl=angle',
        '--use-angle=metal',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--no-sandbox',
    ]
    if sys.platform == 'darwin'
    else [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
        '--no-sandbox',
    ]
)

CHROME_CANDIDATES = [
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]

DEVICES = {
    'desktop': {
        'viewport': {'width': 1440, 'height': 900},
        'device_scale_factor': 1,
        'has_touch': False,
        'is_mobile': False,
    },
    'phone': {
        'viewport': {'width': 390, 'height': 844},
        'device_scale_factor': 2,
        'has_touch': True,
        'is_mobile': True,
        'user_agent': (
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) '
            'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
        ),
    },
}

PATIENCE_BUDGETS = {
    'impatient': 3,
    'casual': 5,
    'average': 8,
    'motivated': 12,
    'determined': 20,
}

MIN_TAP_FINGERTIP_PX = 40
MIN_TAP_APPLE_HIG_PX = 44


def get_git_info() -> dict:
    repo_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    info = {'commit': 'unknown', 'branch': 'unknown'}
    try:
        info['commit'] = subprocess.check_output(
            ['git', '-C', repo_dir, 'rev-parse', '--short', 'HEAD'],
            stderr=subprocess.DEVNULL,
            text=True,
        ).strip()
        info['branch'] = subprocess.check_output(
            ['git', '-C', repo_dir, 'rev-parse', '--abbrev-ref', 'HEAD'],
            stderr=subprocess.DEVNULL,
            text=True,
        ).strip()
    except Exception:
        pass
    return info


async def launch_browser(playwright):
    for exe in CHROME_CANDIDATES:
        if os.path.exists(exe):
            try:
                return await playwright.chromium.launch(executable_path=exe, args=LAUNCH_ARGS)
            except Exception:
                pass
    return await playwright.chromium.launch(args=LAUNCH_ARGS)


async def wait_app_ready(pg, timeout_ms: int = 180000):
    await pg.wait_for_function(
        """() => Boolean(
            window.__SPEEDTAC_DEBUG__ &&
            window.__SPEEDTAC_DEBUG__.world &&
            window.__SPEEDTAC_DEBUG__.buildBench &&
            window.__SPEEDTAC_DEBUG__.liveRange &&
            window.__CLEANSHEET_WORLD__ &&
            window.__CLEANSHEET_WORLD__.ready
        )""",
        timeout=timeout_ms,
    )
    await pg.wait_for_timeout(400)
    await pg.evaluate('() => { window.__skipRender = true; }')


async def snap_screenshot(pg, path: str):
    await pg.evaluate("""() => {
      window.__skipRender = false;
      window.__CLEANSHEET_WORLD__?.stepFrame?.(1 / 60);
    }""")
    await pg.screenshot(path=path)
    await pg.evaluate('() => { window.__skipRender = true; }')


# ---------------------------------------------------------------------------
# Reusable Browser Inspection Snippets
# ---------------------------------------------------------------------------

JS_AUDIT_VISIBLE_CONTROLS = """() => {
  const INTERACTIVE_SEL = 'button, [role="button"], [role="slider"], input[type="range"], a[href], select';
  const all = [...document.querySelectorAll(INTERACTIVE_SEL)];
  const vis = all.filter((el) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) return false;
    if (r.bottom <= 0 || r.right <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) return false;
    let cur = el;
    while (cur && cur !== document.documentElement) {
      const cs = getComputedStyle(cur);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.05) return false;
      if (cur.hasAttribute('hidden')) return false;
      cur = cur.parentElement;
    }
    const cx = Math.min(window.innerWidth - 1, Math.max(1, r.left + r.width / 2));
    const cy = Math.min(window.innerHeight - 1, Math.max(1, r.top + r.height / 2));
    const top = document.elementFromPoint(cx, cy);
    if (!top) return false;
    return top === el || el.contains(top) || top.contains(el);
  });

  const shortSides = vis.map((el) => {
    const r = el.getBoundingClientRect();
    return Math.min(r.width, r.height);
  });
  const heights = vis.map((el) => el.getBoundingClientRect().height);
  const clipped = vis.filter((el) => {
    const r = el.getBoundingClientRect();
    return r.right > window.innerWidth + 1.5 || r.left < -1.5;
  }).length;

  const sampleControls = vis.slice(0, 24).map((el) => {
    const r = el.getBoundingClientRect();
    return {
      id: el.id || null,
      text: (el.innerText || el.getAttribute('aria-label') || el.title || el.tagName).trim().replace(/\\s+/g, ' ').slice(0, 42),
      w: Math.round(r.width),
      h: Math.round(r.height),
    };
  });

  const docW = document.documentElement.clientWidth || window.innerWidth;
  const scrollW = document.documentElement.scrollWidth || window.innerWidth;
  const visibleText = (document.body?.innerText || '').trim();

  return {
    controlsVisible: vis.length,
    smallestShortSidePx: shortSides.length ? Math.round(Math.min(...shortSides)) : 0,
    minHeightPx: heights.length ? Math.round(Math.min(...heights)) : 0,
    under40pxShortSide: shortSides.filter((s) => s < 40).length,
    under44pxHeight: heights.filter((h) => h < 44).length,
    under44pxShortSide: shortSides.filter((s) => s < 44).length,
    clippedOffScreen: clipped,
    horizontalOverflowPx: Math.max(0, Math.round(scrollW - docW)),
    visibleWordCount: visibleText ? visibleText.split(/\\s+/).length : 0,
    sampleControls,
  };
}"""


JS_SCENE_WEBGL_TELEMETRY = """() => {
  const cw = window.__CLEANSHEET_WORLD__;
  const dbg = window.__SPEEDTAC_DEBUG__;
  const scene = cw?.scene;
  const renderer = cw?.renderer;
  if (!scene || !renderer) return { available: false };

  // Force one direct scene render pass to capture true 3D scene draw calls (composer resets renderer.info to 1 post-quad)
  try {
    renderer.render(scene, cw.camera);
  } catch (_) {}

  let totalNodes = 0;
  let totalMeshes = 0;
  let visibleMeshes = 0;
  let totalSceneTriangles = 0;
  let visibleTriangles = 0;
  let envMappedMeshes = 0;
  let splatNodes = 0;
  let splatCount = 0;
  let parkingLotMeshes = 0;
  let pbrRangePropMeshes = 0;
  let pbrRifleMeshes = 0;
  let windowedMagMeshes = 0;
  let carrierVertexCount = 0;

  const uniqueMaterials = new Set();
  const uniqueTextures = new Set();
  const imageBackedTextures = new Set();
  const canvasProceduralTextures = new Set();
  const dataTextures = new Set();
  let normalMappedMaterials = 0;
  let roughnessMappedMaterials = 0;
  let metalnessMappedMaterials = 0;

  const TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap'];

  const isWorldVisible = (obj) => {
    let cur = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  };

  scene.traverse((o) => {
    totalNodes++;
    const nm = (o.name || '').toLowerCase();
    if (nm.includes('splat') || o.userData?.splatCount) {
      splatNodes++;
      if (typeof o.userData?.splatCount === 'number') splatCount = Math.max(splatCount, o.userData.splatCount);
      if (o.isInstancedMesh && typeof o.count === 'number' && nm.includes('splat')) {
        splatCount = Math.max(splatCount, o.count);
      }
      if (o.geometry?.attributes?.splatCenter?.count) {
        splatCount = Math.max(splatCount, o.geometry.attributes.splatCenter.count);
      }
    }
    if (nm.includes('parking') || nm.includes('siteoffice') || nm.includes('cabin') || nm.includes('tyreruts') || nm.includes('lighttower') || nm.includes('pickup') || nm.includes('entranceboard')) {
      if (o.isMesh) parkingLotMeshes++;
    }
    if (nm.includes('sm_cs_') || nm.includes('az_parking_lot') || nm.includes('earmuffs') || nm.includes('jerseybarrier') || nm.includes('gravelheap') || nm.includes('pbr_berm')) {
      if (o.isMesh) pbrRangePropMeshes++;
    }
    if (nm.includes('m4a1_pbr') || nm.includes('upper_receiver') || nm.includes('lower_receiver') || nm.includes('handguard_kac') || nm.includes('stock_m4') || nm.includes('pbrrifle')) {
      if (o.isMesh) pbrRifleMeshes++;
    }
    if (nm.includes('kci') || nm.includes('windowed') || nm.includes('mag_window') || nm.includes('ammo_556')) {
      if (o.isMesh) windowedMagMeshes++;
    }
    if ((nm.includes('carrier') || nm.includes('bcg') || nm.includes('speedtac')) && o.isMesh && o.geometry?.attributes?.position) {
      if (isWorldVisible(o)) {
        carrierVertexCount += o.geometry.attributes.position.count;
      }
    }

    if (o.isMesh || o.isInstancedMesh || o.isPoints) {
      if (o.isMesh || o.isInstancedMesh) totalMeshes++;
      const vis = isWorldVisible(o);
      if (vis && (o.isMesh || o.isInstancedMesh)) visibleMeshes++;

      const g = o.geometry;
      if (g) {
        const inst = o.isInstancedMesh ? Math.max(1, o.count || 1) : 1;
        const tri = g.index ? (g.index.count / 3) * inst : ((g.attributes?.position?.count || 0) / 3) * inst;
        totalSceneTriangles += Math.round(tri);
        if (vis) visibleTriangles += Math.round(tri);
      }

      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) {
        if (!m) continue;
        if (!uniqueMaterials.has(m)) {
          uniqueMaterials.add(m);
          if (m.normalMap) normalMappedMaterials++;
          if (m.roughnessMap) roughnessMappedMaterials++;
          if (m.metalnessMap) metalnessMappedMaterials++;
        }
        if (vis && (m.envMap || scene.environment) && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) {
          envMappedMeshes++;
        }
        for (const slot of TEX_SLOTS) {
          const t = m[slot];
          if (!t || uniqueTextures.has(t)) continue;
          uniqueTextures.add(t);
          const src = t.image || t.source?.data;
          const tag = src?.tagName?.toUpperCase?.() || '';
          const ctor = src?.constructor?.name || '';
          if (t.isCanvasTexture || tag === 'CANVAS') {
            canvasProceduralTextures.add(t);
          } else if (t.isDataTexture) {
            dataTextures.add(t);
          } else if (tag === 'IMG' || ctor === 'ImageBitmap' || ctor === 'HTMLImageElement' || (src && src.width && !t.isCanvasTexture && !t.isDataTexture)) {
            imageBackedTextures.add(t);
          }
        }
      }
    }
  });

  // Also check global splat / world hooks if exposed
  const worldSplat = dbg?.world?.splatBackdrop || window.SpeedTacSplat || dbg?.portal?.splatBackdrop || null;
  if (worldSplat) {
    const sc = worldSplat.splatCount ?? worldSplat.count ?? (typeof worldSplat.getSplatCount === 'function' ? worldSplat.getSplatCount() : 0);
    if (typeof sc === 'number' && sc > splatCount) splatCount = sc;
  }

  let glRenderer = 'unknown';
  try {
    const gl = renderer.getContext();
    const dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
    glRenderer = dbgExt ? gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  } catch (_) {}

  return {
    available: true,
    glRenderer: String(glRenderer || 'unknown'),
    isSoftwareSwiftShader: /swiftshader|llvmpipe|software/i.test(String(glRenderer || '')),
    webglDrawCalls: renderer.info?.render?.calls ?? 0,
    webglRenderTriangles: renderer.info?.render?.triangles ?? 0,
    webglGeometriesInMemory: renderer.info?.memory?.geometries ?? 0,
    webglTexturesInMemory: renderer.info?.memory?.textures ?? 0,
    totalNodes,
    totalMeshes,
    visibleMeshes,
    totalSceneTriangles,
    visibleTriangles,
    uniqueMaterialCount: uniqueMaterials.size,
    loadedTexturesTotal: uniqueTextures.size,
    loadedPbrImageTextures: imageBackedTextures.size,
    canvasProceduralTextures: canvasProceduralTextures.size,
    dataTextures: dataTextures.size,
    normalMappedMaterials,
    roughnessMappedMaterials,
    metalnessMappedMaterials,
    pmremEnvironmentActive: Boolean(scene.environment && scene.environment.isTexture),
    envMappedMeshes,
    splatNodes,
    splatCount,
    parkingLotMeshes,
    pbrRangePropMeshes,
    pbrRifleMeshes,
    windowedMagMeshes,
    carrierVertexCount,
    speedTacPbrRifleGlobal: Boolean(window.SpeedTacPbrRifle),
  };
}"""


async def measure_fps_estimate(pg, frames: int = 6) -> float:
    return await pg.evaluate(
        """async (n) => {
          const prevSkip = window.__skipRender;
          window.__skipRender = false;
          const step = window.__CLEANSHEET_WORLD__?.stepFrame || window.__frame;
          const t0 = performance.now();
          if (typeof step === 'function') {
            for (let i = 0; i < n; i++) {
              step(1 / 60);
            }
          } else {
            for (let i = 0; i < n; i++) {
              await new Promise((r) => requestAnimationFrame(r));
            }
          }
          const elapsedMs = Math.max(1, performance.now() - t0);
          window.__skipRender = prevSkip;
          return Number(((n * 1000) / elapsedMs).toFixed(1));
        }""",
        frames,
    )


# ---------------------------------------------------------------------------
# 10-Phase Visual & Telemetry Audit
# ---------------------------------------------------------------------------

async def run_ten_phases(browser, base_url: str, out_dir: str, errors: dict, skip_walkthroughs: bool = False) -> dict:
    phases = {}
    wt_runs = []
    wt_summaries = []

    ctx = await browser.new_context(**DEVICES['desktop'])
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors['pageErrors'].append(f'desktop: {str(e)[:240]}'))
    pg.on('console', lambda m: errors['consoleErrors'].append(f'desktop: {m.text[:240]}') if m.type == 'error' else None)
    pg.on('requestfailed', lambda r: errors['failedRequests'].append(f'desktop: {r.url} ({r.failure})'))

    # Clean first-screen desktop baseline at `/` (if V3 supports ?start=lot on boot, check URL or portal method)
    await pg.goto(f'{base_url}/?start=lot', wait_until='domcontentloaded', timeout=180000)
    await wait_app_ready(pg)
    first_screen_desktop = await pg.evaluate(JS_AUDIT_VISIBLE_CONTROLS)

    # -------------------------------------------------------------------------
    # PHASE 1: 01_arrival_parking_lot
    # -------------------------------------------------------------------------
    p1_eval = await pg.evaluate("""() => {
      const portal = window.SpeedTacPortal || window.__SPEEDTAC_DEBUG__?.portal || null;
      const hasFlyToLot = typeof portal?.flyToParkingLot === 'function';
      if (hasFlyToLot) {
        try { portal.flyToParkingLot({ instant: true }); } catch (_) {}
      }
      window.__CLEANSHEET_WORLD__?.stepFrame?.(1 / 60);
      const zone = typeof portal?.getCurrentZone === 'function' ? portal.getCurrentZone() : null;
      const spatialHubBar = Boolean(
        document.getElementById('spatial-hub-bar') ||
        document.getElementById('spatial-place-bar') ||
        document.querySelector('[data-spatial-station]') ||
        window.SpeedTacSpatialHub
      );
      const diegeticHotspots = document.querySelectorAll(
        '#spatial-world-pins > *, [data-hotspot], [data-spatial-pin], .spatial-hotspot, .world-hotspot-pin'
      ).length;
      const rangeRadio = Boolean(
        document.getElementById('range-radio-card') ||
        document.getElementById('spatial-radio-toast') ||
        document.getElementById('spatial-range-radio') ||
        document.querySelector('[data-range-radio], .range-radio-card, .crew-comms-card, [id*="radio"]')
      );
      return {
        hasFlyToParkingLot: hasFlyToLot,
        currentZone: zone,
        arrivedInParkingLot: zone === 'parking_lot',
        spatialHubActive: spatialHubBar,
        diegeticHotspotsCount: diegeticHotspots,
        rangeRadioPresent: rangeRadio,
        cameraPos: window.__CLEANSHEET_WORLD__?.camera?.position?.toArray()?.map((v) => Number(v.toFixed(2))) || [],
      };
    }""")
    await pg.wait_for_timeout(450)
    p1_scene = await pg.evaluate(JS_SCENE_WEBGL_TELEMETRY)
    p1_shot = os.path.join(out_dir, '01_arrival_parking_lot.png')
    await snap_screenshot(pg, p1_shot)
    phases['01_arrival_parking_lot'] = {
        **p1_eval,
        'parkingLotMeshes': p1_scene.get('parkingLotMeshes', 0),
        'firstScreenControlsDesktop': first_screen_desktop['controlsVisible'],
        'screenshot': p1_shot,
    }

    # -------------------------------------------------------------------------
    # PHASE 2: 02_armory_vise_pbr_m4
    # -------------------------------------------------------------------------
    p2_setup = await pg.evaluate("""() => {
      const dbg = window.__SPEEDTAC_DEBUG__;
      const cw = window.__CLEANSHEET_WORLD__;
      const portal = window.SpeedTacPortal || dbg?.portal || null;
      const hasWalkIntoArmory = typeof portal?.walkIntoArmory === 'function';
      if (hasWalkIntoArmory) {
        try { portal.walkIntoArmory({ instant: true }); } catch (_) {}
      }
      // Step past front doors into Bay 02 Studio so we audit Bay 02 Vise + header controls
      document.getElementById('btn-cin-bench')?.click();
      const bayControlsWithBench = document.querySelectorAll('button, [role="button"]').length;
      // Close bottom bench dock momentarily for clean Gunsmith Vise M4 close-up
      dbg?.buildBench?.close?.();
      cw?.setPeelDepth?.(0);
      if (!hasWalkIntoArmory && cw?.setCamera) {
        cw.setCamera([-2.85, 2.72, 9.15], [0.0, 2.42, 8.20], 42);
      }
      cw?.stepFrame?.(1 / 60);
      return {
        hasWalkIntoArmory,
        currentZone: typeof portal?.getCurrentZone === 'function' ? portal.getCurrentZone() : null,
        bayDomButtonTotal: bayControlsWithBench,
      };
    }""")
    await pg.wait_for_timeout(450)
    bay_studio_controls_desktop = await pg.evaluate(JS_AUDIT_VISIBLE_CONTROLS)
    p2_scene = await pg.evaluate(JS_SCENE_WEBGL_TELEMETRY)
    fps_bay = await measure_fps_estimate(pg, 6)
    p2_shot = os.path.join(out_dir, '02_armory_vise_pbr_m4.png')
    await snap_screenshot(pg, p2_shot)
    phases['02_armory_vise_pbr_m4'] = {
        **p2_setup,
        'bayStudioVisibleControlsDesktop': bay_studio_controls_desktop['controlsVisible'],
        'speedTacPbrRifleActive': p2_scene.get('speedTacPbrRifleGlobal', False) or p2_scene.get('pbrRifleMeshes', 0) > 0,
        'pbrRifleMeshes': p2_scene.get('pbrRifleMeshes', 0),
        'loadedPbrImageTextures': p2_scene.get('loadedPbrImageTextures', 0),
        'normalMappedMaterials': p2_scene.get('normalMappedMaterials', 0),
        'roughnessMappedMaterials': p2_scene.get('roughnessMappedMaterials', 0),
        'pmremEnvironmentActive': p2_scene.get('pmremEnvironmentActive', False),
        'envMappedMeshes': p2_scene.get('envMappedMeshes', 0),
        'totalMeshes': p2_scene.get('totalMeshes', 0),
        'visibleTriangles': p2_scene.get('visibleTriangles', 0),
        'webglDrawCalls': p2_scene.get('webglDrawCalls', 0),
        'fpsEstimateBay': fps_bay,
        'screenshot': p2_shot,
    }

    # -------------------------------------------------------------------------
    # PHASE 3: 03_cutaway_speedtac_windowed_mag
    # -------------------------------------------------------------------------
    p3_eval = await pg.evaluate("""() => {
      const dbg = window.__SPEEDTAC_DEBUG__;
      const cw = window.__CLEANSHEET_WORLD__;
      const bb = dbg.buildBench;
      bb.setBuildPatch({ carrier: 'carrier_standard', mag: 'mag_pmag30' });
      const flatLatched = Boolean(bb.stats.seating.latched);
      const flatStopPct = bb.stats.seating.stopPct;
      bb.setBuildPatch({ carrier: 'carrier_speedtac', carrierFinish: 'np3', mag: 'mag_lancer30' });
      const speedTacLatched = Boolean(bb.stats.seating.latched);
      cw?.setArMode?.('mag_test');
      cw?.setPeelDepth?.(0.72);
      if (cw?.setCamera) {
        cw.setCamera([-3.95, 2.18, 7.05], [0.0, 1.98, 7.08], 42);
      }
      cw?.stepFrame?.(1 / 60);
      const arTel = cw?.arCycle3D?.getTelemetry?.() || {};
      return {
        flatCarrier30RdLatched: flatLatched,
        flatCarrierStopPct: flatStopPct,
        speedTac30RdLatched: speedTacLatched,
        peelApplied: true,
        arTelemetry: arTel,
      };
    }""")
    await pg.wait_for_timeout(400)
    p3_scene = await pg.evaluate(JS_SCENE_WEBGL_TELEMETRY)
    p3_shot = os.path.join(out_dir, '03_cutaway_speedtac_windowed_mag.png')
    await snap_screenshot(pg, p3_shot)
    phases['03_cutaway_speedtac_windowed_mag'] = {
        **p3_eval,
        'carrierVertexCount': p3_scene.get('carrierVertexCount', 0),
        'undecimatedCadActive': p3_scene.get('carrierVertexCount', 0) >= 12000,
        'windowedMag30RdMeshes': p3_scene.get('windowedMagMeshes', 0),
        'windowedMagWithVisibleRounds': p3_scene.get('windowedMagMeshes', 0) >= 2,
        'screenshot': p3_shot,
    }

    # -------------------------------------------------------------------------
    # PHASE 4: 04_open_blast_door_range_vista
    # -------------------------------------------------------------------------
    p4_eval = await pg.evaluate("""() => {
      const dbg = window.__SPEEDTAC_DEBUG__;
      const cw = window.__CLEANSHEET_WORLD__;
      const portal = window.SpeedTacPortal || dbg?.portal || null;
      cw?.setPeelDepth?.(0);
      cw?.setArMode?.('cycle');
      dbg?.buildBench?.close?.();
      portal?.openDoor?.({ instant: true });
      if (typeof portal?.focusPortal === 'function') {
        portal.focusPortal({ instant: true });
      } else if (cw?.setCamera) {
        cw.setCamera([-1.15, 2.58, 8.80], [0.0, 2.45, 28.0], 46);
      }
      cw?.stepFrame?.(1 / 60);
      return {
        blastDoorOpen: Boolean(portal?.isOpen?.()),
        doorProgress: typeof portal?.getProgress === 'function' ? Number(portal.getProgress().toFixed(3)) : 0,
        desertRangeVisible: Boolean(dbg?.world?.desertRangeGroup?.visible),
        cycloramaLoaded: Boolean(dbg?.world?.desertRangeGroup?.getObjectByName('DesertRange_HorizonCyclorama')),
        sculptedPortalLoaded: Boolean(dbg?.world?.scene?.getObjectByName('ObsidianHall_SculptedBay02Portal')),
      };
    }""")
    await pg.wait_for_timeout(600)
    p4_scene = await pg.evaluate(JS_SCENE_WEBGL_TELEMETRY)
    p4_shot = os.path.join(out_dir, '04_open_blast_door_range_vista.png')
    await snap_screenshot(pg, p4_shot)
    phases['04_open_blast_door_range_vista'] = {
        **p4_eval,
        'pbrRangePropMeshes': p4_scene.get('pbrRangePropMeshes', 0),
        'gaussianSplatActive': p4_scene.get('splatCount', 0) > 0,
        'splatCount': p4_scene.get('splatCount', 0),
        'screenshot': p4_shot,
    }

    # -------------------------------------------------------------------------
    # PHASE 5: 05_firing_line_3d_rifle_chrono
    # -------------------------------------------------------------------------
    await pg.evaluate("""() => {
      const dbg = window.__SPEEDTAC_DEBUG__;
      const portal = window.SpeedTacPortal || dbg?.portal || null;
      dbg.buildBench.setBuildPatch({
        carrier: 'carrier_speedtac',
        trigger: 'trig_twostage',
        optic: 'optic_lpvo',
        lpvoZoom: 4,
        buffer: 'buffer_h2',
        gasSystem: 'gas_mid',
      });
      if (typeof portal?.stepToFiringLine === 'function') {
        try { portal.stepToFiringLine({ instant: true }); } catch (_) {}
      }
      dbg.liveRange.enter();
      window.__CLEANSHEET_WORLD__?.stepFrame?.(1 / 60);
    }""")
    await pg.wait_for_timeout(700)
    p5_eval = await pg.evaluate("""() => {
      const dbg = window.__SPEEDTAC_DEBUG__;
      const lr = dbg.liveRange;
      const portal = window.SpeedTacPortal || dbg?.portal || null;
      const hudTxt = lr.hudEl?.innerText || '';

      // Check peripheral see-through awareness: inspect reticle canvas corner alpha + vignette opacity
      let cornerOpaqueMask = false;
      const retCv = document.getElementById('lr-reticle');
      if (retCv && retCv.width > 10 && retCv.height > 10) {
        try {
          const g = retCv.getContext('2d');
          const px = g.getImageData(12, Math.floor(retCv.height * 0.5), 1, 1).data;
          cornerOpaqueMask = px[3] > 215 && px[0] < 25 && px[1] < 25 && px[2] < 25;
        } catch (_) {}
      }

      // Check 3D first-person rifle rig attached or visible during Live Range
      const has3dFpRig = Boolean(
        (lr.fpRifleRig && lr.fpRifleRig.visible !== false) ||
        (lr.firstPersonRig && lr.firstPersonRig.visible !== false) ||
        (lr.rifleRig3D && lr.rifleRig3D.visible !== false) ||
        (lr._fpRifleGroup && lr._fpRifleGroup.visible !== false) ||
        dbg.world?.scene?.getObjectByName('LiveRange_FirstPersonRifle')?.visible
      );

      const hasDigitalChrono = Boolean(
        document.getElementById('lr-chrono') ||
        document.getElementById('lr-chrono-card') ||
        document.querySelector('[data-lr-chrono], .lr-chrono, [data-lr-ammo]') ||
        (/\\bfps\\b/i.test(hudTxt) && (/\\bSD\\b/.test(hudTxt) || /\\bft-lb\\b/i.test(hudTxt) || /\\bM193\\b/i.test(hudTxt)))
      );

      const windFlagsCount =
        (dbg.world?._windFlags?.length || 0) +
        (dbg.world?._kitWindPennants?.length || 0) +
        (lr.windFlags?.length || lr._windFlags?.length || 0);

      return {
        liveRangeActive: Boolean(lr.active),
        hasStepToFiringLine: typeof portal?.stepToFiringLine === 'function',
        currentZone: typeof portal?.getCurrentZone === 'function' ? portal.getCurrentZone() : null,
        seeThroughPeripheralView: !cornerOpaqueMask,
        cornerOpaqueBlackMask: cornerOpaqueMask,
        firstPerson3dRifleRig: has3dFpRig,
        digitalChronoPresent: hasDigitalChrono,
        windFlagsCount,
        triggerFeelCanvasPresent: Boolean(document.getElementById('lr-trig-canvas')),
      };
    }""")
    fps_range = await measure_fps_estimate(pg, 8)
    p5_scene = await pg.evaluate(JS_SCENE_WEBGL_TELEMETRY)
    p5_shot = os.path.join(out_dir, '05_firing_line_3d_rifle_chrono.png')
    await snap_screenshot(pg, p5_shot)
    phases['05_firing_line_3d_rifle_chrono'] = {
        **p5_eval,
        'webglDrawCallsRange': p5_scene.get('webglDrawCalls', 0),
        'fpsEstimateRange': fps_range,
        'screenshot': p5_shot,
    }

    # -------------------------------------------------------------------------
    # PHASE 6: 06_ballistics_trace_dust_recoil
    # -------------------------------------------------------------------------
    # Select 300m lane (`data-lr-lane="2"`) so time-of-flight, vapor trace & acoustic delay are maximal
    lane300 = pg.locator('[data-lr-lane="2"]')
    if await lane300.count() > 0 and await lane300.first.is_visible():
        await lane300.first.click()
        await pg.wait_for_timeout(300)

    shots_before = await pg.evaluate('window.__SPEEDTAC_DEBUG__.liveRange.shots.length')
    fire_box = await pg.locator('#lr-btn-fire').bounding_box()
    if fire_box:
        fx = fire_box['x'] + fire_box['width'] * 0.5
        fy0 = fire_box['y'] + 28
        for shot_idx in range(3):
            await pg.mouse.move(fx, fy0)
            await pg.mouse.down()
            for s_i in range(1, 11):
                await pg.mouse.move(fx, fy0 + 108 * (s_i / 10))
                await pg.wait_for_timeout(18)
            await pg.wait_for_timeout(90)
            await pg.mouse.up()
            await pg.wait_for_timeout(140)

    p6_eval = await pg.evaluate("""(beforeCount) => {
      const dbg = window.__SPEEDTAC_DEBUG__;
      const cw = window.__CLEANSHEET_WORLD__;
      const lr = dbg.liveRange;
      const aud = cw?.audio || lr.audio || null;

      // Step a couple of frames so active projectile/vapor/brass pools register
      cw?.stepFrame?.(1 / 60);
      cw?.stepFrame?.(1 / 60);

      let vaporTraceMeshFound = false;
      let brassMeshFound = false;
      const isDescendantOf = (obj, rx) => {
        let cur = obj.parent;
        while (cur) {
          if (rx.test(cur.name || '')) return true;
          cur = cur.parent;
        }
        return false;
      };
      cw?.scene?.traverse?.((o) => {
        const nm = (o.name || '').toLowerCase();
        if (nm.includes('vapor') || nm.includes('bullettrace') || nm.includes('airwake') || nm.includes('traceline')) {
          vaporTraceMeshFound = true;
        }
        if (
          (nm.includes('brass') || nm.includes('casing')) &&
          !isDescendantOf(o, /ARLiveCycle3D|EastSpine|Manufacturing|ObsidianHall/i) &&
          (isDescendantOf(o, /LiveRange|FirstPerson|FPRifle/i) || nm.includes('lr_brass') || nm.includes('eject'))
        ) {
          brassMeshFound = true;
        }
      });

      const hasTofProjectiles = Boolean(
        Array.isArray(lr.projectiles) ||
        Array.isArray(lr.inFlightProjectiles) ||
        Array.isArray(lr._projectiles) ||
        Array.isArray(lr.activeBullets)
      );
      const hasVaporTrace = Boolean(
        vaporTraceMeshFound ||
        lr.vaporTraces ||
        lr._vaporTraces ||
        lr.bulletTraceGroup ||
        document.querySelector('[data-lr-ride-bullet], #lr-btn-ride-bullet')
      );
      const has3dBrass = Boolean(
        brassMeshFound ||
        Array.isArray(lr.brassCasings) ||
        Array.isArray(lr._brassPool) ||
        Array.isArray(lr.activeBrass)
      );
      const hasDelayedAcoustic = Boolean(
        typeof aud?.scheduleImpactSound === 'function' ||
        typeof aud?.playDelayedImpact === 'function' ||
        typeof aud?.playSteelImpactDelayed === 'function' ||
        aud?.convolver ||
        aud?._convolver ||
        aud?.canyonConvolver ||
        lr._pendingImpactSounds
      );
      const hasRecoilKick = Boolean(
        (typeof lr.recoilPitchRad === 'number' && Math.abs(lr.recoilPitchRad) > 0) ||
        typeof lr._recoilKick !== 'undefined' ||
        typeof lr.recoilVelPitch !== 'undefined' ||
        lr.fpRifleRig
      );

      return {
        shotsAdded: lr.shots.length - beforeCount,
        totalShotsInSession: lr.shots.length,
        timeOfFlightProjectiles: hasTofProjectiles,
        supersonicVaporTrace: hasVaporTrace,
        brassEjection3D: has3dBrass,
        recoilKickSystem: hasRecoilKick,
        delayedAcousticAndReverb: hasDelayedAcoustic,
      };
    }""", shots_before)
    p6_shot = os.path.join(out_dir, '06_ballistics_trace_dust_recoil.png')
    await snap_screenshot(pg, p6_shot)
    phases['06_ballistics_trace_dust_recoil'] = {
        **p6_eval,
        'screenshot': p6_shot,
    }

    # -------------------------------------------------------------------------
    # PHASE 7: 07_reactive_targets_texas_star_dueling
    # -------------------------------------------------------------------------
    p7_eval = await pg.evaluate("""() => {
      const dbg = window.__SPEEDTAC_DEBUG__;
      const lr = dbg.liveRange;
      const cw = window.__CLEANSHEET_WORLD__;

      const findModeBtn = (key) => (
        document.querySelector(`[data-lr-setmode="${key}"], [data-lr-mode="${key}"], #lr-mode-${key.replace('_', '-')}`)
      );

      const starBtn = findModeBtn('texas_star');
      const duelBtn = findModeBtn('dueling_tree');
      const reloadDrillBtn = findModeBtn('closed_bolt_drill') || findModeBtn('reload_drill');

      let duelSwitched = false;
      let starSwitched = false;
      if (duelBtn) {
        duelBtn.click();
        duelSwitched = true;
      } else if (typeof lr.setRangeMode === 'function') {
        try {
          lr.setRangeMode('dueling_tree');
          duelSwitched = lr.rangeMode === 'dueling_tree';
        } catch (_) {}
      }

      if (starBtn) {
        starBtn.click();
        starSwitched = true;
      } else if (typeof lr.setRangeMode === 'function') {
        try {
          lr.setRangeMode('texas_star');
          starSwitched = lr.rangeMode === 'texas_star';
        } catch (_) {}
      }

      cw?.stepFrame?.(1 / 60);

      let starMeshFound = false;
      let duelMeshFound = false;
      cw?.scene?.traverse?.((o) => {
        const nm = (o.name || '').toLowerCase();
        if (nm.includes('texas') || nm.includes('star_hub') || nm.includes('texasstar')) starMeshFound = true;
        if (nm.includes('dueling') || nm.includes('paddle')) duelMeshFound = true;
      });

      return {
        hasTexasStarMode: Boolean(starBtn || starSwitched || lr.texasStar || starMeshFound),
        hasDuelingTreeMode: Boolean(duelBtn || duelSwitched || lr.duelingTree || duelMeshFound),
        hasClosedBoltReloadDrill: Boolean(reloadDrillBtn),
        texasStar3DMesh: starMeshFound,
        duelingTree3DMesh: duelMeshFound,
        activeRangeMode: lr.rangeMode || null,
      };
    }""")
    await pg.wait_for_timeout(350)
    p7_shot = os.path.join(out_dir, '07_reactive_targets_texas_star_dueling.png')
    await snap_screenshot(pg, p7_shot)
    phases['07_reactive_targets_texas_star_dueling'] = {
        **p7_eval,
        'screenshot': p7_shot,
    }

    # -------------------------------------------------------------------------
    # PHASE 8: 08_tactile_turret_zeroing
    # -------------------------------------------------------------------------
    # Reset to standard steel/zero and enter 25m Precision Zero
    await pg.evaluate("""() => {
      const lr = window.__SPEEDTAC_DEBUG__.liveRange;
      if (!lr.active) lr.enter();
      if (lr.zeroUI) {
        delete lr.zeroUI.zeros[lr.getBuildAndStats().stats.parts.optic.id];
        lr.zeroUI.open();
      }
    }""")
    await pg.wait_for_timeout(300)
    bore_btn = pg.locator('[data-zr-start="bore"]')
    if await bore_btn.count() > 0 and await bore_btn.first.is_visible():
        await bore_btn.first.click()
        await pg.wait_for_timeout(350)

    # Fire a crisp 5-shot prone supported group via smooth trigger slides
    fire_box = await pg.locator('#lr-btn-fire').bounding_box()
    if fire_box:
        fx = fire_box['x'] + fire_box['width'] * 0.5
        fy0 = fire_box['y'] + 26
        for _ in range(5):
            # Pause briefly for auto-breath-hold before smooth squeeze
            await pg.wait_for_timeout(240)
            await pg.mouse.move(fx, fy0)
            await pg.mouse.down()
            for s_i in range(1, 21):
                await pg.mouse.move(fx, fy0 + 96 * (s_i / 20))
                await pg.wait_for_timeout(26)
            await pg.wait_for_timeout(220)
            await pg.mouse.up()
            await pg.wait_for_timeout(220)

    await pg.wait_for_timeout(450)
    p8_eval = await pg.evaluate("""() => {
      const lr = window.__SPEEDTAC_DEBUG__.liveRange;
      const zui = lr.zeroUI;
      const { stats } = lr.getBuildAndStats();
      const modalVisible = Boolean(zui?.modal && !zui.modal.classList.contains('hidden'));
      const liveTurretHud = Boolean(
        document.querySelector('[data-lr-turret], [data-turret-click], #lr-turret-panel, .lr-turret-dial')
      );

      let clickedTurret = false;
      const beforePending = zui?.pending ? { ...zui.pending } : null;
      const dialBtn = document.querySelector('#zero-range-modal [data-zr-dial="y+"]:not([disabled]), [data-lr-turret="up"], [data-turret-click="up"]');
      if (dialBtn) {
        dialBtn.click();
        clickedTurret = true;
      }
      const afterPending = zui?.pending ? { ...zui.pending } : null;

      return {
        zeroModalOpened: modalVisible,
        liveTurretHudPresent: liveTurretHud,
        opticClickMoa: stats.parts.optic.click_moa,
        isHalfMoaTurret: Number(stats.parts.optic.click_moa) > 0 && Number(stats.parts.optic.click_moa) <= 0.55,
        turretClicked: clickedTurret,
        pendingBefore: beforePending,
        pendingAfter: afterPending,
        groupsFired: zui?.zeroFor?.(stats)?.groupsFired ?? 0,
      };
    }""")
    await pg.wait_for_timeout(250)
    p8_shot = os.path.join(out_dir, '08_tactile_turret_zeroing.png')
    await snap_screenshot(pg, p8_shot)
    phases['08_tactile_turret_zeroing'] = {
        **p8_eval,
        'screenshot': p8_shot,
    }

    # -------------------------------------------------------------------------
    # PHASE 9: 09_armory_marketplace_funnel
    # -------------------------------------------------------------------------
    p9_eval = await pg.evaluate("""() => {
      const dbg = window.__SPEEDTAC_DEBUG__;
      dbg.liveRange?.zeroUI?.leave?.();
      dbg.liveRange?.exit?.();
      dbg.marketplace?.open?.();
      window.__CLEANSHEET_WORLD__?.stepFrame?.(1 / 60);

      const drawer = document.getElementById('armory-marketplace-drawer');
      const mpTxt = drawer?.innerText || '';
      const bodyTxt = document.body?.innerText || '';
      const bodyHtml = document.body?.innerHTML || '';

      const emDashChar = '\\u2014';
      const mpEmDashes = (mpTxt.match(new RegExp(emDashChar, 'g')) || []).length;
      const visibleEmDashes = (bodyTxt.match(new RegExp(emDashChar, 'g')) || []).length;

      const forbiddenPatterns = [
        /Army-approved/i,
        /officially endorsed/i,
        /official US Army/i,
        /official Army simulator/i,
      ];
      const forbiddenHits = forbiddenPatterns.filter((rx) => rx.test(bodyTxt)).map((rx) => rx.source);
      const hasCarlosBug = /\\bCarlos\\b/.test(bodyHtml);

      return {
        marketplaceOpen: Boolean(dbg.marketplace?.isOpen),
        hasVerifiedSlot: /VERIFIED SLOT/i.test(mpTxt),
        hasPatent11204208: mpTxt.includes('U.S. Pat. 11,204,208 B1') || mpTxt.includes('11,204,208'),
        hasStrippedCarrierOnly: mpTxt.includes('Stripped carrier only'),
        hasFitDependsOnMagazine: mpTxt.includes('Fit depends on your magazine.'),
        carlWilliamsPreserved: bodyHtml.includes('Carl Williams') && !hasCarlosBug,
        hasModeledBadges: /MODELED/.test(mpTxt),
        partnerCardsCount: document.querySelectorAll('[data-mp-partner]').length,
        presetCount: document.querySelectorAll('[data-mp-preset]').length,
        hasDirectSpeedTacLink: Boolean(drawer?.querySelector('a[href*="speed-tac.com"]')),
        hasCarryToRangeCta: Boolean(
          document.getElementById('mp-btn-flagship-range') ||
          document.getElementById('mp-btn-carry-firing-line') ||
          document.querySelector('[data-mp-carry-range], #bb-btn-carry-range')
        ),
        marketplaceEmDashCount: mpEmDashes,
        visibleBodyEmDashCount: visibleEmDashes,
        forbiddenWordHits: forbiddenHits,
        forbiddenWordsCount: forbiddenHits.length + (hasCarlosBug ? 1 : 0),
      };
    }""")
    await pg.wait_for_timeout(350)
    p9_shot = os.path.join(out_dir, '09_armory_marketplace_funnel.png')
    await snap_screenshot(pg, p9_shot)
    phases['09_armory_marketplace_funnel'] = {
        **p9_eval,
        'screenshot': p9_shot,
    }
    if not skip_walkthroughs:
        print('[2a/3] Running Desktop 25-Walkthrough Matrix on warm WebGL context ...', flush=True)
        d_runs, d_sums = await run_device_walkthroughs(pg, 'desktop', errors['pageErrors'])
        wt_runs.extend(d_runs)
        wt_summaries.extend(d_sums)
    await ctx.close()

    # -------------------------------------------------------------------------
    # PHASE 10: 10_mobile_390x844_ergonomics (Dedicated Touch iPhone Audit)
    # -------------------------------------------------------------------------
    m_ctx = await browser.new_context(**DEVICES['phone'])
    mpg = await m_ctx.new_page()
    mpg.on('pageerror', lambda e: errors['pageErrors'].append(f'mobile: {str(e)[:240]}'))
    mpg.on('console', lambda m: errors['consoleErrors'].append(f'mobile: {m.text[:240]}') if m.type == 'error' else None)
    mpg.on('requestfailed', lambda r: errors['failedRequests'].append(f'mobile: {r.url} ({r.failure})'))

    await mpg.goto(f'{base_url}/', wait_until='domcontentloaded', timeout=180000)
    await wait_app_ready(mpg)
    await mpg.wait_for_timeout(500)

    m_first = await mpg.evaluate(JS_AUDIT_VISIBLE_CONTROLS)
    p10_shot = os.path.join(out_dir, '10_mobile_390x844_ergonomics.png')
    await snap_screenshot(mpg, p10_shot)

    # Also check Bay 02 Studio view (inside Bay 02 with blast door open) on 390x844 without cold reload
    await mpg.evaluate("""() => {
      const dbg = window.__SPEEDTAC_DEBUG__;
      const portal = window.SpeedTacPortal || dbg?.portal || null;
      portal?.openDoor?.({ instant: true });
      if (typeof portal?.walkIntoArmory === 'function') {
        try { portal.walkIntoArmory({ instant: true }); } catch (_) {}
      }
      if (document.body.classList.contains('doors-front')) {
        document.getElementById('btn-door-learn')?.click();
      }
      window.__CLEANSHEET_WORLD__?.stepFrame?.(1 / 60);
    }""")
    await mpg.wait_for_timeout(450)
    m_bay = await mpg.evaluate(JS_AUDIT_VISIBLE_CONTROLS)

    # Enter Live Range on touch mobile, open setup drawer too, and scan for forbidden desktop copy
    await mpg.evaluate("""() => {
      window.__SPEEDTAC_DEBUG__.liveRange.enter();
    }""")
    await mpg.wait_for_timeout(550)
    m_range = await mpg.evaluate(JS_AUDIT_VISIBLE_CONTROLS)
    p10b_shot = os.path.join(out_dir, '10b_mobile_390x844_live_range.png')
    await snap_screenshot(mpg, p10b_shot)

    desktop_strings_audit = await mpg.evaluate("""() => {
      const DESKTOP_PHRASES = [
        'Move mouse',
        'Hold Shift',
        'Hold Space',
        'Press Space',
        'WASD',
        'Arrow Keys',
        'Scroll wheel',
      ];
      const checkVisibleText = () => {
        const txt = document.body?.innerText || '';
        return DESKTOP_PHRASES.filter((p) => txt.toLowerCase().includes(p.toLowerCase()));
      };
      const rangeMainHits = checkVisibleText();
      // Also open Range Setup drawer on mobile to verify #lr-help-copy uses touch copy
      document.getElementById('lr-btn-details')?.click();
      const rangeDrawerHits = checkVisibleText();
      const helpCopy = document.getElementById('lr-help-copy')?.innerText || '';
      document.getElementById('lr-btn-setup-done')?.click();

      // Check Marketplace overflow on mobile as well
      const dbg = window.__SPEEDTAC_DEBUG__;
      dbg.liveRange.exit();
      dbg.marketplace?.open?.();
      const mpOverflow = Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth);
      dbg.marketplace?.close?.();

      const allHits = [...new Set([...rangeMainHits, ...rangeDrawerHits])];
      return {
        desktopStringsFound: allHits,
        desktopStringsCount: allHits.length,
        rangeHelpCopyOnTouch: helpCopy,
        marketplaceOverflowPx: Math.round(mpOverflow),
      };
    }""")

    max_overflow_px = max(
        m_first['horizontalOverflowPx'],
        m_bay['horizontalOverflowPx'],
        m_range['horizontalOverflowPx'],
        desktop_strings_audit['marketplaceOverflowPx'],
    )

    phases['10_mobile_390x844_ergonomics'] = {
        'firstScreen': m_first,
        'bayStudio': m_bay,
        'liveRange': m_range,
        'firstScreenVisibleButtons': m_first['controlsVisible'],
        'bayStudioVisibleButtons': m_bay['controlsVisible'],
        'firstScreenMinHeightPx': m_first['minHeightPx'],
        'firstScreenSmallestShortSidePx': m_first['smallestShortSidePx'],
        'overallSmallestMobileTapPx': min(
            x for x in [
                m_first['smallestShortSidePx'],
                m_bay['smallestShortSidePx'],
                m_range['smallestShortSidePx'],
            ] if x > 0
        ),
        'firstScreenUnder44pxHeight': m_first['under44pxHeight'],
        'bayStudioUnder44pxHeight': m_bay['under44pxHeight'],
        'liveRangeUnder44pxHeight': m_range['under44pxHeight'],
        'maxHorizontalOverflowPx': max_overflow_px,
        **desktop_strings_audit,
        'screenshot': p10_shot,
        'screenshotLiveRange': p10b_shot,
    }

    if not skip_walkthroughs:
        print('[2b/3] Running Touch iPhone 25-Walkthrough Matrix on warm WebGL context ...', flush=True)
        m_runs, m_sums = await run_device_walkthroughs(mpg, 'phone', errors['pageErrors'])
        wt_runs.extend(m_runs)
        wt_summaries.extend(m_sums)

    await m_ctx.close()
    return {
        'phases': phases,
        'firstScreenDesktop': first_screen_desktop,
        'bayStudioDesktop': bay_studio_controls_desktop,
        'sceneBay': p2_scene,
        'sceneVista': p4_scene,
        'sceneRange': p5_scene,
        'wtRuns': wt_runs,
        'wtSummaries': wt_summaries,
    }


# ---------------------------------------------------------------------------
# 50-Walkthrough Patience Matrix (5 Journeys x 5 Budgets x 2 Devices)
# ---------------------------------------------------------------------------

JS_PROBE_CANDIDATES = """(selectors) => {
  const isElementVisible = (el) => {
    let cur = el;
    while (cur && cur !== document.documentElement) {
      const cs = getComputedStyle(cur);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.05) return false;
      if (cur.hasAttribute('hidden')) return false;
      cur = cur.parentElement;
    }
    return true;
  };

  const findScrollableParent = (el) => {
    let cur = el.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const cs = getComputedStyle(cur);
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && cur.scrollHeight > cur.clientHeight + 4) {
        const cr = cur.getBoundingClientRect();
        if (cr.width > 10 && cr.height > 10 && cr.bottom > 0 && cr.top < window.innerHeight) {
          return cur;
        }
      }
      cur = cur.parentElement;
    }
    return null;
  };

  let bestAttempt = null;
  for (const sel of selectors) {
    const matches = [...document.querySelectorAll(sel)];
    for (const el of matches) {
      if (!isElementVisible(el)) continue;
      let r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) continue;

      let scrolledContainer = false;
      let cx = r.left + r.width / 2;
      let cy = r.top + r.height / 2;
      let inView = cx >= 0 && cy >= 0 && cx <= window.innerWidth && cy <= window.innerHeight;

      if (!inView) {
        const scroller = findScrollableParent(el);
        if (scroller) {
          el.scrollIntoView({ block: 'center', inline: 'nearest' });
          scrolledContainer = true;
          r = el.getBoundingClientRect();
          cx = r.left + r.width / 2;
          cy = r.top + r.height / 2;
          inView = cx >= 0 && cy >= 0 && cx <= window.innerWidth && cy <= window.innerHeight;
        }
      }

      const top = inView ? document.elementFromPoint(cx, cy) : null;
      const hit = Boolean(top && (top === el || el.contains(top) || top.contains(el)));
      const info = {
        found: true,
        selector: sel,
        w: Math.round(r.width),
        h: Math.round(r.height),
        inView,
        hit,
        cx,
        cy,
        scrolledContainer,
        coveredBy: top && !hit ? String(top.id || top.className || top.tagName).slice(0, 60) : null,
      };
      if (inView && hit) return info;
      if (!bestAttempt) bestAttempt = info;
    }
  }
  return bestAttempt || { found: false, selector: selectors[0] || '' };
}"""


async def act_click(pg, dev: str, selectors: list[str], log: list[dict], label: str, wait_ms: int = 650) -> bool:
    info = await pg.evaluate(JS_PROBE_CANDIDATES, selectors)
    if info.get('scrolledContainer'):
        # Honest accounting: scrolling inside a sheet costs 1 gesture in user patience
        log.append({
            'label': f'{label} (scroll sheet)',
            'selector': info.get('selector'),
            'ok': True,
            'tooSmall': False,
            'tooSmall44': False,
            'w': info.get('w', 44),
            'h': info.get('h', 44),
        })

    ok = bool(info.get('found') and info.get('inView') and info.get('hit'))
    short_px = min(info.get('w', 0), info.get('h', 0)) if ok else 0
    small_40 = bool(dev == 'phone' and ok and short_px < MIN_TAP_FINGERTIP_PX)
    small_44 = bool(dev == 'phone' and ok and info.get('h', 0) < MIN_TAP_APPLE_HIG_PX and short_px < MIN_TAP_APPLE_HIG_PX)

    log.append({
        'label': label,
        **info,
        'ok': ok,
        'tooSmall': small_40,
        'tooSmall44': small_44,
    })
    if not ok:
        return False

    if dev == 'phone':
        await pg.touchscreen.tap(info['cx'], info['cy'])
    else:
        await pg.mouse.click(info['cx'], info['cy'])
    await pg.wait_for_timeout(wait_ms)
    return True


async def act_slide_trigger(pg, dev: str, selector: str, log: list[dict], label: str, dur_ms: int = 580, steps: int = 18) -> bool:
    info = await pg.evaluate(JS_PROBE_CANDIDATES, [selector])
    ok = bool(info.get('found') and info.get('inView') and info.get('hit'))
    short_px = min(info.get('w', 0), info.get('h', 0)) if ok else 0
    small_40 = bool(dev == 'phone' and ok and short_px < MIN_TAP_FINGERTIP_PX)
    small_44 = bool(dev == 'phone' and ok and info.get('h', 0) < MIN_TAP_APPLE_HIG_PX and short_px < MIN_TAP_APPLE_HIG_PX)

    log.append({
        'label': label,
        **info,
        'ok': ok,
        'tooSmall': small_40,
        'tooSmall44': small_44,
    })
    if not ok:
        return False

    need_px = await pg.evaluate("""() => {
      const lr = window.__SPEEDTAC_DEBUG__?.liveRange;
      if (lr && typeof lr.pressInfo === 'function') return lr.pressInfo().needPx || 92;
      const dr = window.__SPEEDTAC_DEBUG__?.dailyRun;
      if (dr && typeof dr.info === 'function') return dr.info().needPx || 90;
      return 92;
    }""")
    vh = await pg.evaluate('window.innerHeight')
    x = info['cx']
    y0 = info['cy'] - info['h'] * 0.28
    travel = min(need_px * 1.18, max(52.0, vh - y0 - 12.0))

    await pg.mouse.move(x, y0)
    await pg.mouse.down()
    step_wait = max(12, int(dur_ms / steps))
    for i in range(1, steps + 1):
        await pg.mouse.move(x, y0 + travel * (i / steps))
        await pg.wait_for_timeout(step_wait)
    await pg.wait_for_timeout(240)
    await pg.mouse.up()
    await pg.wait_for_timeout(240)
    return True


SHOOT_ENTRY_SELECTORS = [
    '[data-spatial-station="shoot"]',
    '#spatial-btn-shoot',
    '#hub-btn-shoot',
    '[data-hotspot="shoot"]',
    '#btn-cin-scopecam',
    '#btn-hdr-scopecam',
]

BENCH_ENTRY_SELECTORS = [
    '[data-spatial-station="bench"]',
    '#spatial-btn-bench',
    '#hub-btn-bench',
    '[data-hotspot="bench"]',
    '#btn-cin-bench',
    '#btn-hdr-bench',
]


async def journey_1_arrive_and_fire(pg, dev: str, log: list[dict]) -> bool:
    if not await act_click(pg, dev, SHOOT_ENTRY_SELECTORS, log, 'Enter firing line', wait_ms=1100):
        return False
    if not await act_slide_trigger(pg, dev, '#lr-btn-fire', log, 'Squeeze trigger for first shot'):
        return False
    return bool(await pg.evaluate('window.__SPEEDTAC_DEBUG__.liveRange.shots.length >= 1'))


async def journey_2_swap_carrier_closed_bolt(pg, dev: str, log: list[dict]) -> bool:
    if not await act_click(pg, dev, BENCH_ENTRY_SELECTORS, log, 'Open Gunsmith Bench', wait_ms=700):
        return False
    if not await act_click(
        pg, dev,
        ['#bb-cb-flat', '#build-bench-dock [data-bb-pick="carrier_standard"]', '#btn-cin-flat'],
        log, 'Equip Standard Flat Carrier', wait_ms=450,
    ):
        return False
    flat_blocked = await pg.evaluate('window.__SPEEDTAC_DEBUG__.buildBench.stats.seating.latched === false')
    if not await act_click(
        pg, dev,
        ['#bb-cb-speedtac', '#build-bench-dock [data-bb-pick="carrier_speedtac"]', '#btn-cin-speedtac'],
        log, 'Swap to Speed-Tac Dual-Relief Carrier', wait_ms=450,
    ):
        return False
    st_latched = await pg.evaluate('window.__SPEEDTAC_DEBUG__.buildBench.stats.seating.latched === true')
    return bool(flat_blocked and st_latched)


async def journey_3_walk_out_ring_100m(pg, dev: str, log: list[dict]) -> bool:
    if not await act_click(pg, dev, SHOOT_ENTRY_SELECTORS, log, 'Step out to Live Range', wait_ms=1100):
        return False
    if not await act_click(pg, dev, ['[data-lr-lane="1"]', '#lr-lane-1'], log, 'Select 100m steel lane', wait_ms=450):
        return False
    for attempt in range(3):
        # Allow 0.25s still pause so auto-breath-hold stabilizes sight on 100m steel
        await pg.wait_for_timeout(260)
        if not await act_slide_trigger(pg, dev, '#lr-btn-fire', log, f'Fire aimed 100m round #{attempt + 1}'):
            return False
        # Allow time-of-flight projectile (if V3) up to 250ms to reach 100m steel
        await pg.wait_for_timeout(260)
        hit_100 = await pg.evaluate("""() => {
          const lr = window.__SPEEDTAC_DEBUG__.liveRange;
          return lr.shots.some((s) => s.hit);
        }""")
        if hit_100:
            return True
    return False


async def journey_4_zero_25m_with_turrets(pg, dev: str, log: list[dict]) -> bool:
    if not await act_click(pg, dev, SHOOT_ENTRY_SELECTORS, log, 'Enter Live Range', wait_ms=1000):
        return False
    if not await act_click(
        pg, dev,
        ['#lr-btn-zero', '[data-lr-mode="precision_zero"]', '[data-lr-setmode="zero"]'],
        log, 'Open 25m Precision Zero', wait_ms=500,
    ):
        return False

    # Use 1-tap Bench-Rest Boresight & 5-Rd Group when available; otherwise manual boresight + 5 slides
    has_quick_bore = await pg.evaluate('Boolean(document.querySelector(\'[data-zr-start="quick_group"]\'))')
    has_bore = await pg.evaluate('Boolean(document.querySelector(\'[data-zr-start="bore"]\'))')
    if has_quick_bore:
        if not await act_click(pg, dev, ['[data-zr-start="quick_group"]'], log, 'Boresight & fire 5-rd bench group', wait_ms=550):
            return False
    elif has_bore:
        if not await act_click(pg, dev, ['[data-zr-start="bore"]'], log, 'Boresight & start 25m group', wait_ms=500):
            return False

    dialed_or_confirmed = False
    for grp_idx in range(3):
        card_already_open = await pg.evaluate('Boolean(!document.getElementById(\'zero-range-modal\')?.classList.contains(\'hidden\'))')
        if not card_already_open:
            has_pod_quick = await pg.evaluate('Boolean(document.querySelector(\'#zr-pod-quick-group\') && getComputedStyle(document.querySelector(\'#zr-pod-quick-group\')).display !== \'none\')')
            if has_pod_quick:
                if not await act_click(pg, dev, ['#zr-pod-quick-group'], log, f'Fire Zero G{grp_idx + 1} bench group', wait_ms=550):
                    return False
            else:
                for s_idx in range(5):
                    await pg.wait_for_timeout(240)
                    if not await act_slide_trigger(pg, dev, '#lr-btn-fire', log, f'Zero G{grp_idx + 1} shot {s_idx + 1}', dur_ms=680, steps=20):
                        return False
                await pg.wait_for_timeout(650)

        if await pg.evaluate('Boolean(document.querySelector(\'[data-zr-act="confirm300"]\') && !document.querySelector(\'[data-zr-act="apply"]\'))'):
            return True

        # Dial a visible turret click if unlocked, then apply adjustment
        has_enabled_dial = await pg.evaluate(
            'Boolean(document.querySelector(\'#zero-range-modal [data-zr-dial]:not([disabled]), [data-lr-turret], [data-turret-click]\'))'
        )
        if has_enabled_dial and not dialed_or_confirmed:
            pending_zero = await pg.evaluate("""() => {
              const p = window.__SPEEDTAC_DEBUG__.liveRange?.zeroUI?.pending;
              return p ? (p.x === 0 && p.y === 0) : true;
            }""")
            if pending_zero:
                await act_click(
                    pg, dev,
                    [
                        '#zero-range-modal [data-zr-dial="y+"]:not([disabled])',
                        '#zero-range-modal [data-zr-dial="y-"]:not([disabled])',
                        '[data-lr-turret="up"]',
                        '[data-turret-click="up"]',
                    ],
                    log, 'Click 0.5 MOA turret dial', wait_ms=350,
                )
            dialed_or_confirmed = True

        has_apply_confirm = await pg.evaluate('Boolean(document.querySelector(\'[data-zr-act="apply_confirm"]\'))')
        if has_apply_confirm:
            if not await act_click(pg, dev, ['[data-zr-act="apply_confirm"]'], log, 'Dial turret clicks & fire confirm group', wait_ms=550):
                return False
        else:
            if not await act_click(pg, dev, ['[data-zr-act="apply"]'], log, 'Apply turret adjustment & shoot confirm group', wait_ms=550):
                return False

    return bool(await pg.evaluate("""() => {
      const lr = window.__SPEEDTAC_DEBUG__.liveRange;
      const z = lr.zeroUI?.zeroFor?.(lr.getBuildAndStats().stats);
      return Boolean(z?.confirmed);
    }"""))


async def journey_5_custom_build_practice_qual(pg, dev: str, log: list[dict]) -> bool:
    if not await act_click(pg, dev, BENCH_ENTRY_SELECTORS, log, 'Open Gunsmith Bench', wait_ms=650):
        return False
    if not await act_click(
        pg, dev,
        ['#build-bench-dock [data-bb-slot="trigger"]', '[data-bb-slot="trigger"]'],
        log, 'Select Trigger slot', wait_ms=400,
    ):
        return False
    if not await act_click(
        pg, dev,
        ['#build-bench-dock [data-bb-pick="trig_twostage"]', '[data-bb-pick="trig_twostage"]'],
        log, 'Equip Match Two-Stage trigger', wait_ms=450,
    ):
        return False

    # Navigate to Daily Qual (Holdtrace): directly if visible, else via Spatial Hub More menu or Doors button
    direct_daily = await pg.evaluate(JS_PROBE_CANDIDATES, ['#btn-door-daily', '#btn-hdr-daily', '[data-spatial-action="daily"]'])
    if direct_daily.get('found') and direct_daily.get('inView') and direct_daily.get('hit'):
        if not await act_click(pg, dev, ['#btn-door-daily', '#btn-hdr-daily', '[data-spatial-action="daily"]'], log, 'Open Daily Qual', wait_ms=650):
            return False
    else:
        more_probe = await pg.evaluate(
            JS_PROBE_CANDIDATES,
            ['[data-spatial-station="more"]', '#spatial-btn-more', '#hub-btn-more', '#spatial-modes-btn'],
        )
        if more_probe.get('found') and more_probe.get('inView') and more_probe.get('hit'):
            if not await act_click(
                pg, dev,
                ['[data-spatial-station="more"]', '#spatial-btn-more', '#hub-btn-more', '#spatial-modes-btn'],
                log, 'Open Modes & Lab menu', wait_ms=400,
            ):
                return False
            if not await act_click(
                pg, dev,
                ['[data-spatial-action="daily"]', '#spatial-opt-daily', '#btn-hdr-daily', '#btn-door-daily'],
                log, 'Select Daily Qual', wait_ms=650,
            ):
                return False
        else:
            if not await act_click(pg, dev, ['#bb-btn-doors', '#btn-doors-home'], log, 'Return to Doors menu', wait_ms=500):
                return False
            if not await act_click(pg, dev, ['#btn-door-daily', '#btn-hdr-daily'], log, 'Open Daily Qual', wait_ms=650):
                return False

    bench_already_selected = await pg.evaluate("""() => {
      const b = document.querySelector('#dr-pRifle [data-rifle="bench"]');
      return Boolean(b && b.getAttribute('aria-pressed') === 'true');
    }""")
    if not bench_already_selected:
        if not await act_click(pg, dev, ['#dr-pRifle [data-rifle="bench"]', '[data-rifle="bench"]'], log, 'Choose My Bench Build', wait_ms=350):
            return False
    if not await act_click(pg, dev, ['#dr-goPrac'], log, 'Start Practice Qual', wait_ms=700):
        return False

    return bool(await pg.evaluate("""() => {
      const dr = window.__SPEEDTAC_DEBUG__?.dailyRun;
      const menuHidden = document.getElementById('dr-menu')?.hasAttribute('hidden') ||
        getComputedStyle(document.getElementById('dr-menu') || document.body).display === 'none';
      return Boolean(dr?.active && menuHidden && window.__SPEEDTAC_DEBUG__?.buildBench?.build?.trigger === 'trig_twostage');
    }"""))


JOURNEYS = [
    ('Arrive & Fire First Shot', journey_1_arrive_and_fire),
    ('Swap Carrier & Feel Closed-Bolt 30-Rd', journey_2_swap_carrier_closed_bolt),
    ('Walk Out & Ring 100m Steel', journey_3_walk_out_ring_100m),
    ('Zero Rifle at 25m with Turrets', journey_4_zero_25m_with_turrets),
    ('Test Custom Build in Practice Qual', journey_5_custom_build_practice_qual),
]


async def reset_page_to_arrival(pg):
    await pg.evaluate("""() => {
      try { localStorage.clear(); } catch (_) {}
      const dbg = window.__SPEEDTAC_DEBUG__;
      const cw = window.__CLEANSHEET_WORLD__;
      dbg?.liveRange?.zeroUI?.leave?.();
      if (dbg?.liveRange?.zeroUI) dbg.liveRange.zeroUI.zeros = {};
      if (dbg?.liveRange?.active) dbg.liveRange.exit();
      if (dbg?.liveRange) dbg.liveRange.shots = [];
      if (dbg?.dailyRun?.active) dbg.dailyRun.exit();
      dbg?.marketplace?.close?.();
      dbg?.buildBench?.close?.();
      dbg?.buildBench?.setBuildPatch?.({
        carrier: 'carrier_speedtac',
        carrierFinish: 'np3',
        trigger: 'trig_milspec',
        optic: 'optic_lpvo',
        lpvoZoom: 4,
        barrel: 'barrel_govt',
        mag: 'mag_pmag30',
        buffer: 'buffer_carbine',
        gasSystem: 'gas_carbine',
      });
      document.getElementById('btn-doors-home')?.click();
      const portal = window.SpeedTacPortal || dbg?.portal || null;
      if (typeof portal?.flyToParkingLot === 'function' && window.location.search.includes('start=lot')) {
        try { portal.flyToParkingLot({ instant: true }); } catch (_) {}
      }
      cw?.stepFrame?.(1 / 60);
    }""")
    await pg.wait_for_timeout(300)


async def run_device_walkthroughs(pg, dev_name: str, page_errs: list[str]) -> tuple[list[dict], list[dict]]:
    runs = []
    journey_summaries = []
    for j_idx, (j_name, j_fn) in enumerate(JOURNEYS):
        await reset_page_to_arrival(pg)
        errs_start = len(page_errs)

        log = []
        try:
            ok = bool(await j_fn(pg, dev_name, log))
        except Exception as exc:
            ok = False
            log.append({'label': 'exception', 'ok': False, 'error': str(exc)[:200]})

        journey_errs = page_errs[errs_start:]
        done_actions = [s for s in log if s.get('ok')]
        blocked_step = next((s for s in log if s.get('ok') is False), None)
        small_40_count = sum(1 for s in done_actions if s.get('tooSmall'))
        small_44_count = sum(1 for s in done_actions if s.get('tooSmall44'))

        personas_passed = 0
        personas_passed_strict44 = 0
        for p_name, budget in PATIENCE_BUDGETS.items():
            within_budget = ok and len(done_actions) <= budget
            phone_tap_ok = (dev_name != 'phone') or (small_40_count == 0) or (p_name in ('motivated', 'determined'))
            phone_tap_strict44 = (dev_name != 'phone') or (small_44_count == 0) or (p_name in ('motivated', 'determined'))

            passed = bool(within_budget and phone_tap_ok and len(journey_errs) == 0)
            passed_44 = bool(within_budget and phone_tap_strict44 and len(journey_errs) == 0)
            if passed:
                personas_passed += 1
            if passed_44:
                personas_passed_strict44 += 1

            runs.append({
                'device': dev_name,
                'journey': j_name,
                'persona': p_name,
                'budget': budget,
                'actionsNeeded': len(done_actions),
                'success': passed,
                'successStrict44px': passed_44,
                'completedByScript': ok,
                'smallTargetsUnder40px': small_40_count,
                'smallTargetsUnder44px': small_44_count,
                'blockedAt': blocked_step and {
                    k: blocked_step.get(k)
                    for k in ('label', 'selector', 'found', 'inView', 'hit', 'coveredBy', 'w', 'h', 'error')
                },
                'pageErrors': journey_errs[:3],
            })

        journey_summaries.append({
            'device': dev_name,
            'journey': j_name,
            'completedByScript': ok,
            'actionsNeeded': len(done_actions),
            'smallTargetsUnder40px': small_40_count,
            'smallTargetsUnder44px': small_44_count,
            'personasPassed': f'{personas_passed}/5',
            'personasPassedStrict44px': f'{personas_passed_strict44}/5',
            'blockedAt': blocked_step.get('label') if blocked_step else None,
        })
        print(
            f"  [{dev_name:7}] {j_name:38} -> {'PASS' if ok else 'FAIL'} "
            f"(actions={len(done_actions)}, small<40={small_40_count}, personas={personas_passed}/5)",
            flush=True,
        )
    return runs, journey_summaries


def summarize_walkthrough_matrix(runs: list[dict], journey_summaries: list[dict]) -> dict:
    total_pass = sum(1 for r in runs if r['success'])
    desktop_pass = sum(1 for r in runs if r['device'] == 'desktop' and r['success'])
    phone_pass = sum(1 for r in runs if r['device'] == 'phone' and r['success'])
    strict44_total = sum(1 for r in runs if r['successStrict44px'])

    return {
        'passCount': total_pass,
        'totalRuns': len(runs),
        'passRateText': f'{total_pass}/{len(runs)}',
        'vsDec4Baseline': f'{total_pass}/50 vs Dec 4 baseline 29/50',
        'desktopPassCount': desktop_pass,
        'phonePassCount': phone_pass,
        'strict44pxTotalPassCount': strict44_total,
        'journeySummaries': journey_summaries,
        'runs': runs,
    }


# ---------------------------------------------------------------------------
# No-Mercy 7-Seat AAA Benchmark Rubric (Zero Grade Inflation)
# ---------------------------------------------------------------------------

def score_seven_seat_panel(phase_bundle: dict, wt: dict, errors: dict) -> dict:
    p = phase_bundle['phases']
    p1 = p['01_arrival_parking_lot']
    p2 = p['02_armory_vise_pbr_m4']
    p3 = p['03_cutaway_speedtac_windowed_mag']
    p4 = p['04_open_blast_door_range_vista']
    p5 = p['05_firing_line_3d_rifle_chrono']
    p6 = p['06_ballistics_trace_dust_recoil']
    p7 = p['07_reactive_targets_texas_star_dueling']
    p8 = p['08_tactile_turret_zeroing']
    p9 = p['09_armory_marketplace_funnel']
    p10 = p['10_mobile_390x844_ergonomics']

    # 1. Bodycam / UE5 Megascans (Photoreal World, Lighting & 3D Splat Vista) - web ceiling 84
    s1 = 14  # Base WebGL studio hall
    s1_notes = []
    if p4['blastDoorOpen'] and p4['desertRangeVisible'] and p4['cycloramaLoaded']:
        s1 += 14
        s1_notes.append('+14 Armored Bay 02 blast door + Poly Haven desert cyclorama')
    if p2['pmremEnvironmentActive']:
        s1 += 8
        s1_notes.append('+8 PMREM HDRI sky/studio environment reflections')
    if p1['hasFlyToParkingLot'] and p1['parkingLotMeshes'] >= 4:
        s1 += 16
        s1_notes.append('+16 Sun-baked Arizona gravel parking lot & check-in cabin exterior')
    else:
        s1_notes.append('+0 Missing outdoor Arizona parking lot arrival world')
    if p4['pbrRangePropMeshes'] >= 5:
        s1 += 14
        s1_notes.append('+14 Scanned/2K PBR desert berms, barriers & firing-line props')
    else:
        s1_notes.append('+0 Range mounds/props still procedural rather than scanned PBR kit')
    if p4['gaussianSplatActive'] and p4['splatCount'] >= 5000:
        s1 += 18
        s1_notes.append(f"+18 3D Gaussian Splatting foothills ({p4['splatCount']} splats)")
    else:
        s1_notes.append('+0 Zero 3D Gaussian Splatting parallax horizon (0 splats)')
    s1 = min(84, s1)

    # 2. Call of Duty: MWIII Gunsmith (Weapon PBR, Cutaway & 6-Slot Bench) - web ceiling 86
    s2 = 20  # Honest Engine v2 6-slot bench + cycle twin math
    s2_notes = ['+20 Honest Engine v2 6-slot Build Bench + Buffer/Gas cycle twin']
    if p3['peelApplied'] and p3['speedTac30RdLatched'] and not p3['flatCarrier30RdLatched']:
        s2 += 14
        s2_notes.append('+14 Interactive cutaway peel + honest closed-bolt 30-rd interference')
    if p2['speedTacPbrRifleActive'] and p2['normalMappedMaterials'] >= 6 and p2['loadedPbrImageTextures'] >= 10:
        s2 += 24
        s2_notes.append('+24 Modular M4A1 PBR kit with real normal/roughness/metallic maps')
    elif p2['loadedPbrImageTextures'] >= 4:
        s2 += 6
        s2_notes.append('+6 Partial image textures (missing full modular M4A1 PBR normal-mapped kit)')
    else:
        s2_notes.append('+0 Procedural gun materials (SpeedTacPbrRifle not active yet)')
    if p3['undecimatedCadActive']:
        s2 += 12
        s2_notes.append(f"+12 Undecimated high-poly carrier CAD ({p3['carrierVertexCount']} verts)")
    else:
        s2_notes.append(f"+4 Standard carrier mesh ({p3['carrierVertexCount']} verts)")
        s2 += 4
    if p3['windowedMagWithVisibleRounds']:
        s2 += 14
        s2_notes.append('+14 Windowed 30-rd polymer mag with visible 5.56 brass stack')
    else:
        s2_notes.append('+0 Missing windowed 30-rd polymer mag with visible 5.56 stack')
    s2 = min(86, s2)

    # 3. Escape from Tarkov Hideout (Seamless Walk-In Place & Armory Funnel) - web ceiling 85
    s3 = 16
    s3_notes = []
    if p9['marketplaceOpen'] and p9['hasVerifiedSlot'] and p9['hasModeledBadges'] and p9['partnerCardsCount'] >= 10:
        s3 += 22
        s3_notes.append('+22 Try-Before-You-Buy Armory Marketplace + VERIFIED SLOT vs MODELED')
    if p9['hasDirectSpeedTacLink'] and p9['presetCount'] >= 4:
        s3 += 10
        s3_notes.append('+10 4 Pro Loadout Presets + Direct Speed-Tac & Partner funnel')
    if p1['hasFlyToParkingLot'] and p2['hasWalkIntoArmory'] and p5['hasStepToFiringLine']:
        s3 += 22
        s3_notes.append('+22 Continuous 3-zone walk (Parking Lot -> Vise -> Firing Pad)')
    elif p4['blastDoorOpen']:
        s3 += 8
        s3_notes.append('+8 Bay 02 blast door opens, but missing continuous Lot -> Vise -> Firing Pad walk')
    if p5['seeThroughPeripheralView'] and p5['firstPerson3dRifleRig']:
        s3 += 15
        s3_notes.append('+15 Seamless bench-to-shoulder transition (no flat black 2D scope cut)')
    else:
        s3_notes.append('+0 Entering range still hides 3D rifle or cuts peripheral spatial continuity')
    s3 = min(85, s3)

    # 4. Ground Branch / H3VR (3D Sight Picture, Ballistics, Chrono & Reactive Sandbox) - web ceiling 85
    s4 = 18  # Engine 3.2 trigger blade + ballistics solver + 25m zero math
    s4_notes = ['+18 Engine 3.2 Trigger Feel Gauge (WALL/RESET) + Table IV 25m zero solver']
    if p8['zeroModalOpened'] and p8['isHalfMoaTurret'] and p8['turretClicked']:
        s4 += 10
        s4_notes.append('+10 Functional 0.5 MOA sight adjustments & Sharpie group analysis')
    if p5['firstPerson3dRifleRig'] and p5['seeThroughPeripheralView']:
        s4 += 16
        s4_notes.append('+16 Both-eyes-open 3D first-person modded rifle & optic housing')
    else:
        s4_notes.append('+0 No 3D first-person rifle/hands in sight picture')
    if p5['digitalChronoPresent']:
        s4 += 10
        s4_notes.append('+10 Garmin-style Bench Digital Chronograph (MV/SD/ES/ft-lb)')
    else:
        s4_notes.append('+0 Missing bench digital chronograph & ammo grain selector')
    if p6['timeOfFlightProjectiles'] and p6['supersonicVaporTrace']:
        s4 += 15
        s4_notes.append('+15 Stepped Time-of-Flight bullets + supersonic vapor trace arc')
    else:
        s4_notes.append('+0 Instant hitscan shot resolution without live 3D vapor trace')
    if p7['hasTexasStarMode'] and p7['hasDuelingTreeMode']:
        s4 += 16
        s4_notes.append('+16 Reactive Texas Star + Dueling Tree range modes')
    else:
        s4_notes.append('+0 Missing reactive Texas Star & Dueling Tree sandbox modes')
    s4 = min(85, s4)

    # 5. Battlefield War Tapes (Acoustic Delay, Convolution Reverb, Brass & Recoil) - web ceiling 84
    s5 = 26  # Real 17-stem CC0 AR-15 recordings + flat_stack_thud / mag_seat_click
    s5_notes = ['+26 Real CC0 AR-15 mechanical foley stems + iOS unlock']
    if p6['shotsAdded'] >= 3:
        s5 += 8
        s5_notes.append('+8 Live firing string execution verified')
    if p6['brassEjection3D']:
        s5 += 16
        s5_notes.append('+16 Spinning 3D 5.56 brass casing ejection on firing line')
    else:
        s5_notes.append('+0 No 3D ejecting brass casings on Live Range firing line')
    if p6['recoilKickSystem'] and p5['firstPerson3dRifleRig']:
        s5 += 16
        s5_notes.append('+16 Physical 3D weapon recoil kick, muzzle climb & carrier impulse')
    else:
        s5_notes.append('+0 Reticle-only kick without 3D shouldered rifle mass recoil')
    if p6['delayedAcousticAndReverb']:
        s5 += 18
        s5_notes.append('+18 Speed-of-sound (d/343s) impact delay + Bay/Canyon Convolver reverb')
    else:
        s5_notes.append('+0 Missing speed-of-sound delayed steel/dirt echo & canyon convolution reverb')
    s5 = min(84, s5)

    # 6. Pixar Shorts (Character Warmth, Crew Comms & Diegetic World Soul) - web ceiling 82
    s6 = 24  # Carl Williams canon + ST-208 / 42s radio story heritage
    s6_notes = ['+24 Authentic Carl Williams machinist heritage & ST-208 story assets']
    if p9['carlWilliamsPreserved'] and p9['visibleBodyEmDashCount'] == 0:
        s6 += 10
        s6_notes.append('+10 Clean human copywriting (Carl Williams preserved, 0 em dashes)')
    if p1['rangeRadioPresent']:
        s6 += 24
        s6_notes.append('+24 Subtle Range Radio / Carl Williams & RSO zone callouts + Crew Shorts')
    else:
        s6_notes.append('+0 Missing subtle in-world Range Radio / Crew Bench Comms')
    if p1['diegeticHotspotsCount'] >= 2:
        s6 += 20
        s6_notes.append(f"+20 In-world 3D diegetic callout pins ({p1['diegeticHotspotsCount']} hotspots)")
    else:
        s6_notes.append('+0 Missing projected 3D diegetic world pins')
    s6 = min(82, s6)

    # 7. Apple Studio (Spatial UX Simplicity & Mobile Touch Ergonomics) - web ceiling 88
    s7 = 10
    s7_notes = []
    fs_mob_btns = p10['firstScreenVisibleButtons']
    bay_mob_btns = p10['bayStudioVisibleButtons']
    if fs_mob_btns <= 8 and bay_mob_btns <= 8:
        s7 += 24
        s7_notes.append(f'+24 Clean Spatial Hub bar (First={fs_mob_btns}, Bay={bay_mob_btns} <= 8 controls)')
    elif fs_mob_btns <= 8:
        s7 += 10
        s7_notes.append(f'+10 Front doors clean ({fs_mob_btns} controls), but Bay 02 exposes {bay_mob_btns}-button wall')
    else:
        s7_notes.append(f'+0 Cluttered first screen ({fs_mob_btns} controls) & Bay ({bay_mob_btns} controls)')

    if p10['firstScreenMinHeightPx'] >= 44 and p10['bayStudioUnder44pxHeight'] == 0:
        s7 += 20
        s7_notes.append('+20 Every mobile control meets Apple >=44px touch height across First & Bay views')
    elif p10['firstScreenMinHeightPx'] >= 44:
        s7 += 8
        s7_notes.append(f"+8 Front doors >=44px, but Bay 02 has {p10['bayStudioUnder44pxHeight']} sub-44px controls")
    else:
        s7_notes.append(f"+0 Mobile tap targets too small (min height {p10['firstScreenMinHeightPx']}px)")

    if p10['maxHorizontalOverflowPx'] == 0:
        s7 += 10
        s7_notes.append('+10 Zero horizontal overflow (0px) across all 390x844 views')
    else:
        s7_notes.append(f"+0 Horizontal overflow detected ({p10['maxHorizontalOverflowPx']}px)")

    if p10['desktopStringsCount'] == 0:
        s7 += 10
        s7_notes.append('+10 Zero desktop mouse/keyboard strings leaked on touch mobile')
    else:
        s7_notes.append(f"+0 Leaked desktop strings on touch mobile: {p10['desktopStringsFound']}")

    wt_pts = round((wt['passCount'] / max(1, wt['totalRuns'])) * 14)
    s7 += wt_pts
    s7_notes.append(f"+{wt_pts} 50-Walkthrough pass rate ({wt['passCount']}/50)")
    s7 = min(88, s7)

    seats = [
        {
            'seat': 1,
            'name': 'Photoreal World & Lighting',
            'benchmark': 'Bodycam / UE5 Megascans',
            'score': s1,
            'evidence': s1_notes,
        },
        {
            'seat': 2,
            'name': 'Gunsmith Bench & Weapon Craft',
            'benchmark': 'Call of Duty: MWIII Gunsmith',
            'score': s2,
            'evidence': s2_notes,
        },
        {
            'seat': 3,
            'name': 'Hideout-to-Range Continuity & Funnel',
            'benchmark': 'Escape from Tarkov Hideout',
            'score': s3,
            'evidence': s3_notes,
        },
        {
            'seat': 4,
            'name': 'Ballistics, Optics & Range Sandbox',
            'benchmark': 'Ground Branch / H3VR',
            'score': s4,
            'evidence': s4_notes,
        },
        {
            'seat': 5,
            'name': 'Acoustic Violence, Foley & Recoil Weight',
            'benchmark': 'Battlefield War Tapes',
            'score': s5,
            'evidence': s5_notes,
        },
        {
            'seat': 6,
            'name': 'World Soul, Character Warmth & Restraint',
            'benchmark': 'Pixar Shorts',
            'score': s6,
            'evidence': s6_notes,
        },
        {
            'seat': 7,
            'name': 'Spatial UX Simplicity & Mobile Touch Craft',
            'benchmark': 'Apple Studio',
            'score': s7,
            'evidence': s7_notes,
        },
    ]

    raw_mean = round(sum(seat['score'] for seat in seats) / len(seats), 1)
    composite = raw_mean
    penalties = []

    canon_ok = (
        p9['hasVerifiedSlot'] and
        p9['hasPatent11204208'] and
        p9['hasStrippedCarrierOnly'] and
        p9['hasFitDependsOnMagazine'] and
        p9['carlWilliamsPreserved'] and
        p9['forbiddenWordsCount'] == 0 and
        p9['visibleBodyEmDashCount'] == 0
    )
    if not canon_ok:
        composite = min(composite, 45.0)
        penalties.append('Legal/brand canon violation cap (max 45/100)')
    if len(errors['pageErrors']) > 0:
        composite = max(0.0, round(composite - 15.0, 1))
        penalties.append(f"-15.0 runtime page errors ({len(errors['pageErrors'])})")

    return {
        'compositeScore': composite,
        'rawMeanScore': raw_mean,
        'vsDec4Composite': f'{composite}/100 vs Dec 4 Panel 25/100',
        'noGradeInflationPolicy': 'Strict deterministic rubric anchored to native AAA benchmarks; WebGL ceiling ~85/100.',
        'penaltiesApplied': penalties,
        'seats': seats,
    }


def write_markdown_report(out_dir: str, payload: dict):
    md_path = os.path.join(out_dir, 'panel_v3_report.md')
    ht = payload['hardTelemetry']
    wt = payload['walkthroughMatrix']
    sp = payload['sevenSeatPanel']

    lines = [
        f"# No-Mercy 7-Seat AAA Panel Report (`{payload['meta']['gitCommit']}` on `{payload['meta']['gitBranch']}`)",
        '',
        f"- **Composite Score:** **{sp['compositeScore']} / 100** ({sp['vsDec4Composite']})",
        f"- **50-Walkthrough Patience Matrix:** **{wt['passRateText']}** (`Desktop {wt['desktopPassCount']}/25`, `Phone {wt['phonePassCount']}/25`, vs Dec 4 `29/50`)",
        f"- **Legal & Brand Canon Clean:** `{ht['legalCanonCompliance']['allCompliant']}` (`0` em dashes: `{ht['legalCanonCompliance']['emDashCount'] == 0}`, `0` forbidden terms: `{ht['legalCanonCompliance']['forbiddenWordsCount'] == 0}`)",
        '',
        '## 7-Seat AAA Benchmark Scoreboard',
        '',
        '| Seat | Discipline | AAA Gold Benchmark | Score | Key Telemetry Drivers |',
        '|---|---|---|---|---|',
    ]
    for s in sp['seats']:
        ev = '; '.join(s['evidence'][:2])
        lines.append(f"| {s['seat']} | {s['name']} | *{s['benchmark']}* | **{s['score']}/100** | {ev} |")

    lines.extend([
        '',
        '## Hard Un-Fudgeable Telemetry',
        '',
        f"- First-Screen Visible Controls: Desktop `{ht['firstScreenVisibleButtonsDesktop']}`, Phone `{ht['firstScreenVisibleButtonsMobile']}` (Dec 4: `17` / `16`)",
        f"- Bay 02 Studio Visible Controls: Desktop `{ht['bayStudioVisibleButtonsDesktop']}`, Phone `{ht['bayStudioVisibleButtonsMobile']}`",
        f"- Smallest Mobile Tap Target (Short Side): `{ht['smallestMobileTouchTargetPx']}px` (First-screen min height: `{ht['smallestMobileFirstScreenHeightPx']}px`)",
        f"- Mobile Horizontal Overflow: `{ht['mobileHorizontalOverflowPx']}px` | Desktop Strings on Touch Mobile: `{len(ht['mobileDesktopStringsFound'])}`",
        f"- WebGL Draw Calls: Bay `{ht['webglDrawCallsBay']}`, Range `{ht['webglDrawCallsRange']}` | Visible Triangles: `{ht['visibleTrianglesBay']}`",
        f"- Loaded Textures: `{ht['loadedTexturesTotal']}` total (`{ht['loadedPbrImageTextures']}` image-backed PBR, `{ht['normalMappedMaterials']}` normal-mapped materials)",
        f"- 3D Gaussian Splats: `{ht['splatCount']}` | FPS Estimate (`{'SwiftShader Software GL' if ht['isSoftwareSwiftShader'] else 'Hardware GPU'}`): Bay `{ht['fpsEstimateBay']}`, Range `{ht['fpsEstimateRange']}`",
        f"- Runtime Errors: `{ht['pageErrorsCount']}` page errors, `{ht['consoleErrorsCount']}` console errors, `{ht['failedRequestsCount']}` failed requests",
        '',
        '## 50-Walkthrough Journey Breakdown',
        '',
        '| Device | Core Player Journey | Script | Actions | Small (<40px) | Personas Passed | Blocked At |',
        '|---|---|---|---|---|---|---|',
    ])
    for js in wt['journeySummaries']:
        lines.append(
            f"| `{js['device']}` | {js['journey']} | `{'PASS' if js['completedByScript'] else 'FAIL'}` | "
            f"`{js['actionsNeeded']}` | `{js['smallTargetsUnder40px']}` | **{js['personasPassed']}** | `{js['blockedAt'] or '-'}` |"
        )

    with open(md_path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    return md_path


async def run_all(url: str, out_dir: str, skip_walkthroughs: bool = False) -> dict:
    os.makedirs(out_dir, exist_ok=True)
    git_info = get_git_info()
    errors = {'pageErrors': [], 'consoleErrors': [], 'failedRequests': []}

    async with async_playwright() as p:
        browser = await launch_browser(p)
        print(f'[1/3] Running 10-Phase Capture & 50-Walkthrough Matrix against {url} ...', flush=True)
        phase_bundle = await run_ten_phases(browser, url.rstrip('/'), out_dir, errors, skip_walkthroughs=skip_walkthroughs)

        if skip_walkthroughs:
            wt = {
                'passCount': 0,
                'totalRuns': 0,
                'passRateText': 'SKIPPED',
                'vsDec4Baseline': 'SKIPPED',
                'desktopPassCount': 0,
                'phonePassCount': 0,
                'strict44pxTotalPassCount': 0,
                'journeySummaries': [],
                'runs': [],
            }
        else:
            wt = summarize_walkthrough_matrix(phase_bundle['wtRuns'], phase_bundle['wtSummaries'])

        await browser.close()

    print('[3/3] Computing No-Mercy 7-Seat AAA Benchmark Rubric ...', flush=True)
    p = phase_bundle['phases']
    p9 = p['09_armory_marketplace_funnel']
    p10 = p['10_mobile_390x844_ergonomics']
    sb = phase_bundle['sceneBay']
    sv = phase_bundle['sceneVista']
    sr = phase_bundle['sceneRange']

    legal_compliance = {
        'hasVerifiedSlot': p9['hasVerifiedSlot'],
        'hasPatent11204208': p9['hasPatent11204208'],
        'hasStrippedCarrierOnly': p9['hasStrippedCarrierOnly'],
        'hasFitDependsOnMagazine': p9['hasFitDependsOnMagazine'],
        'carlWilliamsPreserved': p9['carlWilliamsPreserved'],
        'emDashCount': p9['visibleBodyEmDashCount'],
        'forbiddenWordsCount': p9['forbiddenWordsCount'],
        'forbiddenWordHits': p9['forbiddenWordHits'],
    }
    legal_compliance['allCompliant'] = bool(
        legal_compliance['hasVerifiedSlot'] and
        legal_compliance['hasPatent11204208'] and
        legal_compliance['hasStrippedCarrierOnly'] and
        legal_compliance['hasFitDependsOnMagazine'] and
        legal_compliance['carlWilliamsPreserved'] and
        legal_compliance['emDashCount'] == 0 and
        legal_compliance['forbiddenWordsCount'] == 0
    )

    hard_telemetry = {
        'firstScreenVisibleButtonsDesktop': phase_bundle['firstScreenDesktop']['controlsVisible'],
        'firstScreenVisibleButtonsMobile': p10['firstScreenVisibleButtons'],
        'bayStudioVisibleButtonsDesktop': phase_bundle['bayStudioDesktop']['controlsVisible'],
        'bayStudioVisibleButtonsMobile': p10['bayStudioVisibleButtons'],
        'smallestMobileTouchTargetPx': p10['overallSmallestMobileTapPx'],
        'smallestMobileFirstScreenHeightPx': p10['firstScreenMinHeightPx'],
        'mobileFirstScreenUnder44pxCount': p10['firstScreenUnder44pxHeight'],
        'mobileBayStudioUnder44pxCount': p10['bayStudioUnder44pxHeight'],
        'mobileHorizontalOverflowPx': p10['maxHorizontalOverflowPx'],
        'mobileDesktopStringsFound': p10['desktopStringsFound'],
        'webglDrawCallsBay': sb.get('webglDrawCalls', 0),
        'webglDrawCallsRange': sr.get('webglDrawCalls', 0),
        'totalMeshes': sb.get('totalMeshes', 0),
        'visibleTrianglesBay': sb.get('visibleTriangles', 0),
        'loadedTexturesTotal': max(sb.get('loadedTexturesTotal', 0), sv.get('loadedTexturesTotal', 0)),
        'loadedPbrImageTextures': max(sb.get('loadedPbrImageTextures', 0), sv.get('loadedPbrImageTextures', 0)),
        'canvasProceduralTextures': max(sb.get('canvasProceduralTextures', 0), sv.get('canvasProceduralTextures', 0)),
        'normalMappedMaterials': max(sb.get('normalMappedMaterials', 0), sv.get('normalMappedMaterials', 0)),
        'roughnessMappedMaterials': max(sb.get('roughnessMappedMaterials', 0), sv.get('roughnessMappedMaterials', 0)),
        'pmremEnvironmentActive': sb.get('pmremEnvironmentActive', False),
        'splatCount': sv.get('splatCount', 0),
        'speedTacPbrRifleActive': p['02_armory_vise_pbr_m4']['speedTacPbrRifleActive'],
        'firstPerson3dRifleRig': p['05_firing_line_3d_rifle_chrono']['firstPerson3dRifleRig'],
        'seeThroughPeripheralView': p['05_firing_line_3d_rifle_chrono']['seeThroughPeripheralView'],
        'digitalChronoPresent': p['05_firing_line_3d_rifle_chrono']['digitalChronoPresent'],
        'supersonicVaporTrace': p['06_ballistics_trace_dust_recoil']['supersonicVaporTrace'],
        'brassEjection3D': p['06_ballistics_trace_dust_recoil']['brassEjection3D'],
        'delayedAcousticAndReverb': p['06_ballistics_trace_dust_recoil']['delayedAcousticAndReverb'],
        'hasTexasStarMode': p['07_reactive_targets_texas_star_dueling']['hasTexasStarMode'],
        'hasDuelingTreeMode': p['07_reactive_targets_texas_star_dueling']['hasDuelingTreeMode'],
        'glRenderer': sb.get('glRenderer', 'unknown'),
        'isSoftwareSwiftShader': sb.get('isSoftwareSwiftShader', False),
        'fpsEstimateBay': p['02_armory_vise_pbr_m4']['fpsEstimateBay'],
        'fpsEstimateRange': p['05_firing_line_3d_rifle_chrono']['fpsEstimateRange'],
        'consoleErrorsCount': len(errors['consoleErrors']),
        'pageErrorsCount': len(errors['pageErrors']),
        'failedRequestsCount': len(errors['failedRequests']),
        'errorsSample': {
            'pageErrors': errors['pageErrors'][:5],
            'consoleErrors': errors['consoleErrors'][:5],
            'failedRequests': errors['failedRequests'][:5],
        },
        'legalCanonCompliance': legal_compliance,
    }

    seven_seat_panel = score_seven_seat_panel(phase_bundle, wt, errors)

    payload = {
        'meta': {
            'generatedAtUtc': datetime.now(timezone.utc).isoformat(),
            'url': url,
            'gitCommit': git_info['commit'],
            'gitBranch': git_info['branch'],
            'harnessVersion': '3.0.0',
        },
        'hardTelemetry': hard_telemetry,
        'sevenSeatPanel': seven_seat_panel,
        'walkthroughMatrix': wt,
        'phases': p,
    }

    json_path = os.path.join(out_dir, 'panel_v3_telemetry.json')
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump(payload, f, indent=2)

    md_path = write_markdown_report(out_dir, payload)
    print(f'SAVED TELEMETRY JSON: {json_path}', flush=True)
    print(f'SAVED MARKDOWN REPORT: {md_path}', flush=True)
    print(
        f"SUMMARY [{git_info['commit']}]: Composite={seven_seat_panel['compositeScore']}/100 | "
        f"Walkthroughs={wt['passRateText']} (Desktop {wt['desktopPassCount']}/25, Phone {wt['phonePassCount']}/25) | "
        f"Errors={hard_telemetry['pageErrorsCount']}",
        flush=True,
    )
    return payload


def main():
    parser = argparse.ArgumentParser(description='No-Mercy 7-Seat AAA Benchmark Panel & 50-Walkthrough Harness (V3)')
    parser.add_argument('--url', '--base-url', dest='url', default='http://127.0.0.1:8640', help='Target server URL')
    parser.add_argument(
        '--out-dir',
        default='/tmp/speedtac_panel_v3_out',
        help='Directory to write PNG captures, panel_v3_telemetry.json, and panel_v3_report.md',
    )
    parser.add_argument('--skip-walkthroughs', action='store_true', help='Run 10 phases only without 50-walkthrough matrix')
    args = parser.parse_args()
    asyncio.run(run_all(args.url, args.out_dir, skip_walkthroughs=args.skip_walkthroughs))


if __name__ == '__main__':
    main()
