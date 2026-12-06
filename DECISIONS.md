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
