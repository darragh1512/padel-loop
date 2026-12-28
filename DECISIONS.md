# Decisions

Choices made while you weren't around to ask, newest session first. Each one
says what was decided and why, so you can overrule it in the morning.

## One look, and an easier way around (28 December 2026)

**You asked for:** the switch gone, the competitive look with clean iPhone
glass on every page, a one-page profile like Instagram or a mobile game, and
leagues, ladders and tournaments easier to reach.

**Choices I made along the way:**
- **A fifth tab, Compete.** This changes the "four tabs" decision from the
  summer. It's the only spot that's one tap from everywhere.
- **Always dark,** even when the phone is in light mode.
- **Games are tagged** Friendly or Competitive and listed together. Discover
  starts on All Games.
- **Badges:** only you see your progress towards the next ones. Tap a badge to
  see what it took.
- **"Turns up"** shows on a profile only once there are five recorded games.
- **Removed from Settings:** My Games (now Profile, Upcoming, See All), Social
  Nights and Leagues (now Compete).
- **Old /leagues links** go to Compete.
- **Not changed:** the landing page keeps its own design. Its phone pictures
  show the old look and need retaking.

No database changes are needed.

## Phone check, first-time screens, speed, team page, founders: 7 December 2026 (late)

Same branch. You asked for six jobs in order while you were out.

### Phone check
- **Small things to tap were made bigger by an invisible tap area, not by
  making them look bigger.** The Court Wall look stays exactly as approved;
  only the area that answers a finger grew to 44 points. This covers the
  Social | Competitive switch, the steppers, "See All" links, pins, chat
  pictures, the search box and the landing page's dots and footer links.
- **The sign-up "I agree" box:** its words now tick the box too, so the whole
  line is the tap area.
- **Dark Social Home:** the bell and + in the top corner were dark on dark.
  They're now the same cream as the title.
- **Not changed:** the 7 "cut-off" items the check found are hidden labels
  for screen readers, which are meant to be invisible.

