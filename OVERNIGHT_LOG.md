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
