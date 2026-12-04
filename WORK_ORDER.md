# Overnight Work Order for Antigravity (6 to 8 hours, unattended)

Read `PANEL_REVIEW.md` first. The product scored 25 out of 100. This run is aimed at the six things that move it most. Build forward. Do not remove features; move them behind the right door.

## Ground rules

- Branch: create `overnight-1` from the latest `engine-v2`. Commit after every finished item with a plain message. Push the branch. Do not merge to `main`; Fernandez plays it in the morning and decides.
- Math stays in `js/engine/`. UI, meshes, shaders, camera and sound are yours. If you need a number that does not exist, add it to `js/engine/catalog.js` with the label `MODELED`, add one test in `tests/engine.test.mjs`, and note it in the log.
- Run `npm test` before every commit. All tests must pass.
- Canon: `U.S. Pat. 11,204,208 B1`, "Stripped carrier only", "Fit depends on your magazine.", `Carl Williams`. Speed-Tac gets no advantage outside magazine seating.
- Never describe anything as official or Army-approved.
- Work in priority order. A finished P1 and P2 beat six half-built items. If an item is blocked for more than 30 minutes, log why and move on.
- Nobody is awake to answer questions. Make the call, write it in the log.

## Use the panel on yourself

After each priority:
1. Serve on port 8640 and run `python3 tests/browser_walkthroughs.py docs/panel/overnight_<n>.json`. If you renamed a control, update the selector in that script.
2. Take a 390x844 phone screenshot and a 1440x900 desktop screenshot of what you built.
3. Re-score the five seats from `PANEL_REVIEW.md` in `OVERNIGHT_LOG.md`: seat, old score, new score, one honest sentence on what a real expert in that seat would still complain about. No score goes up without a screenshot that shows why.

## P1. Phone-first range (about 90 min)

Goal: one thumb aims, the other fires, and the target is never covered.

- Touch: drag anywhere on the view to move the aim (relative drag, not jump to finger). Right thumb: one large fire button, at least 72 px. Left thumb: hold-breath button, at least 64 px. Zoom: 1x, 4x, 8x chips or pinch.
- Desktop: request pointer lock on entering the range so aiming and clicking stop fighting. Esc releases it.
- While in the range, hide the top navigation and the Speed-Tac demo panel. One small exit button.
- Collapse the HUD into a thin top strip: lane, shots, timer, last hit. Details open on tap. Nothing may overlap the plate.
- Detect touch and remove every keyboard and mouse word from the help text.
- Every tappable control in the whole app: 44 px minimum on touch.
- Zero card on phone: target paper fits the width, all buttons reachable, card scrolls.
- Start the first-shot timer on the first aim movement, not on entering the range.

Done when: the phone walkthroughs report zero small targets and the plate is fully visible in the phone screenshot.

## P2. Three doors (about 60 min)

- First screen shows the rifle and three large choices: **Shoot** (straight into the range with the default rifle), **Build** (bench), **Learn** (physics, blueprint, cinema, film). One line of text under each.
- Everything else that is on the first screen today moves into a menu or behind its door. Nothing is deleted. The Speed-Tac closed-bolt test becomes the first card inside Build and Learn.
- From tapping Shoot to the first shot: 10 seconds or less on a phone.
- Remember the last door used (`localStorage`).

## P3. Real sight pictures (about 90 min)

All drawn on the 2D reticle canvas at true angular size from `reticleSpec(stats)` and `pixelsPerMoa()`. No 3D reticle meshes in the range view. Add any new dimensions to the optic entries in `catalog.js`.

- **Iron sights:** rear aperture as a soft blurred ghost ring, front post with two protective wings, post sharp, target slightly soft. Post width about 7 MOA.
- **Red dot (M68 style):** 2 MOA dot, seen through a tube body with a thin housing ring and the mount visible at the bottom, slight lens tint.
- **4x32 chevron optic (M150 style):** red chevron, tip is the 100 m aim point, chevron base 5.53 MOA wide, bullet drop stadia below it for 400, 500 and 600 m, field of view 36.8 ft at 100 yd, a black scope shadow that grows when the aim moves fast (short eye relief feel).
- **1-6x variable (direct view optic style):** change the top end from 8x to 6x if the engine tests allow, otherwise keep 8x and log it. Illuminated center, drop marks that follow the zero scheme in use.
- Add a first-person layer: top of the handguard and front sight base at the bottom of the 1x views, out of focus.
- Name them by type in the UI ("4x32 chevron optic"). In the Learn card, say which issued optic each is modeled on and list its trade-offs from `PANEL_REVIEW.md` seat 2.

## P4. The range comes alive (about 90 min)

- Build `ASSET_REQUESTS.md` Section C: `world.openRangeDoor()` and `world.closeRangeDoor()`, the wall drops, daylight, an Arizona desert range, berm, wind flags, ambient sound. Keep the lane geometry contract exactly.
- Wire `assets/models/range_targets_ar500.glb` into `js/live_range.js` in place of the placeholder plates, same positions and same scored size.
- Hit: plate swings, paint mark at the impact point, steel ring delayed by the shot's time of flight plus sound travel. Miss: dust puff on the berm where the round landed.
- Shot: the view kicks up and settles, scaled from the engine's recoil stat. Brass leaves at the engine's ejection clock direction.

## P5. Ride the bullet (about 60 min)

The engine has it: `trajectoryPath({ stats, distanceYd, zeroShift })` from `js/engine/index.js` returns `samples` (distance, height relative to the line of sight, time of flight), `sightHeightIn`, `crossingsYd`, `apex`, `atTarget.holdMoa`.

- After any shot, a "Follow the round" button replays it: camera rides beside the bullet at slowed time, the line of sight drawn as a thin straight line, the bullet path as an arc with the vertical scale exaggerated and labeled as exaggerated.
- Mark the muzzle (below the sights), the first crossing, the high point, the second crossing and the impact, each with distance and inches.
- End on a side-view card: "At 300 the round is 7.5 in low. Hold the second mark." using the real numbers from the function.

## P6. Steel Run and three modes (about 60 min)

- **Shoot** door default: Steel Run. 60 seconds, plates at 25, 100 and 300, points scale with distance, streak multiplier, hit and miss feedback from P4. All scoring through `summarizeString` in the engine; add a scoring function there with a test if needed.
- Results card built to be screenshotted: score, hits, best streak, rifle build, zero used, best ever (saved locally).
- **Train** door: Zero Range, then a "Qualification: coming next" card. **Learn** door: everything explorable, with every stat tappable to show what it is and whether it is MODELED or VERIFIED.

## Queue for Claude (do not build, just leave hooks)

Qualification engine (40 exposures, four magazines of ten, positions, 23 / 30 / 36), position-based sway, server leaderboard. If time remains, sculpt for it and add to `ASSET_REQUESTS.md` as Section D: a pop-up silhouette target with lifter base (E-type and F-type sizes), a sandbag rest, a barricade for kneeling and standing supported.

## Morning handoff

`OVERNIGHT_LOG.md` at the repo root: what shipped, what did not and why, every catalog number you added, the five seat scores before and after, and the three things you would do with another night.