### Team page (/teams)
- **Every price says "TBC"** in its own line on each package. To set one,
  change `price: "TBC"` in `src/app/teams/page.tsx` (there's a note there).
- **Enquiries are an email to hello@padelloop.ie**, with the questions laid
  out (company, numbers, dates). That mailbox may not exist yet: it needs to
  before you send the page to anyone (GO-LIVE-1.md covers email). Change the
  address at `ENQUIRY_EMAIL` in the same file if you'd rather use another.
- **The old enquiry form is off the page but not deleted.** It saved to a
  database table that isn't switched on live yet. The file
  (`enquiry-form.tsx`) and the database change are kept, in case you want the
  form back later; nothing on the page sends anything to any service.

### Founders dashboard (/founders)
- **New "At a Glance" row at the top:** players, games this week, growth
  (sign-ups last full week against the week before) and the busiest venue.
  Everything else is unchanged underneath.
- **DEMO numbers only on this computer.** They show only when all three hold:
  the app was built by a local script with the demo setting (`npm run demo`
  does this), it's opened from this computer or your home Wi-Fi, and it isn't
  a Vercel build (a Vercel build with the setting stops with an error). The
  page then says DEMO in the title and in a yellow band. The numbers are made
  up in the browser and never written anywhere; ticking an enquiry as
  "contacted" in the demo changes the screen only.
- A screen test checks a normal build never shows DEMO, even on this computer.

## The court wall, the Social | Competitive switch, the demo: 7 December 2026 (evening)

Same branch. You picked **B, the Court Wall**, and asked me to carry on while
you were at work. These are the calls I made along the way.

### The look
- **Tickets made smaller, as you asked:** about 140 points tall, so three fit
  on a phone. The court drawing stays big enough to count the open spots
  (filled dots are players, rings are open spots), and the time, venue and
  spots are the biggest things on the ticket.
- **The tab bar is the same bar, recoloured only.** Same layout, icons,
  positions and behaviour as Everyday; in Social it's papel with tinta icons
  and a naranja selected tab, and at night it's dark card stock.
- **Dark mode is "the night board":** the same wall after dark (deep navy
  court, card-stock tickets), not a separate design.
- **Two colours darkened for readability.** The orange used for small text
  on paper is now `#A9330A` (it was `#C93E0F`, which measured 4.2:1 on the
  paper, under the 4.5:1 rule), and the paler text on the court wall is a
  little more solid. The bright naranja stays on stubs and buttons.
- **The tape stops when tapped.** Anything that keeps moving must be possible
  to pause (an accessibility rule), so a tap stops it and another restarts
  it. With Reduce Motion it never moves.
- **Share pictures now use the real fonts** (you said yes): Archivo Black,
  Space Mono and Anton were downloaded as `.ttf` files from Google Fonts'
  own repository (free SIL Open Font Licence, licences kept beside them) into
  `assets/og-fonts/`. Social tickets use Archivo Black and Space Mono, the
  competitive game and tournament pictures use Anton for the big title. They
  are read from the project's own files, never fetched when a picture is
  drawn, and if one can't be read the picture still draws. The default
  font file (Geist) is copied there too, because giving the picture maker
  any fonts replaces its default.
- **Whole-page screenshots go to `.screens-full/`** in the project, which git
  ignores; only phone-sized pictures are committed (your instruction). The
  ten whole-page ones from earlier were moved there and taken out of the
  latest commit; they stay in the older commit, since history isn't
  rewritten.
- **Archivo Black was added** to `src/app/landing/fonts/` (an open-licence
  font from Google Fonts, served from your own site like the others).

### Which screens are Social
- **Friendly games' own pages are now Social** (they were Everyday): a
  friendly game is a ticket in the list, so its page carries the ticket strip
  (ticket number, ADMIT 4, the stamp) under its court. Competitive games are
  unchanged.
- **A competitive social night stays Social,** with a small "Levels count"
  Floodlit badge, as the brief said.
- **Tournaments stay Competitive.** They're knock-outs with levels moving;
  there's no friendly tournament yet.
- **Leagues and ladders now have their own Friendly / Competitive setting**
  (a choice on the create screen, with a sentence explaining it). A friendly
  one is Social, a competitive one is floodlit. Existing leagues and ladders
  count as **Competitive** (that's how they looked before), and until the
  database change is applied every one reads as Competitive.

### The switch
- **It sits under the large title** on Home and Discover, full width, so it
  reads as "which world am I in" rather than a filter.
- **The choice is kept on the phone,** per player (so two people sharing an
  iPad each keep their own). It isn't saved to the account, so a new phone
  starts on Social again. Saving it to the account would need a database
  change; I kept this one simple.
- **In Competitive, Home and Discover show only the player's own leagues and
  ladders,** not everybody's: there's no public list of leagues yet, and
  showing strangers' leagues you can't join would be noise.
- **"Also on"** is the other world, further down and quieter: on Home the
  first few; on Discover the first four with "Show N more".
- **The tickets slap onto the board once per visit, and when switching into
  Social**, not every time a list changes (say after a filter): an arrival
  moment that repeats stops meaning anything.
- **The switch is the one transition:** the old screen fades out (0.2 s) as
  the new one comes in; into Competitive the lamps strike and the beams sweep
  down, into Social the tickets slap back up. Under a second, never blocks a
  tap, and a plain 0.2 s fade with Reduce Motion.

### The 48-hour rule
- **Enforced by the database, for players only.** Once 48 hours have passed
  since the match ended, a player can't enter or confirm a score (in a game,
  on a social night's court, or in a tournament). You can still fix a result
  yourself in the SQL editor, since the rule only applies to signed-in
  players. Until the change is applied, the app already hides the buttons and
  shows the "Not confirmed in time" note.
- **When "the match" was:** for a game, its start plus its length; for a
  social night's court, when that round was drawn; for a tournament match,
  the later of the tournament's start and when that match was set up.

### The demo
- **It runs `next dev` (development mode) on your laptop,** so a phone on the
  same Wi-Fi can open it. That's slightly slower on each screen's first
  opening than the real app; opening each screen once beforehand fixes it.
- **The demo login only exists in the stand-in database**
  (`demo@padelloop.test`), never in the live one.

### The animation review (Emil Kowalski's rules)
I reviewed every new movement against his rules and changed four things:

| Before | After | Why |
| --- | --- | --- |
| The stub flew to My tickets and vanished on arrival, fading out gradually the whole way | It stays solid until the last 15% of the flight, then sinks into the pill | It should land somewhere; fading the whole way made it look like it was disappearing, not going into your tickets |
| My tickets count bumped to 125% | It bumps to 115% | A count going up is feedback, not a celebration; 125% pulled the eye away from the ticket you'd just joined |
| My tickets pill snapped down when pressed, and snapped back | Pressing it moves it in 0.12 s with the same ease-out curve as everything else | Buttons should feel like they heard you, not jump |
| Tickets slapped on again whenever the list re-drew (a filter, new data) | They slap on only the first time the board appears in a visit, and after switching into Social | An arrival that replays on every change becomes noise and makes the list feel jumpy |

Checked and kept: every movement is under a second (the tear is 0.64 s, the
slap 0.26 s per ticket with at most six, the stamp 0.3 s, the switch under
0.9 s); all use only position, size and fade (the cheap, smooth kind); none
blocks a tap; the stamps and tear play once per thing; Reduce Motion turns
every one into a short fade or nothing, and stops the tape.

## Three modes and animations, 7 December 2026

Same branch, `features/2026-12-06-formats`. No questions asked; these are the
calls I made.

### The modes
- **Built as layers, not new screens.** Social and Competitive only re-point
  the existing colour tokens and add three mode-only touches (ticket stub,
  stamp, floodlights). Every component and layout is shared, so a fix in one
  mode is a fix in all three.
- **Social is the night's own page only** (`/events/<id>`), including
  competitive nights: Americano and Mexicano are social formats whichever way
  they're scored. Creating a night and the list of nights stay Everyday.
- **Competitive covers competitive games, tournaments, leagues and ladders.**
  Leagues and ladders are ranked by nature, so they're always floodlit.
- **Competitive is always dark**, even when the phone is in light mode.
  Floodlights only read against the night, and the reference was dark.
- **The Floodlit reference survived** in git history (commit `fa359aa`, and
  the Floodlight mockup in `public/directions/night.html`), so I followed it
  rather than the fallback: near-black navy, optic yellow `#DDFF3D`, Anton.
- **Social keeps pista blue for the court** and uses naranja for buttons, at
  the darker shade `#C93E0F` so white text on it passes the contrast rule. The
  bright naranja `#FF5A1F` is only used for the players' kit in the rally.
- **The peña stamp says "Padel Loop · Social Night · Dublin"**, in English:
  an earlier commit removed the Spanish wording from the app on purpose.
- **Two new fonts, both free (SIL Open Font License), served from the app**:
  Anton for Competitive, Space Mono 400 for Social (700 was already here). Not
  preloaded, so screens that don't use them download nothing extra.
- **The side-by-side pictures show the same game in all three modes by
  switching the mode on the page**, because in the app a normal game is never
  Social. The "real" pictures beside them show each mode where it lives.

### The animations
- **No animation library.** The brief named a "Motion skill" for the code, but
  no such skill is installed here, and Emil's rule is "cheapest tool that
  works". Everything is CSS (plus one `@starting-style`), which runs off the
  main thread and stays smooth on older phones. Adding the Motion library
  would add download size for no visible gain.
- **Celebrations play once per match on each phone** (remembered on the
  phone), then just show. Coming back to a page is always still.
- **The lights strike when you move into Competitive once per session**, not
  on every competitive game: seen every time, it would make browsing slow.
- **Promotion from the waiting list is spotted by the phone**: if it last saw
  you in the queue and now sees you in the game, it says "A Spot Opened Up.
  You're In." once. (A push notification already tells people; this is the
  in-app moment.)
- **The empty-state rally plays two rallies, then rests.** A loop that never
  stops pulls the eye away from the words. Loading rallies only appear if
  loading takes over 300 ms.
- **Pull to refresh is on Discover only**, the one list people check again
  and again. It keeps your filters and place in the list.
- **The win mark on a social night sits beside "Score in"**, not instead of
  it, so the score's state is never hidden.
- **No screen recordings (video files).** Making them needs a video encoder
  that isn't installed; I didn't install more software overnight. The motion
  is shown as frame strips (slowed to a tenth so each frame is a real moment).

## Competitive formats, removals and company nights, 7 December 2026 (overnight)

Same branch, `features/2026-12-06-formats`. Plan:
`docs/superpowers/plans/2026-12-07-competitive-removals-corporate.md`. Steps
that would have asked you questions were skipped; the answers I chose are
below.

### Competitive social nights and tournaments
- **Switched on, using the existing level rule.** Each of the four players
  on court enters (or confirms) the score. All four the same: confirmed, and
  levels move. Any difference: disputed, and levels never move for that
  match. This replaces yesterday's "Friendly only, for now".
- **Only 4 app players count.** A court with a guest, or with fewer than four
  different app players, is marked "unrated" and never moves anyone's level.
- **Americano and Mexicano matches count at a quarter (weight 0.25).** Why:
  a 24-point match is roughly a quarter of a normal best-of-three match
  (about 90 to 100 points), so luck matters more and one result should move
  a level less. In the maths, the "how far a result moves you" number is
  multiplied by 0.25. Four short matches add one match to your reliability,
  so your level settles as you'd expect from playing about one full match.
  Example: a mid-level player who wins a short match goes up about 0.01 to
  0.02, instead of about 0.05 for a normal match.
- **Tournament matches count in full**, because they're real sets.
- **A draw (level points) moves no one.** It counts as confirmed but changes
  nothing.
- **The organiser's score from off court isn't a confirmation.** It fills in
  the table as before; the four players still confirm it.
- **A confirmed score is locked.** Nobody can change it afterwards.
- **A disputed score stays disputed.** The night carries on and the table
  uses the organiser's score, but levels don't move. Players aren't asked to
  agree again: on a night with 10 rounds that would never end.
- **You can confirm after the night or tournament has finished.** The night's
  page shows "Confirm Your Scores" with the courts you still owe.
- **Your starting level locks after your first counted short match**, as it
  already did after a normal match.
- **Friendly or Competitive is chosen when you create it**, and can't be
  changed once it has started.
- **Tournaments: if all four agree on a different score from the one
  entered,** the bracket is corrected if the next round hasn't been played
  yet; otherwise the match is marked disputed.
- **A disputed court just disappears from "Confirm Your Scores"** without a
  separate message. Worth a small polish later.

### Removing someone from a league or ladder
- **Organiser only, always with a reason** (3 to 200 characters). The removed
  player is told in a notification, with the reason. There's a last "Remove
  Darragh N?" check that says exactly what will happen.
- **In a fixed-pairs league or a pairs ladder, removing one player removes
  the pair.** The other half can't play the fixtures alone.
- **"Future fixtures" means any fixture without a result yet**, including a
  past week that wasn't played. Anything already played stays as it was.
- **Walkover = a win for the other side: 3 points, no games added.** In an
  individual league only the removed player takes the loss; their partner
  for that week gets neither a win nor a loss.
- **Cancel = the fixture is dropped**; nobody gets anything.
- **Everyone else in a closed fixture gets a notification** saying whether
  it's a walkover or cancelled.
- **Removed players stay in the table, greyed, marked "Removed", at the
  bottom**, so their past results still make sense.
- **A game played later for a closed fixture doesn't count.**
- **A removed player can't be added back to the same league or ladder.**
  Simple and safe; we can add "re-add" later if you want it.
- **Ladders close up:** everyone below moves up one place. Open challenges
  with the removed player are cancelled, both sides are told, and Recent
  shows "Cancelled: a player left the ladder".

### Company (corporate) nights
- **Social nights only, not tournaments**, because team socials are what the
  `/teams` page sells.
- **The wording is exactly "<Company> Team Social, powered by Padel Loop"**,
  on the night's page, the results card and the shared picture.
- **Logo: PNG, JPEG or WebP, up to 5 MB**, like profile photos. No phone
  photo formats (HEIC) and no SVG: SVG files can carry code, and logos
  should be flat pictures. Checked on the phone first, and again by the
  storage bucket itself.
- **Logos sit on a small white tile**, so any logo reads on the blue card and
  in dark mode.
- **The shared picture only uses PNG or JPEG logos.** The picture maker can't
  draw WebP; a WebP logo still shows in the app, and the shared picture is
  drawn without it. It only fetches logos from our own storage and gives up
  after 3 seconds.
- **Set when you create the night.** Editing the company afterwards isn't
  built yet.
- **Each organiser's logos go in their own folder** in storage; nobody else
  can upload to it, change it or delete from it.
- **Company name: 1 to 60 characters.**
- **If the database change hasn't been applied yet**, choosing Company Event
  says "Company nights aren't switched on yet" instead of saving a night
  without the branding.

### Testing
- The undo for company nights can't delete the logo storage bucket (Supabase
  doesn't allow that from SQL), so it makes it private instead; emptying and
  deleting it is one step by hand, written in the undo file.
- The stand-in database now reads an uploaded file out of its form wrapper,
  like the real storage does, so the 5 MB and image-only limits are tested.

## Formats build, 6 December 2026 (afternoon)

On branch `features/2026-12-06-formats`, made from `overnight/2026-12-06`.

### Tools
- **Context7 and the Playwright tool server still weren't available in this
  session.** As before: Next.js guidance from `node_modules/next/dist/docs/`,
  screens checked with the project's own Chrome tests (`tests/e2e`) at iPhone
  size. The Superpowers plan is `docs/superpowers/plans/2026-12-06-formats.md`;
  steps that would have asked you questions were skipped.

### Social nights (Americano and Mexicano)
- **Called "Social Nights" in the app.** "Americano" and "Mexicano" are shown
  as the format inside it.
- **Friendly only, for now.** Competitive is shown but switched off, with the
  reason: levels only move when all four players confirm a score, and here one
  person enters scores and guests can play. The database keeps the column so
  it can be switched on later.
- **Americano rotation:** every round, the draw tries many arrangements and
  picks the one with the fewest repeated partners, then the fewest repeated
  opponents. Sitting out is shared: whoever has sat out least sits out next,
  never the same person twice in a row unless there's no choice. Tested for
  every number of players from 4 to 32, with 1 to 8 courts.
- **Mexicano:** round 1 is random or by level (the organiser picks); after
  that, players are ordered by the table and grouped in fours, 1st and 3rd
  against 2nd and 4th.
- **The table** is points won, then matches won, then point difference, as you
  asked. Players who sit out get no bonus points (simple, and matches the
  rule).
- **Who enters scores:** the organiser, or any player on that court. In a
  points match the second box fills itself (24 − the first).
- **Event pages are public** (anyone with the link can watch live scores and
  see the results card), so they show short names ("Aoife M"), never full
  names.
- **Late joiners join from the next round; drop-outs leave from the next
  round.** Their past scores stay.

### Leagues and ladders
- **League results come only from confirmed normal games**, with exactly the
  two sides in the fixture, confirmed on or after that week starts. Nobody types
  a league score separately, so the table can't disagree with the results.
- **3 points for a win**, and the difference is in games.
- **Fixed pairs are made in the order you tap people** (1st with 2nd, 3rd with
  4th…). Swapping partners after creating isn't built.
- **Ladders:** you can challenge up to 3 places above you. If the challenged
  player declines, or doesn't answer in time (3 days by default), the
  challenger takes their place. That stops people sitting on a high place.
- **Inactivity:** someone who hasn't played or challenged for 21 days (by
  default) drops one place, once per period. This is worked out whenever
  someone opens the ladder, so no scheduled job is needed.
