# Launch checklist

What's left before Padel Loop goes into the App Store, in roughly the order to
do it. Updated 29 November 2026. The company is registered and padelloop.ie is
bought; items marked **🏢** are only waiting on the **company number**.
Finished items are listed at the bottom.

## 1. Approve what's built (Darragh)

- [x] **Merge the round-3 branches** into `launch/prep-list`. *Done 29 November:
  all branches 00 to 22 are combined, and all 39 screen tests pass.*
- [x] **Back up the live database.** *Done 29 November: `Desktop\padel-loop-backups\2026-11-29_1700`.*
- [x] **Security check.** *Done 29 November from the backup: profiles were readable
  signed out, organisers could delete games directly, and connections could be
  edited. Fix written and tested on a copy of live.*
- [ ] **Run the security fix** `20261129110000_security_fixes.sql` first, then
  re-run `docs/security-check-readonly.sql` and run `docs/security-check-storage.sql`
  (photo storage) to confirm.
- [ ] **Run the database changes**, in this order, in the Supabase SQL editor
  (details in `MIGRATIONS_PENDING.md`; Claude can walk you through each):
  1. `20261129120000_unrated_results.sql` (guest and 2-player results)
  2. `20261129130000_moderation.sql` (remove messages, suspend players)
  3. `20261129140000_push_notifications.sql` (push notifications)
  4. `20261129150000_launch_signups.sql` (landing page email list)
  5. `20261129160000_founder_dashboard.sql` (founder dashboard; after 4)
- [ ] **Run the read-only security check.** Paste `docs/security-check-readonly.sql`
  into the SQL editor (it changes nothing) and send Claude the results, to confirm
  the six tables made by hand in the dashboard are locked down.
- [ ] **Publish `launch/prep-list` to the live site** once the above is done
  (merge into `main`). Claude can do it when you say go.

## 2. The company and its details (🏢)

