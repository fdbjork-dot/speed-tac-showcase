# WORK ORDER 4 · Speed-Tac V4 Night Shift Master Plan & New-Thread Handoff (Dec 5–6, 2026)

## Copy-Paste Kickoff Prompt for Your Fresh Speed-Tac Thread
Open a new Antigravity workspace directly on **`/Users/fernandezbjork/Downloads/Speed-Tac/speed-tac-showcase-repo`** and paste:

> Read `CLAUDE.md`, `PANEL_REVIEW_V3.md`, and `WORK_ORDER_4_V4_NIGHT_SHIFT_MASTER_PLAN.md` first. Run `git pull --rebase origin engine-v2` and execute the full V4 5-Hour Night Shift Master Plan on `engine-v2` (leaving `main` untouched until I review) with `/goal 5 hours /swarm`.

---

## 1. Exact Repo & Branch State Tonight (`2026-12-05 22:55 MST`)

- **Repository:** `/Users/fernandezbjork/Downloads/Speed-Tac/speed-tac-showcase-repo` (`fdbjork-dot/speed-tac-showcase`)
- **Active Development Branch:** `engine-v2` (synced through `da62838` — includes **V3 Photoreal Range, 4K PBR M4A1, Gravel Parking Lot & Spatial Hub** `495ca55` + **Holdtrace Engine 3.3 `whycam`/`lab`** `f364717` + **Holdtrace Engine 3.4 true-size Hard targets & Clear Card** `da62838`).
- **Live Production (`main`):** `e2c1368` (`https://fdbjork-dot.github.io/speed-tac-showcase/`) — **DO NOT push `main` without explicit owner sign-off (`CLAUDE.md` Rule 1).**
- **GitHub Actions Note:** `fdbjork-dot` hit 90% of monthly GitHub Actions minutes on Dec 5; do all heavy test/Playwright/Blender verification locally on Mac (`$0` Actions minutes) and push consolidated commits to `origin/engine-v2`.
- **Local Tool Paths on This Mac:**
  - `node` (v24.11.1): `/Users/fernandezbjork/Documents/PHX Good/Company/walkable-maricopa-drop/runtime/node-v24.11.1-darwin-arm64/bin/node`
  - `Blender` (5.3.0): `/Applications/Blender.app/Contents/MacOS/Blender`
  - `Playwright Python`: `~/.gemini/antigravity/scratch/career-ops/.venv/bin/python3` (use `--use-gl=angle --use-angle=metal` on macOS for 60 FPS hardware GPU verification!)
  - `Purchased Commercial 3D Packs (10.5 GB on disk)`: `/Users/fernandezbjork/Downloads/Speed-Tac/05-PRODUCTION-SOURCE-AND-3D-ASSETS/CAD-And-3D-Models/purchased-assets-2026-11-17/` (`PsyTi` Modular M4A1 = MUST use `"No_logo"` textures; `Luiz-Bueno` Windowed 30-Rd Mag = `"KCI"` floorplate scrubbed; `AssetsFactory` 366 PBR Range/Site Props).
- **Mandatory Legal & Brand Canon (`CLAUDE.md`):**
  - Always `U.S. Pat. 11,204,208 B1`, `"Stripped carrier only"`, `"Fit depends on your magazine."` (keep existing engine/test canon intact; note Richard Aitken / Shari Legate Dec 4 promo rule `"Use with magazines we recommend."` for external marketing graphics), `Carl Williams` (never "Carlos"), `Staff Sergeant Mitchell Rataiczak`, **zero em dashes** in UI/published text, never claim `"official"` or `"Army-approved"`.

---

## 2. Where V3 Stands Tonight (7-Seat No-Mercy AAA Benchmark Baseline: `83.6 / 100`)