- **Ladder results are reported by either side without the other confirming.**
  Quicker; the organiser can see everything in "Recent". Could add
  confirmation later.
- **Not built:** removing someone from a ladder or league after it starts.

### Tournaments
- **Seeding is by the pair's level** (the average of both, when both are on
  the app). Pairs without a level go last.
- **Knockout:** the standard bracket, so seeds 1 and 2 can only meet in the
  final. If the pairs don't fill 4, 8, 16 or 32 places, the top seeds get byes.
- **Groups then knockout:** "snake" seeding so groups are even; the top two of
  each group go through, and each group winner meets a runner-up from another
  group.
- **Group tables:** wins, then games difference, then games won.
- **Scores are games** (e.g. 6–4), entered by the organiser or a player in the
  match. No draws. A score can't be changed once the next round has been
  played.
- **Waiting list:** past the cap, entries wait, and the first one waiting moves
  up when a pair withdraws before the draw. After the draw, entries are closed.
- **"Entry fee: pay at venue"** is text only. Nothing is charged.
- **Tournament results don't change levels**, for the same reason as social
  nights.

### Founders' area
- **At `/founders`, inside this project, not on a separate subdomain yet.**
  Pointing a subdomain at it (e.g. founders.padelloop.ie) needs a rewrite rule
  that runs on every visit to the live app, so I left it out; the steps are in
  PROGRESS.md for when padelloop.ie is set up. It isn't linked for players, is
  hidden from search engines, and has no tab bar.
