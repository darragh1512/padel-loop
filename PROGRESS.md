# Progress

## One look on every screen, Compete tab, new profile (28 December 2026)

On the branch `feature/one-look`, not live. What changed is in DECISIONS.md
("One look, and an easier way around"). No database changes.

**Before it goes live:** look at it on your phone. The home-screen app and the
iPhone build now use white clock and battery text, which can't be checked on a
computer.


## ⚠️ Committed, but the screen tests have NOT been run (7 December 2026, late)

You asked for six jobs while you were out. Here's where they stand.
**The work so far is committed on the branch `features/2026-12-06-formats`
(not live, nothing pushed), but the screen tests haven't been run on it.**
Don't merge this branch until they pass.

**Light checks on that commit all pass:** type check (no errors), lint (no
errors, 3 old warnings about unused names) and the unit tests (175 of 175).

**What happened:** the full screen tests were running when the computer got
down to about 1 GB of free memory (it has 8 GB), so they were stopped. After
a restart there was still only 0.7 to 1.7 GB free, because the Claude app,
Edge WebView and Windows services use most of it. That isn't enough to build
the app and run Chrome safely, so you asked me to commit what's done and
leave the heavy checks for later.

**Still to do, with nothing else open on the computer:**
1. The screen tests, in small batches with one browser:
   `node tests/e2e/build.mjs`, then `ONLY=<a few test names> node tests/e2e/run.mjs`.
   Jobs 4 and 5 (team page, founders dashboard) have never been tested in
   the browser.
2. The speed check (job 3): `node tests/e2e/speed-check.mjs`. It needs Chrome.
3. The first-time screen pictures (job 2) and the other screenshots.
4. Emil's animation review, then the final pass (job 6).

| Job | Where it stands |
| --- | --- |
| 1. Phone check | Done and committed. Every screen was checked on iPhone SE, iPhone 15 and a mid-range Android, light and dark. Nothing spills off the screen. Small tap targets now have a 44-point tap area, and the dark Social Home bell and + are visible again. Type check, lint and unit tests pass; the screen tests were stopped partway. |
| 2. First-time screens | Started. The script for a brand-new player's pictures is written but hasn't run yet. Connections, Leagues and filtered Chats now have friendlier empty messages with a clear next step. |
| 3. Speed | Script written (`tests/e2e/speed-check.mjs`), not run yet, so no before and after times yet. Landing images and fonts are already set up well. |
| 4. Team page | Built, not yet tested in the browser. Each package has a "TBC" price line and an "Ask About…" button, and the enquiry email to hello@padelloop.ie is laid out with the questions. The form is off the page, but its file is kept. |
| 5. Founders dashboard | Built, not yet tested in the browser. There's an "At a Glance" row, and the DEMO numbers can only show on this computer. |
| 6. Final pass | Not started. |

**Pictures to open now:** `docs/screenshots/2026-12-07c/`. Each fix has a
`phone-before-…` and a `phone-after-…` picture. Start with
`home-social-iphone-se-dark` (the bell and +).

**For you to decide:** the team page sends enquiries to
**hello@padelloop.ie**. That mailbox needs to exist before you send the page
to a company (see DECISIONS.md).

## Go-live 1 is prepared, but none of it has been done (7 December, late)

- **Read `GO-LIVE-1.md`.** It's the checklist to follow, in order:
  1. email from padelloop.ie (Resend and Supabase)
  2. connecting padelloop.ie to Vercel
  3. a backup
  4. the levels and venues database changes
  5. merging only the overnight branch
  6. checking it on your phone

  Every step says who does it, about how long it takes and how to undo it.
  Its last section lists what to buy, sign up for and have ready.
- **The overnight branch passes everything on its own,** without this
  formats branch. I checked it in a separate copy in a temporary folder:
  - type check and lint: pass
  - unit tests: 24 of 24
  - database tests: all pass, including the levels and venues changes
  - build: compiles
  - screen tests: 47 of 47
- **Nothing was applied, pushed, merged or published.** The live database
  wasn't touched, and nothing was deleted. Changes 11 and 12 stay held for
  go-live 2.
- **Worth knowing:** your 6 December backup (`2026-12-06_golive`) shows the
  levels and venues changes were **not** applied that day, so they're still
  to do. GO-LIVE-1.md puts the next backup in the project's `backups/`
  folder (ignored by git), not on your Desktop.
- **Still open from earlier today:**
  - The bell and **+** buttons on Social Home in dark mode are hard to see.
    I spotted this in review picture 4 and haven't fixed it yet.
  - The demo hasn't been started.

## 7 December (evening): the court wall, the switch, the demo (read first)

Same branch, **`features/2026-12-06-formats`**, on this computer only: **not
pushed, not merged, not live.** The live database wasn't touched and nothing
was deleted. Everything was checked against the stand-in database only.

### Look at these first (in `docs/screenshots/2026-12-07b/`)
1. **The switch, both states** (you asked to review this tonight):
   - Home: `01-home-social-light.png` and `02-home-competitive-light.png`
     (and the `-dark` versions: dark mode is "the night board").
   - Discover: `03-discover-social-light.png` and
     `04-discover-competitive-light.png` (and `-dark`).
   - Whole scrolling pages (including the quieter **"Also on"** section at
     the bottom) are in `.screens-full/2026-12-07b/` in the project. That
     folder stays on this computer only (git ignores it).
2. **The stub tearing off into My tickets:** `16-ticket-tear-strip.png`
   (frames left to right: before, the rip, the flight, the count going from
   2 to 3, the FULL stamp).
3. **Social on the other screens:** a friendly game (`05`), the live night
   (`09`, and `09-…-full`), the results poster (`10`), a competitive night's
   "Levels count" badge (`11`), a friendly ladder (`13`), the new
   Friendly / Competitive choice for leagues (`14`).
4. **The 48-hour rule:** `07-game-confirm-by` ("Confirm by …") and
   `08-game-too-late` ("Not confirmed in time").
5. **Share pictures** (what WhatsApp shows for a link), now in the real
   fonts: `17` friendly game, `18` night results, `19` company night (Archivo
   Black and Space Mono), `20` competitive game and `21` tournament (Anton).

Every picture is there in light and dark. My choices, and the animation
review table, are at the top of **DECISIONS.md**.

### What's new, in plain English
- **Social is the Court Wall everywhere:** the screen is a painted court
  seen from above, games and nights are tickets taped to it (smaller, about
  three to a screen, as you asked), with stamps (FULL, LAST SPOT, TONIGHT,
  RESULT IN, CONFIRMED) and a tape running along the top built from real
  games. The bottom bar is the same bar as everywhere else, just recoloured.
