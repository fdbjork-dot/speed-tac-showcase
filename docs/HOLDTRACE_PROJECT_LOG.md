# Holdtrace / Trigger Lab project log

Status as of 2026-12-05, night shift (Phoenix time). Branch `engine-v2`. `main` is untouched. See section 10 for the night shift.
Everything here is MODELED. It is a simulation and a game. Nothing in it is official or Army-approved, and it must never be described that way.

## 1. What exists

| Thing | Where | State |
|---|---|---|
| Simulation engine 2.7.0 | `js/engine/` | 54 of 54 tests pass (`npm test`) |
| Trigger Lab (practice page: zero sheet, steel, shot tape) | `tools/trigger_lab/index.html` | Playable, passed the panel gate through bar 99.5 |
| Holdtrace Daily Run (the contest game) | `tools/holdtrace/index.html` | Playable start to finish on a phone |
| Robot players | `tools/holdtrace/robot.py good|rush|sloppy` | Careful beats rusher beats sloppy |
| Panel gate (robot thumbs, four measured seats) | `tools/trigger_lab/panel_gate.py` | Covers the Trigger Lab only |
| Main 3D showcase (rifle, 8-step cycle, build bench, range) | `index.html`, `js/` | Antigravity's overnight-1 work merged; engine 2.4 to 2.7 not wired in yet |

## 2. The game in one paragraph

Left thumb holds your breath and drags the sight. Right thumb slides the trigger, and how evenly you slide is your trigger press. Zero in 60 seconds (three groups of 3, adjust or leave the sights). Then 40 pop-up targets, 40 rounds, 50 to 300 m, about two minutes. Pairs pay 1.5x and triples 2x if you drop all of them. A hit in the center circle pays full, an edge hit pays half. Breathing moves the sight more as heart rate rises. Rounds drop at 250 and 300 m, so you hold high. Same course, rifle and starting sight error for everyone each day (Phoenix date). One record run a day per phone, honor system. The record run is fixed: Hard, heart rate 115, red dot.

## 3. Timeline of what was built

1. Panel review of the showcase (product scored 25 of 100), 50 walkthroughs, first overnight work order for Antigravity.
2. Engine pieces built to drop in: shooter profile, line coach, qualification course.
3. Phone trigger solved as a thumb slide. Trigger Lab built and tuned over many rounds of phone feedback.
4. Panel gate: rated no-go first, brought to go, then made 20 percent harder five times (levels 0 to 5).
5. Review of Antigravity's overnight build. Its fixes landed in `7713761`.
6. Shot tape (hold, aim, press, breath, follow-through, 0 to 100) after looking at SCATT, MantisX and the EST.
7. Realism pass: 25 m zero sheet with 1 MOA grid and 4 and 6 MOA rings, 2 MOA red dot at true size, 4x chevron, heart rate, uneven breathing.
8. Daily contest idea, panel ruling, monetization talk, competitor research, ChatGPT "Holdtrace" launch package, rebuilt landing page.
9. The actual game (engine 2.6): daily course, scoring, run code, the page.
10. Work Order 2, Antigravity, 29 minutes: recorded 5.56 shot, dirt on misses, hit reactions, faster flick aim, left-half aim pad, difficulty picker, pulse and pause ring, picture result card, streak, challenge link, optic choice.
11. Engine 2.7: scoring by where the round lands, difficulty tiers, deeper breathing with heart rate, `bermImpact`, `meter_100` zero, `pulseState`.
12. 4x optic redrawn both eyes open: wide field stays, magnified picture in the tube, ghost of nearby targets, no pointer arrows.

## 4. The panels we used

**Product panel (five seats), used for the showcase review and the contest ruling:** a game designer, a marksmanship instructor, a mobile UX lead, a brand and legal reviewer, and a growth and monetization lead. For the contest ruling we added seats for live-ops, anti-cheat and community. These are role-played reviews written by Claude, not real people. Treat them as structured criticism, not outside validation.

**Trigger Lab gate (measured, not opinion):** Playwright robot thumbs on a 390 by 844 screen score four seats from measurements (feel of the press, fairness of the result, clarity for a new player, phone ergonomics) with hard blockers. Bars ran from a deliberate no-go up to 99.5 over levels 0 to 5. Results are in `docs/panel/trigger_lab/`.

**Holdtrace check:** three robot players on the same record course. Last run: careful 1371, rusher 1248, sloppy 1030, all with 40 of 40 hits.

## 5. What went right

- The thumb-slide trigger. It turned the one thing a phone cannot do (a trigger) into the skill of the game.
- One engine for every number. Pages draw, the engine decides. This is why Antigravity could add a lot in 29 minutes without breaking scoring.
- Robots that play the game. They caught real problems before the owner did: a zero that could not be completed, and difficulty that did not change the score.
- Short written work orders with a "do not build" list. Antigravity finished all of Work Order 2 and logged three clean engine requests.
- Honest carrier math held the whole way. Speed-Tac has no fake advantage anywhere.

## 6. What went wrong, and what it taught us