- **Who gets in:** an account needs both the existing admin flag *and* a row
  in the new `founder_access` list. Checked by the database
  (`founder_overview()` refuses everyone else), not just by the screen. No
  accounts were given access; the lines to add Darragh, Lenny and Jonny are in
  PROGRESS.md.
- **"Active player"** = played in a game that wasn't cancelled, created a
  game, or played in a social night, in that week.
- **"Filled"** = a game reached its player count (guests count).
- **"Came back"** = active one week and again the next.
- **Charts:** simple bars in court blue, one colour, checked for contrast in
  light and dark mode. Tap a bar for its number; every chart has a "Show as a
  table" option.
- **Sentry errors** are fetched on the server, only for a founder, with
  `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT`. Until they're set in
  Vercel it says "not connected".
- **The old `/admin/dashboard` is kept** and linked from the new one.

### Padel for your team (`/teams`)
- **In the app's own look** (as asked), with a court-blue opening section, not
  the dark landing page look.
- **Packages:** Team Social (Americano night, 8–32 people), Corporate Cup (mini
  tournament, 8–16 pairs), Season League (6–10 weeks). Group sizes and lengths
  are my suggestions: change them in `src/app/teams/page.tsx`.
- **Enquiries are saved, never emailed.** Nobody can read them back except
  founders. Limits: 3 a day per email address, 60 an hour overall, plus a
  hidden field that catches simple bots.
