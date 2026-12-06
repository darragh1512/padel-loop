# Decisions

Choices made while you weren't around to ask, newest session first. Each one
says what was decided and why, so you can overrule it in the morning.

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