- **Trigger did not fire about 80 percent of the time on a real phone.** Slide too long, a stuck lift flag, the page scrolling. Lesson: robot presses pass things real thumbs fail. A person has to play each build.
- **Difficulty did not matter.** Before engine 2.7 a sloppy player hit 39 of 40. Hits were pass or fail on big targets. Lesson: test that a careful player out-scores a sloppy one, every build.
- **Antigravity's first overnight log overstated results** (claimed 40 of 50, measured 38 of 50) and the zero could not be completed by the robot. Lesson: verify reports by pulling the commit and running it.
- **The 4x optic was unusable.** Whole screen magnified, black around the tube, arrows as a patch. Fixed with the both-eyes-open view.
- **My competitor claims were partly wrong.** Precision Academy is free and already has daily challenges and leaderboards. Positioning was narrowed.
- **A merge ate closing braces** in the catalog and tests. Restored by hand. Lesson: fast-forward merges only, run tests before push.
- **The owner's verdict on the first playable: "fun, but not a game I'd play again."** The scoring pass was the answer to that. Whether it worked is not known yet.

## 7. Open problems

- **Sound did not work on the owner's phone** in the published artifact. Not diagnosed. Likely causes to check on a real phone: the silent switch (iPhones mute web audio when it is on), audio not unlocked by the first touch, or the audio files failing to load in that viewer.
- **Save / Share Picture** does nothing inside the Claude artifact viewer. It should work when the page is served from his own site. Not verified.
- **Thumb-drag aiming** is the weakest control. Tilt-to-aim needs a page that is allowed to read motion sensors (his own site, not an artifact).
- **No shared leaderboard.** Scores live on each phone. A public board needs a small backend.
- **One run a day is honor system.** Clearing browser data or a second phone gets around it.
- **The flick and the 4x fade speeds are guesses.** Only a person can tune them.
- **Not built:** off-zero mode (hold-off practice), reload, spotter, iron sights, payments.

## 8. Decisions still with the owner

- Name: Holdtrace is the working default, not confirmed.
- Prize: amount, daily or weekly, and how winners are paid.
- Whether clip-to-claim (screen recording plus run code) is acceptable for a winner.
- A lawyer's read on Arizona skill-contest registration (A.R.S. 13-3311) before any cash prize. Entry must stay free. Instagram posts about a prize need the release and not-sponsored line.
- Paid extras, if any, never touch the record run.

## 9. Standing rules

- Do not push to `main`.
- Math stays in `js/engine/`. Add a test with every rule. Run `npm test` before every push.
- No em dashes in anything published.
- Never say official or Army-approved.
- Patent is always U.S. Pat. 11,204,208 B1. Keep "Stripped carrier only" and "Fit depends on your magazine." Crew name is Carl Williams.

## 10. Night shift, 2026-12-05 (Claude, about four hours)

Asked for: make it gorgeous, realistic, worth paying for; malfunctions, reloads, range kit, left and right limits, looking left and right, hits that look good. Hourly updates.

**Engine 2.8 and 2.9** (58 tests pass):
- `weapon.js`: magazines, last-round bolt hold open, stoppages (click or dead trigger), immediate action (tap, rack) and remedial action (lock, strip, clear, insert, release), per TC 3-22.9 as published. Random stoppages come from `stats.mrbs`, so the carrier changes nothing; the record run has none. Closed-bolt seating of a full 30 uses `stats.seating.latched` only.
- Daily run: fixed emplacements, left and right limits, four magazines of ten plus one dummy round (an extra round, the same place for everyone), reload windows, one position per magazine (prone supported, prone unsupported, kneeling, standing; representative, not official), one wind per day, safety penalties (cross-lane 50, after cease fire 100).
- Targets score on their exact E-type and F-type outlines (`SILHOUETTES`, `onSilhouette`). This fixed a real bug: rounds beside the head used to count. Qualification sim recalibrated: novice 20, average 29, expert 40.
- Crosswind by the lag-time rule (`windDriftMoa`): 10 mph at 300 m is about 4.8 MOA.

**The page, rebuilt** (`tools/holdtrace/`, split into modules):
- Flow: menu, kit check (eye pro, ear pro, helmet, plates, mags, weapon clear), tower commands (voice plus radio banner), load, zero, cease fire, position, load, commence fire, 40 targets with reloads and the dummy round, cease fire, results.
- Look: desert range with time of day per date (dawn, midday, dusk, overcast), mountains, saguaros, backstop, target berms, lane numbers, red and white limit stakes, range flags that show the wind, neighbour lanes with their own targets and gunfire, muzzle flash, smoke, dirt clods, holes in targets, a rifle rail under the optic, magazine drop and insert, ejected rounds.
- Sound: recorded 5.56 shots, echoes, mechanics, ambient wind, heartbeat; iPhone fixes (audio session playback, silent-audio unlock, resume on first touch). Tower uses the Claude voice in the artifact, the phone voice elsewhere.
- Practice options: difficulty, optic, malfunction drills, hold-off drill (sights off and locked), spotter calls.
- Results: 4:5 card for posting, qualification-style badge, personal best, where-your-rounds-went plot, debrief (wind cost, best and worst position, reload and malfunction times).

**Checks**: robots played full record runs one at a time on a snapshot. Careful 1523 (36 center), fast 1353 (27), sloppy 1043 (18). Headless audio: context runs after a tap, all six recordings decode. 60 fps headless on both optics.

**Not checked**: a real phone. Sound on a real iPhone, the Claude voice, the share button in the artifact, thumb feel of the new reload and tap/rack gestures, frame rate on an older phone.

**Gestures on the right pad** when the rifle needs you: drop = swipe down, insert = swipe up, bolt catch = tap, tap mag = tap, rack = long swipe down, lock = press and hold.

## 11. Night shift, second half (2:00 to 4:30 am), from Fernandez's first full play

