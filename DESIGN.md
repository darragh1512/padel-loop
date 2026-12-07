# Design

Padel Loop looks and behaves like a native iPhone app, because that's what its users already know. Useful comes first: nothing on screen is decoration, and every screen helps someone find, join or run a game.

**Source of truth:** the images in `mockups/`. Every value in the code comes from them. Screens without a mockup follow the same components and rules.

**Tokens and components:** `src/app/ios.css`, with React components in `src/components/ios/`. Add to these rather than styling a screen by hand.

## Foundations

- **Type:** the device's own system font (San Francisco on iPhone), at Apple's Dynamic Type "Large" sizes and tracking: `.ios-lt` (large title), `.ios-t1` to `.ios-t3`, `.ios-hl`, `.ios-bd`, `.ios-sh`, `.ios-fn`. Titles and buttons use Title Case. Never ship SF Pro or SF Symbols; icons are our own SVGs in `ios/Icon.tsx`.
  Large page titles (`.ios-lt`) and big level numbers use **Space Grotesk**, the landing page's display face, so the app and padelloop.ie read as one brand (added 6 December 2026; `--font-display`, loaded in `src/app/layout.tsx`). Everything else stays the system font.
- **Colour:** one accent per mode: padel-court blue (`--ios-accent`) in Everyday; see "Three modes" for Social and Competitive. Use only the `--ios-*` tokens. Light, dark and increased-contrast values are all defined in `ios.css`, and dark mode follows the phone's setting. There's no in-app appearance switch.
- **Shape:** inset grouped lists and cards with 26px corners (`.ios-list`, `.ios-card`), and full pills for controls.
- **Glass:** only on the floating layer: tab bar, top controls and the join bar. Never on content.
- **Motion:** short and purposeful. Sheets rise while the screen behind recedes, and Home's court flies into the game header. Reduce Motion keeps fades and drops scaling, sliding and blur. The modes' moments are listed under "Motion for the modes".

## The signature

The court, seen from above (`ios/Court.tsx`), is how a game is shown everywhere: a solid disc is a taken spot, a hollow ring is an open one, and a grey "+1" is a guest who isn't on the app. Nothing else on screen competes with it.

## Three modes (added 7 December 2026)

One design system, three modes. Each mode is a **theme layer** over the same
components, layouts, court drawing and iPhone conventions: only colours, a few
type accents, surfaces and motion change. The layers live in
`src/app/modes.css`; the pieces in `src/components/ios/Mode.tsx` (ModeScope,
Floodlights, Stamp, WinMark, LevelDelta) and `ios/Rally.tsx`.

A page sets `data-mode` on its `<main>` (so the server's first paint is right)
and renders `<ModeScope mode=…/>`, which copies it to `<html>` while the page
is open so sheets, alerts and the tab bar match. Numbers that should change
face per mode use `.ios-num` (`--font-num`).

| | Everyday (default) | Social: the peña | Competitive: floodlit |
| --- | --- | --- | --- |
| **For** | everything else | Americano and Mexicano nights | competitive games, tournaments, leagues, ladders |
| **Base** | iOS greys, white cards | papel `#F3E9D2`, cards `#FFFBF2`, tinta ink `#191407` | near-black `#070B12`, cards `#0D141F`, chalk text `#E9EEF4` |
| **Accent** | court blue `#1262A8` | naranja `#C93E0F` (text and buttons, 4.8:1), lima `#D8E24A` for the ticket and the winner | optic yellow `#DDFF3D`, the colour of the ball, with dark text on it |
| **Court** | court blue | pista blue `#1C5BBF` | night court `#173A7E` |
| **Numbers** | Space Grotesk | Space Mono | Anton (condensed), also large titles |
| **Signature** | the court | ticket-stub court cards (dashed tear, two notches), the club stamp on results and on a win | floodlights: two cold beams from the top corners, a faint glow on the accent, glass hairlines on cards |
| **Dark mode** | follows the phone | follows the phone (tinta `#14100A` base, naranja `#FF7A45`) | always dark: the lights only mean something at night |

**Which screens use which**
- **Social:** a social night's page, `/events/<id>` (live courts, table,
  players, results). Always Social, friendly or competitive, because the
  format is the social part. Creating a night (`/events/new`) and the list of
  nights stay Everyday: they're forms and lists.
- **Competitive:** a game marked Competitive (`/games/<id>`), a tournament
  (`/tournaments/<id>`), a league (`/leagues/<id>`) and a ladder
  (`/ladders/<id>`).
- **Everyday:** every other screen, including Chats, Profile, settings and
  every create screen. (Since the evening of 7 December, Home and Discover
  follow the player's Social | Competitive switch, and friendly games' pages
  are Social: see below.)

Source references (reference copies only, never served):
`design-lab/reference/pena/` and `design-lab/reference/floodlit/`, recovered
from git history.

### Social: the court wall (redone 7 December 2026, evening)

The owner picked direction B of three (mockups kept in
`design-lab/social-directions/`). Social is now **two layers**, in
`src/app/social.css` (it replaces the old Social block in modes.css):

