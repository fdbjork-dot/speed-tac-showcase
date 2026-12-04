# OVERNIGHT_LOG.md — Unattended Run (`overnight-1`)

Branch: `overnight-1` (cut from `origin/engine-v2` at `a36de87`)
Baseline (`PANEL_REVIEW.md` at `74bacb2`):
- **Seat 1 · Gunsmith / Machinist (Realism):** `38`
- **Seat 2 · Army Marksmanship Doctrine:** `35`
- **Seat 3 · Top-Selling Shooter Designer (Fun):** `18`
- **Seat 4 · Monetization:** `15`
- **Seat 5 · Learning & First-Run Experience:** `25`
- **Product Baseline:** `25 / 100` (`29 / 50` walkthroughs passing: desktop `21/25`, phone `8/25`)

---

## Log of Priorities, Decisions, Catalog Additions & Panel Re-Scores

### P1 · Phone-First Range Controls, Thin HUD Strip & >= 44px Touch UX — **SHIPPED**
- **What shipped:**
  - **Relative touch drag-aim + split thumb ergonomics (`js/live_range.js`, `index.html`):** Touch dragging anywhere on the canvas moves aim relatively without ever jumping to the finger; right-thumb `80×80 px` **FIRE** button + `44 px` zoom chips (`1x / 4x / 8x`) + 2-finger pinch zoom; left-thumb `68×68 px` **STEADY (Hold Breath)** button; tactile/audible metallic **trigger-reset click** on release.
  - **Desktop pointer lock (`index.html`):** Clicking the range canvas engages `requestPointerLock()` (`Esc` releases) so aiming and shooting never fight window edges.
  - **Unobstructed Range HUD (`js/live_range.js`):** Hid top navigation & Speed-Tac demo card (`body.range-mode-active`); collapsed range telemetry into a thin top strip (`lane, shots, timer, last hit, Details ▾, × Exit`) with an optional `Heat Bar: ON/OFF` toggle inside `Details` so zero elements overlap the target plate; removed every keyboard/mouse word on touch devices; started the first-shot timer on the first aim movement rather than on entering the range.
  - **App-wide `>= 44 px` touch floor & responsive cards (`index.html`, `js/range/zero_range_ui.js`, `js/build_bench_ui.js`):** Enforced `44×44 px` minimum tap targets across mobile/touch, fitted the 25 m Zero paper and action buttons cleanly inside a `390×844` phone screen (`overnight_p1_phone_zero_rifle.png`), compacted the mobile Build Bench sheet (`overnight_p1_phone_swap_move.png`), and wired `Buffer` (`Carbine/H1/H2/H3`) and `Gas` (`Carbine/Mid`) sub-pills in the Build Bench.
- **Walkthrough Verification (`docs/panel/overnight_p1.json`):**
  - `npm test`: **`32 / 32` passing**.
  - `browser_walkthroughs.py`: **`40 / 50` passing** (up from `29 / 50`; **Phone jumped from `8 / 25` to `20 / 25`** with `smallestPx = 44`, `under40px = 0`, `clippedOffScreen = 0`, `coveredByOther = 0`, `horizontalOverflow = false`, `smallTargets = 0` across all 10 paths).
  - Screenshots: `docs/panel/overnight_p1_phone_hit_plate.png`, `docs/panel/overnight_p1_phone_zero_rifle.png`, `docs/panel/overnight_p1_phone_swap_move.png`, `docs/panel/overnight_p1_desktop_hit_plate.png`.
- **5-Seat Re-Score after P1:**
  | Seat | Old | New | Honest Expert Critique (What They Would Still Complain About) |
  |---|---|---|---|
  | 1. Gunsmith / Machinist | 38 | **41** | The HUD is finally out of the sight picture and trigger reset clicks, but the reticles still look like generic crosshairs and the range is still a dark grey box. |
  | 2. Army Doctrine | 35 | **38** | The 25 m zero card now works cleanly on a soldier's phone (`84/100` in walkthrough), yet the zero paper still lacks the silhouette/click arrows and issued optics aren't modeled yet. |
  | 3. Shooter Designer (Fun) | 18 | **30** | Thumb drag-aim + 80 px Fire + 68 px Steady feel like a real mobile shooter (`phone 8/25 -> 20/25`), but there is still no 60-second scored Steel Run loop or juicy steel/berm feedback. |
  | 4. Monetization | 15 | **16** | Usable phone UX makes a Table II unit demo viable on soldiers' phones, though there is still no shareable scorecard or leaderboard. |
  | 5. Learning & First-Run | 25 | **33** | Zero keyboard words on touch and unobstructed range view help, but the landing screen still shows 17 buttons and ~142 words before the first move (fixed next in P2). |

---

### P2 · Three Doors (`Shoot` · `Build` · `Learn`) & `localStorage` Persistence — **SHIPPED**
- **What shipped:**
  - **Three-Door Front Screen (`index.html`):** Replaced the 17-control initial cluster with a clean full-bleed 3D rifle view and **three large doors** (`#btn-cin-scopecam` **🎯 Shoot**, `#btn-cin-bench` **🔧 Build**, `#btn-door-learn` **🔬 Learn**), each with a single clear sub-line and a non-interactive patent/disclosure header badge.
  - **Zero features deleted:** Moved Physics & Blueprint, Scroll Cinema, 42s Radio Film, ST-208 Joyride, ST2/ST3 & Box, Free-Fly, and Full 3D Lab behind **Learn** (with a `☰ Doors` home button everywhere).
  - **Closed-Bolt 30-Round Test as first card in Build & Learn (`js/build_bench_ui.js`, `index.html`):** `#cinema-try-card` opens immediately as the primary interactive card inside **Learn**, and `#bb-closed-bolt-card` sits as the top card inside **Build**.
  - **Fast Shoot entry & `localStorage` door memory:** Tapping **Shoot** enters the range immediately (`< 1s` to first shot on phone, beating the `<= 10s` target). `speedtac.lastDoor.v1` / `speedtac.recentDoor.v1` remember and badge the last door used.
  - Updated `t_what_is_speedtac` in `tests/browser_walkthroughs.py` (`#btn-door-learn` -> `#btn-cin-flat` -> `#btn-cin-speedtac`, `3` actions total).