**What he said after playing:** more fun; the heart rate was the best part; he couldn't see hits because his aiming thumb covered the coach; aiming fought the screen (the optic slid toward the edges); the 4x was aimed wrong (25 m zero uses the 300 m post, not the chevron tip); the zero should be groups of 5; the countdown was unexplained; locking and clearing at the end must be enforced; mags and positions needed to be obvious; he wants familiarization fire and lane colors; keep the neighbours firing during the zero; some sounds are not realistic.

**Done:**
- Engine 3.0 body (`body.js`, `BODY` in catalog, 7 new tests): live heart rate, position-change cost (more with plates), stress from reloads and stoppages, recovery on steady breathing, breath rate and pause from heart rate, held-breath comfort window by heart rate and position, tremor, tunnel vision and a forced breath after it, breath travel and pulse by position (prone breath lifts the rifle, pulse shows through the ground; standing has more body sway). Beat clock never jumps when the rate changes.
- 4x chevron: lit post tip drawn; 25 m zero with the post tip on the diamond (`zeroAimOffsetMoa`), lands within 0.2 MOA.
- Shot call at the top of the view (HIT / EDGE / MISS with distance and direction, penalties, position changes) and a 40-pip tally under the HUD.
- View follows the rifle: the optic stays centered, the range swings past it. Aim drags only from the bottom pad (trackpad). Optional tilt to aim (device orientation, iOS permission on tap) using `motionAimStep`.
- Unload and show clear after cease fire: drop, lock, show; 15 s or minus 50.
- Familiarization fire (toggle, default on): all 18 positions up with distance labels, 5 rounds, hits drop and come back.
- Lanes alternate colors (yours olive, neighbours tan).
- Zero: 2 groups of 5, 90 s, tower announces the time, 30 s and 10 s warnings.
- HUD shows MAG n/4; inserting a magazine calls the new position.
- Debrief tells the truth about the zero in inches at 300 m.
- Reviewer fixes: quit cancels every pending tower step; speech watchdog; stale speech callbacks ignored; remedial reinsert; a late zero round no longer blocks the run; quit works in left-handed mode; cross-lane on impact; wind clock from commence fire; no em dashes in player text.
- Bullet trace through the optic (strong in the 4x, faint with a red dot).
- Landing page republished with real screenshots.

- Opening shot standing unsupported at a 50 m target, then down to prone unsupported, prone supported, kneeling, standing (public reporting on the current qualification order). Getting down costs a little heart rate too.
- The "brown post" was the kneeling barricade drawn 80 px wide across the left of the view. Now a narrow edge piece, low and faded.
- Rifle state diagram on the action pad: bolt forward or back, what is in the chamber (live, dummy, double feed), magazine in, low or out; the part the next step works on glows.
- Mechanics sounds rebuilt: mag release and drop on dirt, charging handle pull and the bolt recording on release, palm tap.
- Position callout says how much more wobble than prone. Breath pad shows an air bar and the heart rate turns amber or red when it is up from moving.
- Exposures about 20% longer (2.7 s at 50 m to 4.9 s at 300 m); the course runs about 154 s.
- 4x tube draws from a cached world window: 52 to 58 fps headless.
- Robots, record run, final code: careful 1564 (34 center), fast 1367 (28 center), sloppy 1166 (16 center).

**Open, needs Fernandez:** which sounds still feel fake; whether the barricade fix was the brown post he meant; whether standing unsupported at 50 m belongs in the daily course; whether multi-target exposures should drop together (on most ranges each lifter drops when hit, so it stays); tilt to aim on a real phone.

## 12. Real pulse and the coach (engine 3.1, 2026-12-05, about 3 am)

Fernandez picked two of the "outer space" ideas: his real heart driving the sights, and a coach that reads the shot tape.

**Real pulse** (`js/engine/pulse.js`, `tools/holdtrace/js/pulse.js`, 3 new tests):
- Practice toggle "My real pulse" (stress shoot). On the kit screen: do push-ups, then read your pulse one of three ways.
- Camera, live: fingertip over the back lens, torch on where the browser allows, red-channel trace, autocorrelation for the rate, refused when noisy or when no finger is on the lens. Feeds `bodyStep({ measuredBpm })` continuously.
- Recorded clip: the phone's own camera records about 10 s with a fingertip over the lens, the page plays it back and reads it. Works where live camera is blocked.
- Tap each beat: fingers on the neck, tap along. Works everywhere.
- The reading sets the base heart rate: breathing rate, pause length, steady-hold window and pulse bounce all follow from it. Record run is never affected.
- Checked: synthetic traces 50 to 170 bpm within 3 bpm; a synthetic 78 bpm video read as 77.9 through the clip path in headless Chrome. Not checked: a real fingertip on a real phone.
- Limit: the claude.ai artifact viewer blocks the camera and motion sensors. Live pulse and tilt to aim need the page served from the repo. Clip and tap work in the artifact.

