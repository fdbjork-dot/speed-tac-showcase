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
