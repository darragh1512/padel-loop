# Building the Android app (on Windows)

Unlike the iPhone app, the Android app can be built on this Windows computer.
The Android project is in the `android/` folder, already set up with the Padel
Loop icon, launch screen, permissions (camera for QR codes, microphone for voice
search, notifications), portrait-only, and links that open the app.

**How it works:** like the iPhone app, the Android app opens the live Padel
Loop website inside a real Android app. Website updates reach it straight away;
you only release a new version when the Android side changes.

## What's needed first

1. **A Google Play developer account** (play.google.com/console), a one-off
   payment of about $25.
   - Sign up as an **organisation** once the Ltd company exists. Google then
     asks for a **D-U-N-S number** (the same one Apple needs) and shows "Padel
     Loop Ltd" as the developer.
   - A **personal** account works too, but Google makes new personal accounts
     run a closed test with **at least 12 testers for 14 days** before the app
     can go public. Organisation accounts skip this. Recommendation: wait for
     the company and sign up as an organisation.
2. **Android Studio** (developer.android.com/studio), free. It installs
   everything else Android needs (Java and the Android tools). Accept the
   defaults; it's a large download.

## One-off: open the project

In a terminal in the project folder (`C:\Users\darra\Desktop\padel-loop`):

```
npm ci
npx cap sync android
npx cap open android
```

Android Studio opens the project. The first time, it spends a few minutes
downloading parts ("Gradle sync") — wait until the bar at the bottom finishes.

## Try it on a phone

1. On an Android phone: Settings → About phone → tap **Build number** seven
   times to turn on Developer options, then in Developer options turn on **USB
   debugging**.
2. Plug the phone in, choose it at the top of Android Studio, and press ▶ (Run).

(Or, without a phone: Tools → Device Manager → create a virtual phone, then ▶.)

## Build the version for Google Play

1. Menu **Build → Generate Signed App Bundle / APK** → **Android App Bundle** →
   Next.
2. **Key store:** choose **Create new**. Save it somewhere safe outside the
   project (and back it up, for example in the password manager). Every future
   update must be signed with the same key. Fill in a password and your name.
3. Choose **release** → Create. The file `app-release.aab` appears in
   `android/app/release/`.
4. Each new upload needs a higher **versionCode** in
   `android/app/build.gradle` (1, then 2, 3, …). Claude can do this for you.

## Put it on Google Play

1. Play Console → **Create app**: name Padel Loop, app (not game), free.
2. **Testing → Internal testing** → Create release → upload `app-release.aab`.
   Add your own Gmail address as a tester and install it from the link.
3. Fill in the **store listing** (the text in `docs/app-store-listing.md` works
   here too; Play allows 80 characters for the short description), screenshots
   (`store/screenshots/` are fine; Play also wants a 1024 × 500 feature
   graphic), the **Data safety** form (the answers in
   `docs/app-privacy-answers.md` map across), the content rating
   questionnaire, and the Privacy Policy link.
4. When ready, promote the release to **Production**. Google usually reviews in
   a few days.

## Links that open the app

After the first upload, Play Console → the app → **Setup → App signing** shows
a **SHA-256 certificate fingerprint**. Add it in Vercel as
`ANDROID_CERT_SHA256`. Then tapped game, invite and profile links open the
Android app instead of the browser.

## Push notifications on Android

These are **off on Android for now**, because Android needs Google's Firebase
service, and the app crashes if notifications are switched on without it. To
turn them on (Claude can do the code part):

1. Create a free Firebase project (console.firebase.google.com), add an Android
   app with the package name `ie.padelloop.app`, and download
   `google-services.json` into `android/app/`.
2. Ask Claude to add the sender for Android (the current sender only talks to
   Apple) and set `NEXT_PUBLIC_ANDROID_PUSH=on` in Vercel.

Until then, Android players still get every notification in the in-app bell.
