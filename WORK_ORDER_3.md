# Work Order 3: bring the Daily Run into the Speed-Tac showcase (Antigravity, overnight)

Branch: `engine-v2`. Do not push to `main`. Read `docs/HOLDTRACE_PROJECT_LOG.md` first, then `CLAUDE.md` section 5.

**The rule that does not bend:** the showcase draws, the engine decides. Every hit, zone, score, sway, breath and zero number comes from `js/engine/` (`daily.js`, `zero.js`, `qual.js`, `press.js`, `range.js`, `shooter.js`). If you need a number the engine does not give you, write it under "Engine requests" in `ASSET_REQUESTS.md`, use a clearly marked placeholder, and move on. Run `npm test` before every push. It must stay 54 of 54.

## Goal
A player on a phone opens the showcase, taps one door, and plays the Daily Run inside the 3D range with the real rifle, real sight pictures and real sound. The 2D page in `tools/holdtrace/` keeps working as the fallback and as the reference for behavior.

## Phase 1: a door and a working run (do this first, push when it works)
- Add a "Daily Run" door next to the existing Shoot door.
- Reuse the Live Range camera and corridor. Rifle rig hidden, reticle on the 2D canvas at true angular size, per the Sight picture rule.
- Controls copied from `tools/holdtrace/index.html`: left half of the screen holds breath and drags the aim, right side is the trigger slide. Copy the handlers, do not redesign them.
- Flow: menu, 60 second zero (3 groups of 3, adjust or leave), 40 target run, result card.
- Engine calls, in order: `dailyKey`, `dailyCourse`, `dailyDifficulty`, `unzeroedState` + `applyBoresight`, `analyzeZeroGroup` + `coachGroup` + `applyClicks`, `zeroShiftMoa`, `triggerTrack` + `evaluatePress`, `computeSwayAndBreathMoa` (pass `breathPhase`, `position`, `shooter.heartRate`), `resolveQualShot`, `dailyZone`, `scoreDailyRun`, `runCode`, `bermImpact` for misses, `pulseState` for the heartbeat.
- Record run is fixed: Hard, 115, red dot, position from `course.position`. Practice may pick difficulty and optic.

## Phase 2: targets in the world
- Pop-up silhouettes as 3D targets placed from the course: `xMoa`, `yMoa`, `distanceM`, `halfWidthMoa`, `halfHeightMoa`. Drawn and scored at the same size (Range fairness rule). Head-and-shoulders at 50 and 100 m, full torso beyond.
- Show the center circle on each target (`dailyCenterRadiusMoa`).
- Rise, twitch on a hit, drop. Dirt where `bermImpact` says a miss lands, delayed by its `tofSec`.

## Phase 3: sight pictures
- Red dot: 2 MOA dot at true size, pause ring, pulse tick.
- 4x chevron, both eyes open: the wide view stays on screen, the magnified picture sits in a tube that rides on the aim point, fades while the rifle swings and sharpens as it settles, with a faint ghost of nearby targets. No pointer arrows. See `draw()` in the 2D page.

## Phase 4: sound, and fix what is broken
- **Sound did not play on the owner's iPhone.** Find out why on a real phone and fix it. Check the silent switch behavior, that audio unlocks on the first touch, and that the files load. If the recorded shot cannot play, fall back to the synthesized one so it is never silent.
- Recorded 5.56 shot, late hit sound by flight time, brass clink, heartbeat that gets louder with heart rate.

## Phase 5: result and return
- Picture result card: score, hits, center and edge counts, the 40 marks (green center, amber edge, red miss), date, run code. Save or share must work when served from the site.
- Streak, challenge link (`?beat=1240&by=NAME`), on-device board.

## Checks before you report
- `npm test`: 54 of 54.
- `tools/holdtrace/robot.py good`, `rush` and `sloppy` still run clean against the 2D page.
- A robot or scripted run through the new door: careful must out-score sloppy.
- A real phone recording of one full run through the new door, with sound.

## Do not build tonight
Off-zero mode, reload, spotter, iron sights, payments, a shared leaderboard, prize text. No changes to scoring or to anything in `js/engine/` beyond a logged request.

## Report back
- What works, what does not, what you guessed at. Measured numbers, not estimates.
- The commit hash and the phone recording.
- Engine requests, in `ASSET_REQUESTS.md`.
