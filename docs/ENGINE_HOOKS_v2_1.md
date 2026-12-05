# Engine 2.1 hooks for the UI (shooter, coach, qualification)

All of this is in `js/engine/` and exported from `js/engine/index.js`. No screens use it yet. Nothing changes until the UI passes the new fields, so it is safe to merge at any time.

## Shooter profile

```js
const shooter = { hand: 'left', breathPattern: 'diagonal', breathLean: 'up_left', kit: 'full_kit', nerves: 0.3 };
computeSwayAndBreathMoa(t, stats, { ...breathInfo, shooter, position: 'prone_supported' });
resolveShot({ ...args, shooter });
```

- `hand`: `right` or `left`. Mirrors which way a rough trigger press pushes the shot.
- `breathPattern`: `vertical`, `diagonal`, `figure8`. Ask the shooter which one they see. `breathLean` (`up_left` or `up_right`) lets them flip the diagonal.
- `kit`: `slick` or `full_kit`. Full kit wobbles more and slows transitions and reloads.
- `nerves`: 0 to 1. More wobble, rougher press. The UI decides what raises or calms it.
- `position`: `standing_unsupported`, `standing_supported`, `kneeling_supported`, `prone_unsupported`, `prone_supported`.
- Setup screen idea: "Left or right handed?", "When you breathe, does your reticle go up and down, on a diagonal, or in a figure 8?", "Slick or full kit?". Save with the rifle.

## Coach's eye (Zero Range)

```js
const a = analyzeZeroGroup(shots, zero, stats);
const c = coachGroup(a, shots);   // { call, focus, touchSights, line, detail }
```

Show `c.line` as the headline on the group card and `c.detail` under it. When `c.touchSights` is false, grey out the click dials: a loose group does not get a sight change. `coachingOrder([{ id, analysis }])` returns who the coach walks to first, for a future squad mode.

## Qualification

```js
const course = qualCourse(shooter);          // exposures with upS / downS on one clock, positions, targets
const run = createQualRun();
// each frame: raise targets whose exposure is up at time t; put the shooter in exposure.position
const shot = resolveQualShot({ stats, target, aimOffsetXMoa, aimOffsetYMoa, barrelHeat, rng, zeroShift, shooter });
qualRecordShot(run, course, { tSec, exposureId, targetIndex, hit: shot.hit });
qualReload(run, shooter);                    // the shooter does this; the course does not wait
const card = qualSummary(run, course);       // hits, rating, toNext, byDistance, byPosition, debrief
simulateQual({ stats, shooter, skill, seed }); // a modeled squad mate's score for the walk back
```

- Draw each silhouette at `target.halfWidthMoa` by `target.halfHeightMoa` with `pixelsPerMoa()`.
- Distances are meters: 50, 100, 150, 200, 250, 300.
- The course keeps running through magazine and position changes. That pressure is the point.
- Calibration of the modeled shooter: skill 0.15 averages about 22, 0.5 about 30, 0.95 about 39.

# Engine 2.2 hooks: the trigger slide, motion aim, why you missed

## The trigger is a slide, not a tap

```js
const track = triggerTrack(stats, rng);        // per shot: { lengthPx, wallAt, breakAt, ... }
// Record the thumb from first touch: samples.push({ t, y, x })
//   t seconds, y 0..1 down the track, x sideways in track lengths (+ = shooter's left)
const press = evaluatePress(samples, track);   // { broke, quality, call, line, magMult, biasX, biasY }
if (press.broke) resolveShot({ ...args, press });
```

- Fire the shot the moment `y` passes `track.breakAt`. Do not draw the break point; the surprise is the point.
- `track.lengthPx` is longer for heavier triggers. If `track.wallAt` is set (two-stage), add a visible notch and a short resistance there. Pausing at the wall is correct and is not penalized.
- Lifting the thumb before the break cancels the shot (no round fired).
- Show `press.line` after the shot ("Clean press.", "You slapped it.").
- Calibration: a steady 1 second slide is clean, a natural 0.6 second swipe is about average, anything under 0.25 seconds is a slap.
- Desktop: hold the mouse button to run `y` forward at a fixed rate and use mouse movement during the hold as `x`. Game controller: the analog trigger value is `y`.

## Motion aim: the phone is the rifle

```js
let aim = null;
// on each deviceorientation event (after the user grants motion permission on iOS):
aim = motionAimStep(aim, { xDeg, yDeg }, dt, { position });
// aim.xMoa / aim.yMoa are the aim offsets. Pass motionAim: true in breathInfo so simulated muscle sway backs off.
aim = motionAimRecenter(aim, { xDeg, yDeg });   // a "center" button
```

