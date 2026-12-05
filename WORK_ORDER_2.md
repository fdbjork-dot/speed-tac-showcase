# Work Order 2: Holdtrace Daily Run, one hour (Antigravity)

Branch: `engine-v2`. Page: `tools/holdtrace/index.html`. Do not push to `main`.
Rule that does not change: no math in the page. Every hit, score and sway number comes from `js/engine/`. If you need a number the engine does not give you, write it in `ASSET_REQUESTS.md` under "Engine requests" and use a placeholder. Run `npm test` before you push.

The owner played it on his phone. His verdict: fun, would compete with someone, would not play it again alone. This hour is about feel and reasons to come back. Work top to bottom and stop when the hour is up.

## 1. Make the round land (20 min)
What research says: players read a shot by what happens at the target, not at the muzzle.
- Miss: a dirt burst where the round lands. Tan dust that kicks up and drifts for about 0.6 s, bigger and slower at 50 m, small and quick at 300 m. A miss low should throw dirt up in front of the target, a miss high should show nothing until it lands on the berm behind.
- Hit: target twitches, a small dust puff off the face, then it drops. Keep the 0.16 s drop.
- Sound: replace the synthesized shot. Use a recorded 5.56 shot you have rights to (CC0 or bought). Layer: crack at the shooter, then the hit arriving late by the flight time the engine gives (`shot.tofSec`) plus sound travel back. Keep the delay, it is the best part of the current build.
- Brass: keep the ejection, add a soft clink.

## 2. Aim feel (10 min)
Owner: "reaching my hand all the way over was difficult. My moves should move things faster."
- In `aimMove`, raise the flick gain so one comfortable thumb sweep (about 120 px) crosses the whole field. Keep the slow drag gain where it is so a 300 m target can still be settled on.
- Let the left pad work from anywhere on the left half of the screen, not only the button.

## 3. Breathing you can see (15 min)
What research says:
- Biathlon studies find the two things that decide a hit are how still the hold is up and down, and how clean the last 0.2 s before the shot is. Hard effort makes the hold worse, mostly up and down.
- Shots land better between heartbeats. Each beat gives the rifle a small kick.
- Resting adults breathe 12 to 20 times a minute, roughly one breath per four heartbeats. At a heart rate of 115 that is about one breath every 2 seconds, so the still pause gets short.
The engine already does this: pass `shooter.heartRate` and the breath gets faster, the pause shorter, and a pulse bounce shows in the sights.
- Add a difficulty picker on the menu for practice runs: Easy (heart rate 70), Medium (95), Hard (115). The record run is fixed at 115.
- Make the pulse visible: the dot should tick with each beat. Make it audible: a faint heartbeat, louder on Hard.
- Show the pause clearly without text: a ring around the dot that closes when the lungs are empty.

## 4. A reason to come back (10 min)
What research says: daily games that stick are short, the same for everyone that day, one try, and end in a result people post.
- Result card: a picture, not text. Score, hits out of 40, a row of 40 marks (hit, miss) in course order, the date, the run code. One tap to save or share.
- Streak: days in a row with a record run, shown on the menu. Store on the device.
- Challenge link: `?beat=1240&by=NAME` shows "Beat NAME: 1240" on the menu and on the result card.

## 5. If time is left (5 min)
- Optic choice on the menu for practice: red dot or 4x chevron. Both draw functions exist in the page. Record run stays red dot.

## Do not build this hour
Off-zero mode, reload, spotter, iron sights, payments. Those need engine work first.

## Report back
- What you finished, what you did not.
- A phone screen recording of one full run.
- Anything you had to guess at.