- **The Social | Competitive switch** on Home and Discover. Social shows
  friendly games and social nights first; Competitive shows competitive
  games, tournaments and your leagues and ladders first, under the
  floodlights. The other world is still further down, under "Also on". The
  phone remembers each player's choice; new players start on Social.
  Profile, settings, chat and the create screens are unchanged.
- **Movement:** tickets land on the board; joining tears your stub off and
  sends it into My tickets; stamps thump down; switching world is one move.
  All under a second, never in the way of a tap, off with Reduce Motion.
- **Small fixes:** leagues and ladders now have their own Friendly /
  Competitive setting; a competitive social night stays Social with a badge;
  scores can only be entered or confirmed for **48 hours** after a match;
  the company name and logo are on a company night's results card and share
  picture (checked: `19`, and the screen tests).

### Two database changes are waiting (held for the second go-live)
They're files only, tested on the in-memory database, listed in
**MIGRATIONS_PENDING.md** as items **11** and **12**, with their run order
and undo files. The app works fine before they're applied (every league and
ladder just reads as Competitive, and the 48-hour rule is shown by the app
but not yet enforced by the database).
- **11:** `20261207130000_league_ladder_play_type.sql`: the Friendly /
  Competitive setting for leagues and ladders.
- **12:** `20261207140000_confirm_window.sql`: the 48-hour rule.

### The demo for Jonny
`npm run demo` in the project folder, then follow **DEMO.md** (ten steps,
about five minutes, every tap written out; I ran all ten steps by script to
check them). It prints an address for a phone on the same Wi-Fi. It uses
the stand-in database with made-up players and the 24 real venues, so
nothing touches the live app. Note: office or café Wi-Fi often blocks phones
from reaching a laptop; home Wi-Fi or your phone's hotspot works.

### Also worth knowing
- **Fonts added (all free Google fonts):** Archivo Black for the Social
  headlines in the app (`src/app/landing/fonts/`), and Archivo Black, Space
  Mono and Anton as `.ttf` files for the share pictures (`assets/og-fonts/`).
- **The three design mockups (A, B, C) are kept** in
  `design-lab/social-directions/`, with the comparison pictures in
  `docs/screenshots/2026-12-07b/directions/`. Nothing was deleted.
- **Checks, all passing:** type check, lint (no new warnings), 175 unit
  tests, every database test (including 16 new ones for the 48-hour rule),
  and the screen tests (now 78, including 5 new ones: the switch and its
  memory, joining from a ticket, the 48-hour rule both ways, a friendly
  league being Social; two older tests were updated for the switch).

## 7 December: three modes and animations

On the same branch, **`features/2026-12-06-formats`**, on this computer only:
**not pushed, not merged, not live, no database change.** The live database
wasn't touched. Nothing in the project was deleted. Nothing new needs
applying to the database: this is all screens.

### What you need to know
1. **The app now has three modes of one design** (DESIGN.md, "Three
   modes"). **Everyday** is the design you know. **Social** (the peña: warm
   paper, naranja buttons, lima tickets, Space Mono numbers, the club stamp)
   is used only on a social night's own page. **Competitive** (floodlit:
   near-black, optic yellow, Anton for scores, floodlights) is used on
   competitive games, tournaments, leagues and ladders. Everything else is
   Everyday. Start with the side-by-side picture:
   `docs/screenshots/2026-12-07/modes/same-game-three-modes-light.png` (and
   `-dark`).
2. **Competitive is always dark**, even if the phone is in light mode. Say if
   you'd rather it followed the phone.
3. **New animations**, each plays only for a real moment and once: joining
   rings your spot on the court; the last spot filling passes a light across
   the court; a win shows a trophy chip, the club stamp (Social) or "Won"
   under the lights (Competitive); your level going up rises in, and in
   Competitive the card's floodlights switch on; being moved up from the
   waiting list says "A Spot Opened Up. You're In."; the first time each
   session you go into a Competitive screen, the floodlights strike. All
   under a second, none blocks a tap, all off with Reduce Motion.
4. **The rally characters** (two faceless players over a mini court) now
   appear while Discover, a social night or a tournament loads (only if it
   takes over 0.3 s), when you **pull down on Discover to refresh** (new),
   and in empty lists (two rallies, then they rest). My honest rating is
   below: they work, but they're stiff.
5. **The design references were recovered** from git history into
   `design-lab/reference/pena/` and `design-lab/reference/floodlit/`
   (reference copies only; the Floodlit one survived, so I followed it).
6. **One mistake of mine:** early on I saved a build log to
   `Desktop\build.log`, which overwrote a `build.log` that was already on your
   Desktop (outside the project). It looked like an old build log, but I
   didn't read it first, so I can't tell you what was in it. Everything after
   that went to a temporary folder.
7. **Decisions I made for you** are at the top of DECISIONS.md. Most worth a
   look: Competitive always dark; social nights stay Social even when
   competitive; leagues and ladders always Competitive; no animation library
   (plain CSS, lighter and faster on old phones); the lights strike once a
   session, not on every game.

### The rally characters: an honest rating
**5 out of 10.** At the small sizes used (about 66 to 72 points tall) they
read clearly as "two people playing padel", the ball's arc is right and
they're smooth, because every moving part is a simple slide or turn. But they
**look stiff**: the arms swing as rigid sticks from the shoulder, the legs
never move, nobody steps towards the ball, and there's no anticipation or
follow-through in the body. Larger than about 100 points, it would look
cheap. They're fine to ship as a placeholder; for something people remember,
commission animation files.

**What to buy or commission** (I recommend **Rive**: one small file holds
every scene and the colours can be switched in code, so the three modes don't
need three sets of files; Lottie works too, as one JSON file per scene and
mode):
- **Style:** the same two simple, rounded, faceless players (no eyes, no
  mouths, no hair detail), side view, over a mini court with glass at both
  ends and a net in the middle. Flat colours, no outlines, no gradients.
  Transparent background.
- **Canvas:** 240 x 120 (2:1), vector. Shown 66 to 144 points tall, so it
  must hold up at twice and three times that size. Under 60 KB per scene.
- **Scenes:**
  1. **Rally loop**, 1.4 s, a perfect loop: they hit the ball across the net,
     each stepping into the shot, with knees bending and a follow-through.
  2. **Two rallies, then rest**, 3.2 s, ending on both players ready, ball
     held (for empty lists).
  3. **Pull to refresh**, a scrubbable 0 to 100% (no time of its own): at 0
     the players stand side-on, by 100% they're crouched ready; then it hands
     over to the rally loop while refreshing, and ends with a 0.4 s "ball
     caught" when the list is back.
  4. **Still pose**, one frame (for Reduce Motion): both ready, ball in the
     air over the net.
