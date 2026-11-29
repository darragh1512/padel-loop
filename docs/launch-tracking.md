# Launch tracking (PostHog)

Padel Loop records key actions in PostHog (EU servers, Frankfurt) so after
launch you can see where new players drop off. Every event carries the player's
account id and, at most, ids, counts and yes/no answers. **Never** a name, email,
club, area, price or anything typed: the code strips those before sending, and a
screen test checks it.

Tracking only runs on the live site, once `NEXT_PUBLIC_POSTHOG_KEY` and
`NEXT_PUBLIC_POSTHOG_HOST=https://eu.i.posthog.com` are set in Vercel.

## The events

| Event | When | Extra details sent |
|---|---|---|
| `signed_up` | Account created | whether they came to join a particular game |
| `onboarding_completed` | Finished (or skipped) the welcome steps | skipped yes/no, gave a home club yes/no |
| `game_created` | Posted a game | game id, size, guests, weekly yes/no, in a group yes/no |
| `game_joined` | Joined a game | game id, whether it has a price |
| `game_played` | A game they were in has happened (sent next time they open the app, once per game) | game id, size, had guests yes/no |
| `result_submitted` | Entered a score | game id, number of sets, how many marked absent |
| `result_confirmed` | Everyone's scores matched | game id |
| `game_viewed` / `shared_link_opened` | Opened a game, or opened one from a shared link | game id |
| `game_shared` | Shared a game | game id, share sheet or copied link |
| `invite_shared` / `invite_accepted` | Shared an invite link / joined through one | none |

Logging in (and opening the app while signed in) links the phone to the account
id, so one person on two phones counts once.

## The new-player funnel

PostHog → **Product analytics → New insight → Funnel**, then add these steps in
order:

1. `signed_up`
2. `onboarding_completed`
3. `game_joined` (or `game_created`, using "any of" if you want either)
4. `game_played`
5. `game_played` again (a second game)

Set the conversion window to 30 days. PostHog then shows how many people reach
each step and where the biggest drop is. Save it to a dashboard so it's one tap
away.

The founder dashboard in the app (branch `prep/21-founder-dashboard`) shows the
same journey from the database itself, which also counts players from before
tracking started.
