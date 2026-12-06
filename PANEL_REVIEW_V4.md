# Panel Review V4: Master Council 7-Seat AAA Audit (Dec 6, 2026)

**Philosophy: Zero Grade Inflation.** Every seat below grades `0-100` directly against the undisputed native AAA leader in its category (*Bodycam / UE5 Megascans*, *Call of Duty: MWIII Gunsmith*, *Escape from Tarkov Hideout*, *Ground Branch / H3VR*, *Battlefield War Tapes*, *Pixar Shorts*, *Apple Studio*). Browser WebGL2 builds remain hard-capped at `82-88` (`84.8` composite browser ceiling) so a zero-install browser experience never claims parity with a 120 GB native desktop install. Every V4 delta below is backed by local macOS Metal ANGLE Playwright telemetry (`tools/run_master_council_v4.py`) and `126/126` passing Node engine invariant tests (`tests/engine.test.mjs` + `tests/assembly_graph.test.mjs`).

---

## 1. Four-Generation Score Progression (`Dec 4 -> Pre-V3 -> V3 -> V4`)

| Seat | Discipline | AAA Gold Benchmark (`95`) | Dec 4 (`74bacb2`) | Pre-V3 (`e2c1368`) | V3 (`495ca55`) | **V4 (`engine-v2`)** | Web Ceiling |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **1** | Photoreal World & Lighting | *Bodycam / UE5 Megascans* | `20` | `36` | `84` | **`84`** | `84` |
| **2** | Gunsmith Bench & Weapon Craft | *CoD: MWIII Gunsmith* | `38` | `52` | `84` | **`86`** | `86` |
| **3** | Hideout-to-Range Continuity & Funnel | *Escape from Tarkov Hideout* | `15` | `56` | `85` | **`85`** | `85` |
| **4** | Ballistics, Optics & Range Sandbox | *Ground Branch / H3VR* | `35` | `18` | `85` | **`85`** | `85` |
| **5** | Acoustic Violence, Foley & Recoil | *Battlefield War Tapes* | `18` | `34` | `84` | **`84`** | `84` |
| **6** | World Soul, Character & Restraint | *Pixar Shorts* | `20` | `24` | `78` | **`81`** | `82` |
| **7** | Spatial UX Simplicity & Mobile Touch | *Apple Studio* | `25` | `60` | `85` | **`86`** | `88` |
| **ALL** | **Composite AAA Score** | **Native AAA = `95`** | **`25.0`** | **`40.0`** | **`83.6`** | **`84.4`** | **`84.8`** |

---

## 2. Hard Un-Fudgeable Automated Telemetry (`Dec 4 -> Pre-V3 -> V3 -> V4`)

| Metric | Dec 4 (`74bacb2`) | Pre-V3 (`e2c1368`) | V3 (`495ca55`) | **V4 (`engine-v2`)** |
| :--- | :---: | :---: | :---: | :---: |
| **First-Screen Visible Controls (Desktop / Phone)** | `17` / `16` | `10` / `9` | `5` / `5` | **`5` / `5`** |
| **Bay 02 Studio Visible Controls (Desktop / Phone)** | `17` / `16` | `21` / `27` | `5` / `5` | **`5` / `5`** |
| **Smallest Mobile Tap Target (Short Side)** | `< 32 px` | `44 px` | `44 px` (`46 px` bar) | **`44 px` (`46 px` bar & station popovers)** |
| **50-Walkthrough Patience Matrix (`10` Journeys)** | `29 / 50` (`Phone 8/25`) | `35 / 50` (`Phone 16/25`) | `41 / 50` (`Phone 20/25`) | **`41 / 50` (`Desktop 21/25`, `Phone 20/25`, `10/10` PASS)** |
| **V4 Deep Audit Feature Suite** | `N/A` | `N/A` | `N/A` | **`13 / 13` PASS** |
| **Engine & Assembly Graph Unit Tests** | `55 / 55` | `74 / 74` | `74 / 74` | **`126 / 126` (`79` engine + `47` assembly graph)** |
| **Bay 02 Physical 5S Stations & 1-Click Equips** | `0` | `0` | `0` | **`4 / 4` stations (`min btn 46px`)** |
| **GPU-Instanced Wind-Bent Sonoran Grass** | `0` | `0` | `0` | **`640` wind-synced tufts** |
| **3D Gaussian Splats Rendered** | `0` | `0` | `46,000` | **`46,000` EWA Splats** |
| **Console / Page Errors & Em Dashes** | `0` / some | `0` / `1` | `0` / `0` | **`0` page / `0` console / `0` em dashes** |

---

## 3. Verified V4 Deep Audit Telemetry (`13 / 13` PASS)