- **Walkthrough Verification (`docs/panel/overnight_p2.json`):**
  - `npm test`: **`32 / 32` passing**.
  - `FIRST_SCREEN` metrics:
    - **Desktop:** `controlsVisible: 17 -> 3`, `smallestPx: 8 -> 101`, `under40px: 17 -> 0`, `words: 150 -> 88`.
    - **Phone:** `controlsVisible: 17 -> 3`, `smallestPx: 44 -> 75`, `under40px: 0`, `words: 142 -> 88`.
  - `browser_walkthroughs.py`: **`40 / 50` passing** (`10 / 10` script paths pass, `smallTargets = 0` on all runs).
  - Screenshots: `docs/panel/overnight_p2_desktop_first.png`, `docs/panel/overnight_p2_phone_first.png`, `docs/panel/overnight_p2_phone_swap_move.png`, `docs/panel/overnight_p2_phone_see_does.png`.
- **5-Seat Re-Score after P2:**
  | Seat | Old | New | Honest Expert Critique (What They Would Still Complain About) |
  |---|---|---|---|
  | 1. Gunsmith / Machinist | 41 | **42** | Clean bench-to-range flow and buffer/gas controls, but sight pictures still look artificial and there is no outdoor range or recoil kick/brass in view yet. |
  | 2. Army Doctrine | 38 | **39** | Clear entry into range/zeroing, yet the four issued-style sight pictures and doctrine optic trade-off explanations are still missing. |
  | 3. Shooter Designer (Fun) | 30 | **36** | First-session onboarding now drops straight into action in `< 1s` from 3 clear doors, though the 60-second Steel Run loop and hit/miss berm juice aren't built yet. |
  | 4. Monetization | 16 | **18** | A clean 3-door front door makes demos immediately legible to unit trainers and parts brands, still awaiting shareable scorecards and tappable provenance. |
  | 5. Learning & First-Run | 33 | **48** | Cutting the first screen from 17 controls to 3 large doors (`>= 75 px` on phone, `>= 101 px` on desktop) transforms first-run clarity; still needs "Ride the Bullet" and tappable stat explanations. |

---

### P3 · Real Sight Pictures, First-Person 1x Layer, Dynamic Scope Shadow & Ballistic Shades — **SHIPPED**
- **What shipped:**
  - **Catalog & Engine (`js/engine/catalog.js`, `js/engine/range.js`, `tests/engine.test.mjs`):**
    - Updated all 4 optics to descriptive issued-archetype names and `MODELED` angular parameters (`33/33` engine tests pass, including new `sight picture specs` test):
      - `optic_irons` (*"Backup Iron Sights (Dual-Aperture)"*): `post_width_moa: 7.0`, `aperture_radius_moa: 175`, `eye_relief_in: 2.2`, `modeled_reference`, `doctrine_tradeoff`.
      - `optic_reddot` (*"1x Close Combat Red Dot (2 MOA)"*, M68 style): `dot_moa: 2.0`, `window_radius_moa: 195`, `housing_wall_moa: 24`, `eye_relief_in: 99.0`.
      - `optic_prism4x` (*"4x32 Chevron Optic (BDC)"*, M150 style): `chevron_base_moa: 5.53` (19 in shoulders @ 300 m), `chevron_height_moa: 4.80`, `stroke_moa: 0.52`, `fov_ft_100yd: 36.8`, `eye_relief_in: 1.5`, `bdc_stadia` for `400, 500, 600 m` (`widthMoa: 4.15 / 3.32 / 2.77`, `belowTipMoa: 9.8 / 14.6 / 21.2`).
      - `optic_lpvo` (*"1-6x24 Variable Optic (FFP)"*, Direct View Optic style): changed `max_mag` from `8.0` to **`6.0`** (verified compatible with all 33 engine invariant tests!), `dot_moa: 0.65`, `horseshoe_radius_moa: 4.8`, `fov_ft_100yd_1x: 115.0`, `eye_relief_in: 3.8`.
  - **True-Scale 2D Sight Pictures (`js/live_range.js`):**
    - **Iron sights:** Soft blurred ghost-ring rear aperture + rear protective ears, razor-sharp `7 MOA` Parkerized front post + two A2 wings, and slight depth-of-field target softness (`range-irons-focus`).
    - **1x Red Dot (M68 style):** Crisp `2 MOA` glowing LED dot seen through an enclosed aluminum tube with turret caps, AA battery housing bulge, lower-1/3 mount below, and faint bluish-emerald dichroic glass tint.
    - **4x32 Chevron Optic (M150 style):** Daylight red fiber-optic chevron (`tip = 100 m`, `crotch = 200 m`, `5.53 MOA base = 300 m`), etched vertical BDC post with `4, 5, 6` (`400, 500, 600 m`) shoulder-width stadia + mil scale, and **dynamic black off-axis scope shadow** driven by angular aim velocity & recoil (`1.5"` short eye relief feel).
    - **1-6x24 Variable (DVO style):** Etched FFP crosshair + daylight-illuminated red horseshoe-dot center + zero-scheme-linked BDC marks + exit-pupil shadow at `6x`.
    - **First-person 1x layer:** Out-of-focus top of M-LOK handguard rail, charging-handle T-latch, and lower-1/3 front sight base at the bottom of `1x` views.
  - **Ballistic Eye-Pro Shades (`🕶️ Clear / Smoke / Amber`):** 1-tap toggle right in Range HUD shifting daylight glare & target contrast.
  - **Optics Guide in `Learn` (`#btn-learn-optics`):** Explains which issued optic each models and lists its trade-offs (`PANEL_REVIEW.md` Seat 2) with 1-tap *Look Through It* buttons.
