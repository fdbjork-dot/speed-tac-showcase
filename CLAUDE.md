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
- **`index.html`** — Boot, Three.js EffectComposer, HUD wiring, raycaster callouts, and `frame(dt)` loop (`window.__SPEEDTAC_DEBUG__ = { buildBench, liveRange, marvel, world }` is exposed for automated browser tests).
- **`js/world.js`** — Two-Spine Obsidian Hall (`HALL_BOUNDS`, studio HDRI & lighting, West Proving Spine + East Manufacturing Spine).
- **`js/ar_live_cycle_3d.js`** — Hero cutaway AR-15 rig anchored at:
  - Bore centerline `boreY = 2.40`, Bolt face in battery `boltFaceZ = 7.65`, Magwell `magZ = 6.58`, Muzzle `muzzleZ = 11.57`.
  - `+Z` = Muzzle forward (downrange), `+Y` = Up, `-X` = Shooter's Right (cutaway camera side), `+X` = Shooter's Left.
  - Optical cowitness axis: `(0, boreY + 0.96, z)` (`y = 3.36`).
  - `applyBenchBuild(build, parts)` swaps 3D visibility/materials across Carrier (`flat` / `speedtac` / `carrierLwFlutesGroup`), 4 Finishes (`phosphate`, `nitride`, `np3`, `dlc`), Trigger (`trigMilspecGroup`, `trigEnhancedGroup`, `trigTwoStageGroup`, `trigCassetteBladeGroup` + `trigCassetteHousingGroup`), Optic (`opticIronsGroup`, `opticRedDotGroup`, `opticPrismGroup`, `scopeOpticGroup`), Barrel (`_sculptedBarrelProfileMeshes` radial scale + `barrelHeavyFlutesGroup` + lining PBR), and Magazine (`usgi_28`, `usgi_30`, `pmag_30`, `lancer_30`).
- **`js/engine/`** — The simulation engine (engine v2). Pure JavaScript: no DOM, no Three.js, runs in the browser and in Node. **Single source of truth for every number the app shows.**
  - `catalog.js` — all data: parts, finishes, linings, buffers, gas systems, gas ports, cycle constants, range constants, target lanes, ballistics table. Adding a part is a data entry here. A field a part does not define means **no effect**.
  - `seating.js` — closed-bolt magazine seating force model.
  - `cycle.js` — internal cycle twin: carrier + buffer mass, gas system, gas port and barrel length drive launch velocity, unlock time, residual pressure, buffer impact, cycle time / RPM and the brass ejection clock. Also returns `display` (what the oscilloscope draws) and the hooks into recoil, reliability and bolt life.
  - `stats.js` — `evaluateBuildStats(build)`: weight, balance, reliability, durability, recoil, trigger, speed, precision, goal scores, per-stat credibility `labels`, plus `seating` and `cycle`.
  - `range.js` — sway and breath, barrel heat, external ballistics, `resolveShot`, `recordSplit`, `summarizeString`, `compareStrings`, `resolveTacReload`.
  - `zero.js` — zeroing: zero schemes, unzeroed and boresighted states, sight clicks, `zeroShiftMoa` (the angle a zero adds to every shot), `analyzeZeroGroup`, `scoreZero`.
  - `shooter.js` — the person behind the rifle: firing hand, breathing pattern (vertical / diagonal / figure 8), position, kit (slick / full kit), nerves. Pass `shooter` and `position` in `breathInfo` to `computeSwayAndBreathMoa` and `shooter` to `resolveShot`. Absent = old behavior.
  - `coach.js` — `coachGroup(analysis, shots)`: reads a zero group like a line coach (tight = move sights; loose = fundamentals, sights stay put; names breathing, trigger, flyer or position). `coachingOrder` = weakest shooter first.
  - `qual.js` — qualification: `qualCourse`, `qualTarget`, `resolveQualShot`, `createQualRun` / `qualRecordShot` / `qualReload`, `qualSummary` (23 / 30 / 36 and a debrief line), `simulateQual` (modeled squad mate).
  - `press.js` — the trigger squeeze as a thumb slide (`triggerTrack`, `evaluatePress`), motion aiming (`motionAimStep`), and `explainShot` (why a round landed where it did). See `docs/ENGINE_HOOKS_v2_1.md`.
  - `tape.js` — the shot tape: `analyzeTape` scores one shot 0-100 from the sight trace (hold, aim, press, breath, follow-through) and returns the trace by phase; `sessionTape` reads a string of shots.
  - `daily.js` — the daily run: `dailyKey` (Phoenix date), `dailyCourse(key)` (40 pop-up targets as singles, pairs, triples; same for everyone that day), `scoreDailyRun`, `runCode`, `dailyDifficulty` (easy 70 / medium 95 / hard 115 bpm; the record run is always hard), `dailyZone` and `dailyCenterRadiusMoa` (a round center pays full, an edge hit pays half), `bermImpact` (where a miss lands). Played by `tools/holdtrace/`.
  - `weapon.js` — the rifle as a machine: `createWeapon` (magazines, optional dummy round), `pullTrigger` (fired / click / dead; random stoppages from `1 / stats.mrbs`, 0 on the record run), `weaponAct` (drop, insert, tap, release, rack, lock, strip, clear), `weaponStatus`. Closed-bolt seating of a full 30 uses `stats.seating.latched` and nothing else.
  - `body.js` — engine 3.0, the body: `createBody`, `bodyStep` (every frame: hold or breathe, position), `bodyEvent` (reload, malfunction), `bodyView` (bpm, beat clock, breath phase on the standard clock, breath travel and pulse by position, hold comfort, tremor, gasp, vision). Pass `body: bodyView(b)` to `computeSwayAndBreathMoa`; absent = old behavior. Position changes cost heart rate (plates cost more); a faster heart breathes faster with a shorter pause and a shorter steady hold.
  - `pulse.js` — a real pulse: `estimatePulse(samples)` (camera brightness trace to bpm and quality), `fingerOnLens`, `tapPulse(times)`. Pass `measuredBpm` to `bodyStep` and the real heart replaces the modeled one. Not a medical device; never describe it as one.
  - `coach.js` also holds `coachRun(log, ctx)`: reads a whole run from the shot log (breathing, press, hold, follow-through, zero, far targets, wind, heart rate, position, rushing) and returns findings with counts and one drill.
  - `index.js` — re-exports everything. UI code imports from here.
