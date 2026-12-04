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

| # | Mesh / group name | What | Origin | Size (in) | Priority |
| --- | --- | --- | --- | --- | --- |
| A1 | `trigMilspecGroup`, `trigEnhancedGroup`, `trigTwoStageGroup`, `trigCassetteHousingGroup` + `trigCassetteBladeGroup` | Replace the block placeholders with real fire-control shapes: trigger with curved bow, hammer, disconnector, springs, two pins. Two-stage shows the second sear. Cassette is a housing with the parts inside and a visible blade. Add a flat-shoe variant of each blade (`*_shoeFlat`) so the Shoe property changes the model. | Trigger pin axis | Pin spacing 0.846 between trigger and hammer pins; trigger blade ~1.0 tall | 1 |
| A2 | `opticRedDotGroup` | Micro enclosed red dot on a lower-1/3 mount: square hood, emitter housing, lens front and rear, battery cap, mount clamp. Current mesh is a plain cylinder. | Center of mount base on rail top | ~1.6 L x 1.1 W x 1.4 H plus 1.6 H mount | 1 |
| A3 | `opticIronsGroup` | Front AND rear flip-up sights. Rear: dual aperture. Front: post with protective ears. Only the rear is visible today. | Each at its rail-clamp center | ~1.5 L x 1.0 W x 1.7 H deployed | 2 |
| A4 | `opticPrismGroup` | Fixed 4x prism: add the fiber-optic strip on top, objective and ocular lens glass, and a thumbscrew mount. | Center of mount base | ~5.8 L x 2.0 W x 2.5 H | 3 |
| A5 | `bufferCarbineGroup`, `bufferH1Group`, `bufferH2Group`, `bufferH3Group` | Buffer bodies for the cycle twin. Same outer shape; show the internal weights in cutaway (3 steel / 2 steel + 1 tungsten / 1 + 2 / 3 tungsten) and a stamped H, H2, H3 on the face. | Buffer face that meets the carrier | 3.25 L x 0.98 dia | 2 |
| A6 | `gasBlockStandardGroup`, `gasBlockAdjustableGroup` | Low-profile gas block, and an adjustable one with a visible front adjustment screw. Shown when the carrier supports gas tuning and `build.gasTuned` is true. | Bore axis at the gas port | 1.0 L x 0.9 W x 1.3 H | 3 |
| A7 | `gasTubeCarbineGroup`, `gasTubeMidGroup` | Two gas tube lengths so `build.gasSystem` is visible. Gas port 7.4 (carbine) or 9.4 (mid) forward of the bolt face. | Receiver end of the tube | 9.75 / 11.75 L x 0.18 dia | 3 |
| A8 | `rangeGong25`, `rangeGong100`, `rangeIpsc300` (+ stands) | AR500 steel for the Live Range: round gong on chains with an A-frame stand, and a 2/3 IPSC silhouette on a post. White-painted face so impacts show. `js/live_range.js` will load them; until then the procedural plates stay. | Plate face center | Gongs 11 and 13 dia x 0.375; IPSC 12 W x 20 H x 0.375 | 2 |

## B. Animation and shaders (your files)

| # | Where | What | Engine data to read |
| --- | --- | --- | --- |
| B1 | `js/ar_live_cycle_3d.js` ejection | Throw brass in the direction of the ejection clock (viewed from above, muzzle = 12:00) with speed scaled by carrier velocity. Short stroke: brass dribbles out at 5:00. | `stats.cycle.ejectionClock` (1.0 to 5.0 decimal hours), `stats.cycle.launchVelocityMps`, `stats.cycle.shortStroke` |
| B2 | `js/ar_live_cycle_3d.js` carrier | Carrier travel and buffer hit should follow the cycle twin: a harder visible buffer impact (small receiver shake) as `bufferImpactMps` rises; a short stroke stops the carrier at `display.strokeFracMax`. | `stats.cycle.bufferImpactMps`, `stats.cycle.display.strokeFracMax` |
| B3 | `js/engineering_marvel.js` shaders | Force/Stress: true gradient on bolt, carrier and trigger group. Peak at the two lug roots beside the extractor during FIRE, a second smaller pulse at the cam pin hole, extractor claw and carrier cam slot at UNLOCK scaled by `camMult`, a pulse on the carrier rear face at buffer impact, and near zero on the carrier underside relief zone. Fade with distance from each hot spot (about 4 mm real). | `this._benchCycleCfg.camMult`, `evaluatePhysicsAt().lugStressMpa`, `stats.cycle.bufferImpactJ` |
| B4 | `js/engineering_marvel.js` shaders | Heat: carrier interior and gas key warm with shots; gas block hot spot moves with `gasSystem`. Barrel bloom already works. | `this._benchCycleCfg.heatProfile`, `stats.build.gasSystem` |
| B5 | `js/ar_live_cycle_3d.js` `applyBenchBuild` | Accept and show the new build fields once A5 to A7 exist. | `build.buffer`, `build.gasSystem`, `build.gasTuned` |

## C. Outdoor range reveal (new, high priority for the Zero Range and qualification)

Fernandez wants entering the range to feel like stepping outside: part of the hall drops away and
a calm, beautiful outdoor range is out there. This is world work (`js/world.js`, your file).

| # | What | Details |
| --- | --- | --- |
| C1 | Wall-drop reveal | When the Live Range opens, the south wall section lowers or slides (about 1.5 s, eased, with a low mechanical sound) instead of popping invisible. Reverse it on exit. Expose `world.openRangeDoor()` / `world.closeRangeDoor()`; `js/live_range.js` currently hides `ObsidianHall_Wall_South` directly in `enter()` and will call your functions instead once they exist. |
| C2 | Outdoor range environment | Beyond the wall: open sky with soft morning or golden-hour light, distant hills or desert mountains (Arizona feel), a mowed or gravel firing lane with berms at 25, 100 and 300 yd, range flags that move a little, target frames. Peaceful, not tactical. The current corridor is dark boxes; replace it. |
| C3 | Lighting on the targets | Plates and the 25 m paper must be clearly lit and readable at 1x and at 8x. No fog on the lanes. |
| C4 | Keep the geometry contract | Do not move the targets. Lane positions come from `js/live_range.js` (`LANE_VISUALS`: z distance from eye 19.8 / 54.0 / 126.0, yaw +5.6 / 0 / -5.6 degrees; 25 m paper at z 21.0, yaw 0). Eye point is `(0, boreY + 0.96, boltFaceZ - 3.36)`. Build the scenery around those. |
| C5 | Ambient sound | Wind, distant birds, flag rope tapping. Quiet between shots. |
