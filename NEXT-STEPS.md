# Next Steps

What to build next, in the order I'd do it. Written 6 December 2026, after the
overnight build. Things only you can do (applying the database changes, the
domain, email, the legal blanks) are in **PROGRESS.md**, not here.

## Soon

1. **Check the venue map pins.** The 24 venues are placed from their address
   or area, to within about 1 km (see DECISIONS.md). For each venue in
   `supabase/migrations/20261206110000_venues.sql`, drop a pin on Google Maps,
   copy the two numbers into the file, and set `location_checked = true`. A
   short follow-up migration can then update them on live. About 30 minutes.
2. **"Not listed? Suggest it".** When someone types a club that isn't one of
   the venues, save the name so you can add popular ones. Today they're typed
   onto the game only.
3. **Show distance on Home's "Games Near You"** once a player has shared their
   location on Discover (Home already orders the Padel Clubs row that way).
4. **Margin of victory in levels.** Today only who won counts. A 6-0 6-0 could
   move levels a little more than a three-set squeaker. Worth it once there are
   enough results to see whether levels settle in the right places.
5. **Venue photos.** Each venue page has a court drawing marked "Photo coming
   soon". A photo per venue (with the club's permission) would make the pages
   feel real. Needs a `photo_url` column and a storage folder.

## Plan: a "club organiser" role (not built)

**The idea.** A club (say House of Padel) gets an organiser account that can
run games *as the club*: post open sessions, fill courts, and see who's
playing there. Players see these games marked as the club's.

**Why it matters.** Clubs have empty courts at quiet times and want them
filled; players want more games. This is the most likely way the app grows
beyond the owner's own circle, and a natural thing to charge for later.

**What it would take**

1. **Who is an organiser.** A new table, `venue_organisers` (venue_id, user_id,
   role: owner or staff, added_at). Only an admin adds rows at first (from the
   founder dashboard). A club can have several staff; a person can organise for
   more than one club.
2. **Games posted as the club.** A new column, `games.posted_as_venue`
   (true/false). Only allowed when the creator organises that venue, enforced
   in the database (a check in the games trigger, like the level checks). The
   game shows the club's name and a small "Club game" label instead of the
   person's name as organiser. The person who posted it can still manage it,
   and so can the club's other staff.
3. **Managing a club's games.** On the venue page, organisers see "Manage" with
   the club's upcoming games, rosters and waiting lists, plus quick actions:
   post a game, copy last week's sessions, cancel with a reason. Reuses the
   existing create sheet and game screens; only who is allowed changes.
4. **Rules in the database (RLS).** Club staff can edit and cancel any game
   posted as their club. Nobody else gains anything. Removing someone from
   `venue_organisers` takes away their access at once.
5. **What players see.** Club games marked on Discover and on the venue page;
   a "Follow" button on venue pages later, so players hear about new sessions.
6. **Verification.** Before an account is made an organiser, check it's really
   the club (an email from the club's own domain, or a call). This is the
   owner's job, not the app's.

**Out of scope for the first version:** payments or court booking (still out
of scope for the app), club analytics, more than one person editing the same
game at once.

**Size.** Roughly two evenings: one migration (table, column, rules, tests in
the in-memory Postgres), the venue page's Manage section, the "Club game"
label, and screen tests. Talk to one or two clubs first, to check this is what
they'd actually use.

## Later
- Tournaments and leagues (needs levels to have settled first).
- Court booking and payments, if a club partnership makes it worthwhile.
- More cities: the venues table and distance already work anywhere in Ireland.