- The UI maps the device axes so +xDeg = muzzle left and +yDeg = muzzle up, for portrait and landscape.
- Breathing stays simulated on top of the player's real hand movement. Hold-breath still works.
- Keep thumb-drag aiming as the default. Motion aim is a setting.

## Why you missed

```js
const why = explainShot(shot, press);   // { cause: 'hit'|'press'|'zero'|'hold'|'aim'|'rifle', line }
```

Show `why.line` after every miss. It is built from the shot's own parts, so it is never a guess.

## Breath you can hold where it is (engine 2.3)

```js
phase = breathPhaseStep(phase, dt, holding);      // the caller owns the breath clock; it stops during a hold
computeSwayAndBreathMoa(t, stats, { ...breathInfo, breathPhase: phase });
breathState(phase);                               // { lungFill, inPause, inhaling } for a lung meter
```

With `breathPhase` the sights no longer jump when the hold starts. They stay where the lungs are, so the right technique is the real one: breathe out, stop at the natural pause, press. Holding on full lungs is less steady and off your natural point of aim.

## Follow-through

`evaluateFollowThrough(secondsHeldAfterBreak)`: keep the trigger held to the rear for `PRESS.follow_through_s` after the shot. Coming off early costs press score and makes the sights bounce harder.

A working reference for all of this is `tools/trigger_lab/index.html` (serve the repo and open `/tools/trigger_lab/` after changing its import to `../../js/engine/index.js`).

# Engine 2.4: the shot tape (after-shot review)

The best electronic trainers in the world (the Olympic-level aim-trace systems, the rail-mounted phone sensors, the Army's indoor simulator) all sell the same thing: a picture of where the sights were before, during and after the shot, and a score. They need a sensor on a real weapon or a room full of projectors. The engine already knows all of it, so the app can show it on a phone with nothing attached.

```js
// every frame, keep the last TAPE.window_s seconds of sight position WITHOUT the recoil kick:
buf.push({ t, x: aimXMoa + swayXMoa, y: aimYMoa + swayYMoa });
// TAPE.follow_s after the shot breaks:
const tape = analyzeTape({ samples, breakT, releaseT, pressPushMoa: { x: shot.parts.pressX, y: shot.parts.pressY }, inPause, ringMoa });
// tape.total (0-100), tape.parts { hold, aim, press, breath, follow }, tape.call, tape.line,
// tape.trace [{ x, y, phase: 'hold' | 'press' | 'follow' }], tape.holdRadiusMoa, tape.timeOnTargetPct, tape.brokeInsideHold
const session = sessionTape(tapes);   // averages, weakest part, trend, one line
```

- Draw `tape.trace` magnified in its own window: blue hold, yellow press, red after the shot, a white ring where it broke. Keep it up until the next press starts.
- When the shooter is holding over or under for distance, subtract the correct hold from `y` before calling `analyzeTape` so a correct hold scores as on target.
- Show `tape.total` as the shot score and the five parts as small bars. `tape.line` is the coaching line.
- Working reference: `tools/trigger_lab/index.html` (`reviewShot`).

# Engine 2.5: heart rate, uneven breathing, the chevron reticle, a stricter press

- `shooter.heartRate` (beats per minute, optional). When set: `pulseBounceMoa` puts a visible beat in the sights, wobble grows, and `breathCycleSeconds(RANGE.breath_cycle_s, shooter, rng)` returns a shorter breath that is never the same twice. Call it each time the breath phase wraps and pass the result to `breathPhaseStep(phase, dt, holding, cycleSeconds)`.
- `RETICLES.chevron_bdc`: the 4x chevron drawn at true size. `marks` are MOA below the tip (tip 100 m, inside point 200, top of post 300, bars 400 to 800 with widths). `RETICLES.red_dot.dot_moa` is 2. Draw from these; do not eyeball a reticle.
- A 2 MOA dot covers two squares of the 25 m zero sheet, and the chevron is about as wide as a silhouette at 300 m. Both are correct. Do not shrink them to look tidy.
- The press is stricter: `PRESS.clean_cv` 0.15, `rough_cv` 0.85, `good_press_s` 0.65, `full_drift` 0.16.
- Zero sheet reference (modeled on the current 25 m zero target: silhouette with a white diamond aim point, dashed 4 and 6 MOA rings, numbered 1 MOA grid): `tools/trigger_lab/index.html`.