- **The fallback email shown if enquiries aren't switched on is
  hello@padelloop.ie.** That address may not exist yet: change it or set it up.

## Overnight build, 6 December 2026

### Tools
- **Context7 and the Playwright tool server were added, but this session couldn't use them.**
  Claude Code only loads new tool servers when it restarts, and you were asleep.
  Instead: library guidance came from the Next.js guides that ship inside the
  project (`node_modules/next/dist/docs/`), and phone-size screenshots came from
  the project's own Chrome-driving test tools (`tests/e2e`), which open pages at
  iPhone size. Both servers will work from the next session.
- **The Superpowers plan was run here, without asking you to review it first.**
  You asked not to be woken; the plan is in
  `docs/superpowers/plans/2026-12-06-overnight.md`.
- **Database changes were tested in an in-memory Postgres (PGlite)**, as well as the
  screen tests' stand-in database. The stand-in is JavaScript, so it can't run SQL;
  PGlite runs the real migration file against a copy of the live table *shapes*
  (no player data). `npm run test:sql`.

### Levels (0 to 7)
- **Stored with two decimals, shown with one.** Small changes (a settled player
  moves about 0.03 for an even win) would vanish if rounded to one decimal.
- **The maths:** Elo-style, on the 0–7 scale. Expected result compares your
  pair's average level with theirs (so your partner counts); a gap of 1.2 levels
  makes the stronger pair about a 10-to-1 favourite. Each match moves you by
  *k × (result − expected)*, where *k* is 0.30 for a new player and slides to
  0.06 as reliability reaches 100%. So a new player's even win is +0.15; a
  settled player's is +0.03. Written once in `src/lib/level.ts` and copied into
  the migration; a test checks both give the same numbers.