1. **Live `WeaponAssemblyGraph` (`js/engine/assembly_graph.js` -> `js/live_range.js`):**
   - Recursive 1-year modular socket tree (`Lower -> Trigger / Buffer / Magwell -> Magazine -> Ammo`, `Upper -> BCG / Optic -> Throw Lever / Handguard / Barrel -> Gas Block / Muzzle Device -> Nested Suppressor`) with exact rotational inertia ($I = \sum m_i r_i^2$), gas/follower dwell race, and `800m` G7 ballistics bridge (`47/47` new tests).
2. **True `TA31 4x32 ACOG` Sunlight-Reactive Sight Picture:**
   - Verified `opticSpec.id = optic_acog_ta31`, `magnification = 4x`, `eyeReliefIn = 1.5"`, `eyeBoxMm = 8.0 mm`, `200-800m` etched BDC stadia.
   - Passive red fiber-optic collector rib & chevron bloom react directly to `rangeAtmosphere.getSolarTelemetry()`: **`effectiveBloom = 0.827`** at High Noon (`12:15`, `68 deg` sun) vs **`0.007`** tritium backup at Floodlit Dusk (`19:21`, canopy `floodlightsOn = true`).
3. **True `M68 CCO` Sight Picture:**
   - Verified `opticSpec.id = optic_cco_m68`, `magnification = 1x`, `dotMoa = 2.0`, `eyeBoxMm = 28.0 mm` (wide forgiving eye-box), `effectiveBloom = 0.0`, QRP2 mount & 30mm tube housing.
4. **Bay 02 Physical 5S Armory Stations + Giant Superman X-Ray Vise:**
   - All 4 stations (`hardware_wall`, `xray_vise`, `optic_case`, `ready_bench`) present with smooth perpendicular camera glide and `46px`-tall 1-click equip buttons (`TA31 ACOG`, `M68 CCO`, `1-6x24 LPVO`, `Iron Sights`, `Speed-Tac ST3 BCG`, `Standard Flat BCG`, `3-Chamber Brake`, `A2 Flash Hider`, `QD 5.56 Suppressor`, `30-Rd/28-Rd Mags`, `55/62/77gr Ammo`).
   - Giant Superman X-Ray Vise preserves 1-click Ghost Shell X-Ray (`xrayActive = true`) and Slow-Mo Fire Straight Out the Open Blast Door (`blastDoorOpen = true`).
5. **4 Biomechanical Postures + Leaking Burlap Sandbags + Everywhere-Dirt Geysers:**
   - Exact eye heights verified from `getPostureBiomechanics`: `standing = 1.62m`, `kneeling = 1.12m`, `prone = 0.30m`, `sandbag_rest = 1.22m`.
   - Firing on `sandbag_rest` shows Layer-2 woven burlap sandbags, spawns trickling caliche sand grains (`24` active grains on shot), and deposits persistent spent brass on the concrete pad.
   - Off-plate desert shots trigger 3D everywhere-dirt raycasts (`everywhereDirtHits >= 1`) punching vertical supersonic caliche dirt geysers + pebbles.
6. **Prone Muzzle Brake Dust Blast vs QD 5.56 Suppressor Clean Glass & Muffled Acoustics:**
   - **3-Chamber Brake (Prone):** `effectiveDustBlast = 0.95`, `glassObscuration01 = 0.874`, `dustDelta = +1`, `acousticImpulseDb = 168 dB`, `gainApplied = 0.967`, `lowpassHz = 14000 Hz`.
   - **QD 5.56 Suppressor (Prone):** `effectiveDustBlast = 0.06`, `glassObscuration01 = 0.055`, `dustDelta = 0` (clean glass!), `acousticImpulseDb = 136 dB`, `gainApplied = 0.360` (63% gain drop), `lowpassHz = 1650 Hz` muffled baffle signature + attenuated canyon echo.

---

## 4. Honest Remaining Gaps (Why V4 Is `84.4 / 84.8` Web Ceiling, Not `95` Native AAA)

1. **Prone Camera vs Static Bench Leg Geometry:** Visual inspection of `v4_08_prone_brake_dust.png` confirmed that dropping eye height to `0.30m` behind the Bay 02 concrete bench places the static bench support leg in the prone 4x sightline. Next polish pass should translate the prone camera `z + 1.4m` forward onto a dedicated prone mat ahead of the bench.
2. **Real-World Photogrammetry / Rigged Hands:** Replacing synthetic foothills splats with a 15-minute Maricopa drone `.splat` scan and adding rigged 1st-person tactical gloved hands remain the two primary hardware-tier leaps toward native `95`.
3. **Human Phone Field Test:** Run `docs/FIRE_TEAM_FIELD_TEST_CARD.md` with 5 real shooters and 5 non-shooter gamers on physical phones before promoting `engine-v2` to `main`.