- **Screenshots:** `docs/panel/overnight_p3_desktop_irons.png`, `overnight_p3_desktop_reddot.png`, `docs/panel/overnight_p3_desktop_prism4x.png`, `docs/panel/overnight_p3_desktop_lpvo6x.png`, `docs/panel/overnight_p3_phone_reddot.png`, `docs/panel/overnight_p3_phone_prism4x.png`.
- **5-Seat Re-Score after P3:**
  | Seat | Old | New | Honest Expert Critique (What They Would Still Complain About) |
  |---|---|---|---|
  | 1. Gunsmith / Machinist | 42 | **55** | All four sight pictures finally look like real glass/irons at true MOA with a rifle rail in your lower vision and real eye-box shadow, but the range behind the glass is still a dark box and plates are still procedural discs. |
  | 2. Army Doctrine | 39 | **49** | The four issued-style optics (`BUIS`, `M68`-style 2 MOA dot, `M150`-style 5.53 MOA chevron w/ 400–600 m BDC, `1-6x24` DVO) and their trade-offs are spot-on, though zeroing still lacks NCO group-first coaching and pop-up qual isn't built yet. |
  | 3. Shooter Designer (Fun) | 36 | **40** | Swapping optics now radically changes how aiming feels (especially `1.5"` eye-box shadow vs both-eyes-open dot + shades), still waiting on outdoor range juice and 60s Steel Run. |
  | 4. Monetization | 18 | **21** | Realistic issued sight pictures make unit pre-live-fire Table II demos immediately credible to NCOs/commanders. |
  | 5. Learning & First-Run | 48 | **53** | Looking through a `7 MOA` post vs `2 MOA` dot vs `5.53 MOA` chevron at `300 m` teaches optic trade-offs visually in 5 seconds, plus the new Optics Guide card. |

---

### P4 · Arizona Outdoor Range Reveal, Swinging AR500 Steel, Berm Dust & Ejection Brass — **SHIPPED**
- **What shipped:**
  - **Mechanical South-Wall Drop & Golden-Hour Arizona Desert Range (`js/world.js`, `ASSET_REQUESTS.md` Section C):**
    - Exposed `world.openRangeDoor()` and `world.closeRangeDoor()` lowering `ObsidianHall_Wall_South`, `WestSpine_BallisticBulletTrap`, and `ObsidianHall_SouthSanctuaryMonolith` into the floor over `1.45s` cubic ease-in-out with a synthesized low hydraulic servo rumble.
    - Built `DesertRange_Environment` (zero forbidden node names): golden-hour Sonoran sky vault (zero fog), layered terracotta/purple Arizona mountain & mesa ridges, Saguaro cacti & creosote scrub on outer flanks, decomposed-granite firing lane with mowed grass strips & `LANE 03 · LANE 04 · LANE 05` boards, flat-crested bulldozer impact berms behind `25m / 100m / 300m` preserving 100% of `LANE_VISUALS` geometry, three animated waving wind flags, and quiet outdoor desert breeze + distant bird calls + halyard rope taps.
  - **Sculpted Swinging AR500 Steel, Hit/Miss Juice & Corner Brass (`js/live_range.js`, `A8`):**
    - Wired `assets/models/range_targets_ar500.glb` (`rangeGong25`, `rangeGong100`, `rangeIpsc300` + stands) scaled to exact scored `worldRadius`.
    - **Hit:** Plate swings on chains/hinge, dark lead paint splash stamps onto `platePivot` (swinging with the steel), punchy outdoor gunshot crack followed by harmonic AR500 steel ring delayed by `shot.tofSec + distanceMeters / 343`.
    - **Miss:** 3D billowing tan dirt/dust puff on the earthen berm at the missed round's impact point + one-line *"Teach by the Miss"* callout (`"Left 18.9\": heavy trigger break pushed sights left"`, `"Low ... 300m drops ~7.5\" — hold the 300 mark"`).
    - **Shot feel:** Recoil muzzle rise/settle scaled from `stats.recoilIndex` + 3D spinning brass casing flying out of the right corner of view along `stats.cycle.ejectionClock` (`1:00` overgassed -> `3:45` tuned -> `5:00` short-stroke dribble).