- **The wall:** the page itself is a painted court seen from above: pista
  `#1C5BBF` with worn papel court lines, grain and a halftone dot. Text on it
  is papel. At night (dark mode) the wall is `#1A3051`, a floodlit-less court
  after dark, and the paper is card stock `#2B2418` with papel ink.
- **The paper:** cards, lists, sheets, the tab bar, chips and the search
  field are papel `#F3E9D2` with tinta ink, a 2 px tinta edge and a hard riso
  shadow (4 px, no blur). The paper re-points the same `--ios-*` tokens, so
  every existing component works on it unchanged.
- **Type:** Archivo Black for headlines and venue names (capitals), Space Mono
  for numbers, dates and small labels. No italics anywhere.
- **Palette, and nothing else:** papel, lima `#D8E24A`, tinta `#191407`,
  naranja `#FF5A1F` (text uses `#C93E0F` on paper for contrast), pista.

**The ticket** (`components/social/Ticket.tsx`): a game or a night in a list
is a ticket taped to the wall. Stub on the left (naranja for games, lima for
nights): ADMIT n and the ticket number (Nº + the game's id) printed sideways,
punched holes along the tear. Body: a tinta band with the day and time
(TONIGHT 19:30) and the date; the venue in Archivo Black; the area, level and
price; the mini court with real taken and open spots; a foot with the spots
left, at most one stamp, and Join. About 140 points tall, so three fit on a
phone. Tilts between −0.9° and 1° (never more than 1.2°), masking tape on
some corners. A friendly game's own page carries the ticket strip under its
court instead.

**Stamps** (`RubberStamp.tsx`): FULL, LAST SPOT, TONIGHT, LIVE, RESULT IN,
CONFIRMED. Double rule, inky rough edge. They sit in the foot or beside a
heading, never over words.

**The tape:** a marquee strip at the top of Social Home, built only from real
games and nights (`tapeItems` in `lib/world.ts`); no games, no tape.

**My tickets:** the lima pill beside "Friendly Games": your upcoming games;
joining sends your stub into it.

**Share pictures** (`app/og-ticket.tsx`): a friendly game's and a night's link
previews are the same ticket on the wall. (They use the bundled font in
capitals: the picture maker can't read the app's poster font file.)

### Social | Competitive: the switch on Home and Discover

A two-part switch under the large title on Home and Discover
(`components/world/World.tsx`). **Social** lists friendly games (as tickets)
and social nights first; **Competitive** lists competitive games,
tournaments and the player's own leagues and ladders first, floodlit. The
other world follows in a quieter **"Also on"** section. Each player's last
choice is kept on the phone; new players start on Social. Profile, settings,
chat and the create screens stay Everyday.

Which world things belong to (`worldOf` in `lib/world.ts`): a game by its
Friendly/Competitive setting; a social night is always Social (a competitive
one carries a small **Floodlit badge**, "Levels count"); a tournament is
Competitive; a league or ladder by its own Friendly/Competitive setting
(database change 20261207130000; Competitive until it's applied). So
**friendly games' own pages are now Social**, not Everyday, and friendly
leagues and ladders are Social.

## Motion for the modes (added 7 December 2026)

Decided with Emil Kowalski's rules: animate only real moments, under a second,
transform and opacity only, never in the way of a tap (`pointer-events: none`
on every overlay), and off with Reduce Motion (a short fade at most). Curves:
`--ios-ease-out` `cubic-bezier(0.23, 1, 0.32, 1)`, `--ios-ease-in-out`
`cubic-bezier(0.77, 0, 0.175, 1)`, the iOS drawer curve for springing back.

| Moment | What moves | Time |
| --- | --- | --- |
| Joining fills a court spot | the disc settles (existing spring) and one ring spreads from it | 350 ms |
| Game full (the last spot fills) | a band of light passes across the court once | 600 ms, after 200 ms |
| Win confirmed (once per match) | Everyday: trophy chip pops; Social: the stamp comes down; Competitive: "Won" in Anton | 260 to 320 ms |
| Level up (once per match) | the new figure rises in; in Competitive the card's floodlights strike | 300 ms; 700 ms |
| Promoted from the waiting list (once) | a note rises in above the bar and the player's spot rings | 400 ms |
| Switch into Competitive (once a session) | floodlights strike across the screen, then fade | 850 ms |
| Loading, pull to refresh, empty lists | the rally: two faceless players over a mini court | loops while loading (only after 300 ms); empty lists play two rallies then rest |

| Tickets land on the board (Social) | each ticket slaps on: from slightly big, straight, to its tilt; 45 ms apart, six at most | 260 ms; only when the board first appears in a visit and when switching into Social, never on filter changes |
| Joining from a ticket | the stub rips down and off, flies to My tickets shrinking, and sinks into it; the count bumps | 640 ms in all; the join itself happens on the tap |
| A game fills, a result comes in or is confirmed | the rubber stamp thumps down (FULL, RESULT IN, CONFIRMED) | 300 ms, once per thing per phone |
| The tape | the marquee runs, slowly | constant, linear; still with Reduce Motion |
| Switching world | the old screen fades out (200 ms) as the new one comes in: into Competitive the lamps strike (520 ms) and the beams sweep down; into Social the tickets slap back up | under a second; Reduce Motion: a 200 ms crossfade |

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
