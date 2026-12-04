# Panel Review: where the build stands (4 Dec 2026, main at 74bacb2)

**What this is.** Five expert seats reviewing the live build, plus 50 scripted walkthroughs. The seats are role-played by Claude from public doctrine, published optic specs, game-industry onboarding practice and a hands-on play-test. They are not real people. The walkthroughs are real browser runs (`tests/browser_walkthroughs.py`), but the "personas" are a patience rule, not humans. Treat the scores as a calibrated first read. Five real shooters with phones will tell you more.

**Scale.** 99 = someone shows up with a seven-figure offer. 70 = a stranger would pay for it. 50 = a stranger would finish a session and come back once. Below 30 = a demo.

## Scoreboard

| Seat | Score | One line |
|---|---|---|
| 1. Gunsmith / machinist (realism) | 38 | The numbers are honest. The picture is not a rifle range yet. |
| 2. Army marksmanship doctrine | 35 | The zero is close to the real process. Nothing else from the tables exists. |
| 3. Top-selling shooter designer (fun) | 18 | No loop, no reward, no reason to come back. Phone controls are desktop controls. |
| 4. Monetization | 15 | Nothing to buy and nowhere to post a score. The asset underneath is worth building on. |
| 5. Learning and first-run experience | 25 | 17 buttons and 150 words before the first action. Depth exists but is not layered. |
| **Product today** | **25** | A strong tech demo with a trustworthy engine. |
| Engine alone (math, tests, honesty) | 65 | The part that is hard to copy. |

## The 50 walkthroughs

5 tasks x 5 patience budgets (3, 5, 8, 12, 20 actions) x 2 devices (1440x900 desktop, 390x844 touch phone). Raw data: `docs/panel/walkthroughs_2026-12-04.json`.

- **Nothing is broken.** All 10 task and device paths can be completed. No control is off screen or covered on the first screen.
- **29 of 50 pass**: desktop 21 of 25, phone 8 of 25. Phone runs fail because every path goes through a control smaller than a fingertip. The pass rule is mine, so read the phone number as "badly sized", not as a measured drop-off rate.
- **First screen:** 17 controls on desktop, 16 on phone, about 150 words, and none of the controls reaches 40 px in its short dimension. There is no single obvious first move. See `docs/panel/phone_first.png`.
- **Actions to reach the payoff:** first shot 2, swap a part 3, hit the 25 yd plate 5, zero the rifle 14.
- **Phone range view** (`docs/panel/phone_hit_plate.png`): the HUD panels sit on top of the target, the top navigation stays on screen, and the help text says "Move mouse", "Hold Shift", "Scroll", "Space". A phone has none of those.
- **Phone zero card** (`docs/panel/phone_zero_rifle.png`): the target paper runs off the right edge and the last button is cut off.

## Seat 1. Gunsmith / machinist: 38

**Good.** Speed-Tac gets no fake advantage: it equals the standard carrier everywhere except magazine seating. Carrier mass, buffer, gas system and port drive unlock timing, buffer impact and where the brass lands. A zero is an angle, so a bad 25 m zero misses at 300. Plates are scored at the size they are drawn. A gunsmith would nod at all of that.

**Bad.**
- Iron sights do not look like iron sights. No rear aperture ghost ring, no front post with protective wings, no focus on the front post with the target soft behind it.
- The 4x prism does not look like a 4x32 chevron optic. A real one has a chevron whose tip is the 100 m aim point, bullet drop stadia below it whose widths match a man-size target at each range, a short 1.5 in eye relief and a dark scope shadow when your eye is off axis.
- The red dot is a dot on a clear screen. A real one is a 2 MOA dot seen through a tube, with the housing and mount in your lower view, both eyes open.
- There is no rifle in the sight picture. No front sight base, no handguard edge, no charging handle under your nose, no hands. Real shooters see their gun.
- Nothing moves on the shot. No muzzle rise and return, no dot leaving the plate, no brass in the corner of your eye, no steel ring arriving a beat late at 300.
- The range is a dark box. Mirage, wind flags, dirt berm and daylight are what make it feel like a range.
- Units are mixed: plates in yards, zero in meters. Pick meters for the military lanes.