- **Colours** (as switchable colours in Rive, or one Lottie file per mode):
  - Everyday light: near player `#1262A8`, far player `#636366`, heads
    `#C7C7CC`, paddles `#48484A`, ball `#D4EC2F`, court `#1262A8`.
    Everyday dark: far player `#8E8E93`, heads `#636366`, paddles `#F2F2F7`.
  - Social: near `#FF5A1F`, far `#1C5BBF`, heads `#D9C9A4`, paddles `#191407`
    (dark: heads `#8A7A5A`, paddles `#F3E9D2`), ball `#D4EC2F`, court `#1C5BBF`.
  - Competitive: near `#DDFF3D`, far `#E9EEF4`, heads `#45536A`, paddles
    `#E9EEF4`, ball `#DDFF3D` with a soft glow, court `#173A7E`.
- **To drop them in:** they replace the inside of `src/components/ios/Rally.tsx`
  only; every screen already uses that one component, so nothing else
  changes. The Rive player adds roughly 150 to 200 KB to the screens that
  show it, so it would be loaded only there.

### Animation review (Emil's animation review skill, run over all new motion)
What it flagged, and what I changed:

| Before | After | Why |
| --- | --- | --- |
| Court ring `450ms`, `scale(1.9)` | `350ms`, `scale(1.7)` | Feedback echo on a common action: shorter and smaller |
| Floodlight flicker dipping to 15 to 20% twice | One shallow dip, never below 40% | Reads as lamps warming up, not flashing; safer for people sensitive to flashes |
| Promotion note: keyframes | A transition with `@starting-style` | Interruptible, as toasts should be |
| Lights overlay removed on a 900 ms timer | Removed when its own animation ends | A busy phone could otherwise cut it off early |
| Pull-to-refresh: transition on a part that never moves | Removed | Dead code |
| Social win stamp replaced "Score in" | Shown beside it, with a spoken label | Never hide the score's state; the stamp alone said nothing to VoiceOver |

Kept on purpose, with the reason: the ball's fall and the swing speed up
(like a real ball and arm, not a screen element entering); the stamp and the
lights run a little over 0.3 s because they're rare celebrations; the court
ring is drawn in SVG (not on the graphics chip), which is fine for one short
ring. Verdict after fixes: **approve**.

### Checks, run at the end
- **Type-check** (`npx tsc --noEmit`): no errors.
- **Lint** (`npm run lint`): no errors; the same 3 old warnings.
- **Maths** (`npm run test:unit`): 160 of 160 passed.
- **Database** (`npm run test:sql`): all passed (nothing new there).
- **Screens** (`npm run test:screens`): **73 of 73 passed**, 6 of them new:
  the floodlit game and the once-a-session lights; the social night (ticket
  stub, Won stamp once, results stamp); joining rings the spot and the last
  spot passes the light; promotion said once; win and level up under the
  lights once; the rally moving, and still with Reduce Motion.
- **Pictures** in `docs/screenshots/2026-12-07/`, checked by eye:
  - `modes/`: the same game in all three modes side by side (light and
    dark), and each mode where it really appears (game, result, social night
    courts and results, Discover), light and dark.
  - `motion/`: a strip of frames for every animation (join, game full, win in
    each mode, results stamp, level up, promotion, switch into Competitive,
    rally loading, empty and pull to refresh). Animations were slowed to a
    tenth of real speed so each frame is a real moment; the times under the
    frames are approximate.
  - **No video recordings**: they need a video encoder that isn't installed
    on this computer, and I didn't install software overnight. If you want
    them: `npx playwright install ffmpeg`, and I can add them.
  - To take them again: `node tests/e2e/build.mjs`, then
    `node tests/e2e/phone-shots-modes.mjs docs/screenshots/2026-12-07`.

### Worth doing later (not built)
- Commission the rally files above and swap them in.
- A setting to let Competitive follow the phone's light mode, if you want it.
- Video recordings of each animation (needs the video encoder).
- Check the motion on a real older iPhone; it was tested in Chrome at phone
  size only.


## 7 December overnight: competitive formats, removals, company nights (read first)

On the same branch, **`features/2026-12-06-formats`**, on this computer only:
**not pushed, not merged, not live, and no database change applied.** The
live database wasn't touched. Nothing was deleted.

### What you need to know
1. **Three new database changes (8, 9 and 10)** are waiting, after the seven
   already waiting. They go in the same go-live sitting, straight after 7, in
   order. The go-live steps below now include them. Details:
   MIGRATIONS_PENDING.md.
2. **If you publish the app before applying 8 to 10, nothing breaks.**
   Choosing Competitive or Company Event says "isn't switched on yet", and
   "Remove a Player" says the same. Everything else works as before.
3. **Decisions I made for you** are at the top of DECISIONS.md. The ones most
   worth a look:
   - **Americano and Mexicano matches count a quarter (0.25)** towards levels,
     because a 24-point match is about a quarter of a normal match. Four short
     matches count as one match for reliability. Tournaments count in full.
   - **A disputed result stays disputed** (levels don't move); players aren't
     asked to agree again.
   - **Removing one player of a fixed pair removes the pair.**
   - **A walkover is 3 points with no games**; in an individual league their
     partner that week gets nothing either way.
   - **Company nights are for social nights only**, not tournaments, and the
     company can't be changed after creating the night yet.
   - **Logos: PNG, JPEG or WebP, up to 5 MB.** No SVG (it can carry code) and
     no iPhone HEIC photos.
4. **One small fix along the way:** the tournament "Winners" card was a big
   empty blue block; it now fits its content.
5. **To undo company nights fully**, there's one step by hand (emptying and
   deleting the logo storage bucket in Supabase); it's written in the undo
   file.

