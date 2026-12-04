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