- **`js/parts_catalog.js` & `js/sim_math.js`** — compatibility shims that re-export the engine. Do not add logic to them.
- **`tests/engine.test.mjs`** — invariant / property tests over every part combination (about 110,000 builds). Run `npm test` (Node 20+, no dependencies) before every push. Add a test with every new rule.
- **`js/build_bench_ui.js`** — Bottom `#build-bench-dock` UI controller. Reads stats and badges from the engine; contains no math.
- **`js/live_range.js`** — Downrange shooting range & Results Card controller. Owns camera, 3D corridor, DOM and audio only; every shot, split, group and comparison is resolved by `js/engine/range.js`.
- **`js/range/zero_range_ui.js`** — Zero Range (25 m group and zero): paper target, setup card, the "walk downrange" group card with sight dials, saved zeros per optic (`localStorage`, optional). Draws only; math is in `js/engine/zero.js`.
- **`js/engineering_marvel.js`** — Stress/Gas/Heat Vision shaders, `68 ms` oscilloscope canvas, 3-axis MRI slicer, Blueprint force arrows, and 3D CNC toolpaths.
- **`js/miniature_joyride.js`** — `ST-208` Tandem Starfighter with Foreman Tony & Carl Williams.

## 5. Engine Rules (enforced by `npm test`)
- **Honest carrier math:** Speed-Tac and the standard carrier are identical on reliability, durability, recoil, split time and precision. The relief geometry changes **seating only**, which shows up as the closed-bolt reload result and the speed score. Speed-Tac's weight is assumed equal to the standard carrier until a measured weight is submitted.
- **Badges:** every stat is `MODELED`. Only the seating stat carries the carrier's label (`VERIFIED_RESERVED` for Speed-Tac). A stat becomes `VERIFIED` only when backed by submitted data.
- **Reliability is the firing cycle only.** A stalled reload is a reload result, not a stoppage. Magazines are consumables and do not set service life.
- **Carrier recoil / stoppage / life effects come from the cycle twin**, not per-part constants. An untuned lightweight carrier is harsh because it unlocks early; a tuned one uses an adjustable gas block solved to a soft buffer impact.
- **Range fairness:** plates are drawn and scored at the same size (`RANGE.target_scale`). Strings are compared shot-for-shot only at the same single distance; rifle capability is always compared.
- **Sight picture:** in the Live Range the rifle rig is hidden and the reticle is a 2D canvas drawn at true angular size from `reticleSpec(stats)` and `pixelsPerMoa()`. Camera FOV is `viewFovDeg(stats)` (`RANGE.view_fov_1x_deg / magnification`). Hold marks come from the ballistics table. Do not add 3D reticle meshes to the range view.
- **Zeroing:** a zero is an angle applied to every shot at every distance. The app starts with a perfect factory 50/200 zero so the bench-to-range loop works untouched. The Zero Range replaces it per optic with an unzeroed state the player must fix: boresight, 5-round groups at 25 m, clicks (`click_moa` per optic), pass = group center within 1 MOA of the zero mark and 4 of 5 inside the 4 MOA ring, 25-round budget. Reticle hold marks follow the zero scheme in use. Process is based on the public Army Table IV flow; never describe it as official or Army-approved.
- **Shooter, coach, qualification:** all MODELED. The shooter picks their own breathing pattern; never claim a pattern is "correct" for a hand. A loose group never produces a sight adjustment. Qualification is 40 targets / four magazines of ten, distances in meters, sequence representative and never described as official. Speed-Tac does not change a qualification score (10-round magazines run dry, so reloads are open bolt).
- **Daily run:** all MODELED. The same course, rifle and starting sight error for everyone each day. Scoring lives in `daily.js` only; the page never decides a hit or a zone. A careful shooter (good zero, hold high at 250 and 300 m, press in the pause) must out-score a fast sloppy one: check with `tools/holdtrace/robot.py good|rush|sloppy`. Paid or unlockable gear never applies to the record run.
- **Daily run, engine 2.8 and 2.9:** fixed emplacements (`dailyEmplacements`), left and right limits (`isOutsideLimits`), four magazines of ten plus one dummy round (an extra round, so 40 live), one position per magazine (`DAILY.mag_positions`), one wind per day (`dailyWind`, `dailyWindAt`), crosswind by the lag-time rule (`windDriftMoa`, pass `windMph` to `resolveShot` / `resolveQualShot`; absent = no wind). Targets score on their exact outline (`SILHOUETTES`, `onSilhouette`); the UI draws those same points. Penalties: cross-lane and after cease fire.
- **Daily run, engine 3.0:** zero is 2 groups of 5 in 90 s. The 4x chevron zeroes at 25 m with the lit 300 m post on the diamond (`zeroAimOffsetMoa`); chevron tip = 100 m, inside point = 200 m, post tip = 300 m. After cease fire the shooter must unload and show clear (`WEAPON.unload_show_clear`, `weaponAct('show')`) within `DAILY.clear_s` or lose `penalties.not_cleared`. Remedial action reinserts the stripped magazine. Cross-lane is judged on the impact point. Wind time starts at commence fire. Familiarization fire (page only, 5 rounds, not scored) is optional and the same for everyone.
- **Real pulse and coach (engine 3.1):** real pulse is practice only; the record run keeps the same heart for everyone. The page (`js/pulse.js`) only gathers brightness or taps; the engine decides the rate. `js/coachui.js` shows `coachRun` and the shot tape; where the viewer offers Claude (`sample`), Claude words the engine's findings and never scores anything. In the claude.ai artifact the camera and motion sensors are blocked: live camera pulse and tilt to aim only work when the page is served from the repo (GitHub Pages or local); the recorded clip and tap-along work everywhere.
- **Trigger feel (engine 3.2):** `triggerFeel(stats, track)` gives slack, wall, hidden break band, overtravel, reset point, grit and `judgeTrack`; `evaluatePress(samples, track, { fromReset })` judges a press that starts at the reset on its own, shorter clock. The page draws the blade and gauge from it, never shows the exact break, lets the shooter ride the reset (ease out to the reset, press again without lifting) and reads a paired game controller (right trigger fires, left stick aims, left trigger holds breath). `triggerTrack` is unchanged.
- **Photo plates:** `scene.loadPlates(base)` puts a real photograph (CC0 Poly Haven captures, `assets/img/holdtrace/`, built by `tools/holdtrace/plate.py`) behind the lane for each light; sky, hills and ground come from the photo, targets, mounds, stakes and flags are drawn on top in the plate's colors and sun direction (`PLATE` in `scene.js`). `?photo=0` returns the drawn range. Plates are art, not geometry: target positions and sizes still come from the engine.
- **Holdtrace page** (`tools/holdtrace/`): `index.html` (shell and CSS), `js/main.js` (flow, input, shot), `js/scene.js` (the range, drawn in engine MOA angles; time of day per date), `js/audio.js` (sound, iPhone unlock, tower voice), `js/card.js` (result card). `?fast=1` skips the kit check and tower pauses for tests; `?light=dusk|dawn|midday|overcast` forces the light.
- **Browser checks:** `tests/browser_smoke.py`, `tests/browser_sight_picture.py` and `tests/browser_zero_range.py` (Python Playwright + Chrome, serve on port 8640 first) load the app headless, fire strings and save screenshots.
- **Build fields added in v2:** `buffer` (`buffer_carbine|h1|h2|h3`), `gasSystem` (`gas_carbine|gas_mid`), `gasPort` (`standard|overgassed|undergassed`). Defaults reproduce the old rifle. They have no bench UI or meshes yet.