### What's built
1. **Competitive social nights and tournaments.** When creating one, choose
   Friendly or Competitive (it explains what Competitive means). On each
   court the four players confirm the score with one tap ("Confirm 15–9") or
   say "Not Right?" and enter what they saw. Ticks show who has confirmed.
   All four agree: levels move and each player sees their change ("Your level
   +0.01"). Any difference: disputed, no change. Guests or fewer than four
   app players: never counts. After the night, "Confirm Your Scores" lists the
   courts you still owe.
2. **Removing a player from a league or ladder** (organiser only), from
   "Remove a Player" at the bottom of the page: choose who, give a reason,
   and for a league choose "Give Walkovers" or "Cancel Them" for their
   remaining fixtures. A last check says exactly what will happen. Past
   results stay; the player is listed as "Removed" at the bottom of the
   table; walkovers show "Win" and "W/O"; ladders close up and open
   challenges are cancelled. The player and everyone affected get a
   notification. The removed player sees "You're No Longer in This League"
   with the reason.
3. **Company nights.** On a new social night, switch on "Company Event", type
   the company's name and, if you like, add its logo. The night's page, the
   results card and the picture shown when the link is shared then say
   "Brightwater Energy Team Social, powered by Padel Loop", with the logo.

### Checks, run at the end
- **Type-check** (`npx tsc --noEmit`): no errors.
- **Lint** (`npm run lint`): no errors; the same 3 old warnings as before.
- **Maths** (`npm run test:unit`): 160 of 160 passed (16 new: the 0.25
  weight, the all-four rule, walkovers, removed players, logo checks).
- **Database** (`npm run test:sql`): all passed, including 21 new checks for
  competitive formats, 12 for removals and 9 for company nights, each with
  its undo, run twice to prove they're safe to repeat.
- **Screens** (`npm run test:screens`): 67 of 67 passed (8 new).
- **Pictures:** 21 phone-size screenshots in `docs/screenshots/2026-12-07/`,
  checked by eye, light and dark. To take them again:
  `node tests/e2e/build.mjs`, then
  `node tests/e2e/phone-shots-2026-12-07.mjs docs/screenshots/2026-12-07`.

### Worth doing later (not built)
- Edit a night's company name or logo after creating it.
- Company branding on tournaments.
- A message when a court you were confirming becomes disputed (today it just
  leaves your "Confirm Your Scores" list).
- Re-adding a removed player to a league or ladder.

## Go-live: backup verified

Checked 6 December 2026, read-only, by comparing the files on disk. Nothing was
applied and the live database wasn't touched.

**Result: the backup is complete. It's safe to go ahead with the go-live when
we do it together.**

Backup: `Desktop/padel-loop-backups/2026-12-06_golive` (outside the project, not
in git).

- **roles.sql** (358 bytes): complete. Same as the 29 November one, ends with
  `RESET ALL;`.
- **schema.sql** (150 KB): complete. It ends with the usual permission lines,
  and it has 31 tables (29 November: 23). The 8 extra tables are from the
  changes applied on 29 November (push, moderation, launch tracking). It has
  none of tonight's changes (no `venues` table, no 0–7 level columns), which is
  right: they haven't been applied yet.
- **data.sql** (53 KB): complete. Every table's data block is closed properly
  and the file ends with `RESET ALL;`.

Row counts, 29 November → 6 December:

| What | 29 Nov | 6 Dec |
|---|---|---|
| Players (profiles) | 1 | 1 |
| Sign-in accounts | 1 | 1 |
| Games | 6 | 6 |
| Players in games | 0 | 0 |
| Results (match_results) | 0 | 0 |
| Messages | 3 | 3 |
| Notifications | 1 | 1 |
| Groups / group members | 2 / 1 | 2 / 1 |
| Invite events (new table) | n/a | 1 |
| Photos stored | 1 | 1 |

Nothing went missing: every table has the same number of rows or more. The
results tables are empty in both, because no match result has been entered on
live yet, so there was nothing to copy. The only growth is sign-in records
(log-ins), which is normal.

## 6 December afternoon: new formats (read this next)

Everything below is on a new branch, **`features/2026-12-06-formats`**, made
from `overnight/2026-12-06` (not from `main`). It's on this computer only:
**not pushed, not merged, not live, and no database change has been applied.**
The go-live was paused as you asked.

### What's built and tested

1. **Social Nights (Americano and Mexicano)**, at `/events`.
   - **Create:** format, name, venue (from the venue list), date and time,
     1 to 8 courts, points (16, 21, 24 or 32) or a time per match, friendly.
     Players from your connections or a group, plus guests by name; 4 to 32.
   - **On the night:** each round's courts drawn as a court with the four
     players' initials; quick score entry by the organiser or a player on that
     court (in a points match the second box fills itself); a live table
     (points, then matches won, then difference); "Start Round 2" once every
     score is in.
   - **Changes on the night:** late joiners and drop-outs, from the next round.
   - **Afterwards:** a results card with a preview picture for WhatsApp, and the
     night on each player's profile.
   - **Fairness is tested** for every number of players from 4 to 32.
2. **Leagues and ladders**, at `/leagues`.
   - **Leagues:** fixed pairs or individuals, over 1 to 30 weeks. Fixtures are
     drawn for every week, and each player gets a notification. Results come
     from confirmed games with exactly those teams. The table shows P, W, L,
     points and difference. Shareable page.
   - **Ladders:** challenge up to 3 places above you; the winner takes the
     higher place; 3 days to accept (a decline or no answer hands over the
     place); a drop of one place after 21 days without playing. Notifications
     through the existing system.
3. **Tournaments**, from `/leagues` → New Tournament.
   - **Formats:** knockout, or groups then knockout, for pairs.
   - **Entry:** pairs enter themselves (a partner from your connections, or
     typed by name). There's a cap, and a waiting list that moves up when a
     pair withdraws. "Entry fee: pay at venue" is text only.
   - **The draw:** seeded by level.
   - **On the day:** a bracket that reads round by round on a phone, score
     entry, and winners moving on automatically. The final shows the
     champions, and the shared link shows them in its preview picture.
4. **Founders' area**, at `/founders`. Private: it needs the admin flag *and* a
   place on the new approved list, checked by the database.
   - **What it shows:** sign-ups per day, active players per week, games
     created and filled, fill rate, "came back the week after", social nights,
     leagues, ladders and tournaments run, top venues, reports waiting, the
     latest Sentry errors, and the corporate enquiries (with a status you can
     set).
   - **Set up for three people, but nobody has access yet** (steps below).
5. **"Padel for your team"**, at `/teams` (public).
   - **Packages:** Team Social, Corporate Cup and Season League, each with
     what's included, group size, length and "Price on request", plus how
     Padel Loop runs the day.
   - **Enquiry form:** saved to the database and shown on the founders'
     dashboard. **No email is sent to anyone.**

**Tests (all run at the end, results under "Final checks" below):**
- **Maths:** 144 tests, including fairness for 4 to 32 players and tournament
  brackets for 2 to 32 pairs.
- **Database:** each of the 5 new files and its undo, in a stand-in database
  (not live).
- **Screens:** 12 new screen tests driving Chrome at phone size, plus the
  existing ones.

**Pictures of every new screen** (phone size, made-up players):
`docs/screenshots/2026-12-06-formats/`.

### Half-done or not built
- **Competitive social nights and tournaments:** built on 7 December (see
  the section at the top).
- **Not built yet:**
  - swapping league partners;
  - changing a night's company name or logo after it's created.
- **Founders' subdomain** (founders.padelloop.ie): not set up, on purpose. It
  works at `/founders` (steps for the subdomain are below).
- **Sentry errors on the dashboard** show "not connected" until three settings
  are added in Vercel (below).
- **Context7 and the Playwright tool server** still couldn't be used in this
  session. I used the built-in Next.js guides and the project's own Chrome
  tests instead.

### Database changes, in the order to apply them

All waiting, none applied. First the two from last night, then the five from
6 December afternoon, then the three from 7 December:

| # | File (in `supabase/migrations/`) | Undo file (in `supabase/undo/`) |
|---|---|---|
| 1 | `20261206100000_levels_0_to_7.sql` | `20261206100000_levels_0_to_7.undo.sql` |
| 2 | `20261206110000_venues.sql` | `20261206110000_venues.undo.sql` |
| 3 | `20261206120000_social_events.sql` | `20261206120000_social_events.undo.sql` |
| 4 | `20261206130000_leagues_ladders.sql` | `20261206130000_leagues_ladders.undo.sql` |
| 5 | `20261206140000_corporate_enquiries.sql` | `20261206140000_corporate_enquiries.undo.sql` |
| 6 | `20261206150000_founders_area.sql` | `20261206150000_founders_area.undo.sql` |
| 7 | `20261206160000_tournaments.sql` | `20261206160000_tournaments.undo.sql` |
| 8 | `20261207100000_competitive_formats.sql` | `20261207100000_competitive_formats.undo.sql` |
| 9 | `20261207110000_league_ladder_removals.sql` | `20261207110000_league_ladder_removals.undo.sql` |
| 10 | `20261207120000_corporate_events.sql` | `20261207120000_corporate_events.undo.sql` |

Each one checks that the one before it has run. If not, it stops with
**"STOPPED, nothing changed"**. Undo goes in reverse order (10 first). The undo
files for 3 to 7 delete the new tables and anything in them.

### Go-live together: exactly what we'll do

About 45 minutes. We do it together; Claude only reads from live unless you
run something yourself.

1. **Fresh backup** (10 min). It must be newer than the verified one above.
   Ask Claude: "take a backup of the live database like the 29 November one",
   into `Desktop\padel-loop-backups\<today's date>_golive2`. Check there are
   three files and `data.sql` isn't tiny. Don't go on without it.
2. **Apply 1 and 2** (levels, then venues), exactly as in "Applying the two
   database changes" further down, including their checks.
3. **Apply 3 to 10, one at a time, in order.** For each one: Supabase → SQL
   Editor → New query → paste the whole file → Run. You should see "Success.
   No rows returned". If you see "STOPPED", stop and send the message to
   Claude.
4. **Check they all worked** (one query):
   ```sql
   select to_regclass('public.events') as events,
          to_regclass('public.leagues') as leagues,
          to_regclass('public.ladders') as ladders,
          to_regclass('public.corporate_enquiries') as enquiries,
          to_regclass('public.founder_access') as founders,
          to_regclass('public.tournaments') as tournaments,
          to_regclass('public.event_score_entries') as competitive,
          (select count(*) from information_schema.columns
            where table_name = 'league_fixtures' and column_name = 'status') as removals,
          (select count(*) from storage.buckets where id = 'event-logos') as logos;
   ```
   Every column should show a name or a 1; none should be empty (NULL) or 0.
5. **Give the three founders access.** Put each person's sign-in email in
   place of the capitals, and run each line in the SQL editor. They must have
   signed up to the app first.
   ```sql
   update profiles set is_admin = true
    where id in (select id from auth.users where email in ('DARRAGH-EMAIL', 'LENNY-EMAIL', 'JONNY-EMAIL'));
   insert into founder_access (user_id, label) select id, 'Darragh' from auth.users where email = 'DARRAGH-EMAIL' on conflict (user_id) do nothing;
   insert into founder_access (user_id, label) select id, 'Lenny' from auth.users where email = 'LENNY-EMAIL' on conflict (user_id) do nothing;
   insert into founder_access (user_id, label) select id, 'Jonny' from auth.users where email = 'JONNY-EMAIL' on conflict (user_id) do nothing;
   select label from founder_access;  -- expect Darragh, Lenny, Jonny
   ```
   To remove someone later: `delete from founder_access where label = 'Jonny';`
6. **Merge and publish:** `git switch main`, then
   `git merge features/2026-12-06-formats`, then `git push`. This branch
   already contains last night's work, so one merge publishes both. Vercel
   puts it live in about a minute.
7. **Check on your phone:**
   - your profile shows a level;
   - `/events/new` opens;
   - `/leagues` shows New League, New Ladder and New Tournament;
   - `/teams` opens;
   - `/founders` shows the dashboard for you, and "isn't approved" for any
     other account;
   - `/events/new` shows Friendly/Competitive and a Company section.
8. **Move entries 1 to 10** in MIGRATIONS_PENDING.md from Pending to Applied,
   with the date.

**If something goes wrong:**
- **The app looks broken:** roll back the publish in Vercel ("Undoing a
  publish" below). The new tables do no harm to the old app.
- **Database undo:** run the undo files in reverse order (10, 9, 8, 7, 6, 5,
  4, 3, then 2 and 1 as described below).
- **Anything worse:** restore from the backup in step 1, with Claude's help.

**Optional, any time after:**
- **Sentry on the dashboard:** in Vercel → padel-loop → Settings →
  Environment Variables, add `SENTRY_AUTH_TOKEN` (a Sentry "internal
  integration" token with read access to issues), `SENTRY_ORG` and
  `SENTRY_PROJECT`. Then redeploy.
- **founders.padelloop.ie**, once padelloop.ie points at the app:
  1. In Vercel → Domains, add `founders.padelloop.ie`.
  2. Add the DNS record Vercel shows.
  3. Ask Claude to add a rule that sends that address to `/founders`. It's a
     small change, kept out of tonight on purpose. Until then, use
     `padelloop.ie/founders`.

### Final checks

Run at the end of the session on 6 December, on this branch:
- **Type-check** (`npx tsc --noEmit`): no errors.
- **Lint** (`npm run lint`): no errors. There are 3 warnings, all from
  before today (unused names in `sentry-shared.ts`, `fake-supabase.mjs` and
  `screenshots.mjs`).
- **Maths** (`npm run test:unit`): 144 of 144 passed.
- **Database** (`npm run test:sql`): all passed. That includes 18 checks for
  social nights, 13 for leagues and ladders, 11 for enquiries and the founders'
  area, and 11 for tournaments, each with its undo file.
- **Screens** (`npm run test:screens`): 59 of 59 passed (12 of them new).
- **Pictures:** 21 phone-size screenshots in
  `docs/screenshots/2026-12-06-formats/`, checked by eye. Two small things
  were fixed from them: the wording "1 round", and the spacing between a
  group's table and its matches. To take them again:
  `node tests/e2e/build.mjs`, then
  `node tests/e2e/phone-shots-formats.mjs docs/screenshots/2026-12-06-formats`.
- **Nothing pushed, merged or deployed. Live database not touched.** The
  backup folder is still outside the project. No player data, keys or
  backups are in git.

---


Last updated: the overnight build, 6 December 2026. Everything below is on the
branch **`overnight/2026-12-06`**, on this computer only: **not pushed, not
live, and no database change has been applied.** The live app and the live
database are exactly as you left them.

---

## Your to-do list (start here)

In this order:

1. **Look at what was built.** Open the pictures in
   `docs/screenshots/2026-12-06/`: `before/` and `after/`, same screens, phone
   size, made-up players. Then read **DECISIONS.md**, the choices I made
   without you. Overrule anything you don't like.
2. **Try it, if you'd like to** (optional): see "Trying the branch" below.
3. **When you're happy, go live in one sitting** (about 30 minutes): take a
   backup, apply the two database changes, check them, then merge and publish.
   Steps: "Applying the two database changes" and "Merging and publishing".
4. **Check the 24 venue map pins** before launch (NEXT-STEPS.md, item 1).
   They're approximate, to within about 1 km.
5. **Launch jobs that need you** (guides further down): email with Resend,
   pointing padelloop.ie at the app, and the blanks in the legal pages and
   emails.
6. **Decide about the leftovers** listed under "Things for you to decide". I
   haven't deleted anything.

---

## What was built tonight

1. **Tidy-up and safety.** The Supabase link folder (`supabase/.temp/`) is kept
   out of git. The mockups, the design lab and the 30 November checklist
   decisions are committed. CLAUDE.md now opens with a warning never to run
   `supabase db push`, and why. CLAUDE.md and README.md were rewritten to match
   the code (the old versions are kept in `docs/history/`). New: this file,
   NEXT-STEPS.md and DECISIONS.md.
2. **Levels from 0 to 7, like Playtomic.**
   - **One scale everywhere**, shown with one decimal (3.5).
   - **Starting level:** new players answer six quick questions, or type their
     Playtomic level, on the welcome screen. Anyone without a level can set it
     from their profile.
   - **Reliability:** a percentage that rises with every confirmed match. New
     players' levels move quickly, then settle.
   - **Friendly or Competitive,** chosen by the organiser. Only competitive
     results move levels; friendlies still count for stats and reliability.
   - **Unchanged:** the score confirmation and dispute flow, and the rule that
     guest and 2-player games don't change levels.
   - **Screens updated:** profile, game cards, the game page, Discover's filters
     ("Around My Level"), the leaderboard and results.
   - **The database change** converts everyone's old rating or level word,
     every game's level, and past results' changes. Nothing old is deleted.
3. **Real "near you".**
   - **Venues:** 24 padel venues open in County Dublin, each with its source
     noted.
   - **Linked games:** games link to a venue, and old games are matched where
     the club name is obvious.
   - **Location:** Discover asks for it politely, and only when the player
     taps. It then shows distance and a rough drive time on every card, plus
     "Within 10 km" and "Nearest First".
   - **Fallback:** without location, the Area filter works as before.
   - **Creating a game:** you pick from the venue list as you type. Typing any
     other club still works.
4. **Venue pages** at `/venues/<name>`, for example `/venues/house-of-padel`.
   - **On the page:** a court drawing where a photo will go, the address with
     Directions, the courts, the website, and the open games there.
   - **Sharing:** a share button and a preview picture for WhatsApp.
   - **Links:** the game page links to its venue.
   - **Club organiser role:** planned, not built. The plan is in NEXT-STEPS.md.
5. **Brand character.**
   - **Empty states:** an empty list of games shows an empty court, every spot
     open.
   - **Home:** your level and reliability under the title, and a "Padel Clubs"
     row.
   - **Fonts:** large titles and level numbers use the landing page's font
     (Space Grotesk), so the app and padelloop.ie look like one brand.
6. **This guide**, with the click-by-click steps below.

Also:
- **Undo files** for both database changes (`supabase/undo/`).
- **Phone apps:** the iPhone and Android apps now declare location, which the
  distance feature needs.
- **Privacy notes:** `docs/app-privacy-answers.md` is updated for the App Store.
- **New test tools:**
  - `tests/e2e/phone-shots.mjs` takes phone-size pictures of every main screen.
  - The App Store screenshot script now shows 0–7 levels.

## What's tested

All of these passed on the final run:

- **Type check and lint:** no errors. Three small warnings were there before
  tonight.
- **Maths:** 24 tests (`npm run test:unit`). They cover:
  - every part of the level maths: reliability, friendlies, upsets, the
    questionnaire, typed Playtomic levels, and conversion from the old scale;
  - distances and drive times.
- **Database changes:** both files and both undo files, in an in-memory
  Postgres built to the live tables' shape with no real data
  (`npm run test:sql`). Each file is run twice to prove that's safe.
  - **Levels:** 21 checks. Conversion is right, results move levels by exactly
    the app's maths, friendlies don't move levels, players can't edit their own
    level, the type locks once a match starts, and the undo brings the Elo
    rating back.
  - **Venues:** 9 checks. All 24 venues are present, old games are matched only
    when obvious, weekly copies keep their venue, nobody can change venues from
    the app, and the undo works.
- **Screens:** all 47 flows (`npm run test:screens`), with Chrome at phone size
  against the stand-in database. Eight are new tonight:
  - setting a level with Playtomic;
  - a friendly that doesn't move levels;
  - Around My Level;
  - creating a friendly with a range;
  - location asked only on a tap, with distances and Within 10 km;
  - "Not Now";
  - the venue page and its preview;
  - creating a game at a venue.

  The landing-page test was already failing before tonight, because the
  30 November redesign changed its wording. It now checks the new wording.
- **By eye:** every main screen at phone size, before and after
  (`docs/screenshots/2026-12-06/`).

**Not tested:**
- Location inside the real iPhone and Android apps. The permission lines are
  added, but these need a real phone.
- The welcome screen's "carry on if levels aren't switched on yet" path. It's
  a small change; it doesn't matter once the database change is applied.

## What's waiting

- **Not done:**
  - the two database changes (yours to apply);
  - merging to main and publishing;
  - checking the venue pins.
- **Planned, not built:** the club organiser role (NEXT-STEPS.md).
- **Context7 and Playwright** were added to Claude Code last night. They load
  on the next restart, so this session used the project's own Next.js guides and
  Chrome test tools instead (DECISIONS.md).

## Things for you to decide (nothing was deleted)

- **`src/components/SkillLevelPicker.tsx`:** no longer used, since sign-up stopped
  asking for a level. `SKILL_LEVELS` and `SKILL_LEVEL_DESCRIPTIONS` in
  `src/app/profiles.ts` are only used by it. Safe to delete once levels are live.
- **`profiles.rating`, `match_result_participants.rating_change` and the
  `skill_level` words** in the database still exist and are kept in step for
  older app versions. Once everyone has the new app (and the iPhone app has
  shipped with levels), they could go. The undo file has the commands,
  commented out.
- **`docs/history/`:** the old CLAUDE.md progress log and README. Keep them, or
  delete them if you never look back at them.
- **`store/screenshots/`:** the App Store pictures still show the old ratings.
  Retake them after publishing (`node tests/e2e/build.mjs`, then
  `node tests/e2e/screenshots.mjs`).

---

## Trying the branch

On your computer, ask Claude to run these, or type each one after a `!` in
Claude Code:

1. `git switch overnight/2026-12-06`
2. `npm run dev`, then open http://localhost:3000 on your computer.

**Careful:** your computer's copy uses the **live database** (from
`.env.local`). Looking around is safe, and the new screens cope with the
database not having the changes yet. Don't create games or record results while
testing, because they'd be real.

To try everything against the stand-in database instead, with no risk:
`npm run test:screens`. It runs all 47 flows by itself.

To go back to the live version's code: `git switch main`.

---

## Applying the two database changes

The two files:
- `supabase/migrations/20261206100000_levels_0_to_7.sql`
- `supabase/migrations/20261206110000_venues.sql`

Apply them in that order, then publish the new app straight after (next
section). Between the two steps the live app still works: levels just don't
show in the old app.

### 1. Back up first (10 minutes)

Do it the same way as on 29 November, into a new dated folder next to the last
one, for example `Desktop\padel-loop-backups\2026-12-07_2000`. Ask Claude to
"take a backup of the live database like the 29 November one". It reads only.

**Check:** the folder holds three files, `roles.sql`, `schema.sql` and
`data.sql`, and `data.sql` isn't tiny. Don't continue without a backup.

If your Supabase plan includes daily backups (Dashboard → Database → Backups),
check the latest one is from today too.

### 2. Apply the levels change

1. Supabase dashboard → your project → **SQL Editor** → **New query**.
2. In this project, open `supabase/migrations/20261206100000_levels_0_to_7.sql`.
   Select everything and copy it.
3. Paste it into the query box. Press **Run**.
4. Expect "Success. No rows returned". If you see **STOPPED, nothing
   changed: …**, nothing was changed; send the message to Claude.

**Check it worked.** Run this as a new query:
```sql
select count(*) filter (where level is not null) as players_with_level,
       count(*) as players
from profiles;
select count(*) as games_with_range from games where level_min is not null;
select done_at from app_meta where key = 'levels-0-to-7-conversion';
```
Expect:
- almost every player has a level (only people who never picked a level word
  and never played have none, and they'll be asked);
- every game has a range;
- the last line shows a date (the conversion's marker).

### 3. Apply the venues change

The same steps, with `supabase/migrations/20261206110000_venues.sql`.

**Check it worked:**
```sql
select count(*) from venues;                          -- 24
select count(*) from games where venue_id is not null; -- games linked to a venue
```

### 4. Then publish (next section) in the same sitting.

### If something goes wrong: how to undo

- **The app is broken after publishing.** Undo the publish first (next
  section, "Undoing a publish"). The new database is fine with the old app.
- **You want the old ratings back.** Run
  `supabase/undo/20261206110000_venues.undo.sql`, then
  `supabase/undo/20261206100000_levels_0_to_7.undo.sql`, the same way as above.
  They put back the old behaviour. They keep the new columns, so nothing is
  lost (removing those is commented out at the bottom of each file).
- **Something is badly wrong with the data.** The backup from step 1 has
  everything. Ask Claude to help restore it. Don't try it alone.

Afterwards, move both entries in `MIGRATIONS_PENDING.md` from Pending to
Applied, with the date.

---

## Merging and publishing

Every push to `main` goes live within about a minute. Ask Claude to do it,
or run these after a `!`:

1. `git switch main`
2. `git merge overnight/2026-12-06`
3. `git push`

**Check:**
- Open https://padel-loop-one.vercel.app on your phone.
- Your profile should show a level and a reliability bar.
- Discover should offer "Use My Location".
- `/venues/house-of-padel` should open.

**Undoing a publish:** Vercel → the padel-loop project → **Deployments** → find
the previous one (before today) → **⋯** → **Promote** (on some plans it's
**Instant Rollback**). That puts the old version back in seconds; the database
changes can stay.

**The iPhone and Android apps** get the new screens the next time you build
them (`npm run ios:sync` / `npm run android:sync`, then build as in
`docs/iphone-app-mac-guide.md` and `docs/android-app-guide.md`). The location
permission lines are already added.

---

## Email: Resend with padelloop.ie

This lets password resets and sign-up emails come from padelloop.ie instead of
Supabase's test sender. Supabase's test sender is limited to 2 emails an hour,
and only to your own team.

### A. Set up Resend (20 minutes, plus waiting for DNS)

1. Go to resend.com → **Sign up** (use the email you'll keep for the
   business).
2. **Domains** → **Add Domain**. Resend recommends a subdomain for sending, so
   type `send.padelloop.ie`. Region: **Ireland (eu-west-1)** if offered.
3. Resend shows a table of **DNS records**: usually an **MX** and a **TXT
   (SPF)** record on `send`, and a **TXT (DKIM)** record named
   `resend._domainkey`. Some new accounts show CNAME records instead; use
   exactly what your table shows. Leave the page open.
4. In another tab, sign in where you bought padelloop.ie → its **DNS
   settings** for padelloop.ie. For **each** row in Resend's table, add a
   record:
   - **Type, Name and Value** exactly as Resend shows. Use the copy buttons,
     because one wrong character breaks it.
   - If your DNS page adds `.padelloop.ie` to names automatically, type only
     the first part (for example `send`).
   - MX priority: **10**, or 20 if 10 is already used.
5. Back in Resend → **Verify DNS Records**. It's often green within 15
   minutes, but it can take up to 72 hours.
6. Resend → your domain → **Configuration**: turn **off** Click Tracking and
   Open Tracking. Tracking rewrites links, and password-reset links must stay
   exactly as Supabase made them.
7. **API Keys** → **Create API Key**:
   - name `supabase-smtp`;
   - permission **Sending access**;
   - domain `send.padelloop.ie`.

   Copy the key (it starts `re_`). You only see it once, so paste it straight
   into the next step, and never into a chat or a file.

### B. Supabase custom SMTP (5 minutes)

Supabase dashboard → **Authentication** → **Emails** → **SMTP Settings**
(older dashboards: Project Settings → Authentication → SMTP). Turn on
**Enable Custom SMTP** and fill in:

| Field | Value |
|---|---|
| Sender email | `hello@send.padelloop.ie` (any name `@send.padelloop.ie`) |
| Sender name | `Padel Loop` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | the `re_…` key from step A7 |

Then **Save**.

Instead of typing it in, Resend can also do this for you: Resend →
**Integrations** → **Supabase**.

### C. Raise the email rate limit (2 minutes)

With custom SMTP on, Supabase starts at **30 emails an hour**. To change it:

1. Go to Supabase → **Authentication** → **Rate Limits**.
2. Set **Rate limit for sending emails** to **100** an hour for launch week.
3. Press **Save**.

Raise it later if sign-ups need it, keeping it within your Resend plan (the
free plan allows 100 emails a day).

### D. The email templates (5 minutes)

Supabase → **Authentication** → **Email Templates**. Paste them in as described
in `emails/README.md`:
- **Reset Password:** `reset-password.html`, subject `Reset your Padel Loop
  password`.
- **Confirm signup:** `confirm-signup.html`.

Fill the blanks at the bottom of each file first (see the list below).

### E. Add the reset page to the allowed addresses (2 minutes)

Supabase → **Authentication** → **URL Configuration** → **Redirect URLs** →
**Add URL**. Add each of these:
- `https://padel-loop-one.vercel.app/reset-password`
- `https://padelloop.ie/reset-password` (once the domain is pointed, below)
- `https://www.padelloop.ie/reset-password`

Without these, the reset email's link lands on the home page instead of the
"choose a new password" page.

### F. The welcome email (2 minutes)

Vercel → padel-loop project → **Settings** → **Environment Variables**:
- `RESEND_API_KEY`: a **second** Resend key (Sending access), so the two can
  be replaced separately.
- `EMAIL_FROM`: `Padel Loop <hello@send.padelloop.ie>`.

Then **Deployments** → latest → **⋯** → **Redeploy** so it picks them up.

### G. Check it end to end

On your phone, use **Forgot Password** with a Gmail address, then with an
iCloud address.
- **Check the email:** it arrives within a minute, shows "Padel Loop", and the
  link opens the "choose a new password" page.
- **Check the welcome email:** sign up a new test account and see that it
  arrives.
- **If an email doesn't arrive:** look at Resend → **Emails** for the reason.

---

## Pointing padelloop.ie at the app

After this, padelloop.ie's front page shows the landing page. Every other
address (padelloop.ie/discover and so on) is the app, which is already built
in (`next.config.ts`). The current address keeps working.

### A. In Vercel (5 minutes)

1. Vercel → padel-loop project → **Settings** → **Domains** → **Add Domain**.
2. Type `padelloop.ie` → **Add**. When Vercel offers to add
   `www.padelloop.ie` and redirect it, say yes.
3. Vercel shows the records it wants. Typically these are:
   - **A** record, name `@`, value an IP address. Often `76.76.21.21`, but it
     can be specific to your project, so **use the one Vercel shows**.
   - **CNAME** record, name `www`, value something like
     `xxxxxxxx.vercel-dns-017.com` (again, **use Vercel's**).

### B. At your domain's DNS settings (5 minutes)

1. **Delete** any existing **A** or **AAAA** records on `@` (often a "parked
   page" from the registrar). They block Vercel.
2. **Delete** any existing record on `www`.
3. Add the **A** record and the **CNAME** record exactly as Vercel shows.
4. Don't touch the Resend records from the email section.

### C. Wait, then check

- **In Vercel:** the domains page turns to **Valid Configuration**. This takes
  minutes to a few hours, and Vercel adds the padlock (HTTPS) itself.
- **In your browser:** `https://padelloop.ie` should show the landing page,
  and `https://padelloop.ie/discover` the app.

### D. Tell the app and Supabase its new address (5 minutes)

1. In Vercel → **Settings** → **Environment Variables**, add
   `NEXT_PUBLIC_SITE_URL` = `https://padelloop.ie`. It's used for share
   previews and links in the welcome email. Then **Redeploy**.
2. In Supabase → **Authentication** → **URL Configuration**:
   - **Site URL:** `https://padelloop.ie`. This is where sign-up and email links
     return to.
   - **Redirect URLs:** keep the `padel-loop-one.vercel.app` ones, and add the
     padelloop.ie ones from the email section (step E) if you haven't yet.
3. **Check:** a password reset from padelloop.ie works end to end.

**Before the App Store:** the iPhone app's universal links and the Android app
links point at the address set when they were built. See LAUNCH_CHECKLIST.md
before switching them to padelloop.ie.

---

## Every blank in the legal pages and emails

Search for `[` in each file. Your company details are in your CRO documents.

| File | Line | Blank |
|---|---|---|
| `content/privacy.md` | 10 | `[COMPANY NAME — TO ADD]` |
| `content/privacy.md` | 11 | `[COMPANY NUMBER — TO ADD]` |
| `content/privacy.md` | 11–12 | `[REGISTERED ADDRESS — TO ADD]` |
| `content/privacy.md` | 14 | `[CONTACT EMAIL — TO ADD]` |
| `content/privacy.md` | 69–70 | `[SUPABASE REGION — CHECK in the Supabase dashboard under Project Settings]` (Project Settings → General) |
| `content/privacy.md` | 91 | `[EMAIL SERVICE — TO ADD]` (Resend, once set up) |
| `content/privacy.md` | 99 | `[SENTRY RETENTION — CHECK in Sentry settings]` |
| `content/privacy.md` | 100 | `[POSTHOG RETENTION — CHECK in PostHog settings]` |
| `content/privacy.md` | 129 | `[CONTACT EMAIL — TO ADD]` |
| `content/terms.md` | 10 | `[COMPANY NAME — TO ADD]` |
| `content/terms.md` | 11 | `[COMPANY NUMBER — TO ADD]` |
| `content/terms.md` | 12 | `[REGISTERED ADDRESS — TO ADD]` |
| `content/terms.md` | 110 | `[CONTACT EMAIL — TO ADD]` |
| `content/support.md` | 8 | `[CONTACT EMAIL — TO ADD]` |
| `emails/confirm-signup.html` | 39 | `[COMPANY NAME — TO ADD] · [REGISTERED ADDRESS — TO ADD]` |
| `emails/reset-password.html` | 39 | `[COMPANY NAME — TO ADD] · [REGISTERED ADDRESS — TO ADD]` |
| `emails/welcome.html` | 51 | `[COMPANY NAME — TO ADD] · [REGISTERED ADDRESS — TO ADD]` |
| `docs/app-store-listing.md` | 141 | App Review contact: name, phone and email `[TO ADD]` |

**New since tonight, a sentence I'd add to the Privacy Policy** (I didn't
change the legal text myself):

- **Where:** line 37 says "We don't collect your location…". That's still
  true, because the location never leaves the phone, but it now needs a
  clarification.
- **Suggested wording:** "If you tap Use My Location on Discover, your phone
  works out how far each game is. Your location stays on your phone: we never
  receive or store it."

**When you change the Terms or Privacy Policy:**
- Update their "Last updated" date.
- Bump `TERMS_VERSION` / `PRIVACY_VERSION` in `src/app/terms-acceptance.ts`, so
  new agreements are recorded against the new version.

---

## Earlier progress

The old, detailed progress log (everything up to 30 November 2026) is in
`docs/history/CLAUDE-until-2026-12-06.md`, and `docs/work-log.md` has more.
