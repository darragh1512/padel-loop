# Switching on push notifications

The code is ready (branch `prep/04-push-notifications`). Players in the iPhone
app will get lock-screen alerts for:

- **Game soon:** about two hours before each game.
- **New player:** someone joins a game you organise.
- **Chat:** a new message in a game or group chat you're in (not from anyone
  you've blocked).
- **Result confirmed:** once everyone's scores match.
- Plus everything the bell already shows: game full, someone left, waitlist,
  removed, weekly game, new group game.

The in-app bell keeps working exactly as before, for everyone, including web
players. "Game soon", "New player" and "Result confirmed" also appear in the bell
once the database change below is run.

## What's waiting, in order

1. **Approve and run the database change**
   `supabase/migrations/20261129140000_push_notifications.sql` (listed in
   `MIGRATIONS_PENDING.md`). Safe on its own: with no iPhones registered,
   nothing is queued.
2. **Merge the iPhone app branch** (`prep/03-iphone-wrapping`) and this one.
3. **Create Apple's push key** (needs the Apple Developer account):
   developer.apple.com → Certificates, IDs & Profiles → **Keys** → **+** → tick
   **Apple Push Notifications service (APNs)** → Continue → Register →
   **Download**. You can only download it once, so keep the `.p8` file safe (in
   the password manager). Note the **Key ID** shown, and the **Team ID** at the
   top right of the page.
4. **Add the settings in Vercel** (Project → Settings → Environment Variables,
   Production):

   | Name | Value |
   |---|---|
   | `APNS_KEY` | the whole contents of the `.p8` file |
   | `APNS_KEY_ID` | the Key ID from step 3 |
   | `APNS_TEAM_ID` | the Team ID from step 3 |
   | `APNS_BUNDLE_ID` | `ie.padelloop.app` |
   | `APNS_ENV` | `production` |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → the **secret** (service role) key. Never put this anywhere public |
   | `PUSH_WEBHOOK_SECRET` | a long random password you make up (30+ characters) |

5. **Tell Supabase to call the app** when an alert is queued: Supabase →
   Database → **Webhooks** → Create a new hook:
   - Name: `send-push`. Table: `push_outbox`. Events: **Insert** only.
   - Type: HTTP Request. Method: POST.
     URL: `https://padel-loop-one.vercel.app/api/push/send` (or the new domain).
   - HTTP Headers: add `x-push-secret` with the same password as
     `PUSH_WEBHOOK_SECRET`.
6. **On the Mac**, before building (see `docs/iphone-app-mac-guide.md`):
   - In Xcode → App → Signing & Capabilities → **+ Capability** → Push
     Notifications.
   - Open `ios/App/App/AppDelegate.swift` and add these lines just before the
     last closing `}`:
     ```swift
     func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
         NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
     }

     func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
         NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
     }
     ```
   (Claude can make this second change for you after both branches are merged.)

## How players turn it on

The app doesn't ask on first open. Once a player has a game coming up, it asks
once, explaining why ("Get a nudge before your game starts…"). Only if they tap
**Turn On** does the iPhone's own permission question appear, because iPhone
only lets an app ask that once. Players can also turn it on later in
**Settings → Phone Notifications**. Logging out stops alerts to that phone.

## Privacy note

Add to the App Store privacy answers when this goes live: Identifiers → **Device
ID** (the iPhone's push code), used for App Functionality, linked to the user,
not tracking. The Privacy Policy should mention that Apple delivers the alerts.

## How it was tested

- The database change was run against a real Postgres on this computer: joins
  notify the organiser (but not weekly roll-overs), chat skips the sender and
  anyone who blocked them, reminders go out once, results notify all four
  players, a phone moves cleanly between accounts, and players can't read the
  queue.
- The sender was tested against a stand-in for Apple's service: the signed
  token is valid, the message is correctly formed, and a deleted app's code is
  removed.
- Screen tests confirm the send address refuses requests without the secret and
  that the organiser's bell shows new players.
- **Not yet tested on a real iPhone**, which needs the Mac build and Apple's key.