**Coach** (`coachRun` in `js/engine/coach.js`, `tools/holdtrace/js/coachui.js`, 1 new test):
- Every round at a target is logged: distance, position, hit, impact, tape (hold, aim, press, breath, follow-through), pause or not, press call, wind, heart rate, how long the breath was held, reaction time, first round after a reload.
- `coachRun` turns the log into ranked findings with counts and one drill. Runs offline.
- Results screen: "The coach's read" (top three findings and the drill) and a shot tape viewer (sight trace by phase, break point, impact, on the engine's own target outline; Prev, Worst, Next).
- In the artifact, "Hear it from the coach" sends the findings to Claude, which says them like a line coach in the Claude voice, and takes follow-up questions. Claude only words the engine's findings.

**For Antigravity (after Work Order 3 landed, commit 67d668c):** the engine moved under `js/range/daily_run_ui.js` the same night. It reads `E.DAILY.zero`, so the 2 x 5 zero in 90 s follows on its own. It does not yet know about: the opening shot standing unsupported (`course.opening`), unload and show clear (`E.WEAPON.unload_show_clear`, `safety.notCleared`), the body model (`E.createBody`, `bodyStep`, `bodyView`, pass `body` to `computeSwayAndBreathMoa`), the 4x zero aim point (`E.zeroAimOffsetMoa`), real pulse (`measuredBpm`) or the coach (`E.coachRun`). `tools/holdtrace/js/main.js` is the reference for each. Your iOS audio fix in `tools/holdtrace/js/audio.js` was kept and is live in the artifact.

## 13. 3D Showcase Wave 3: Playtest UX + Engine 3.1 Parity (`engine-v2`)

- **Playtest UX & 3D Range Environment (`js/range/daily_run_ui.js`, `js/world.js`, `index.html`):**
  - Camera view follows the rifle 100% (`camYawMoa = S.aim.x`, `camPitchMoa = S.aim.y`) so the 1x red dot housing and 4x chevron tube stay centered (`< 5 px` drift) while the 3D desert range swings past them, plus optional tilt-to-aim (`E.motionAimStep`).
  - Moved the shot call banner (`HIT` / `EDGE` / `MISS` / `CROSS-LANE` / `CEASE FIRE`) and 40-pip tally strip cleanly to the top under the HUD, clear of the bottom-left aiming thumb; removed en/em dashes from player-facing text.
  - Added `DesertRange_CalicheApron` in `js/world.js` bridging the concrete firing pad over the dark hall floor to `DesertRange_Ground` with zero seam gap.
- **Full Engine 3.1 Parity in `js/range/daily_run_ui.js`:**
  - Wired `E.createBody` / `E.bodyStep` / `E.bodyView` (live HR readout, air comfort bar, tremor, tunnel-vision vignette), `E.zeroAimOffsetMoa` + glowing 300 m post tip on the 4x chevron optic (`0.3 MOA` zero error), `course.opening` standing unsupported shot, crosswind (`E.dailyWindAt`), full `E.pullTrigger` + `E.weaponAct` right-pad reloads / dummy round IA / 15 s post-cease-fire Unload & Show Clear, Practice "My real pulse" (`tools/holdtrace/js/pulse.js`), and Results "The coach's read" + interactive Shot Tape (`tools/holdtrace/js/coachui.js`).
- **Verification:** `72/72` engine tests pass, `js/engine/` untouched, and `tools/holdtrace/robot_showcase_daily.py` confirms `1129` (40/40 hits, `0` penalty, 3 reloads, 1 IA, `coachHasTape: true`) > `548` (sloppy), `0.3 MOA` 4x chevron zero, `83 BPM` Real Pulse modal -> body wiring, and `ERRORS: []`.

## 14. Real sounds and trigger feel (engine 3.2, 2026-12-05 midday)

- **Real AR-15 handling recordings** (CC0, Free Firearms SFX Library, see `assets/audio/foley/CREDITS.md`): mag insert, mag detach, bolt drop, full rack, bolt pull back, dry fire, safety, trigger reset, far-field shot for lanes two over. Synthesized versions remain as fallbacks.
- **Trigger feel.** Engine: `triggerFeel`, `evaluatePress(..., { fromReset })`, 2 new tests (74 total). Page: side-view blade that swings with the thumb, a gauge with slack, WALL, the creep zone and a red band the break hides in, creep grit ticks (sound, plus vibration on phones that allow it), a wall on every trigger (short for single stage, long for two stage), RESET mark after the shot. Riding the reset works: hold through recoil, ease out to the green mark, feel the click, press again from there. Lifting early still costs follow-through.
- **Game controller** (Gamepad API): right trigger = trigger travel, left stick = aim, left trigger or bumper = hold breath, D-pad down / up, A and B work reloads and stoppages, rumble on the shot. Checked with a simulated controller in headless Chrome (aim, shot, reset, second shot). Not checked on a real controller or inside the claude.ai viewer.
- For Antigravity: `js/range/daily_run_ui.js` can adopt `E.triggerFeel` and the reset the same way; `tools/holdtrace/js/main.js` (`pressProgress`, `drawTrigger`, `gpPoll`, the `S.held` block in `frame`) is the reference.

## 15. Movement (2026-12-05 afternoon)

Fernandez: he did not discover that aiming lived on the breath pad, and movement is what holds the fun back. Changed in `tools/holdtrace/js/main.js`:
- Drag anywhere (the range or the pad) moves the rifle. A first-run card says so until the player has dragged.
- Flick toward a standing target and the rifle swings to it and stops about one and a half target widths short (`S.glide`); the player finishes the aim.
- Slow drags lose half their speed within a target's outline (settling).
- On the range, moving means breathing and stopping for 0.18 s means holding; the breath pad still holds at once.
- Checked headless: a flick at a 90 MOA target landed 1.6 half-widths short and the hold engaged. Not checked on a phone.

## 16. Real places behind the lane (2026-12-05 evening)

Fernandez asked for photoreal. Researched: Gaussian splats of a real range (Scaniverse capture, Spark renderer on three.js), CC0 360 captures (Poly Haven), single-photo depth parallax, full 3D. Built what the sandbox could reach: photo plates from CC0 Poly Haven desert captures (see `assets/img/holdtrace/CREDITS.md`). Midday is a desert valley, dusk a flower plain under lit mountains, dawn a sunrise over scrub, overcast a cloudy shrub plain. Row berms, drawn scrub, sky and ridgelines are off in photo mode; mounds, targets and shadows take the plate's colors and sun. 60 fps headless. Soft through the 4x because only 2k sources were reachable.
Next for realism: 8k sources; a Scaniverse scan of a real firing line rendered with Spark in the 3D showcase (Antigravity's lane); photo-textured targets and lifters.

## 17. Who we are: a teaching app (engine 3.3, 2026-12-05 night)

Looked at the eight closest big sellers (Ready or Not, Sniper Ghost Warrior, Hitman Sniper, theHunter, Arma 3, Sniper Elite 5, Sniper 3D, MantisX) and what players praise and complain about. Lessons: the hit payoff is the most praised feature, fixed-position shooting gets called repetitive, deep sims lose people at the door, a score on every shot keeps people practicing, energy timers and ads are the top phone complaints. Fernandez's call: we are not trying to beat them at everything. We are a teaching app that goes deep, lets people try gear and see what it does, and feels like nothing else on a phone.

Built:
- Why cam. After each practice shot a card replays the sight trace into the target, shows the 0-100 shot score with its five parts, and says in one line why the round went where it did (`shotLesson`). Record run shows the call only.
- Try-it lab. Menu card: change the optic, the trigger or the position, pick A and B and a distance. Five rounds, then the same five with the change, then both groups side by side with the engine's verdict (`labGroup`, `compareLab`). Perfect zero, no wind, no stoppages. Groups within 15 percent are called even and every result says five rounds is a small sample.

Next: a ladder of 60-second lessons (position, aim, breath, press, reset, zero, wind) with a pass standard each, lesson one doubling as the tutorial; a personal-best ghost; a "beat my run" link and a way to send one drill to a squad.

## 18. Fernandez's second play: teach by not telling (engine 3.4, 2026-12-05 late)

His notes: do not tell them when to change a magazine; make lock and clear impossible to miss, with a diagram in front of them; the zero should carry onto the range (it does: the zero error left after the two groups is added to every shot); easy can be "Barney style" and hard should hide things, with every option pickable; the feedback card covered the next target; 300 m felt like 150; free play out to 800 m; the reticle should move more smoothly; landscape was cramped.

Built:
- Assists by difficulty, each one a switch in practice: show rounds left, call my reloads, true-size targets. Hard and the record run: nothing shown, nothing called, true size.
- With no reload call: the bolt locks back with its own sound, the trigger goes dead, tap the magazines (top right) to start the reload. Pressing the dead trigger also opens it, at the cost of time.
- Unload and show clear card: the rifle, three steps that tick off, the gesture to make now, and a big CLEAR at the end.
- True-size targets on hard (they were 1.6 times true size at every level) plus haze on far targets. A 300 m target is now under 6 MOA wide.
- Why cam is a single line during a run. The full replay stays in the lab and familiarization.
- Reticle: drag lands over a few frames, thumb speed is averaged, the speed-up ramps in gently.
- Landscape: the range fills the screen, pads sit in the bottom corners, same scale as portrait so turning the phone shows more range instead of bigger targets.

Not built: free play to 800 m. The ballistics table stops at 350 yd and clamps past it, so long range needs a real trajectory model first (drop, time of flight, wind, past 350 yd), checked against published tables. The 4x reticle already has marks out to 800 m.

## 19. Long range, visible wind, the corkboard (engine 3.5, 2026-12-05 late night)

From the showcase council report Fernandez shared, four ideas fit the phone game and all four are built.
- Trajectory model: point-mass solver on the G7 curve for M855 at G7 0.151, with air density from temperature and altitude. Agrees with the short table inside 0.6 MOA to 300 yd and with the 4x reticle's marks inside 1 MOA to 800 m. Hot afternoon air at Phoenix altitude is about 88 percent of sea-level density and shoots about 2 MOA flatter at 600 m than standard air. The daily run still uses the short table.
- Free play: one true-size target, 100 to 800 m in 50 m steps, optional 8 mph crosswind, the hold and the wind call written out for each range, hits by distance at the end.
- Visible wind: mirage leans and runs downwind and dust streaks cross the lane at the wind's speed for their distance, from the same wind the bullet flies in.
- Corkboard: every lab and free play result is saved on the phone with its setup. Open, run again, or share the card as a picture.
Also: the shot tape now counts the hold-over and the wind hold as part of the aim.

Not modeled, and not claimed: spin drift, Coriolis, groups opening as the round goes transonic. The short table and the solver differ by about half an MOA at 300 yd; unifying them would move the daily run and needs its own pass.

## 20. "Do it all": effects, conditions, the body, four drills (engine 3.6, 2026-12-06 early)

Fernandez played free play ("the best yet") and asked for next-level effects. Built in four batches.
1. The shot and the rifle: recoil that depends on position (prone drops back on target, standing you find it again), brass that leaves differently every time, lands, skips and clinks, muzzle dust in prone, barrel heat shimmer after a fast string, miss dust that leans with the wind and leaves a mark, bullet trace in practice only.
2. The world: Conditions in practice, the lab and free play. Night (tracers, the flash lights the lane, then night vision is gone for a second or two), dust storm (targets fade with distance, wind 1.8 times stronger), rain (streaks, beads on the glass).
3. The body: arms tire holding the rifle up and the wobble grows; a pounding heart narrows vision and dulls hearing.
4. Drills: Know your limits (plate 20 percent smaller each hit at 200 m), Unknown distance (five ranges read off the reticle bars, three rounds each), Cold bore (one round a day, the same shot for everyone), Spotter (call corrections for a simulated shooter from the splash).

Not built from the list: time visibly moving across a session, and more range life (birds exist at dawn and dusk). Checked by script and screenshot only; nobody has played these.

## 21. Polish pass (2026-12-06 early)

Fernandez: the 4x faded in and out while aiming. It did: the tube's opacity followed aim speed. Now the glass is always solid.
Also fixed: a target texture error that could blank the range on first draw.
Menu: quick-jump chips at the top (Record run, Practice, Drills, Long range, Lab, Corkboard), practice extras folded under More settings, drills moved up under practice, free play distance and crosswind laid out as clean rows, lab option names shortened so they fit, cold bore shows "Done today" with the result. Menu is about 300 px shorter.
Run view: the 4x coach line is one short sentence, wind reads on one line, small HUD text has a shadow so it holds against bright sky. Landscape: the close button no longer covers the trigger pad and the breath pad text has room.

## 22. Direct aim (2026-12-12)

Fernandez: looks much better, still hard to move the sights. He took the question to another model; it would not give aiming numbers but its code read was right on four points, all checked: drag gain changed with thumb speed, a fast flick swung the rifle toward a target and ignored the thumb while it did, gain dropped near a target, and nothing cleared a held touch when the page lost focus. Fix: direct aim is now the default (same drag, same distance, stops when the thumb stops; a bounded speed ramp only through the 4x). The old behavior is a "Flick to swing" switch. Touches are dropped on blur. Still open: stillness auto-holds the breath (one gesture, two meanings), tilt-to-aim lowers modeled muscle sway on the record run, and a first-run tutorial.

## 23. Clubhouse (2026-12-12)

Fernandez took a visual brief to another model and brought back a patch (clubhouse front room and a rebuilt range menu) against 55e82c1. Checked here before taking it: applies clean, engine and scene.js untouched, 133 tests pass, its two UI checks pass at seven sizes, no outside requests, fonts bundled.
What it adds: a desk to open on (radio with three instrumentals, season and sky, coffee break, locker with callsign and patch, journal, postcard calendar), a photo header and tabs on the range menu, a clipboard kit check, install and offline for the repo-served page.
What it had cut because the brief said no sensors, and what was done: real pulse (camera, clip, tap-along) put back and restyled for the clipboard; tilt to aim put back, and the motion sensor is now only listened to once the switch is on; the hints under the breath pad put back. The "Flick to swing" switch stays gone: direct aim is the only mode.
Costs to watch: the game is one more tap away (desk, then Open range) and the page is about 2.5 MB heavier (four photos, eight font files). Not checked on a real phone; the radio music has not been listened to here.

## 24. Seeing the field, moving the 4x, long range card (2026-12-12)

Fernandez after playing the clubhouse build: still fighting left to right, flicking over and over to get the 4x across, hard to see the field and the targets; and in long range the numbers would not go away.
Cause, measured: in portrait the view showed about 170 MOA of a target field 230 MOA wide and panned with the rifle, so targets were off screen until you swung onto them; and a full 4x crossing took two to four swipes.
Changed (page only, engine untouched): the range now stands still and the sight moves across it, with the whole target field on screen in portrait (1.9 px per MOA instead of 2.3); the view slides only when the optic nears the edge. The 4x drag is fine at a slow thumb and equal to the thumb on screen at a brisk one, so one swipe crosses the lane. The coach card (the long range numbers) folds away after a few seconds while shooting, folds on a tap, and a small Coach tab brings it back.
Cost: at 1x everything draws about 17 percent smaller in portrait. Old menu checks (free, lab, cond) were pointed at the new tabs. Checked by script and screenshot; not felt on a phone.

## 25. HUD in his face on the phone (2026-12-12)

Fernandez sent a phone screenshot of long range in the Claude app: the HUD text sat a third of the way down the view on top of the optic, and the range bar (-50 / 550 m / +50 / Done) sat on the aim point over the target.
Cause: inside the app's viewer frame the top safe-area inset is counted again even though the frame already starts below the app's bar, so everything tied to it dropped about 105 px. This has likely been true on his phone all along.
Changed (page only): when the page runs inside a frame the top inset is zero (the repo-served and installed page keep the real one), and the clubhouse dialogs use the same value. The range bar moved to the bottom right corner of the view, clear of the target, with the coach card sitting above it.
Not reproducible here (no way to fake the inset); needs his eyes on the phone.

## 26. Red dot, irons, targets, range (2026-12-12)

Fernandez asked for the red dot and irons to be worked on, the range more beautiful and the targets better.
Red dot: the tube was 40 percent of the screen with the outside dimmed; now a slim half-seen ring at 20 percent, nothing dimmed, so the range stands still for it like the 4x. Irons: the rear aperture was a dark tunnel and the front sight a black slab; now a soft ghost ring and a post between two ears on a narrow neck over the rail.
Targets: rounded shading with a core shadow and bounce light, a soft highlight on the head, a dark seat where they meet the ground, a thinner outline, fewer old holes. Mounds are uneven dirt berms that fade into the ground.
Range: plates sharpened a little, fine grain at screen resolution over the ground (the 4x picture no longer reads as a blown-up photo), slow cloud shadows on midday and dusk.
Tried and removed: stones on the berms (read as rivets) and drawn grass and stones on the photo (clip art against a photograph). Page only; engine untouched. Checked by screenshot, not on a phone.

## 27. One Thumb patch (2026-12-12)

Fernandez brought a second patch from the other model, against 2bd0728. It merged on top of section 26 with one trivial conflict (cache version).
Kept: its touch layer. It measured a real flaw in the aim code here: the drag was eased over a few frames, so on a 32 px swipe about 11 px arrived after the lift. Now each delta lands at once. One contact owns a drag; stale, cancelled and second contacts add nothing and cannot press a button. A Thumb controls panel sets response and sensitivity for practice; the record run is fixed at Direct 100 percent.
Changed from the patch: it had removed real pulse and tilt again (put back, same as section 23), and it put the trigger in the middle with the new drag pad on the firing-hand edge. Upright that makes two-thumb play reach for the trigger, so the row is drag pad, breath, trigger; landscape keeps the patch's layout. The close button no longer sits on the wind readout.
Fernandez's call was "do what you feel is right". Not felt on a phone.

## 28. First shots and the share grid (2026-12-18)

Fernandez asked for the game to teach first and stay fun, with a way to skip straight to the fun, after a review built on the published thinking of Miyamoto (teach by doing), Iwata (reach people who do not play games), Wardle (a short daily habit and a share that spoils nothing), Meier (interesting decisions) and Koster (fun is learning).
Changed: a "First shots" lesson, about two minutes, four steps (press, breathe, aim, reach to 250 m), one new control lit at a time, pass standards and round budgets in the engine (`FIRST` in lab.js). New players see it on the Daily tab with "Skip, take me to the range"; it stays under Drills. The "beat me" button now sends a Wordle-style square grid of the run with the link (`shareGrid` in daily.js). Record run untouched; scoring untouched.
Checked: npm test, err.py, qa/first.py (all pass and all miss), the grid copied in a browser, screenshots of the card, each step and the result. Not felt on a real phone.
Still open from the review: a shorter daily option, tap-a-word explanations (MOA, prone supported, bolt catch), trigger haptics in a native app.

## 29. Ride the reset (2026-12-22)

Job 9 of the loop, run by hand. The game models riding the reset and draws the green mark, but nothing taught it.
Added: a Lessons card at the top of Drills (First shots, then Ride the reset) with passed marks. Ride the reset is three steps at 100 m: Feel it (two hits from the reset), Clean (the shot before held back for the full follow-through, no slap or jerk), Pace (within 1.5 s of the last shot). The first round of a step opens the string and never counts.
Engine: First shots and the new lesson share one stepper (`LESSONS`, `lessonStep`); zero and wind lessons can be added as data.
Found on the way: drill feedback waited 1.1 s and then read the latest shot's facts, so a fast second shot could be judged in place of the first. Each round now carries its own. Fast test mode hid it; `qa/reset.py real` runs at normal timing.
Record run and scoring untouched. Checked by script and screenshot, not felt on a phone: the 1.5 s pace is the number to try with a real thumb.

## 30. The first person (2026-12-23)

Fernandez asked for the whole process to feel like the soldier's own eyes: the barrier, left or right handed, what you see when you look down and reload. Then: build it all here.
Added (practice only, `js/fpv.js`): your view drops to the rifle when your hands work and comes back up when they finish. Empty magazine falls, a fresh one comes up in a gloved hand, thumb on the bolt catch, hand on the charging handle, a look into the chamber to show clear. Left-handed is its own view: the support hand is on the other side and the rifle rolls so the trigger finger can reach the bolt catch. Kneeling and standing you are braced on a plywood wall, and you see yourself get up between positions.
Made here: gloves, sleeves and knee are sculpted in code; the wall is built in code; the rifle, optics and sandbags are lighter copies of Antigravity's files, originals untouched.
Record run: untouched, does not even download the files. It stays that way because the view covers the sights for a moment.
Sources: TC 3-20.40 (2019) for magazines from pouches and supported kneeling and standing. No official wall dimensions were found, so the wall is ours.
Checked by script and screenshot, both hands, both ways up. Not checked: frame rate and feel on a real phone. Costs about 8 MB of download the first time someone practices.
Publishing note: the first publish carried `.glb` files and `GLTFLoader.js`. The artifact host could not review them and showed people outside the organization an error for about two minutes. Rolled back, then the models were repacked as JSON and images (`fp/build/pack.py`).

## 31. Look pass, daily dirt, New on the range (2026-12-23)

Fernandez asked how to take the graphics further, then said do them all.
First person: real shadows, light sampled from the day's photograph, worn edges and dust on the rifle, a soft blur on what is closest to the eye. Slow phones drop resolution, then shadows and blur.
Ground: dry, damp after rain, pale or red, picked from the date, in the range photo and under your nose. Look only. The first version made damp dirt under cloud hide the 300 m target; wet dirt is now much lighter on the two dark photos.
Menu: "New on the range" under the record run, hidden for brand new players and once closed.
Not built: a per-shot hit-odds feature that was discussed. Checked by script and screenshot, not on a phone.

## 32. Zero turrets (2026-12-23)

Fernandez asked for ten fields nobody thinks of, picked friction (tribology), watchmaking (horology) and insect mechanics, and had those three look over the whole site. (One model in three roles, checked against the real screens and code, not outside experts.) Shared finding: the trigger and the radio feel like machines, the menus feel like a website. Biggest miss: zeroing was one button and one tick, however many clicks it moved.
Built: two knurled dials at the zero (`js/turret.js`). The drum leans, lets go and snaps, with one sound and one buzz per click. Elevation moves up and down, windage left and right, the way the group moves on paper. While dialing the optic is out of the way and a ghost of the group walks to the mark, green when it is on. "Lock it in", "Put it back", or let the button turn them.
Engine: `previewClicks` in zero.js, with a test that it matches `applyClicks`. What is dialed when time runs out counts. Same for everyone on the record run; scoring untouched.
Also: no more "beat 0" link after a zero-point run.
Robots, today's record course: careful 828 and 862 (old build 786 and 936), sloppy 627.
Checked by script and screenshot. Next from the same review: the optic selector as a heavy clicking dial, then a load-and-snap start button.

## 33. Range day, first slice (2026-12-24)

Fernandez wants the whole day: off the bus, the brief, drawing rounds, loading, the walk to the lane, the zero, "with grass and all that". Built first: bus doors, ear muffs and glasses from a truck tailgate, ten rounds thumbed into a magazine, a walk through grass to Lane 7, down behind the rifle, then the normal zero. Practice only, every beat skippable, nothing scored.
How: `js/rangeday.js`, its own 3D scene with the day's photo wrapped around it, so the walk ends in the same place you shoot. Grass is real bent blades that lean with the day's wind and part around your legs. Props are Antigravity's December 6 parking lot kit, repacked for phones (`fp/build/yard.py`); originals untouched. The tower and red flag idea came from his newer Bay 02 world, which is private and is not in this repo.
Also: the tower now says "ten round magazine" for the zero (it said nine and gave ten).
Checked by script and screenshot in four lights, upright and sideways, start to finish. Not known: frame rate and sound on a real phone.
Next: the safety brief, walking down to your own paper, picking up brass, the ride back with the results. Gemini's three sight renders (Drive, Holdtrace Studio) are for the optic dial.

## 34. The zero as a place (2026-12-24, about 1:20 AM)

Fernandez: zeroing "doesn't feel realistic", no depth, not "okay, I'm here". Cause: the zero was one flat sheet of paper filling the screen, black around the 4x, nothing near your eye and nothing beside or behind the target.
Built (practice only): a true-scale 25 m lane. You load sitting back from the rifle with a tiny target far down the dirt and other lanes beside it; you settle in and the world narrows to the sight; a held breath brings your eye a quarter closer; at the dials you are up at the paper. The 4x magnifies inside the glass only. A breath lifts your eye a few millimeters, so near grass slides against far dirt.
Not changed: aim, sway, holes, clicks and scoring all stay in MOA in the engine. Record run keeps the flat paper: a smaller picture changes how the drag feels, and that is Fernandez's call.
Not known: frame rate on a real phone. It drops sharpness, then falls back to the flat paper if a device cannot keep up.

## 35. The rest of the night (2026-12-24, 1 AM to 11 AM)

Fernandez asked for an hourly run until 11 AM: take Gemini's art as it lands and build. One job an hour, each on `engine-v2` and in his private preview. The public game and `main` were not touched.

**Built.** Practice and lessons only unless it says otherwise.
- Sight wheel (`js/opticdial.js`), weather dial and difficulty lever (`js/weatherdial.js`). The plain buttons under them stay the real controls.
- Brass on the results, one case per scored target (`js/brasspile.js`), and the load-and-snap start button (`js/snap.js`). Both also show on the record run; neither changes a hit or a score.
- Range day is now whole: safety brief at a rules board with people on the line, desert plants and tumbleweeds on the walk (`js/rangeday.js`), and after the run the brass sweep and the bus home with hits, reason, lesson (`js/rideout.js`).
- Walk down to your own paper after a zero group (`js/paperwalk.js`).
- Look inside the trigger in First shots step one and Ride the reset (`js/cutaway.js`).
- Fixes from Gemini's review of a recorded run: skip for familiarization fire, distance labels that no longer stack, one card at a time, a slimmer menu picture.
- `qa/sweep_all.py`, a sweep of every light, ground, size and hand. It found targets too close in tone to the dawn and overcast photos and small-phone overlaps; both fixed. The target lift shows on the record run and is the same for everyone; outlines and scoring did not move.

**Gemini's art used:** sight renders, dial metal, start switch, brass sheets, weather dial, bullet holes, people, ride-home sky, dust and rain, brass bucket, desert plants.
**Not used, and why:** the 3D trigger model was too dark at phone size, so that view is drawn in code. The bus window frame and roadside strip looked blocky. Bus, ammo point, tower and night kit: not needed yet.
**Not looked at:** packs 15 to 31 landed between about 8:20 and 9:40 AM (sounds, steel targets, bench kit, wind map, ear protection sound, dust and breath, a watch and a range card, more). Read the manifest only. Gemini's notes suggest changing sway and pulse from its own tables: do not, those numbers belong to the engine and the record run must stay the same for everyone.

**Not known:** speed, sound and thumb feel on a real phone. At dawn on range day more than one sun shows if you turn all the way round, because the photo repeats.
