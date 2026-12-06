# App Store privacy answers ("App Privacy" in App Store Connect)

_Drafted 29 November 2026 from what the app's code actually collects. Recheck if
a new feature collects something new, for example push notifications or
location._

Apple asks two things about each kind of data: **what it's used for**, and
whether it's **linked to the person** (tied to their account). It also asks
whether any of it is used for **tracking** (following people across other
companies' apps or websites for advertising).

## The short answers

- **Does Padel Loop collect data?** Yes.
- **Is any data used for tracking?** **No.** No advertising, no data brokers, and
  analytics is our own, with no IP addresses.
- **Is any data linked to the user?** Yes, everything below is tied to the
  account, because it's needed to run it.

## Data types to tick

| Apple's category | Data type | What it is in Padel Loop | Used for | Linked to user | Tracking |
|---|---|---|---|---|---|
| Contact Info | **Email Address** | The sign-up email | App Functionality | Yes | No |
| Contact Info | **Name** | The name shown on your profile | App Functionality | Yes | No |
| User Content | **Photos or Videos** | Profile photo, if uploaded | App Functionality | Yes | No |
| User Content | **Other User Content** | Chat messages, bio, match scores, reports | App Functionality | Yes | No |
| Identifiers | **User ID** | Account ID, also attached to analytics and error records | App Functionality, Analytics | Yes | No |
| Usage Data | **Product Interaction** | Which steps people reach: signed up, finished setup, viewed a game, joined, entered or confirmed a result, opened a shared link (PostHog) | Analytics | Yes | No |
| Diagnostics | **Crash Data** | Errors and crashes (Sentry) | App Functionality | Yes | No |
| Diagnostics | **Other Diagnostic Data** | Where in the code an error happened, the page address with no query string | App Functionality | Yes | No |
| Other Data | **Other Data Types** | Skill level, home club and area (typed), rating, reliability score, connections, blocks | App Functionality | Yes | No |

## Leave these unticked

- **Location** (precise or coarse): since 6 December 2026, Discover can read the
  phone's location, but only after the player taps "Use My Location", and it's
  used on the phone only (to work out distances) and never sent anywhere. Apple
  counts data as collected only when it leaves the device, so this stays
  unticked. If location is ever sent to the server (say, to sort games there),
  tick **Coarse Location** under App Functionality. Home club and area are
  typed in, so they go under Other Data.
- **Contacts:** connections are with other Padel Loop players, never the phone's
  address book.
- **Health, Fitness, Financial Info, Sensitive Info, Browsing History, Search
  History, Purchases, Audio, Gameplay Content, Advertising Data:** none
  collected. Player searches aren't stored.
- **Phone Number, Physical Address:** not collected.

## When something changes, update these answers

- **Push notifications** (planned): a device token is collected. Apple counts it
  under Identifiers → **Device ID** if it's stored with the account. Add it then.
- **Email service** (planned): no change to the answers, because the email
  address is already declared.
- **Distance or drive time** (built 6 December 2026, on the phone only): no
  change, as above. Sending the location to the server would add **Location**.

## Links Apple asks for

- Privacy Policy: `https://padel-loop-one.vercel.app/privacy` (or the new domain)
  once the blanks are filled.
- Support: `https://padel-loop-one.vercel.app/support` once it has the real
  contact email.
