# Holdtrace Daily Run

The daily contest game. One page, built on the Trigger Lab, all math in `js/engine/` (`daily.js`, `zero.js`, `qual.js`, `press.js`).

- Timed zero: 60 s, three groups of 3 at the 25 m sheet, adjust or leave after each group. The zero carries into the run.
- Run: 40 pop-up targets, 40 rounds, 50 to 300 m, singles, pairs (1.5x) and triples (2x). Faster hits add a speed bonus.
- Same rifle, same starting sight error and same course for everyone each day (`dailyCourse(dailyKey())`). Practice uses a random course.
- One record run a day per device (localStorage, honor system). The board is on the device only. A shared board needs a small backend.

Serve the repo root over HTTP and open `tools/holdtrace/`. `robot.py good|sloppy|drag` plays it headless (Playwright, port 8660 serving a copy with `./engine/`).
MODELED. A simulation and a game, not official training.
