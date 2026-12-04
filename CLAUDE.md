# Speed-Tac 3D Lab & Build Bench — `engine-v2` Architecture & Handoff Guide

## 1. Branch & Deployment Rules
- **Live Public Demo (`main`):** Served at `https://fdbjork-dot.github.io/speed-tac-showcase/` via GitHub Pages. Do not push directly to `main` until `engine-v2` is play-tested and approved.
- **Active Development Branch:** `engine-v2` (both on GitHub `fdbjork-dot/speed-tac-showcase` and locally at `/Users/fernandezbjork/Downloads/Speed-Tac/speed-tac-showcase-repo`).
- **Local Preview:** Serve over HTTP (ES modules & `.glb` assets block `file://`):
  ```bash
  python3 -m http.server 8640 --bind 127.0.0.1
  ```

## 2. Mandatory Brand & Legal Canon
- **Patent:** Always `U.S. Pat. 11,204,208 B1` (Speed-Tac Dual-Relief Bolt Carrier).
- **Disclosures:** Always preserve `"Stripped carrier only"` (transfer your own bolt, cam pin, firing pin, retaining pin) and `"Fit depends on your magazine."`
- **Crew Name:** Always **`Carl Williams`** (never "Carlos").
- **Credibility Badges:** Generic parts carry `MODELED`; Speed-Tac carries `VERIFIED` / `VERIFIED_RESERVED` (reserved for measured manufacturer data — never invent fake advantages on stats Speed-Tac doesn't touch).

## 3. Claude ↔ Antigravity Division of Duties
- **Claude Owns (Engine, Math, Tests & Modularization):**
  - Unifying `js/parts_catalog.js`, `js/sim_math.js`, `js/live_range.js`, and the `68 ms` cycle solver in `js/engineering_marvel.js` into a single pure-JS simulation engine (`blank = no effect`) where Bench stats, Goal scores, Range sway/shots/MOA, `68 ms` curves, and Ejection Clock all read from one source of truth.
  - Automated invariant/property test suite across all part combinations.
  - Splitting the monolithic `index.html` (~250 KB) into clean ES modules (`js/app/`, `js/ui/`, `js/engine/`, `js/range/`).
- **Antigravity Owns (Blender 5.3 Sculpting, `.glb` Assets & Shaders):**
  - Sculpting new 3D `.glb` meshes in local Blender 5.3 (`assets/models/*.glb`).
  - Whenever Claude wants new 3D meshes, add specs to `ASSET_REQUESTS.md` (mesh name, local origin, dimensions in rifle space).

## 4. Current File & 3D Coordinate Reference (`18:1` Studio Scale)
- **`index.html`** — Boot, Three.js EffectComposer, HUD wiring, raycaster callouts, and `frame(dt)` loop (`window.__SPEEDTAC_DEBUG__` exposed for automated testing).
- **`js/world.js`** — Two-Spine Obsidian Hall (`HALL_BOUNDS`, studio HDRI & lighting, West Proving Spine + East Manufacturing Spine).
- **`js/ar_live_cycle_3d.js`** — Hero cutaway AR-15 rig anchored at:
  - Bore centerline `boreY = 2.40`, Bolt face in battery `boltFaceZ = 7.65`, Magwell `magZ = 6.58`, Muzzle `muzzleZ = 11.57`.
  - `+Z` = Muzzle forward (downrange), `+Y` = Up, `-X` = Shooter's Right (cutaway camera side), `+X` = Shooter's Left.
  - Optical cowitness axis: `(0, boreY + 0.96, z)` (`y = 3.36`).
  - `applyBenchBuild(build, parts)` swaps 3D visibility/materials across Carrier (`flat` / `speedtac` / `carrierLwFlutesGroup`), 4 Finishes (`phosphate`, `nitride`, `np3`, `dlc`), Trigger (`trigMilspecGroup`, `trigEnhancedGroup`, `trigTwoStageGroup`, `trigCassetteBladeGroup` + `trigCassetteHousingGroup`), Optic (`opticIronsGroup`, `opticRedDotGroup`, `opticPrismGroup`, `scopeOpticGroup`), Barrel (`_sculptedBarrelProfileMeshes` radial scale + `barrelHeavyFlutesGroup` + lining PBR), and Magazine (`usgi_28`, `usgi_30`, `pmag_30`, `lancer_30`).
- **`js/parts_catalog.js` & `js/sim_math.js`** — Current v0 catalog and stat/sway/seating math (target for Claude's unified engine rebuild).
- **`js/build_bench_ui.js`** — Bottom `#build-bench-dock` UI controller.
- **`js/live_range.js`** — Downrange shooting range & Results Card controller.
- **`js/engineering_marvel.js`** — Stress/Gas/Heat Vision shaders, `68 ms` oscilloscope canvas, 3-axis MRI slicer, Blueprint force arrows, and 3D CNC toolpaths.
- **`js/miniature_joyride.js`** — `ST-208` Tandem Starfighter with Foreman Tony & Carl Williams.