- **Reliability** = 100 × (1 − 0.9^matches): 10% after one match, 41% after 5,
  65% after 10, 88% after 20. Friendlies and competitive matches both count.
  Guest and 2-player games don't count for anything, as before.
- **The score's margin doesn't matter, only who won.** 6-0 6-0 counts the same as a
  three-set squeaker. Simpler to explain; can be added later.
- **Questionnaire:** six questions (experience, other racket sports, how often,
  rallies, the glass, the net). It places people between 0.5 and 5.5; anything
  higher has to come from results or a Playtomic level.
- **A typed Playtomic level is trusted as given** (0 to 7). There's no way to check
  it; the reliability score starts at 0, so a wrong level corrects itself fast.
- **A starting level can be changed until the first counted match**, then only
  results move it. Converted players who already have matches can't reset theirs.
- **Old data conversion:** Elo 1000 = 3.5, and every 100 Elo points = 1 level
  (so 800 → 1.5, 1200 → 5.5). This lines up exactly with the old word levels:
  Beginner 1.5, Improver 2.5, Intermediate 3.5, Advanced 4.5, Pro 5.5. Players
  with no word and no matches get no level and are asked the questions.
  Old game bands become Beginner 0.5–2.5, Intermediate 2.5–4.0,
  Advanced 4.0–7.0, anything else "All levels" (0–7). Every existing game
  stays Competitive.
