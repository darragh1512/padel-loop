# App Store screenshots

Ready to upload in App Store Connect → the app → the version → **Previews and
Screenshots**. Everyone and every club in them is made up.

| File | Size | Apple's slot |
|---|---|---|
| `6.9in-*.png` | 1320 × 2868 | iPhone 6.9" Display (required) |
| `6.5in-*.png` | 1242 × 2688 | iPhone 6.5" Display |

In order: 1 Discover, 2 a game, 3 Home, 4 game chat, 5 profile, 6 a confirmed
result, 7 New Game. Apple shows the first three in search results, so lead with
Discover and a game page.

**To remake them** (for example after a design change), on the branch with the
screen tests: `node tests/e2e/build.mjs`, then `node tests/e2e/screenshots.mjs`.
That fills a stand-in database with the made-up players and games, then takes
the pictures in Chrome. Nothing touches the live database.

Optional extra polish: add a one-line caption above each picture (for example
"Find a game at your level tonight") in a design tool such as Canva. Apple
accepts plain screenshots as they are.
