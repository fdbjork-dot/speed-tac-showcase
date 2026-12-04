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