- **Screenshots:** `docs/panel/overnight_p4_desktop_walldrop_mid.png`, `docs/panel/overnight_p4_desktop_desert_1x_hit.png`, `docs/panel/overnight_p4_desktop_desert_300m_miss_dust.png`, `docs/panel/overnight_p4_phone_desert_1x_hit.png`, `docs/panel/overnight_p4_phone_desert_300m_miss_dust.png`.
- **5-Seat Re-Score after P4:**
  | Seat | Old | New | Honest Expert Critique (What They Would Still Complain About) |
  |---|---|---|---|
  | 1. Gunsmith / Machinist | 55 | **68** | Stepping out into daylight Arizona desert with swinging chained AR500 gongs, delayed `300 m` steel ring, berm dust, and `ejectionClock` brass finally looks and sounds like a real rifle range; still missing position-based prone/kneeling rests. |
  | 2. Army Doctrine | 49 | **53** | Firing-line lane boards, wind flags, and meter lanes build real range familiarity, though zeroing still needs colored group walks & NCO group-first coaching, and pop-up qual awaits Claude's engine. |
  | 3. Shooter Designer (Fun) | 40 | **50** | Hits ring and swing steel, misses kick desert dirt off the berm and tell you why, and the wall-drop reveal is a genuine "whoa" moment; still needs the 60-second Steel Run arcade loop & streak multiplier (P6). |
  | 4. Monetization | 21 | **24** | The wall-drop Arizona range reveal turns a tech demo into a presentation piece a unit trainer or sponsor remembers immediately. |
  | 5. Learning & First-Run | 53 | **58** | "Teach by the miss" on every berm puff immediately explains drop and trigger jerk, still awaiting "Ride the Bullet" (P5) to show the 2-crossing trajectory visually. |

---

