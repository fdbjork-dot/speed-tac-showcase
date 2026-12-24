# Holdtrace QA

Serve the repo root first: `python3 -m http.server 8661 --bind 127.0.0.1` (from the repo root).
Needs Python Playwright with Chromium (`pip install playwright --break-system-packages && python3 -m playwright install chromium`).
Run each script from inside this folder; screenshots land here (they are git-ignored, do not commit them).

- `err.py` loads four lights and starts a run; prints errors. Must print `errs []` style clean lines.
- `sweep.py sweep` screenshots every menu page, the zero, the run, a fast aim move, landscape and the results card into `./sweep/`.
- `first.py [miss]` plays the First shots lesson (card, each step, result).
- `reset.py [lift|wide]` plays the Ride the reset lesson with a real pointer: press, hold, ease to the reset, press again (`lift` comes all the way off every time, so nothing may pass; `wide` is landscape).
- `fp.py [left] [wide]` plays every hand action in the first person view and writes one contact sheet `fp_sheet*.png` (software WebGL here is slow; frame cost is only real on a phone).
- `zerolane.py [red_dot|chevron_bdc|irons] [midday|dusk|dawn|overcast] [wide]` walks the practice zero: sitting back, settled, breath held, at the paper; checks the sizes and that the record run keeps the flat paper. `node --test zerolane.test.mjs` checks the lane's scale.
- `brass.py` finishes runs with 0, 1, 18 and 40 hits and checks the pile. `node --test brass.test.mjs` checks the little bodies: right count, all inside, none standing in each other, and it comes to rest.
- `opticdial.py [wide|small]` turns the optic wheel on Practice and Long range: a half push falls back, a full one clunks over, both ends stop, arrow keys work.
- `rangeday.py [wide] [skip] [dusk|dawn|overcast]` plays range day from the bus to the firing line with a real pointer (about 7 minutes without a graphics chip). `node --test rangeday.test.mjs` checks the magazine feel.
- `turret.py [wide|small]` turns the zero dials with a real pointer, checks the rifle got those clicks, puts them back, and lets the button do it. `node --test turret.test.mjs` checks the detent.
- `drills.py [kyl|ukd|cold|ladder|spot]`, `lab.py optic|trigger|position`, `free.py`, `cond.py` (night, dust, rain), `clr.py` (unload and show clear, portrait and landscape), `why.py`, `fx.py`.
- `../robot.py good|sloppy record` plays a whole record run (about 3.5 min each). Careful must beat sloppy by a wide margin.
- `build_artifact.sh` bundles the page for the artifact.
