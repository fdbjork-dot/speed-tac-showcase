# Asset Requests (Claude -> Antigravity)

Requests for 3D meshes and shader work. Dimensions are real-world inches; apply the same
scale and axes the existing kit uses (`+Z` muzzle, `+Y` up, `-X` shooter's right). Put meshes in
`assets/models/` and wire them in `js/ar_live_cycle_3d.js`. Mark an item DONE with the file and
group name when it lands.

## Working agreement for this round
- Antigravity branch: `antigravity-assets`, cut from `engine-v2`. Claude merges it.
- Antigravity edits: `assets/**`, `js/ar_live_cycle_3d.js`, the shader/material section of
  `js/engineering_marvel.js`, `js/world.js`.
- Claude edits: `js/engine/**`, `tests/**`, `js/live_range.js`, `js/build_bench_ui.js`,
  `index.html` (being split into modules), and `syncBenchBuild` / `evaluatePhysicsAt` in
  `js/engineering_marvel.js`.
- No numbers in UI or 3D files. Read them from `stats` (`evaluateBuildStats`) or
  `this._benchCycleCfg`. Run `npm test` before every push.

## A. Meshes

| # | Mesh / group name | What | Origin | Size (in) | Status & Delivered File / Group Names |
| --- | --- | --- | --- | --- | --- |
| A1 | `trigMilspecGroup`, `trigEnhancedGroup`, `trigTwoStageGroup`, `trigCassetteHousingGroup` + `trigCassetteBladeGroup` | Replace the block placeholders with real fire-control shapes: trigger with curved bow, hammer, disconnector, springs, two pins. Two-stage shows the second sear. Cassette is a housing with the parts inside and a visible blade. Add a flat-shoe variant of each blade (`*_shoeFlat`) so the Shoe property changes the model. | Trigger pin axis | Pin spacing 0.846 between trigger and hammer pins; trigger blade ~1.0 tall | **DONE** — `assets/models/ar15_bench_parts_kit.glb`: groups `trigMilspecGroup`, `trigEnhancedGroup`, `trigTwoStageGroup` (with `Trig_TwoStage_SecondSear` + `Trig_TwoStage_SecondSearSpring`), `trigCassetteBladeGroup`, `trigCassetteHousingGroup` (-X cutaway window exposing internal link, spring & 2 pin bushings), `fcgHammerVariantsGroup` (`Hammer_Milspec_*`, `Hammer_Enhanced_*`, `Hammer_TwoStage_*`, `Hammer_Cassette_*`), plus `*_shoeCurved` and `*_shoeFlat` on every trigger; wired in `js/ar_live_cycle_3d.js`. |
| A2 | `opticRedDotGroup` | Micro enclosed red dot on a lower-1/3 mount: square hood, emitter housing, lens front and rear, battery cap, mount clamp. Current mesh is a plain cylinder. | Center of mount base on rail top | ~1.6 L x 1.1 W x 1.4 H plus 1.6 H mount | **DONE** — `assets/models/ar15_bench_parts_kit.glb`: group `opticRedDotGroup` (`Optic_RedDot_SquareHood`, `Optic_RedDot_EmitterHousing`, `Optic_RedDot_FrontLensGlass`, `Optic_RedDot_RearLensGlass`, `Optic_RedDot_BatteryCap`, `Optic_RedDot_MountClamp`, skeletonized lower-1/3 riser); wired in `js/ar_live_cycle_3d.js`. |
| A3 | `opticIronsGroup` | Front AND rear flip-up sights. Rear: dual aperture. Front: post with protective ears. Only the rear is visible today. | Each at its rail-clamp center | ~1.5 L x 1.0 W x 1.7 H deployed | **DONE** — `assets/models/ar15_bench_parts_kit.glb`: group `opticIronsGroup` with child clamp-origin groups `Optic_BUIS_RearClampOrigin` (dual-aperture `Optic_BUIS_RearPrimaryPeep` + `Optic_BUIS_RearDualLeafRing` at `z=-3.05`) and `Optic_BUIS_FrontClampOrigin` (post + protective A2 ears squarely on front rail `z=+3.18`; folded handguard BUIS auto-hides when deployed); wired in `js/ar_live_cycle_3d.js`. |
| A4 | `opticPrismGroup` | Fixed 4x prism: add the fiber-optic strip on top, objective and ocular lens glass, and a thumbscrew mount. | Center of mount base | ~5.8 L x 2.0 W x 2.5 H | **DONE** — `assets/models/ar15_bench_parts_kit.glb`: group `opticPrismGroup` (`Optic_Prism4x_FiberStrip`, `Optic_Prism4x_ObjectiveGlass`, `Optic_Prism4x_OcularGlass`, dual `Optic_Prism4x_ThumbKnob_*` mount); wired in `js/ar_live_cycle_3d.js`. |
| A5 | `bufferCarbineGroup`, `bufferH1Group`, `bufferH2Group`, `bufferH3Group` | Buffer bodies for the cycle twin. Same outer shape; show the internal weights in cutaway (3 steel / 2 steel + 1 tungsten / 1 + 2 / 3 tungsten) and a stamped H, H2, H3 on the face. | Buffer face that meets the carrier | 3.25 L x 0.98 dia | **DONE** — `assets/models/ar15_cycle_twin_kit.glb`: groups `bufferCarbineGroup` (3 steel + `CAR` stamp), `bufferH1Group` (2 steel + 1 tungsten + `H` stamp), `bufferH2Group` (1 steel + 2 tungsten + `H2` stamp), `bufferH3Group` (3 tungsten + `H3` stamp), each with animated `*_WeightPuck_0..2` dead-blow inertia; wired in `js/ar_live_cycle_3d.js`. |
| A6 | `gasBlockStandardGroup`, `gasBlockAdjustableGroup` | Low-profile gas block, and an adjustable one with a visible front adjustment screw. Shown when the carrier supports gas tuning and `build.gasTuned` is true. | Bore axis at the gas port | 1.0 L x 0.9 W x 1.3 H | **DONE** — `assets/models/ar15_cycle_twin_kit.glb`: groups `gasBlockStandardGroup` and `gasBlockAdjustableGroup` (`GasBlock_Adj_FrontClickScrew` + `GasBlock_Adj_DetentCollar`); wired to `stats.cycle.usesAdjustableBlock` in `js/ar_live_cycle_3d.js`. |
| A7 | `gasTubeCarbineGroup`, `gasTubeMidGroup` | Two gas tube lengths so `build.gasSystem` is visible. Gas port 7.4 (carbine) or 9.4 (mid) forward of the bolt face. | Receiver end of the tube | 9.75 / 11.75 L x 0.18 dia | **DONE** — `assets/models/ar15_cycle_twin_kit.glb`: groups `gasTubeCarbineGroup` (`z = 0..3.00`, port `+2.30`) and `gasTubeMidGroup` (`z = 0..3.62`, port `+2.92`), moving `gasBlockRootGroup` dynamically with `build.gasSystem` in `js/ar_live_cycle_3d.js`. |
| A8 | `rangeGong25`, `rangeGong100`, `rangeIpsc300` (+ stands) | AR500 steel for the Live Range: round gong on chains with an A-frame stand, and a 2/3 IPSC silhouette on a post. White-painted face so impacts show. `js/live_range.js` will load them; until then the procedural plates stay. | Plate face center | Gongs 11 and 13 dia x 0.375; IPSC 12 W x 20 H x 0.375 | **DONE** — `assets/models/range_targets_ar500.glb` (kit scale `1 in = 0.4572` units; front white strike face at `z = 0` facing `-Z` shooter): scene-root groups `rangeGong25` (`Gong25_Plate` + `Gong25_Stand`, `r = 2.5146`), `rangeGong100` (`Gong100_Plate` + `Gong100_Stand`, `r = 2.9718`), and `rangeIpsc300` (`Ipsc300_Plate` + `Ipsc300_Stand`, `5.4864 W x 9.1440 H`). Wired into `js/live_range.js` (`scale = worldRadius / kitRadius`) with swinging paint impacts. |

## B. Animation and shaders (your files)

| # | Where | What | Engine data to read | Status |
| --- | --- | --- | --- | --- |
| B1 | `js/ar_live_cycle_3d.js` ejection | Throw brass in the direction of the ejection clock (viewed from above, muzzle = 12:00) with speed scaled by carrier velocity. Short stroke: brass dribbles out at 5:00. | `stats.cycle.ejectionClock` (1.0 to 5.0 decimal hours), `stats.cycle.launchVelocityMps`, `stats.cycle.shortStroke` | **DONE** — wired in `ARLiveCycle3D.update()` (`js/ar_live_cycle_3d.js`). |
| B2 | `js/ar_live_cycle_3d.js` carrier | Carrier travel and buffer hit should follow the cycle twin: a harder visible buffer impact (small receiver shake) as `bufferImpactMps` rises; a short stroke stops the carrier at `display.strokeFracMax`. | `stats.cycle.bufferImpactMps`, `stats.cycle.display.strokeFracMax` | **DONE** — wired in `ARLiveCycle3D.update()` (`js/ar_live_cycle_3d.js`). |
| B3 | `js/engineering_marvel.js` shaders | Force/Stress: true gradient on bolt, carrier and trigger group. Peak at the two lug roots beside the extractor during FIRE, a second smaller pulse at the cam pin hole, extractor claw and carrier cam slot at UNLOCK scaled by `camMult`, a pulse on the carrier rear face at buffer impact, and near zero on the carrier underside relief zone. Fade with distance from each hot spot (about 4 mm real). | `this._benchCycleCfg.camMult`, `evaluatePhysicsAt().lugStressMpa`, `stats.cycle.bufferImpactJ` | **DONE** — wired in `_initRoleMaterials` & `update()` shader section of `js/engineering_marvel.js` (`syncBenchBuild` & `evaluatePhysicsAt` untouched). |
| B4 | `js/engineering_marvel.js` shaders | Heat: carrier interior and gas key warm with shots; gas block hot spot moves with `gasSystem`. Barrel bloom already works. | `this._benchCycleCfg.heatProfile`, `stats.build.gasSystem` | **DONE** — wired in `_initRoleMaterials` & `update()` shader section of `js/engineering_marvel.js`. |
| B5 | `js/ar_live_cycle_3d.js` `applyBenchBuild` | Accept and show the new build fields once A5 to A7 exist. | `build.buffer`, `build.gasSystem`, `build.gasTuned` | **DONE** — wired in `ARLiveCycle3D.applyBenchBuild()` (`js/ar_live_cycle_3d.js`), also supporting `build.triggerShoe` (`curved` vs `flat`). |

## C. Outdoor range reveal (new, high priority for the Zero Range and qualification)

Fernandez wants entering the range to feel like stepping outside: part of the hall drops away and
a calm, beautiful outdoor range is out there. This is world work (`js/world.js`, your file).

| # | What | Details |
| --- | --- | --- |
| C1 | Wall-drop reveal | When the Live Range opens, the south wall section lowers or slides (about 1.5 s, eased, with a low mechanical sound) instead of popping invisible. Reverse it on exit. Expose `world.openRangeDoor()` / `world.closeRangeDoor()`; `js/live_range.js` currently hides `ObsidianHall_Wall_South` directly in `enter()` and will call your functions instead once they exist. |
| C2 | Outdoor range environment | Beyond the wall: open sky with soft morning or golden-hour light, distant hills or desert mountains (Arizona feel), a mowed or gravel firing lane with berms at 25, 100 and 300 yd, range flags that move a little, target frames. Peaceful, not tactical. The current corridor is dark boxes; replace it. |
| C3 | Lighting on the targets | Plates and the 25 m paper must be clearly lit and readable at 1x and at 8x. No fog on the lanes. |
| C4 | Keep the geometry contract | Do not move the targets. Lane positions come from `js/live_range.js` (`LANE_VISUALS`: z distance from eye 19.8 / 54.0 / 126.0, yaw +5.6 / 0 / -5.6 degrees; 25 m paper at z 21.0, yaw 0). Eye point is `(0, boreY + 0.96, boltFaceZ - 3.36)`. Build the scenery around those. |
| C5 | Ambient sound | Wind, distant birds, flag rope tapping. Quiet between shots. — **DONE** (`DesertRange_Environment` + `world.openRangeDoor()` / `world.closeRangeDoor()` in `js/world.js`, preserving `LANE_VISUALS` contract 100%). |

## D. Qualification range (`js/engine/qual.js`, see `docs/ENGINE_HOOKS_v2_1.md`)

Requested items from Claude (4 Dec 2026) and delivered 3D kit (`assets/models/qual_targets_and_props.glb`, `1 in = 0.4572` units, `+Y` up, front strike/firing face facing `-Z` toward shooter):

- **D1. Pop-up silhouettes on lifters (`DONE` in GLB):**
  - `qualTargetE`: `QualE_LifterBase` + `QualE_PivotArm` (`19.5 W × 40.0 H` olive-drab torso silhouette, hinge at `y = 0`, rotate `QualE_PivotArm.rotation.x` from `-Math.PI / 2` down to `0` exposed).
  - `qualTargetF`: `QualF_LifterBase` + `QualF_PivotArm` (`26.0 W × 20.0 H` olive-drab head-and-shoulders silhouette, same hinge convention).
- **D2. One lane with targets at 50, 100, 150, 200, 250 and 300 m**, left and right of the lane centerline, so pairs come up on different sides (ready for range wiring).
- **D3. Firing point props (`DONE` in GLB):**
  - `propSandbagRest`: stacked burlap range sandbags (`~25 W × 18 D × 10.2 H`, V-saddle cradle) at `y = 0`.
  - `propBarricadeVTAC`: kneeling (`30"–40"` port) and standing-supported (`50"–60"` port) barricade (`48.0 W × 38.0 D × 72.0 H`) at `y = 0`.
- **D4. Camera heights** for the five positions in `SHOOTER.positions`, and a short get-down / get-up move between them.
- **D5. Sound:** tower voice bed (no official wording until Fernandez supplies it), neighboring lanes firing, the quiet of ear pro.

## Engine requests (Antigravity -> Claude, Work Order 2)

**All three are in engine 2.7.0 and wired into `tools/holdtrace/index.html`:** `bermImpact({ xMoa, yMoa, muzzleVelFps })` in `daily.js`, the `meter_100` zero scheme, and `pulseState(shooter, tSec)` in `shooter.js`. Original requests kept below for the record.

- **Back-berm impact on high misses (`bermImpact` in `js/engine/daily.js`):** When a round clears the top of a silhouette (`impactYMoa > halfHeightMoa`), `tools/holdtrace/index.html` currently uses `evaluateExternalBallistics(qualTarget(300).distanceYd, stats.muzzleVelFps).tofSec` for the delayed flight time to the 300 m back berm and clamps visual `yMoa` onto the back berm face. An engine helper returning exact `{ tofSec, distanceM, xMoa, yMoa }` where a missed trajectory intersects the sloped range floor / backstop berm would remove the visual clamp placeholder.
- **100 m zero scheme for 4x chevron (`meter_100` in `ZERO_SCHEMES`):** `RETICLES.chevron_bdc.zero_m` is `100`, while `ZERO_SCHEMES` currently defines `combat_50_200` and `battlesight_300`. Practice runs with `chevron_bdc` currently apply the existing `steelZero()` offset (`-evaluateExternalBallistics(109.36, stats.muzzleVelFps).dropMoa`) on top of the player's 25 m `zeroShiftMoa`. Adding `meter_100` (`poa_poi_yd: 109.36`) to `ZERO_SCHEMES` would let 25 m paper zeroing target the 100 m chevron mark directly.
- **Explicit beat trigger / normalized pulse (`pulseState` in `js/engine/shooter.js`):** `tools/holdtrace/index.html` reads `pulseBounceMoa(shooter, tSec)` directly to drive both the reticle pulse tick and the heartbeat audio trigger. Returning `{ x, y, beat01, beatIndex }` from `shooter.js` would avoid normalizing against `SHOOTER.heart` amplitude in UI code.