- **Composite Score (`tools/run_aaa_panel_v3.py`):** **`83.6 / 100`** against a `84.8` browser ceiling (up from `40.0` pre-V3 and `25.0` on Dec 4).
- **50-Walkthrough Matrix:** **`41 / 50`** (`10 / 10` journeys PASS across `1440x900` Desktop & `390x844` Touch iPhone; `0` touch targets under `44px`).
- **Owner Playtest Feedback Driving V4 (Fernandez's Direct Notes):**
  1. **Keep Store/Part-Swapping INSIDE Bay 02, Keep Outdoor Range Pure Shooting:** Clicking `4x` on the right of the range felt ambiguous (*"is this swapping scopes? Should I have picked that inside?"*). Strip quick-swap part buttons off the outdoor range HUD so players walk back inside (`Tab` / `<- Step Inside Armory`) to swap parts on physical display stations (driving real commercial/affiliate intent!).
  2. **Physical `5S` Shadow-Board Armory Stations + Camera-to-Station Selection:** Set optics, mags, ammo types, BCGs, triggers, and buffers on dedicated physical stations inside Bay 02 (`UFC 4-179-02` layout: Mags & Ammo Cans on a Ready-Line Bench right inside the blast door!). Clicking a station smoothly glides the camera perpendicular to that physical foam tray to inspect, see live score deltas, equip, or click Buy/Partner links.
  3. **Dead-Accurate `TA31 / M150 4x32 ACOG` & `M68 CCO`:** Sculpt authentic 3D exteriors + true sight pictures (ACOG top red fiber-optic light collector blooming in Maricopa sunlight + etched red `100m` chevron + `200-800m` BDC stadia + tight `1.5"` eye-box; M68 CCO QRP2 mount, flip caps, `2 MOA` emitter dot in `1x` tube).
  4. **Never Lose the Giant Superman X-Ray Vise Magic Inside Bay 02:** Keep BOTH shooting experiences! Inside Bay 02, make the `X-Ray Ghost Receiver` + `Fire Straight Out the Open Blast Door (Slow-Mo / Real-Time)` unmistakable on the giant vise, while `Carry Rifle to Outdoor Bench ->` steps out at 1:1 human scale.
  5. **Everywhere-Dirt Ballistics, Leaking Burlap Sandbags & RDR2 Living Range:** Shooting *anywhere* into the desert floor, berm slopes, rocks, or wood posts must punch an instant vertical supersonic caliche dirt geyser + pebbles + wind-drifting dust haze. Add woven burlap sandbags with trickling sand grains on recoil/blast, GPU-instanced Sonoran grass bending to the same wind-gust wave pushing your bullet, persistent spent brass piles on the concrete, and a continuous moving Maricopa sun (`Dawn -> Noon -> Golden Hour -> Floodlit Dusk`, plus `800m` ballistic extension per `HOLDTRACE_PROJECT_LOG.md` Section 18).
  6. **Industry-Standard Controls & 4 Biomechanical Postures (`Stand / Kneel / Prone / Sandbags`):** Replace `Spacebar` friction with universal tactical controls (`Mouse Pointer-Lock` free aim, `RMB` `Low Ready <-> ADS`, `LMB` click or `0.2s` hold-to-wall & release-to-reset, `Left Shift` breath hold, `Scroll` LPVO throw-lever ONLY on variable optics, `C` posture cycle `Standing 1.62m -> Kneeling 1.12m -> Prone 0.30m`, `F` rest in Burlap Sandbags `1.22m`, `R` tactical/speed reload, `Tab` walk inside). In **Prone**, firing a 3-chamber muzzle brake blasts dry caliche dust across your glass while a flash hider or suppressor stays clean!
  7. **1-Year Recursive Socket Graph (`WeaponAssemblyGraph`):** Architect the modular attachment graph (`Lower`, `Upper`, `Barrel`, `Gas Block`, `Muzzle Device -> Nested Suppressor`, `Handguard`, `BCG`, `Optic`, `Trigger`, `Buffer/Spring`, `Mag + Ammo Grain`) with rotational inertia ($I = \sum m_i r_i^2$), gas/follower dwell race, and compatibility constraints so swapping all 120+ pins/parts over the next year requires zero engine rewrites.

---

## 3. Recommended 5-Hour Multi-Wave Swarm Execution Plan (For the Fresh Speed-Tac Thread)

### Wave 1 (`~90 min` — 5 Parallel Isolated Worktrees)
1. **`socket-graph-physics` (`js/engine/` + `tests/`):** Add pure, backward-compatible `js/engine/assembly_graph.js` + `800m` exterior ballistics extension + rotational inertia $I = \sum m_i r_i^2$ + suppressor/muzzle-brake overpressure & prone-dust coefficients + posture biomechanics (`standing`, `kneeling`, `prone`, `sandbag_rest`) with `40+` new invariant tests (`130+` total passing tests, `0` regressions on existing `94+` tests).
2. **`acog-cco-suppressor-3d` (`Blender 5.3` -> `assets/models/` + `js/pbr_rifle_twin.js`):** Sculpt & PBR-bake dead-accurate `TA31 4x32 ACOG` (with translucent red fiber-optic rib), `M68 CCO` (QRP2 knob & flip caps), `15" Slim Free-Float M-LOK Handguard`, `3-Chamber Competition Brake`, and `QD 5.56 Suppressor`, plus woven burlap sandbags!
3. **`bay02-5s-stations` (`js/armory_stations_3d.js` + `js/ar_live_cycle_3d.js` + `js/marketplace_drawer.js`):** Build the 4 physical Bay 02 `5S` charcoal/gold contrast foam stations (**Left Wall** Receivers/Barrels/Muzzle/Triggers, **Center** Giant Superman X-Ray Vise w/ 1-click Ghost Shell & Fire-Out-Door, **Right Foam Case** ACOG/CCO/LPVO/Irons, **Blast-Door Ready Bench** Mags & `55gr/62gr/77gr` Ammo Cans + **Shot-Group Corkboard**) with smooth camera-to-tray zoom selection.
4. **`rdr2-range-dirt` (`js/world.js` + `js/range_atmosphere_rdr2.js`):** Build GPU-instanced wind-bent Sonoran desert grass & brittlebush sharing a unified 2D wind-gust field, continuous moving Maricopa solar/sky/floodlight clock, everywhere-terrain 3D raycast colliders, and persistent spent-brass + target-scar accumulation.
5. **`tactical-stances-controls` (`js/live_range.js` + `js/spatial_audio.js`):** Wire Pointer-Lock mouse + `RMB` (`Low Ready <-> ADS`) + `LMB` (`2-stage wall & reset`) + `Shift` breath + `C`/`F` 4-posture camera/sway/pulse physics + sunlight-reactive ACOG chevron + everywhere-dirt supersonic caliche geysers & pebbles + prone brake-dust blast + leaking sandbag grains, and strip all store/part-swap clutter off the outdoor HUD!

### Wave 2 (`~90 min` — Unified Merge + Automated 6-Seat Master Council Audit)
- Merge all 5 branches cleanly onto `engine-v2`, extend `tools/run_aaa_panel_v3.py` -> `tools/run_master_council_v4.py` testing all 4 postures, everywhere-dirt raycasts, ACOG/CCO sight pictures, 5S station zooms, Giant X-Ray Vise indoor firing, and 50 desktop+mobile walkthroughs.

### Wave 3 (`~100 min` — Pixel-by-Pixel Visual Inspection & Polish Sprint)
- Visually inspect every `1440x900` & `390x844` screenshot, eliminate any lighting seam, HUD overlap, or mobile tap friction, verify `robot_showcase_daily.py` (`careful > sloppy`, `0` errors), and push `origin/engine-v2`.