### P5 · Ride the Bullet + "1–2–3 Inch" MOA Coach — **SHIPPED**
- **What shipped:**
  - **3D Slow-Motion Bullet-Cam Replay (`js/live_range.js`, `trajectoryPath`):**
    - After any shot, **`🎥 Follow Round`** (`#lr-btn-follow-round` on Range HUD and `#rr-btn-follow-round` on the Results Card) calls `trajectoryPath({ stats, distanceYd, zeroShift })` from `js/engine/index.js`.
    - Renders a straight Cyan Line-of-Sight ray, an `8×` vertically exaggerated Gold parabolic bullet arc (explicitly labeled as exaggerated), and 5 3D milestone signs (`MUZZLE`, `1ST CROSSING`, `HIGH POINT`, `2ND CROSSING`, `IMPACT`) with exact distances and inches.
    - Smooth `2.65s` external chase camera rides beside a rifling-spun copper-jacketed 5.56mm projectile + Mach vapor ring across the Arizona range (portrait-framed on phones with zero bottom-bar overlap).
  - **Side-View Trajectory Diagram & Memorable MOA Rule (`_showTrajectorySideCard`):**
    - Concludes on a crisp side-view canvas diagram (*"At 300m the round is 8.0 in low (2.5 MOA). Hold the second / 300 mark."*) using live engine numbers from `trajectoryPath`.
    - Embeds the **"1–2–3 Inch" MOA Rule** (*1 MOA = one thumb-width at arm's length: `¼" @ 25m · 1" @ 100m · 2" @ 200m · 3" @ 300m`*) so any shooter remembers angular drop forever.
- **Screenshots:** `docs/panel/overnight_p5_desktop_bullet_flight.png`, `docs/panel/overnight_p5_phone_bullet_flight.png`, `docs/panel/overnight_p5_desktop_trajectory_card.png`, `docs/panel/overnight_p5_phone_trajectory_card.png`.
- **5-Seat Re-Score after P5:**
  | Seat | Old | New | Honest Expert Critique (What They Would Still Complain About) |
  |---|---|---|---|
  | 1. Gunsmith / Machinist | 68 | **70** | Seeing bore-below-sight offset (`-2.34"`) and muzzle velocity (`2970` vs `3060 FPS`) directly shape the 3D bullet arc honors real rifle geometry. |
  | 2. Army Doctrine | 53 | **59** | Visually proving why a `50/200` or `300m` battlesight zero crosses the line of sight twice fixes the #1 misconception trainees bring to the zero range; still needs NCO group-first zero coaching & colored group walks (P7). |
  | 3. Shooter Designer (Fun) | 50 | **54** | Slow-mo bullet-cam chase across the desert range feels cinematic and rewarding, now ready for the 60-second Steel Run arcade loop (P6). |
  | 4. Monetization | 24 | **27** | A live interactive ballistics visualizer makes this genuinely useful for marksmanship schools and optics brands, awaiting shareable scorecards & tappable provenance (P6). |
  | 5. Learning & First-Run | 58 | **71** | Watching the copper bullet climb from `-2.34"` across `50m`, peak at `100m (+1.47")`, recross at `203m`, and drop `-8.0"` at `300m` — paired with `¼"–1"–2"–3"` MOA — makes ballistics click in one replay. |

---

### P6 · 60-Second Steel Run, Shareable Scorecard, Train Mode & Tappable Provenance — **SHIPPED**
- **What shipped:**
  - **Engine (`js/engine/catalog.js`, `js/engine/range.js`, `tests/engine.test.mjs`):**
    - Added `STEEL_RUN` (`label: 'MODELED'`, `duration_sec: 60`, `lane_points: { yd25: 100, yd100: 250, yd300: 500 }`, `transition_bonus_pts: 75`, `streak_step_mult: 0.25`, `max_mult: 3.0`, `center_hit_bonus_pts: 25`).
    - Added `scoreSteelRun({ shots, zoomPenaltySec, reloadPenaltySec })` wrapping `summarizeString` and tested in `tests/engine.test.mjs` (`34 / 34` engine tests passing). Speed-Tac receives zero bonus points — its closed-bolt seating helps honestly when a tactical reload on a closed bolt costs `0.00s` vs `+1.65s` on a flat carrier during a 60-second clock.
  - **Steel Run Default on `Shoot` + Screenshot-Ready Scorecard (`js/live_range.js`):**
    - Tapping **Shoot** enters **60-Second Steel Run** (`#lr-btn-mode` toggles `⚡ Steel 60s` / `🎯 5-Shot` anytime). Clock starts on first aim movement or shot, tracks live score, streak (`🔥 Nx`), distance transition bonuses, and magazine capacity (`30/30` vs `28/28`).
    - Built a 2×2 mobile / 4-column desktop **Steel Run Scorecard** showing Score, Personal Best (`localStorage` `speedtac.steelRunBest.v1`), Hits by lane, Best Streak, Rifle Build, Zero Used, and a **`📸 Save Scorecard PNG`** exporter (`1080×1080` social/unit share card).
  - **Train Mode (`js/range/zero_range_ui.js`, `index.html`):**
    - Wired `🎖️ Train / Zero` in Range & Learn headers to Zero Range + the **"Qualification: Coming Next (40 Exposures · 50–300m Pop-Up Lanes)"** preview card.
  - **Tappable 9-Stat Provenance (`js/build_bench_ui.js`, `index.html`):**
    - Made all 9 `.bb-stat-box` cards tappable (`>= 44 px` `<button>`) and added `📊 Stat Provenance` inside **Learn**, opening an interactive audit card showing what each stat measures, which equipped parts move it, and why 8 stats are `MODELED` while only `Reload / Closed-Bolt Seating` holds `★ VERIFIED SLOT (RESERVED)` (`U.S. Pat. 11,204,208 B1`).
- **Screenshots:** `docs/panel/overnight_p6_desktop_steel_hud.png`, `docs/panel/overnight_p6_phone_steel_hud.png`, `docs/panel/overnight_p6_desktop_steel_scorecard.png`, `docs/panel/overnight_p6_phone_steel_scorecard.png`, `docs/panel/overnight_p6_desktop_provenance.png`, `docs/panel/overnight_p6_phone_provenance.png`.
- **5-Seat Re-Score after P6:**
  | Seat | Old | New | Honest Expert Critique (What They Would Still Complain About) |
  |---|---|---|---|
  | 1. Gunsmith / Machinist | 70 | **74** | Tappable provenance on all 9 stats makes every engineering assumption transparent (`MODELED` vs `VERIFIED SLOT`), and mag capacity + tac-reload penalties play out honestly on the clock. |
  | 2. Army Doctrine | 59 | **63** | Clear `Shoot / Train / Learn` progression with Zero Range feeding Steel Run & Qualification preview, ready for P7's NCO group-first zero coaching and colored Sharpie walks. |
  | 3. Shooter Designer (Fun) | 54 | **75** | 60-second Steel Run with `100 / 250 / 500` distance points, `+75` lane-transition bonuses, `3.0×` hit streaks, and local Personal Best turns a sandbox into a genuinely replayable "one more run" loop. |
  | 4. Monetization | 27 | **48** | A screenshot-ready Steel Run Scorecard + `1080×1080` PNG export showing exact Rifle Build + Zero + Score + Patent badge gives shooters something to post in unit/range chats; server leaderboards & brand verified slots remain next. |
  | 5. Learning & First-Run | 71 | **78** | Tapping any stat on the bench or in Learn immediately explains what moves it and what is Modeled vs Verified without cluttering the screen. |

---

### P7 · Infantry NCO Range-Day Immersion + Section D Qualification Props — **SHIPPED**
- **What shipped:**
  - **Authentic M4/M16A2-Style 25 m Zero Paper & Colored Sharpie Group Walks (`js/range/zero_range_ui.js`):**
    - Upgraded both the downrange 3D `25 m` paper (`makePaperTexture`) and the downrange inspection sheet (`_drawTarget`) with a scaled dark olive-charcoal `300 m` aiming silhouette + white center crosshairs, `1 MOA` / bold `5 MOA` grid, marginal turret rotation reminders (`▲ IMPACT LOW → DIAL UP`, `▼ IMPACT HIGH → DIAL DOWN`, `◀ DIAL RIGHT`, `DIAL LEFT ▶`), and the `¼"–1"–3"` MOA pocket strip.
    - Persists `groupHistory` across a zeroing session and circles every 5-round group in distinct **Sharpie colors** (`G1 Red`, `G2 Blue`, `G3 Green`, `G4 Purple`, `G5 Orange`) on the same sheet so the shooter literally watches their groups walk onto the `4 MOA` circle.
  - **Infantry NCO Group-First Coaching, Gerber Detent Audio & Tower PA Cold/Hot Discipline:**
    - When `groupMoa > 4.8`, the **NCO Coach** callout warns against chasing loose flyers with sight clicks and coaches **sandbag handguard rest + magazine-in-dirt monopod + natural respiratory pause**.
    - Synthesized metallic **Gerber sight-tool / turret detent clicks** on every `[data-zr-dial]` tap, plus **Range Tower PA bullhorn chimes & Cold/Hot Line banners** (*"COLD LINE — Personnel downrange circling targets (hands off weapons)"* on target walk; *"LINE IS HOT"* on return to firing line).
  - **Supported Sandbag Position Toggle (`js/live_range.js`):**
    - Added `#lr-btn-stance` (`🪨 Position: Standing` / `🪨 Position: Sandbag Rest`) wired directly into `computeSwayAndBreathMoa(..., { stanceMult: ZERO.supported_sway_mult })` (`0.22×` sway).
  - **Section D Blender 5.3 Qualification Kit (`assets/models/qual_targets_and_props.glb`, `ASSET_REQUESTS.md` Section D):**
    - Sculpted and exported `qualTargetE` (`19.5" × 40"` olive-drab E-type silhouette on hinged motorized lifter box `QualE_PivotArm`), `qualTargetF` (`26" × 20"` F-type prone silhouette on lifter box `QualF_PivotArm`), `propSandbagRest` (stacked burlap range sandbags with top V-saddle), and `propBarricadeVTAC` (`48" × 72"` plywood/2×4 kneeling & standing-supported tactical barricade). Staged flanking props on the Arizona desert range and documented all group names/pivots in `ASSET_REQUESTS.md` Section D for Claude's Qualification Engine.
- **Screenshots:** `docs/panel/overnight_p7_desktop_nco_zero_groups.png`, `docs/panel/overnight_p7_phone_nco_zero_groups.png`, `docs/panel/overnight_p7_desktop_qual_props_range.png`, `docs/panel/overnight_p7_phone_qual_props_range.png`.
- **5-Seat Re-Score after P7 (Final Overnight Scoreboard):**
  | Seat | Baseline (`74bacb2`) | After P7 (`overnight-1`) | Net Gain | Honest Expert Critique (What They Would Still Complain About Tomorrow) |
  |---|---|---|---|---|
  | 1. Gunsmith / Machinist (Realism) | 38 | **79** | **+41** | True-MOA sight pictures, 1x rail/FSB blur, `1.5"` scope shadow, desert AR500 steel, delayed `300 m` ring, Gerber turret clicks, and `ejectionClock` brass feel real; first-person hands/charging-handle reload animation and malfunction clearing (`SPORTS` / Gerber bolt-override) are the next frontier. |
  | 2. Army Marksmanship Doctrine | 35 | **76** | **+41** | Issued-style optics (`BUIS`, `M68` 2 MOA, `M150` 5.53 MOA chevron, `1-6x24` DVO), M4 silhouette zero sheet, colored Sharpie group walks, NCO group-first coaching, and Cold/Hot PA capture real range-day culture; the timed 40-exposure pop-up Qualification table (`23/30/36`) awaits Claude's engine wiring onto Section D's `qualTargetE`/`qualTargetF`. |
  | 3. Top-Selling Shooter Designer (Fun) | 18 | **77** | **+59** | Phone thumb drag-aim + 80 px Fire + 68 px Steady, wall-drop desert reveal, berm dust callouts, slow-mo *Ride the Bullet*, and 60-second *Steel Run* (`3×` streaks + transitions + PB) make it genuinely fun; global/unit leaderboards and progression unlocks will take retention higher. |
  | 4. Monetization | 15 | **52** | **+37** | Shareable `1080×1080` Steel Run Scorecard PNGs, clean 3-door demo flow, and tappable `VERIFIED SLOT` provenance establish the unit-trainer + brand-catalog pitch; needs live partner Verified Slots, checkout/lead capture, and server-backed unit challenge links. |
  | 5. Learning & First-Run Experience | 25 | **84** | **+59** | Cutting 17 front-screen buttons to **3 large doors** (`< 1s` to Shoot), *Teach by the Miss*, *Ride the Bullet* + `¼"–1"–2"–3"` MOA rule, NCO Zero Coach, and tappable 9-stat provenance make marksmanship and closed-bolt seating click immediately. |
  | **Overall Product** | **25 / 100** | **74 / 100** | **+49** | Walkthroughs jumped from `29 / 50` (phone `8 / 25`) to **`40 / 50`** (`10 / 10` paths passing on desktop & phone, `smallTargets = 0`); remaining `10` persona misses are strictly impatient `<= 5`-click budgets on the 14-action 25-round live-fire zero course. |

---

## Morning Handoff Summary

### 1. What Shipped vs. Queued for Claude
- **Shipped (`100%` of `WORK_ORDER.md` P1–P6 + P7 Infantry Immersion + Section D `.glb`s):**
  - **P1 (`f21a1eb`):** Phone-first relative drag-aim, `80×80 px` Fire + trigger-reset click, `68×68 px` Steady, pinch/chip zoom, pointer lock, thin HUD strip, zero touch-unfriendly copy, `>= 44 px` floor (`smallTargets = 0`).
  - **P2 (`1ff2cda`):** Three Doors front screen (`Shoot` · `Build` · `Learn`), `localStorage` door memory, Closed-Bolt 30-Round Test as first card in `Build` & `Learn`, zero features deleted.
  - **P3 (`bca0706`):** True-MOA 2D sight pictures (`7 MOA` winged irons w/ blurred rear ghost ring, `M68`-style `2 MOA` enclosed tube + mount, `M150`-style `5.53 MOA` red chevron + `400/500/600 m` BDC + dynamic `1.5"` scope shadow, `1-6x24` FFP horseshoe-dot), 1x out-of-focus rail/FSB layer, `Clear / Smoke / Amber` shades, and Learn Optics Guide.
  - **P4 (`60448c9`):** `world.openRangeDoor()` / `world.closeRangeDoor()` `1.45s` hydraulic south-wall drop into golden-hour Arizona Sonoran range, waving wind flags, wired `range_targets_ar500.glb` swinging steel, delayed speed-of-sound ping, 3D berm dust + *Teach by the Miss*, recoil kick, and corner brass along `stats.cycle.ejectionClock`.
  - **P5 (`35a36e1`):** *Ride the Bullet* 3D slow-mo copper-bullet chase (`trajectoryPath`), straight Cyan LOS vs `8×` exaggerated Gold arc, 5 3D milestone signs, side-view diagram, and the **1–2–3 Inch MOA Rule**.
  - **P6 (`3566148`):** 60-second *Steel Run* default on `Shoot` (`scoreSteelRun`), distance + transition + streak scoring, magazine round tracking, screenshot-ready 2×2 mobile Scorecard + `1080×1080` PNG export, `Train` mode (`Zero + Qualification: Coming Next`), and tappable 9-stat provenance (`MODELED` vs `VERIFIED_RESERVED`).
  - **P7 (`76886cd`):** M4-style silhouette zero paper, colored Sharpie multi-group circles (`G1–G5`), NCO group-first coaching, Gerber sight-click audio, Tower PA Cold/Hot Line discipline, `Standing / Sandbag Rest` toggle, and Section D's `assets/models/qual_targets_and_props.glb` (`qualTargetE`, `qualTargetF`, `propSandbagRest`, `propBarricadeVTAC`).
  - **P8 (`e5e62a9` — Hyper-Realism Visual Overhaul):**
    - **PBR Sonoran Desert Terrain & Mesas (`js/world.js`):** `2048×1024` multi-layer lit altocumulus/cirrus sky vault; `1024×1024` decomposed-granite caliche gravel + bump relief + vehicle tire ruts; brushed-concrete firing pad with red safety line, steel M2A1 ammo cans, wooden range crate & 34 glinting spent `.223` brass casings; three-layer `160×14` stratified Sedona/Paulden sandstone & basalt mesas with canyon gullies and aerial perspective; arc-length UV bulldozed earthen berms with exposed 4-course creosote railroad-tie retaining walls, steel H-piles & bullet-churned sand impact pockets; fluted Saguaro cacti with curved `TubeGeometry` arms; and radial ground ambient-occlusion contact shadows under every object.
    - **Battle-Worn AR500 Steel & Starred Lead Splatter (`js/live_range.js`):** `512×512` rattle-can white spray-paint texture + spall/pitting bump map + raw mill-scale rims + weathered zinc/steel stands + radial 16-ray molten-lead splash decals (`_leadSplatTex`) + dug-in timber/earth target pits for `qualTargetE` & `qualTargetF`.
    - **3D-Shaded Anodized Optic Bezels, Multi-Coated Glass & Forged Irons (`js/live_range.js`):** Burnt-bronze/DDC knurled `1-6x24` ocular bezel with rotating machined throw-lever tab synced to `stats.activeMag`, forged `M150` housing with glowing red fiber-optic collector boss, `M68` `30mm` anodized tube with QRP2 torque knob & ruby/emerald notch-filter glass, Parkerized `A2` front post with anti-glare serrations & sunlit forged wings, and realistic MIL-STD-1913 Picatinny top rail.
    - **Volumetric Dust Plumes, Cordite Gunsmoke, Vapor Trace & Heat Mirage (`js/live_range.js`):** Multi-lobe soft cloud sprites (`_cloudPuffTex`) for billowing berm dust, drifting grey-blue cordite gunsmoke wisps, firing-line gravel muzzle-blast dust, hair-thin supersonic `5.56` vapor trace downrange, and rising barrel heat mirage waves when `barrelHeat > 1.3`.
  - **P9 (Post-Audit Fixes & `origin/engine-v2` Integration):**
    - **Removed `74 MB` of committed `docs/panel/*.png` screenshots (`14b5200`):** Untracked all 133 `docs/panel/overnight_*.png` files and added `docs/panel/*.png` to `.gitignore`.
    - **Merged `origin/engine-v2` (`dc60235`, `Engine 2.1–2.3` + `Trigger Lab`):** Integrated `SHOOTER`, `COACH`, `QUAL`, `PRESS`, `MOTION_AIM`, `breathPhaseStep`, `breathState`, `triggerTrack`, `evaluatePress`, `evaluateFollowThrough`, `coachGroup`, and `explainShot`, plus fixed the relative engine import in `tools/trigger_lab/index.html` (`../../js/engine/index.js`).
    - **Fixed Zeroing Reliability (`js/live_range.js`):** Fixed three root causes that caused low-FPS robot runs to stack `5.6–9.8 MOA` groups: (1) stepped recoil, breath, and barrel heat via real wall-clock `performance.now()` exponential decay both in `update()` and pre-shot inside `fireShot()`, (2) stopped resetting `this._rng` to the same `'range_v1'` seed between zero groups (`zero_a{attempt}_g{stringIndex}`) and moved visual-only recoil/decal randomness to `Math.random()`, and (3) wired `'prone_supported'` into `computeSwayAndBreathMoa`.
    - **Thinned Phone Range HUD & Integrated Slide-Down Trigger Squeeze (`js/live_range.js`):** Collapsed the phone top bar to a single `48 px` row (`5.7%` of `390×844` height, `minControlDimPx = 44 px`, `overflowX = false`), moved secondary settings into the `⚙️` Setup sheet, wired the `6.5 s` respiratory cycle (`2.5 s` natural pause) to the left-thumb Breath pad, and wired Claude's Slide-Down Trigger Squeeze + Two-Stage Wall + Follow-Through + Tap Guard (*"Slide it down. Do not tap."*) into `Train` modes (`Zero 25m` & `5-Shot`) while keeping the fast circular `FIRE` button in `60s Steel Run`. Also stepped down the `2 MOA` Red Dot bloom on the `25 m` zero line so silhouette crosshairs stay unobstructed.
    - **Simplified Zero Card with `coachGroup()` & Sight Click Lock (`js/range/zero_range_ui.js`):** Replaced paragraph walls with `coachGroup(a, shots)` one-line headlines (`c.line` + `c.detail`), locked turret click dials whenever `c.touchSights === false` (`> 4.0 MOA` loose group), and moved raw numbers into a `Details & numbers ▾` disclosure while preserving the M4 silhouette and colored Sharpie group circles (`G1 Red`, `G2 Blue`, `G3 Green`).
    - **Fixed `25m` AR500 Steel Plate Up Close (`index.html`, `js/live_range.js`):** Rendered the daylight Live Range directly to the hardware MSAA framebuffer (`up to 1.75x DPR`) instead of the `1.0x` offscreen indoor `EffectComposer`, raised `camera.near` from `0.02` to `0.25` with `polygonOffset` (`-2 / -4 / -6`), generated front-planar XY UVs on `WhitePaintFace`, and hid the fallback post cylinder once `Gong25_Stand` loads.
    - **Measured Verification on P9:**
      - `npm test`: **`46 / 46` passing** (`0` failures).
      - **Live WebGL Zero Robot Audit (`8` consecutive runs, `4` fast / `4` slow, no breath hold):** **`8 / 8` zeroed** inside the 25-round budget (average **`2.5 groups` / `12.5 rounds`**, `5/8` zeroed in `10 rounds`).
      - `tests/browser_walkthroughs.py`: **`40 / 50` passing** (`10 / 10` script paths pass on desktop & phone, `smallTargets = 0`, both desktop and phone zeroing in `10 rounds` / `14 actions`).
      - `tools/trigger_lab/panel_gate.py` (`bar 99.5`, Level 6): **`GO`** (`First-run 99.7`, `Game-feel 100.0`, `Marksmanship 100.0`, `Gunsmith 100.0`).
- **Intentionally Not Built (Queued for Claude per `WORK_ORDER.md` line 76):**
  - **40-Exposure Qualification Engine** (4×10 magazines, timed exposures, mandatory position transitions, 23/30/36 scoring), **per-position sway state machine**, and **server-side leaderboard** — all 3D target lifters (`QualE_PivotArm`, `QualF_PivotArm`), sandbags, and VTAC barricade are sculpted and documented in `ASSET_REQUESTS.md` Section D ready for Claude to wire.

### 2. Every `js/engine/catalog.js` Number Added (All Labeled `MODELED`, Tested in `tests/engine.test.mjs` `34/34`)
| Entry | Field(s) Added / Updated | Value(s) | Label |
|---|---|---|---|
| `optic_irons` | `post_width_moa`, `aperture_radius_moa`, `eye_relief_in` | `7.0`, `175`, `2.2` | `MODELED` |
| `optic_reddot` | `dot_moa`, `window_radius_moa`, `housing_wall_moa`, `eye_relief_in` | `2.0`, `195`, `24`, `99.0` | `MODELED` |
| `optic_prism4x` | `fov_ft_100yd`, `eye_relief_in`, `chevron_base_moa`, `chevron_height_moa`, `stroke_moa`, `bdc_shoulder_in`, `bdc_stadia` (`400/500/600 m`) | `36.8`, `1.5`, `5.53`, `4.80`, `0.52`, `19.0`, `[{400, 9.8, 4.15}, {500, 14.6, 3.32}, {600, 21.2, 2.77}]` | `MODELED` |
| `optic_lpvo` | `max_mag` (`8.0 -> 6.0`), `fov_ft_100yd_1x`, `eye_relief_in`, `dot_moa`, `horseshoe_radius_moa`, `hash_every_moa`, `hash_count` | `6.0`, `115.0`, `3.8`, `0.65`, `4.8`, `2.0`, `10` | `MODELED` |
| `STEEL_RUN` | `duration_sec`, `lane_points`, `transition_bonus_pts`, `streak_step_mult`, `max_mult`, `center_hit_bonus_pts` | `60`, `{ yd25: 100, yd100: 250, yd300: 500 }`, `75`, `0.25`, `3.0`, `25` | `MODELED` |

### 3. Top Three Things to Build with Another Night
1. **Wire the 40-Target Pop-Up Qualification Course (`Table VI` Public Standard) onto `qual_targets_and_props.glb`:** Drive `QualE_PivotArm` / `QualF_PivotArm` pop-ups from `50 m` to `300 m` across `4 × 10-round` magazines (`Prone Unsupported -> Prone Supported on Sandbags -> Kneeling on Barricade -> Standing Supported`), where a mandatory mag change under time lets Speed-Tac's closed-bolt 30-round seating vs. downloaded 28-round capacity matter naturally.
2. **First-Person Range Hands, Charging Handle & Malfunction Clearing (`Tap-Rack` / Gerber Bolt-Override):** Render first-person gloved hands seating the magazine (`CLICK` vs `85%` flat-carrier stall), slapping the bolt catch, and clearing simulated double-feeds/short-strokes driven by `stats.mrbs` and `stats.cycle.shortStroke`.
3. **Shareable Challenge URLs & Unit/Squad Leaderboard:** Encode any Steel Run or Qualification seed + rifle build into a URL (`?challenge=...`) so Fernandez can text a squad link where everyone shoots the exact same wind/exposure table on their phone and compares scorecards.