**To reach 70.** Real sight pictures for all four optics, a first-person rifle and hands layer, recoil and return driven by the engine's recoil number, time-of-flight delayed impact sound, an outdoor range.

## Seat 2. Army marksmanship doctrine: 35

**The real structure (public Army training circular for rifle and carbine).** Six tables: I preliminary marksmanship instruction and evaluation, II pre-live-fire simulation, III drills, IV basic (group and zero), V practice, VI qualification. Qualification is 40 pop-up targets from 50 to 300 m, four 10-round magazines, positions in order (standing unsupported, prone unsupported, prone supported, kneeling supported, standing supported), the shooter changes magazines and positions without commands, and scoring is 23 marksman, 30 sharpshooter, 36 expert.

**Where the app is.** It has a credible Table IV: boresight, 5-round groups at 25 m, clicks, a 25-round budget, confirm at distance. It has nothing for I, III, V or VI. The honest position for this product is Table II: the simulation a soldier does before live fire. That is exactly where a phone app belongs, and units already accept simulation there.

**Gaps.**
- The zero paper is a generic grid. The real target has a silhouette, 4 MOA and 6 MOA circles and a 1 MOA grid with click directions printed on it.
- No positions. Sway is one number. Standing, kneeling, prone unsupported and prone supported should each change wobble.
- No pop-up exposures, no exposure times, no single and multiple target engagements.
- No magazine management under time. This is where Speed-Tac's closed-bolt seating would show up in a scored event for the first time.
- Optics are generic. The issued set is: iron sights (backup), the M68 close combat optic (a 1x red dot with a 2 MOA dot), the M150 4x32 chevron optic, and the 1-6x24 variable optic the Army picked as its direct view optic. Model those four.
- Never call it official or Army-approved. "Built on the public qualification standard" is true and enough.

**Optic trade-offs to teach.** Red dot: fastest inside 100 m, both eyes open, no magnification so 300 m targets are small. 4x chevron: built-in range marks to 600 m and target identification, but a narrow field of view and tight eye relief make it slow up close. 1-6x variable: both jobs in one optic, at the cost of weight, price and one more thing to adjust under time. Irons: nothing to break or run out of battery, slowest to shoot well.

**To reach 70.** Table II framing, the real four optics, positions, a 40-target qualification with shooter-managed magazine changes, and a printed-looking scorecard.

## Seat 3. Top-selling shooter designer: 18

Yes, it ranks low as a game. Here is why, and it is all fixable.

- **No core loop.** The biggest shooters run a loop every 30 to 90 seconds: act, get loud feedback, earn something, see the next goal. Here you shoot, read numbers and stop.
- **Too much on screen at once.** Standard practice for a first session is to show the core loop first, introduce mechanics one at a time and unlock features gradually. The top mobile shooter drops new players into a match with a short controls tutorial and a simple auto-fire mode. This app opens with 17 controls.
- **Phone controls.** Mobile shooters won by removing control load: drag anywhere to aim, one big fire button, aim assist, auto options. This one asks a thumb to do mouse and keyboard work.
- **No juice.** A hit should ring, flash, swing the plate, pop a number and bump a streak. A miss should kick dirt so you can correct. Feedback is most of "feel".
- **No progression or identity.** No rank, no unlocks, no "my rifle", no daily drill, no ghost of your last run to beat.
- **No social hook.** No leaderboard, no share card, no challenge link.

**What it has that most shooters do not:** every stat is real and explainable. That is a hook for the tinkerer audience if the loop is there.

**To reach 60.** A 60-second "Steel Run" as the default mode, thumb-first controls, hit and miss feedback, streaks, a results card worth screenshotting, three starter unlocks, a daily drill.

