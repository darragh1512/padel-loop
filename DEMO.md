# Showing Padel Loop to Jonny (about 5 minutes)

A made-up but realistic Dublin week. The **24 venues are real**, but the 40
players, their games, the nights, the league and the chats are invented. It
all runs on your laptop against the **stand-in database** (a pretend database
the tests use). The live app and the live database are never touched, and
nothing you do in the demo is saved: stop it and it's gone, and start it again
for a fresh week with this week's dates.

## Start it (one command)

In the project folder, in a terminal:

```
npm run demo
```

Wait for **"Padel Loop demo is running."** (about 20 seconds; the first page
then takes a few more to prepare). It prints two addresses and the login:

- **On the laptop:** http://localhost:3000
- **On a phone:** the `http://192.168.…:3000` address it prints. The phone
  must be on **the same Wi-Fi** as the laptop. Type the address into Safari
  or Chrome exactly as printed (it's `http`, not `https`).
- **Log in with:** `demo@padelloop.test`, password `padel-demo-2026`. This
  account exists only in the stand-in; it isn't a real account anywhere.

Stop it with **Ctrl+C** in the terminal.

If the phone can't open it: office, hotel and café Wi-Fi often keep devices
from seeing each other, so use home Wi-Fi or your phone's hotspot (laptop
joined to the hotspot). Windows may ask the first time whether Node.js may
use the network: choose **Private networks** and allow.

Tip: open the page once on the laptop before Jonny arrives, so each screen is
already prepared and opens instantly.

## The ten steps

1. **Home, Social.** Log in. You land on Home in **Social** (everyone starts
   there). Point out the tape running along the top (it's built from the
   real games tonight; tap it to stop it), then the tickets on the court wall:
   day and time, venue, level, price and the little court showing who's in.
   About three fit on the screen.
2. **A social night, live.** Under **Social Nights**, tap **Friday
   Americano** (stamped LIVE). It's in round 2: four courts, sixteen players.
   You're on Court 1: its score is in and stamped **WON**. Tap **Table** to
   show the live standings, then go **back**.
3. **Join a game (the tear).** Back on Home, scroll to **Friendly Games** and
   tap **Join** on a ticket stamped **LAST SPOT**. Watch your stub tear off
   and fly into **My tickets** (the count goes up), and the ticket gets
   stamped **FULL**.
4. **The switch.** Scroll to the top and tap **Competitive**. The floodlights
   strike and Home becomes the competitive world: competitive games, the
   tournaments and your league. Social things are still there, quieter,
   under **"Also on"** at the bottom.
5. **A tournament bracket.** Tap **Winter Cup**. Quarter-finals are done,
   one semi-final is played; show the bracket, then go **back**.
6. **The league.** On Home (Competitive), tap **Tuesday Night League**. Three
   weeks played, the table filled from confirmed results. Go **back**.
7. **It remembers.** Tap **Discover** in the bar at the bottom. It's still
   Competitive (your choice is remembered on this phone); flip it to
   **Social** and the week's friendly games come back as tickets, nights first.
8. **The 48-hour rule.** Go **Home** (Social), tap the lime **My tickets**
   pill, and under **Past** tap yesterday's game at **Druid Padel Kimmage**.
   Scroll to **Match Result**: three players have entered the score, and it
   says **"Confirm by …"**, a day from now. Explain: a score must be
   confirmed within 48 hours of the match, or it stays unconfirmed and
   doesn't move anyone's level. Go **back** and open the **Star Padel** game
   from four days ago: it shows the "Not confirmed in time" note instead.
9. **A company night.** Under **Social Nights**, tap **Brightwater Team
   Night**: the company's name is on it, "Brightwater Energy Team Social,
   powered by Padel Loop". This is the corporate product. Then tap the
   **share** button (top right) to show the link a company would send round.
10. **Chat.** Tap **Chats** in the bottom bar and open **Tuesday Crew**: the
    group chat. Finish on **Profile** to show your level and results.

## If something looks off

- **A blank screen or "can't connect" on the phone:** check the phone is on
  the same Wi-Fi, and that the terminal still says the demo is running.
- **Want a fresh start mid-demo:** Ctrl+C, then `npm run demo` again.
- **Port in use:** something else is on port 3000. Close it, or start with
  `DEMO_PORT=3001 npm run demo` in Git Bash.