- **Nothing old is deleted.** The Elo `rating` column and the `skill_level` words stay,
  and the words are kept in step, so today's live app keeps working while the
  new version waits to be published. The Elo rating just stops moving.
- **A player without a level who plays a competitive match counts as 3.5**, and
  comes out of it with a level.
- **Friendly/Competitive can't be switched once the match has started**, so nobody
  can turn a loss into a friendly afterwards.
- **Sign-up no longer asks for a level.** The welcome screen's six questions (or a
  Playtomic level) set it right after, so asking twice was dropped. The old
  `SkillLevelPicker.tsx` is no longer used; it's kept, not deleted (listed in PROGRESS.md).
- **Anyone without a level can set it later from their profile** ("Set Your Level"),
  and can redo it until their first counted match.
- **The app works before the migration is applied.** Screens read profiles and
  games with `select("*")`, so the new columns appear the moment the migration
  runs. Until then: levels are worked out from the old words or the Elo rating
  (the same conversion the migration uses), game ranges from the old level word,
  and saving a starting level says "Levels aren't switched on yet".
- **"Around My Level" on Discover** means the game's range, give or take half a
  level, and is where Discover starts. Games with no range show for everyone.
- **New games default to the organiser's level ± 0.5** (or 2.5–4.0 if they have
  none), and Competitive. The old level word is still saved alongside, worked out
  from the middle of the range, so today's live app can still read new games.
- **The Leaderboard ranks by level** (ties broken by wins), shown with one decimal.
- **Results show the level change with two decimals** (+0.15), because one
  decimal would hide most changes for settled players. Friendlies say "Friendly".

### Screen tests
- **The landing-page test was already failing before tonight**: the 30 November
  landing redesign changed its wording ("Never be short a fourth.", "Notify me").
  The test now checks the new wording; it tests the same things as before.

### Venues and "near you"
- **24 venues, all open in County Dublin in late November 2026**, from two public
  listings (openplay.ie's Dublin list, updated 30 Nov 2026, and the Padel Federation
  Ireland Dublin page), plus Playtomic pages for addresses. Each row names its source.
  Where the two disagree, the newer openplay.ie figure is used and the difference is
  noted in the file (Dublin Sports Dome 9 vs 6 courts; Coolmine 4 vs 3; Star Padel
  "indoor" vs "covered", stored as covered). Venues "coming soon" or in planning are
  left out; add them when they open.
- **The map positions are approximate** (placed from the address or area, within
  about 1 km), because neither source gives coordinates. Fine for "within 10 km" and
  rough drive times, but please check them on a map before launch.
  `location_checked` stays false on every venue until someone does. Directions
  links search by name and address, so they don't depend on the pin.
