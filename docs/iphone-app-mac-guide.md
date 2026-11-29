# Building the iPhone app on a Mac

Everything that could be done on Windows is done. The iPhone project is in the
`ios/` folder, with the Padel Loop icon, launch screen, and the messages iPhone
shows when the app asks for the camera, photos or microphone. On the Mac you
only build, sign and upload.

**How the app works:** the iPhone app opens the live Padel Loop website inside
a real iPhone app, with phone features switched on (share sheet, and push
notifications once that branch is merged). So when the website updates, the
iPhone app updates too, with no new App Store release. You only release a new
version when the native side changes.

## Before you start (needs the company number)

1. The **Apple Developer Program** membership for the company is active (see
   `LAUNCH_CHECKLIST.md`).
2. In **App Store Connect** (appstoreconnect.apple.com) → Apps → **+** → New App:
   - Platform: iOS. Name: Padel Loop. Primary language: English (U.K.).
   - Bundle ID: **ie.padelloop.app**. If it isn't in the list, create it first at
     developer.apple.com → Certificates, IDs & Profiles → Identifiers → **+** →
     App IDs → App, with the same ID, and tick **Push Notifications**.
   - SKU: anything, for example `padelloop1`.
3. **Important:** the bundle ID can never change after the first upload. It is
   set in `capacitor.config.ts` as `ie.padelloop.app`, which assumes the domain
   padelloop.ie. If the company's domain is different, ask Claude to change it
   **before** step 5.

## On the Mac: one-off setup (about an hour, mostly downloads)

1. Install **Xcode** from the Mac App Store (free, large download). Open it once
   and let it install its extra parts.
2. Install **Node.js** (the LTS version) from nodejs.org.
3. Install **Git**: open the Terminal app and type `git --version`. If it isn't
   installed, macOS offers to install it; say yes.
4. In Xcode → Settings → **Accounts** → **+** → Apple ID: sign in with the Apple
   ID that's in the developer team.

## On the Mac: building

Each step is one line typed into the Terminal app, then Return.

1. Get the code (the GitHub sign-in will ask for your details):
   ```
   git clone https://github.com/darragh1512/padel-loop.git
   cd padel-loop
   ```
2. Install the project's parts:
   ```
   npm ci
   ```
3. Copy the latest settings into the iPhone project:
   ```
   npx cap sync ios
   ```
4. Open the iPhone project in Xcode:
   ```
   npx cap open ios
   ```
5. In Xcode, click **App** at the top of the left-hand list, then the
   **Signing & Capabilities** tab:
   - Tick **Automatically manage signing**.
   - Team: choose the company.
   - Click **+ Capability** and add **Push Notifications** (only once the push
     notifications branch is merged).
6. Check the version: on the **General** tab, Version `1.0` and Build `1`. Each
   upload needs a higher Build number (2, 3, …).
7. Try it on your own iPhone first: plug it in with a cable, choose it at the top
   of the Xcode window, and press ▶ (Run). The first time, the iPhone asks you to
   trust the developer: Settings → General → VPN & Device Management.
8. When it works, choose **Any iOS Device (arm64)** at the top, then menu
   **Product → Archive**. This takes a few minutes.
9. When the Organizer window opens, select the new archive → **Distribute App** →
   **App Store Connect** → **Upload**, and accept the defaults.
10. About 15 minutes later the build appears in App Store Connect under
    **TestFlight**. Add yourself and friends as testers there.

## Each new release later

Only needed when the native side changes (new phone features, icon, settings):

```
git pull
npm ci
npx cap sync ios
npx cap open ios
```

Then raise the Build number and repeat steps 8 to 10.

## If something goes wrong

- **"No signing certificate"**: in Xcode → Settings → Accounts, select the team
  and click **Manage Certificates** → **+** → Apple Distribution.
- **"Bundle identifier is not available"**: the ID in step 2 of "Before you
  start" doesn't match `capacitor.config.ts`.
- **A blank white screen in the app**: the website couldn't be reached. Check the
  phone's internet; the app shows an offline page when it can't connect.
- **Apple rejects it as "just a website" (rule 4.2)**: the push notifications
  branch is the main answer, because real lock-screen notifications are a
  native feature. Mention them in the review notes.