## Seat 4. Monetization: 15

Today there is nothing to charge for. The paths, in the order I would try them:

1. **Unit and trainer licenses (your warm market).** Sell the Table II practice loop: zero, positions, qualification, a class roster and a printable scorecard. Tiers that match what you floated: $500 single class set, $1,000 company, $2,000 battalion with instructor dashboard. A training NCO buys this if it saves range time and ammo, so the pitch is "show up to the range already knowing the zero and the qual". Get three units to use it free and write down what happened. That is the sales deck.
2. **Verified parts (brands pay).** The MODELED and VERIFIED badge system is already the product. A brand submits measured data, gets a VERIFIED part in the bench and a lane sponsorship. This only sells once there are players, so it comes second.
3. **Competition.** Start with free-entry leaderboards and sponsor-funded prizes. That is simple almost everywhere. Paid entry for cash prizes is a skill-contest question that varies by state, and Arizona is one of the states that contest operators commonly exclude or register for. I am not a lawyer; have one sign off before any paid entry. The game also has to be pure skill with a fixed, published scoring rule, which the seeded engine already supports.
4. **Individuals.** Free core, paid "career" (saved rifles, history, advanced courses). Lowest priority.

**Risks to plan around, not to stop for.** Payment processors and app stores have firearm content rules, so read them before picking a store or processor (a web app with licenses invoiced directly avoids most of it). Scores need server-side replay of the seed to stop cheating before any prize exists. Keep real optic and brand names descriptive ("4x32 chevron optic, the style of the M150") until a brand signs on.

**To reach 60.** Accounts, a server leaderboard with replay verification, an instructor view, one paying unit.

## Seat 5. Learning and first-run experience: 25

- **Three doors, not seventeen buttons.** "Shoot" (fun and compete), "Train" (zero and qualify), "Learn" (every part, every number). Everything that exists today fits behind one of them.
- **Depth on demand.** Every number on screen should be tappable: what it is, what moved it, where it came from (MODELED or VERIFIED). Experts go three layers down. Beginners never have to.
- **Ride the bullet.** After a shot, follow the round. Show the line of sight as a straight line and the bullet as an arc that starts below the sights, crosses at about 50, peaks, crosses again near 200 and falls about 7 inches low at 300. That one picture explains zeroing, holds and why a close target needs a slightly high hold. The engine now provides this (`trajectoryPath`).
- **Teach by the miss.** When a shot misses, say why in one line: "Low 6 in: 300 m needs the second mark" or "Left: the trigger press pushed it".
- **Speak the device's language.** No keyboard words on a phone.

## What gets it from 25 to 60, in order

1. Phone-first range controls and a clean HUD.
2. Three-door front screen, first shot inside 10 seconds.
3. Real sight pictures for irons, M68-style dot, 4x chevron, 1-6x.
4. Outdoor range, steel that rings and swings, recoil you can see.
5. Ride the bullet.
6. Steel Run mode with streaks, results card, local best scores.
7. Qualification course (engine by Claude, pop-up targets by Antigravity).
8. Accounts, leaderboard, instructor view.

Items 1 to 6 are in `WORK_ORDER.md`.

## Sources for the doctrine and optics facts

Army.mil coverage of the current rifle qualification (scoring bands, about four minutes of firing), Sandboxx and Military.com explainers (four magazines, 40 targets, position order, shooter-managed transitions), Trijicon's TA31RCO-M150 product data (4x32, chevron, 1.5 in eye relief, 36.8 ft field of view at 100 yd), Aimpoint CompM4 data (M68, 2 MOA dot), SIG Sauer TANGO6T direct view optic announcement, Unity and Game Developer articles on first-session design and mobile shooter controls. Table names are from the public rifle and carbine training circular as I know it; confirm against the current edition before printing them in a sales sheet.