- **Members-only clubs are listed but labelled** ("Members only: check with the club
  before you book"), because members do organise games there.
- **Drive time is a rough guide:** straight-line distance × 1.3 for roads, at 28 km/h
  for Dublin traffic, rounded to 5 minutes, never under 5. No maps service is called.
- **Location is asked for only when the player taps "Use My Location"** on Discover,
  never on arrival. "Not Now" is remembered on that phone. The position is rounded to
  about 100 m, kept in memory only, and never saved or sent anywhere.
- **The Area filter stays** for everyone, located or not. Games at unlisted clubs
  never get a distance; "Within 10 km" hides them, and "Nearest First" puts them last.
- **"Nearest First" is one list**, not split by day, with a short date on each card.
- **Linking old games:** a game is linked to a venue only when its typed club name
  matches exactly one venue's pattern (e.g. "Westwood Leopardstown" → West Wood Club).
  A plain "Leopardstown" matches two venues, so it stays unlinked. Linking never
  rewrites what was typed; new games picked from the list take the venue's own name.
- **Typing a club by hand still works.** The create sheet lists matching clubs as you
  type; choosing one links it. Not listed? Type it, as before.
- **Venue pages live at `/venues/<name>`** (e.g. `/venues/house-of-padel`), open to
  anyone with the link, with a preview picture like a game's. No photos yet: a court
  drawing marked "Photo coming soon" stands in.

### Brand character
- **Kept inside the existing design rules** (DESIGN.md and PRODUCT.md: native iPhone
  look, one accent colour, the court as the only motif, no decoration). So the
  brand work is three small changes, not a restyle:
  - **The court in empty states.** An empty list of games (My Games, Discover, a
    venue with no games) now shows an empty court, every spot an open ring. It's
    the app's own court component, so it matches everywhere else. Failed loads
    never show it: a failure isn't an empty list.
  - **A richer Home, with real content only:** a line under the title with your
    level and how reliable it is (or an invitation to set one), linking to your
    profile, and a "Padel Clubs" row of the listed venues with their open games,
    nearest first if you've already shared your location on Discover. Home never
    asks for location itself.
  - **One display face across the landing page and the app.** Space Grotesk (the
    landing page's headline font, already in the project) now sets the app's
    large page titles and the big level numbers. Everything else stays the phone's
    own font, so the app still feels native. To undo: remove the two
    `var(--font-display…)` uses in `ios.css`.
- **The landing page itself wasn't changed.** It was redesigned on 30 November and
  already uses the same blue and the same court.
- **Before and after screenshots** are in `docs/screenshots/2026-12-06/` (made-up
  players and games; the venues are real public listings).

## Hand-over and safety (end of the night)

- **Undo files for both database changes,** in `supabase/undo/` rather than
  `supabase/migrations/`, so no tool ever runs them by accident. They put back
  the old behaviour but keep the new columns, so undoing never loses data.
  Removing the columns is written out but commented. Both are tested in the
  in-memory Postgres.
- **The welcome screen carries on if levels aren't switched on yet.** If the
  app is published before the levels change reaches the database, a new player
  would otherwise be stuck on step 1 ("Levels aren't switched on yet"). Now
  their club is saved and they move on; they can set a level from their profile
  later. Once the database change is applied, this path never happens.
- **Location declared in the iPhone and Android apps.** Without these lines,
  "Use My Location" silently fails inside the phone apps. The wording says the
  location stays on the phone, which is true: it's never sent to the server.
- **App Store privacy answers: Location stays unticked,** because Apple counts
  data as collected only when it leaves the phone. Noted in
  `docs/app-privacy-answers.md`, with when to change it.
- **I didn't change the Privacy Policy's wording.** Legal text is yours. PROGRESS.md
  suggests one sentence about location.
- **Old CLAUDE.md and README copied to `docs/history/`** rather than deleted.
  The new CLAUDE.md is short and matches the code; the long progress log was
  history, not instructions.
- **Email guide uses `send.padelloop.ie`** for sending, as Resend recommends.
  That keeps any future inbox on padelloop.ie (like hello@padelloop.ie)
  separate from bulk sending. Click and open tracking off, so reset links
  aren't rewritten.
- **Lint now checks only the app.** It was also reading AI tool skill folders
  (`.agents/`, `.claude/`), the screen tests' build copy (`.e2e/`) and the
  phone app folders, which added 71 warnings that aren't ours. They're now
  excluded in `eslint.config.mjs`; nothing was deleted.
