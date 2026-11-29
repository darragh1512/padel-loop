# Work log: launch prep, round 2 (29 November 2026)

Running notes while working through the list unsupervised. Every branch is based
on `launch/prep-list` and nothing is merged, pushed or run on the live database.

## Ground rules followed

- Each numbered item has its own branch named `prep/NN-…`.
- Database changes are written and queued in `MIGRATIONS_PENDING.md`, never run.
- No files deleted. (The five starter-template pictures listed as unused stay,
  because deleting files was ruled out.)
- Every branch is checked with the screen tests before moving on.

## Log

### 1. Screen tests: `prep/01-screen-tests`
- Built a stand-in database (`tests/e2e/fake-supabase.mjs`) so tests can sign
  up, post games and chat without touching the live one, plus a runner that
  drives the real Chrome already on this computer (no browser download).
- Chrome refuses every request that isn't to this computer, as a safety net.
- 15 tests: sign up (with form mistakes), duplicate email, log in, create game,
  join from Discover, full game offers the waiting list, chat, record a result
  (all four players), unrated guest game, delete account, Leaderboard past
  1,000 rows, Discover past 200 games, offline strip, admin remove and suspend,
  legal pages.
- First run: 12 of 15. All three failures were mistakes in the tests (a default
  start time, checking chat before the save finished, test games spread past
  Discover's 7-day window). Fixed; **15 of 15 pass**, which also confirms this
  morning's `launch/prep-list` work.

### 2. Sign in with Apple
- Checked: the app only offers email and password. There's no Google, Facebook
  or other outside login, so Apple's rule doesn't apply. **Nothing to build, no
  branch.** If an outside login is ever added, Sign in with Apple must be added
  at the same time.

### 3. iPhone wrapping: `prep/03-iphone-wrapping`
- Added Capacitor 7 and generated the `ios/` Xcode project on Windows (using
  Swift Package Manager, so no CocoaPods step on the Mac).
- The app opens the live site, so website updates reach the iPhone app with no
  App Store release. A small offline page shows if it opens with no internet.
- Padel Loop icon and launch screen drawn from the master artwork
  (`native/make-icons.mjs`); permission messages for camera (QR codes), photos
  (profile picture), microphone and speech (voice search); portrait only.
- Inside the app, Share uses the iPhone's own share sheet and the "Add to Home
  Screen" prompt is hidden.
- Guide: `docs/iphone-app-mac-guide.md`. Bundle ID `ie.padelloop.app` assumes the
  domain padelloop.ie and can't change after the first upload.
- Screen tests: **15 of 15 pass.**
- Mishap, harmless: one of my commands misread quote marks in a commit message
  and tried to run the Mac guide as a script. It stopped at the first line with
  "command not found" errors, before any real commands, and changed nothing.
  Since then commit messages go through PowerShell's safe quoting.

### 4. Push notifications: `prep/04-push-notifications`
- Database change `20261129140000_push_notifications.sql` (queued, not run):
  device codes, a send queue, and the new notices (someone joined, result
  confirmed, game in two hours) plus chat pushes. Tested in an in-memory Postgres.
- Sender `src/app/api/push/send` + `src/lib/apns.ts`, tested against a stand-in
  for Apple's service (valid signature, correct message, dead codes removed).
- Phone side: asks once the player has a game coming up, a Settings row, taps
  open the right screen, log-out forgets the phone.
- Waiting on Apple's key, Vercel settings and a Supabase webhook:
  `docs/push-notifications-setup.md`. Builds on branch 3 for the iPhone app;
  merge 3 first (both add `src/lib/native.ts`, identical in each).
- Screen tests: **17 of 17 pass** (two new: the send address refuses strangers,
  the organiser's bell shows a new player). Not testable on a real iPhone yet.

### 5. App Store screenshots: `prep/05-app-store-screenshots`
- New script on the tests branch (`tests/e2e/screenshots.mjs`) fills the
  stand-in database with made-up players, clubs, games, chat and results, then
  photographs seven screens at both of Apple's required sizes (1320 × 2868 and
  1242 × 2688). Branch 5 holds the 14 pictures in `store/screenshots/` plus a
  short guide. The result screen is scrolled so the scoreboard shows.
- No app code changed, so the screen tests are the same as this morning's:
  **15 of 15 pass.**

### 6. Game integrity: no branch needed
- Leaving a game, the waiting list for full games, and the no-show/reliability
  record all already exist. New screen tests prove each one works: a player
  leaves, a player queues on a full game, and a profile shows "Turned up to 5
  of 6 recorded games". **3 of 3 pass.**
- Known limit, not changed: no-shows are only recorded when a match result is
  confirmed (players tick who didn't turn up). A game nobody records a result
  for records nothing, by design, so nobody is marked down for an unrecorded game.

### 7. Share a game: `prep/07-share-game`
- Sharing and the preview picture already existed. A new screen test checked
  the card and found two gaps: the link's own address and the "Padel Loop"
  name, which some apps use to label the card. Added both, plus a site address
  setting so every picture link in a card is a full web address.
- Added Apple's "universal links" file so game links can open straight in the
  iPhone app later. It stays off until `APPLE_TEAM_ID` is set in Vercel (step
  added to the checklist).
- Screen tests: **20 of 21 pass**; the one failure is branch 4's push test,
  which only exists there. The universal-links file was checked off and on.

### 8. Invite friends: `prep/08-invite-friends`
- "Invite Friends" on your own profile shares `/invite/<your id>`. The invite
  page welcomes signed-out visitors (Sign Up / Log In) and remembers the
  invite; after signing up or logging in they're connected automatically.
  Signed-in visitors see the inviter's name and a Connect button.
- It doesn't name the inviter to signed-out visitors, because profiles are
  private to signed-in players. No database change needed.
- Fixed along the way: copying the link could hang in some browsers, so it now
  gives up after 1.5 seconds and shows the link instead.
- Screen tests: **22 of 24 pass** (two new invite tests pass; the two failures
  are branch 4's and branch 7's own tests).

### 9. First-run welcome: `prep/09-first-run-welcome`
- The welcome was one screen (level and club, then always Discover). It's now
  three short steps: your level and club; an optional photo; then "Ready to
  Play?" with Find a Game or Create a Game, saying how many open games there
  are (or suggesting posting the first one when there are none). Every step can
  be skipped, and it never shows again once finished. No database change.
- Screen tests: new `welcome-steps` test (club saved, photo uploaded, setup
  marked done, Create opens). **20 of 20 pass** with `BRANCH=9`.
- Test runner: added `BRANCH=N`, which skips other branches' feature tests so
  each branch's result is clear.

### 10. Played-with suggestions: `prep/10-played-with`
- Connections now shows "People You've Played With": players from games you've
  been in that have happened and weren't cancelled, who aren't connections yet,
  most games together first, each with a Connect button. Blocked players and
  people only in upcoming games are left out. No database change.
- Screen tests: new `played-with` test (right person suggested, connected
  friend, blocked player and upcoming-game player left out; Connect saves).
  **20 of 20 pass** with `BRANCH=10`.

### 11. Activity badges: `prep/11-activity-badges`
- Badges are now activity only: Games Played (first, 5, 10, 25, 50, 100),
  Games Organised (first, 5, 10, 25), Connections (first, 10, 25, 50, 100) and
  Results Recorded (first, 10, 25). A game counts once it has happened and
  wasn't cancelled, even without a recorded result, so new players earn badges
  from their first game. Win-streak badges removed. No database change.
- `getPlayerResultHistory` in match-results.ts is now unused on this branch
  (it only fed the streak badge). Left in place; can go in a later tidy-up.
- Screen tests: new `activity-badges` test (counts right, cancelled and
  upcoming games ignored, no streak badges). **20 of 20 pass** with `BRANCH=11`.

### 12. Padel rules: `prep/12-padel-rules`
- New "Padel Rules" page reached from Settings: the game, scoring (including
  golden point and tie-breaks), serving, walls and fences, faults, playing
  outside the court, and good manners. Written from scratch in plain English in
  `content/rules.md`, so it can be edited without code.
- Screen tests: new `padel-rules` test. **20 of 20 pass** with `BRANCH=12`.

### 13. Chat polish: `prep/13-chat-polish`
- Already working, now proven by a new `group-chat` test: avatars next to
  messages, and pinning a group to the top of Chats.
- Tidied the thread (game and group chats): messages from one person within
  five minutes form one block, with the name and time once and the picture
  beside the last bubble; tap a later bubble to see its time and Report link.
  Proposed games in a group say who proposed them.
- Screen tests: **20 of 20 pass** with `BRANCH=13`.

### 14. Landing page: `prep/14-landing-page`
- There was no current landing page: the old one was removed with the previous
  design in November, and padelloop.ie isn't connected yet. Built a new one in
  the iPhone look at `/landing`: headline, "Coming soon to the App Store", an
  email box, "try it now in your browser", three screenshots, three reasons,
  and links to Terms, Privacy and Support.
- `next.config.ts` sends padelloop.ie's front page to it once the domain points
  at this Vercel project; the app's current address is unchanged.
- Database change `20261129150000_launch_signups.sql` (queued, not run) for the
  email list: anyone can add, nobody can read it from the app, one per address,
  20 a minute at most. Tested in Postgres. The Privacy Policy draft now mentions it.
- Screen tests: new `landing-page` test (validation, saving, duplicates, the
  padelloop.ie routing, app front page unchanged). **21 of 21 pass** with `BRANCH=14`.
- Waiting on you: point padelloop.ie at the Vercel project (Vercel → Project →
  Settings → Domains → Add), then approve the email-list database change.

### Owner's extra requests
- **Guest and 2-player games stay in Played and Won:** that's already how this
  morning's code works (they're only kept out of ratings and the Leaderboard).
  No change needed.
- **Remove the unused code:** done on `prep/15-remove-unused-code`. All the
  listed code is gone, plus the imports it left behind. The five starter-template
  pictures in `public/` stay, because deleting files was ruled out. Screen
  tests: **20 of 20 pass.**

### Final checks
- `launch/prep-list` (this morning's work) rebuilt and run against all 20 shared
  screen tests at the end: **20 of 20 pass.**
- Test tooling fix: a test build now clears type files Next.js generated for a
  different branch, which had made one build fail to start.

### Merging later (checked with trial merges that changed nothing)
Three pairs clash, each a few lines to settle by hand:
- `package.json` / `package-lock.json`: branches 1, 3 and 4 each add packages.
  Merge 1, then 3, then 4, reinstalling after each.
- `MIGRATIONS_PENDING.md`: branches 4 and 14 each add an entry in the same
  place. Keep both entries.
- `src/app/badges.ts`: branches 11 and 15. Keep branch 11's version, which
  already drops the streak query that 15 removes.
These pairs merge by themselves: 3 + 7, 4 + 7, 4 + 12, 8 + 11, 13 + 14.
Branches 3 and 4 add the same `src/lib/native.ts`, identically.

## Round 3 (29 November 2026, evening)

### Part 1: combining today's branches into `launch/prep-list`
- Merged every prep branch in order (00, 01, 03, 04, 05, 07 to 15). The three
  expected clashes were settled as agreed: package lists combined in order 1, 3,
  4 (then the lock file rebuilt by npm); both pending database entries kept for
  4 and 14; branch 11's badges file kept over 15's. Nothing else clashed.
- Deleted the five starter-template pictures (owner's permission), after
  checking nothing refers to them.
- Finished the iPhone wiring that needed 3 and 4 together: the notification-code
  hand-off in `AppDelegate.swift`, and `NativeLinks`, which opens the right
  screen when a tapped link opens the app. The push guide is updated to match.
- Code checks clean. Screen tests on the combined version: **30 of 30 pass**
  (every branch's tests together).

### 16. App Review demo account: `prep/16-demo-account`
- `scripts/demo-account.mjs` builds a reviewer login plus three helper players,
  a joinable game, the reviewer's own game with a chat, a group chat, a
  confirmed result and connections, all labelled "Demo". Previews by default;
  `--apply` creates it (needs the secret service key and DEMO_PASSWORD);
  `--remove` deletes it. **Not run on live.**
- Tested end to end against the stand-in database (preview changes nothing,
  running twice gives one demo, Apple's login sees everything, remove clears it).
  Screen tests **21 of 21 pass**.

### 17. Android: `prep/17-android`
- Capacitor's Android project (`android/`) with the Padel Loop icons (standard,
  round, adaptive), launch screens, camera/microphone/notification permissions,
  portrait mode and links that open the app. Android's link file
  (`/.well-known/assetlinks.json`) stays off until `ANDROID_CERT_SHA256` is set.
- Push stays off on Android until Firebase is set up, because the app would
  crash without it. Guide: `docs/android-app-guide.md`.
- Blocked, as expected: Java and Android Studio aren't installed (a multi-GB
  download), so no Android build was made here. Screen tests **21 of 21 pass**.

### 18. Email templates: `prep/18-email-templates`
- `emails/`: branded confirm-sign-up and reset-password templates for Supabase,
  and a welcome email the app sends after sign-up through Resend
  (`/api/email/welcome`). Nothing is sent until `RESEND_API_KEY` and
  `EMAIL_FROM` are set. Previews in `emails/previews/`.
- Tested with a stand-in for Resend: exactly one welcome email, to the right
  person, with the name made safe; nothing without a sign-in. **21 of 21 pass**.

### 19. Launch tracking: `prep/19-launch-tracking`
- Added `game_created` and `game_played` to the existing PostHog events, and
  linked log-ins (not just sign-ups) to the account id. Only ids, counts and
  yes/no answers are sent. Guide and funnel steps: `docs/launch-tracking.md`.
- A screen test follows a new player through sign-up, welcome, join, create and
  a played game, and checks no name, email or club is in what's sent.
  **21 of 21 pass.**

### 20. Speed: `prep/20-speed`
- New `tests/e2e/speed.mjs` (slow 4G, 4× slower processor, first visits).
- PostHog and Sentry now load after the page is ready (early events and errors
  are held, then sent; checked with a deliberate early error). Profile photos are
  shrunk to 512 px on the phone before upload and load only when scrolled to.
- Signed-in first visits: about 140 KB less code; Home 3.8 → 2.9 s, Discover
  4.4 → 3.5 s, Profile 4.4 → 3.3 s, Chats 3.8 → 2.8 s. Details in
  `docs/speed-check.md`. Tried and dropped: Sentry's bundle-trimming settings,
  which don't work with this app's build tool. **21 of 21 pass.**

### 21. Founder dashboard: `prep/21-founder-dashboard`
- `/admin/dashboard` (Settings → Founder Dashboard, admins only): Is it working
  (with arrows against last week), games filling (with day-by-time grids), where
  and who (with a short-of-games flag), the new-player funnel, word of mouth, top
  organisers, reliability, results, safety and the launch list with a
  spreadsheet download. Date picker: this week, 4 weeks, all time. Every number
  has a plain-English line and every section an empty state.
- Database change `20261129160000_founder_dashboard.sql` (queued): the
  admin-only `admin_dashboard` and `admin_launch_signups` functions, plus small
  new records the app didn't keep before (invites, opened shared links, players
  leaving close to the start, cancel time and reason). The app now fills those in
  (an optional reason when cancelling a game).
- Tested in Postgres on 8 weeks of demo data (`tests/e2e/dashboard-sql-check.mjs`):
  non-admins refused, numbers cross-checked by hand, and two fixes made along
  the way (leaving an already-cancelled game no longer counts as a late
  cancellation; a fairer short-of-games rule). The screen was tested on that
  real output and on an empty app. **24 of 24 pass.**

### 22. Checklist: `prep/22-launch-checklist`
- `LAUNCH_CHECKLIST.md` rewritten to show only what's left, grouped by what it
  waits on, with the database changes in run order.