- [x] **Register the Ltd company.** *Done; waiting on the company number.*
- [ ] **🏢 Note the company number** when it arrives, and send it to Claude with the registered address.
- [ ] **🏢 Get a D-U-N-S number** (free, from Dun & Bradstreet via Apple's lookup page; allow up to 2 weeks). Apple and Google both use it.
- [x] **Buy the domain.** *padelloop.ie is bought.*
- [ ] **Point padelloop.ie at the Vercel project** (Vercel → Project → Settings → Domains → Add `padelloop.ie` and `www.padelloop.ie`, then copy the records Vercel shows into the domain's DNS settings). Its front page then shows the landing page. Doesn't need the company number.
- [ ] **Set up the email service** (recommended: Resend). Can start now that the domain exists; doesn't need the company number:
  1. Create the mailboxes people write to, such as hello@ and support@.
  2. Create a Resend account, add its records to the domain, turn off its link and click tracking.
  3. In Supabase → Authentication: turn on custom SMTP with Resend's details (sender name Padel Loop), raise the email rate limit, and paste in the templates from `emails/` (steps in `emails/README.md`).
  4. In Vercel, add `RESEND_API_KEY` and `EMAIL_FROM` to switch on the welcome email.
  5. Send a real password reset to an iPhone and a Gmail address and follow it all the way through.
- [ ] **Add the reset page to Supabase's allowed addresses**: Authentication → URL Configuration → Redirect URLs → `https://padel-loop-one.vercel.app/reset-password` (and the domain's version once it's live; update Site URL too).
- [ ] **🏢 Fill the blanks in the Terms, Privacy Policy, emails and Support page**
  (search for `[`): company name, number, address, contact email, email service,
  Supabase region, how long Sentry and PostHog keep records. Then have the Terms
  and Privacy Policy checked by a solicitor and remove the DRAFT line. When the
  wording changes, update the "Last updated" dates and the versions in
  `src/app/terms-acceptance.ts` (Claude can do the file edits).

## 3. Apple (🏢 developer account needed)

- [ ] **🏢 Join the Apple Developer Program as an organisation** (€99 a year; needs the D-U-N-S number).
- [ ] **🏢 Create the app in App Store Connect** with the bundle ID `ie.padelloop.app` (check the domain first: it can't change later).
- [ ] **🏢 Create Apple's push key** and add the push settings in Vercel and the Supabase webhook (`docs/push-notifications-setup.md`).
- [ ] **🏢 Add `APPLE_TEAM_ID` in Vercel** so game links open the iPhone app.
- [ ] **Get a Mac** (borrow, buy, or rent one online) and **build the iPhone app** with Xcode: `docs/iphone-app-mac-guide.md`. Add the Push Notifications and Associated Domains capabilities there.
- [ ] **Check on a real iPhone** before going public: status bar, glass effects, keyboard in chat, date and time pickers, animations, the top-of-screen fade on long screens, push notifications arriving and opening the right screen, tapped links opening the app, and a slow connection.
- [ ] **Test a real account deletion** with a throwaway account (create, join a game, delete from Settings, check it's gone).
- [ ] **TestFlight**: upload the build and invite a few friends to try it.
- [ ] **Create the demo account for Apple's reviewers** the day before submitting: `scripts/demo-account.mjs` (needs the service key; preview first).
- [ ] **Fill in the store listing**: text from `docs/app-store-listing.md`, screenshots from `store/screenshots/`, privacy answers from `docs/app-privacy-answers.md` (add "Device ID" for push), age rating, Privacy Policy and Support links, review notes, and the review contact's name, phone and email.
- [ ] **Submit for review.** Apple usually replies in 1 to 3 days.

## 4. Google Play (optional, can follow later; 🏢 organisation account recommended)

- [ ] **🏢 Join Google Play Console as an organisation** (about $25, needs the D-U-N-S number; personal accounts must run a 12-tester, 14-day test first).
- [ ] **Install Android Studio and build** on this computer: `docs/android-app-guide.md`.
- [ ] **Add `ANDROID_CERT_SHA256` in Vercel** after the first upload, so links open the Android app.
- [ ] **Android push notifications**: needs a Firebase project and `google-services.json`; then Claude adds the Android sender.

## 5. Tracking (once live)

- [ ] **Add the PostHog settings in Vercel** (`NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST=https://eu.i.posthog.com`) if they aren't there yet, and build the new-player funnel in PostHog (`docs/launch-tracking.md`).

## After launch

- [ ] **Check the Reports page every day.** Apple expects reports to be dealt with within 24 hours (Settings → Reports, admins only).
- [ ] **Look at the founder dashboard weekly** (Settings → Founder Dashboard).
- [ ] **Remove the App Review demo account** after approval (`scripts/demo-account.mjs --remove`).

---

## Done

- [x] Leaderboard counts every match; Discover shows every upcoming game.
- [x] Guest and 2-player games record results that don't affect ratings (switches on with database change 1).
- [x] App Store steps written up; draft Terms and Privacy Policy in the app.
- [x] Report and block checked; admin tools to remove messages and suspend players (switch on with database change 2).
- [x] Wording sweep, friendly empty and error screens, an offline strip, clear form messages.
- [x] Accessibility: labels, 44-point tap areas, text contrast.
- [x] Security report (`docs/security-check.md`); privacy answers; store listing text; unused code removed.
- [x] Screen tests that click through the app (`npm run test:screens`), App Store screenshots at both sizes.
- [x] iPhone app project ready for the Mac step; push notifications built (switch on with database change 3 and Apple's key).
- [x] Share previews, invite links, three-step welcome, played-with suggestions, activity badges, Padel Rules, chat polish.
- [x] Landing page for padelloop.ie with a launch email list (switches on with database change 4).
- [x] Round 3, waiting for your review: demo account script, Android project, branded emails, launch tracking, speed improvements, founder dashboard.
