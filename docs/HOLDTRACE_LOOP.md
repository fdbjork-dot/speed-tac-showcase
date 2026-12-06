# Holdtrace overnight loop

A scheduled run wakes every 30 minutes and does one job from the list below, in order, then the next run takes the next one. After job 10 it starts over at job 1. Each run appends one line to the log at the bottom.

1. Range builder: add one new thing to the range (plate rack, barricade, shack, berm detail).
2. Daily course designer: a themed course for a coming day, checked with the robots.
3. Drill writer: one new short drill, with scoring in the engine and a test.
4. Range voice: new tower calls, coach and debrief lines.
5. Sound designer: one better CC0 recording swapped in, credited.
6. Bug hunter: play every mode at phone and landscape sizes, fix the worst problem.
7. Beauty pass: one screen made better, before and after screenshots compared.
8. Physics checker: one number checked against a published source, fixed if off, with a test.
9. Lesson ladder: build or improve one 60-second lesson (position, aim, breath, press, reset, zero, wind).
10. Showroom curator: in-game "New today" card, How it works text, corkboard kept current.

## Log
- 2026-12-06 01:50: loop set up. Next job: 1.
- 2026-12-06 02:20: job 1 (range builder): a corrugated steel range shack with a lean-to tin roof, water tank, steps, RANGE 7 sign and radio antenna now stands past the backstop just outside the right limit, true angular size at 450 m, lit, shadowed and hazed in each photo plate's colors (in-game err.py only shows the sandbox's blocked Google Fonts request; pushed and published to the live artifact, version 31). Next job: 2
- 2026-12-06 03:25: job 2 (daily course designer): themed days are in the engine (DAILY.course_themes, theme_calendar, dailyTheme) and the first one, Wind day, runs every Friday from 2026-12-11 with a 7 to 12 mph base crosswind plus gusts, same targets, timing and max score as the plain course, named in the menu, the briefing and a tower call; standard days are byte-identical (checked Dec 1-31), test added, wind-day robots good 1227 vs sloppy 191. Next job: 3
- 2026-12-06 04:18: job 3 (drill writer): new Distance ladder drill (100 to 500 m, two rounds a rung, first-round hit 2 points, second 1, holds off the 4x marks) with state and scoring in js/engine/lab.js (ladderStart, ladderStep, scoreLadder), a test, a Drills menu entry, HUD and a results card; also fixed "1 rounds" and the meaningless one-shot group line on free play result cards. Pushed; the artifact publish tools were not in this session, so the live artifact was not updated. Next job: 4
- 2026-12-06 05:24: job 4 (range voice): new js/engine/voice.js (VOICE lines, towerWatchCall, towerSendoff, streakCall, debriefCloser) gives the tower a day-picked watch-your-lane call and a send-off after Lane 7 clear by hit band, the line coach streak calls at 3 and 6 misses and 5 and 10 hits, and a Range NCO closing line on the debrief; every line tested for no em dashes and no official or Army wording, same picks for everyone, nothing scores (robots good 1242 and sloppy 603 ran the full flow clean); published to the live artifact, version 33, which also carries job 3's ladder. Next job: 5
- 2026-12-06 06:18: job 5 (sound designer): a shot on the next lane over is now a real AR-15 recorded from beside the shooter (D_30 "right of shooter" from the CC0 Free Firearms SFX Library mirror, trimmed to ar15_556_shot_side.mp3, credited, wired in audio.js and main.js, added to build_artifact.sh) instead of your own shot run through a lowpass; two lanes over still uses the far recording, nothing scores; published to the live artifact, version 34. Next job: 6
- 2026-12-06 07:22: job 6 (bug hunter): ran err.py, sweep, drills, lab optic, free, cond and clr (no script errors, only the sandbox's blocked Google Fonts request); the worst problem was the Unload and show clear card, which sat under the close button in portrait and covered the lane and position header in landscape, so it now stops short of the close button in portrait and drops below the header line in landscape (checked in clr.py screenshots both ways). Pushed; the artifact publish tools were not in this session, so the live artifact was not updated. Next job: 7
