# Design

Padel Loop looks and behaves like a native iPhone app, because that's what its users already know. Useful comes first: nothing on screen is decoration, and every screen helps someone find, join or run a game.

**Source of truth:** the images in `mockups/`. Every value in the code comes from them. Screens without a mockup follow the same components and rules.

**Tokens and components:** `src/app/ios.css`, with React components in `src/components/ios/`. Add to these rather than styling a screen by hand.

## Foundations

- **Type:** the device's own system font (San Francisco on iPhone), at Apple's Dynamic Type "Large" sizes and tracking: `.ios-t2`, `.ios-t3`, `.ios-hl`, `.ios-bd`, `.ios-sh`, `.ios-fn`. Titles and buttons use Title Case. Never ship SF Pro or SF Symbols; icons are our own SVGs in `ios/Icon.tsx`.
  **Anton**, a condensed scoreboard face, sets large titles (`.ios-lt`, `.ios-t1`), scores and levels (`.ios-num`, `--font-num`). Only ever at weight 400: a browser's fake bold smears it.
- **Colour:** night navy, chalk text and one accent, optic yellow `#DDFF3D`, the colour of the ball, with dark text on it. Use only the `--ios-*` tokens.
- **Always dark.** The app doesn't follow the phone's light mode: floodlights only mean something at night. Increase Contrast and Reduce Transparency are still respected.
- **Shape:** inset grouped lists and cards with 26px corners (`.ios-list`, `.ios-card`), and full pills for controls.
- **Glass:** cards are clear panes with a line of light along the top edge, over a fixed night sky (`body::before`). They don't blur, so long lists stay smooth. Only the floating layer (tab bar, top controls, join bar, sheets, menus) blurs what's behind it. Where a surface must hide something underneath, use `--ios-card-solid`.
- **Motion:** short and purposeful. Sheets rise while the screen behind recedes, and Home's court flies into the game header. Reduce Motion keeps fades and drops scaling, sliding and blur. The moments are listed under "Motion".

## The signature

The court, seen from above (`ios/Court.tsx`), is how a game is shown everywhere: a solid disc is a taken spot, a hollow ring is an open one, and a grey "+1" is a guest who isn't on the app. Nothing else on screen competes with it.

## The look: floodlit (one look since 28 December 2026)

Padel at night: a cold glow from each top corner, clear glass, one yellow. The
same on every screen, so nothing switches. It replaced three modes (Everyday,
Social and Competitive); the peña court wall, the tickets and the
Social | Competitive switch were removed. They're in git history before that
date. Tokens and components are in `src/app/ios.css`; the lights, glow and
moments are in `src/app/floodlit.css`; the pieces in `ios/Moments.tsx`.

- **Friendly or Competitive** is a small tag (`PlayTag.tsx`) on every game,
  league and ladder, never a different-looking page. Discover filters by it.
- **Floodlights** (`Floodlights`): two beams, only on game headers, the profile
  header, and a level going up.
- **Link previews** (`app/og-floodlit.tsx`): games, nights, tournaments and
  venues share one picture design in the same look.

## Getting around

Five tabs: Home, Discover, **Compete**, Chats, Profile. Compete (`/compete`)
holds tournaments, leagues, ladders, social nights and the leaderboard; their
own pages keep it lit. The + button still starts any of them. Settings (the
gear on your profile) holds only settings.

## The profile

One page, nothing to open: photo with a ring showing progress through the
current level, figures beside it, name and bio, two buttons; then the level
bar, badges, upcoming games, results with the last five as W and L, and your
code at the foot. Badges are medals (`BadgeWall.tsx`): bronze, silver, gold,
and optic yellow for finishing a family. Your own profile also shows the next
one in each family; someone else's shows only what they've earned.

## Motion

Decided with Emil Kowalski's rules: animate only real moments, under a second,
transform and opacity only, never in the way of a tap (`pointer-events: none`
on every overlay), and off with Reduce Motion (a short fade at most). Curves:
`--ios-ease-out` `cubic-bezier(0.23, 1, 0.32, 1)`, `--ios-ease-in-out`
`cubic-bezier(0.77, 0, 0.175, 1)`, the iOS drawer curve for springing back.

| Moment | What moves | Time |
| --- | --- | --- |
| Joining fills a court spot | the disc settles (existing spring) and one ring spreads from it | 350 ms |
| Game full (the last spot fills) | a band of light passes across the court once | 600 ms, after 200 ms |
| Win confirmed (once per match) | "Won" in Anton pops in | 260 ms |
| Level up (once per match) | the new figure rises in and the card's floodlights strike | 300 ms; 700 ms |
| Promoted from the waiting list (once) | a note rises in above the bar and the player's spot rings | 400 ms |
| Loading, pull to refresh, empty lists | the rally: two faceless players over a mini court | loops while loading (only after 300 ms); empty lists play two rallies then rest |


Nothing animates on arrival unless it's one of those moments seen for the first
time on this phone; a page you come back to is still.

## Components

- **Screens:** `ios/PageTitle` for a back button and large title; `BottomNav` for the tab bar.
- **Rows:** `ios/GameRow` for a game; `ios/PlayerRow` for a player.
- **People:** `ios/Monogram`, showing their photo, otherwise their initials on grey.
- **Decisions:** `ios/Alert` before anything that can't be undone; `ios/Sheet` for short tasks.
- **Empty and failed states:** `ios/MessageCard`, with `ios/RouteError` for whole pages.

## Rules

1. **Real data only.** If the database doesn't hold a detail, hide it. Never invent it.
2. **A failed read is not an empty result.** Say it couldn't load and offer Try Again. "No games yet" must only ever mean there are no games.
3. **Failures are visible.** If an action fails, say so where the person is looking.
4. **Colour never carries meaning alone.** Pair it with a word or shape, such as "Winner" or "Differs".
5. **Tap targets are at least 44 points.** Text meets WCAG AA contrast.
6. **Writing is plain and short.** Explain things the way a friend would, in plain English. Say what happened and what to do next.

## Technical notes

- `backdrop-filter` traps `position: fixed` children, so menus, alerts and sheets are portalled to `body`.
- The layout wrapper `.ios-behind` already applies the top safe area. Only fixed screens such as chat add it themselves.
- Screens are checked with phone-size screenshots in light and dark mode, at narrow widths, and in their empty and failed states.
