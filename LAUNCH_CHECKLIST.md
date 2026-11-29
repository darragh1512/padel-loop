# Must do before launch

Jobs that have to be done before Padel Loop goes properly public. Tick them off as they're finished.

## Must do

- [ ] **Set up an email service for Padel Loop.** Waiting on the Ltd company, so the addresses can be proper Padel Loop ones. Forgot Password is built and ready, but it can't be relied on until this is done, because Supabase's built-in sender only allows 2 emails an hour across the whole app. Steps:
  1. Own the Padel Loop web address (domain).
  2. Set up the mailboxes people will write to, such as hello@ and support@.
  3. Create an account with an email sending service. Recommended: Resend, whose free plan covers 3,000 emails a month and 100 a day.
  4. Add that service's records to the domain's settings, which proves the emails really come from Padel Loop.
  5. In Supabase, under Authentication, turn on custom SMTP and paste in the service's details. Sender name: Padel Loop.
  6. In Supabase's rate limits, raise the email limit, which starts at around 30 an hour once custom SMTP is on.
  7. Turn off link and click tracking in the sending service, because it can break reset links.
  8. Reword the reset email in Supabase so it sounds like Padel Loop.
  9. Check the Privacy Policy mentions the sending service and uses the new contact address.
  10. Send a real password reset to an iPhone and a Gmail address, and follow the link all the way through.
- [ ] **Add the reset page to Supabase's allowed addresses.** In Authentication, under URL Configuration, add `https://padel-loop-one.vercel.app/reset-password` to Redirect URLs. If the app moves to its own domain, add that address too and update Site URL. Without this, the link in the reset email won't return to the reset page.
- [ ] **Check the new design on a real iPhone.** Screenshots can't prove the status bar, glass effects, keyboard in chat, date and time pickers, or animations. On a slow connection, also check that tapping a game shows its loading screen straight away. Chrome on the development computer holds back the data these screens use, even from a test server unrelated to the app, so this can't be checked there.
- [ ] **Check the top-of-screen fade on a real iPhone.** On longer screens, content slides under the time and battery with nothing to soften it. If it looks wrong on a real phone, add a soft fade at the top of every screen.
- [ ] **Test a real account deletion with a throwaway account.** Create an account, join a game, then delete it from Settings and check the login, profile and chat messages are gone. So far this has only been tested against a stand-in database.

- [x] **Put the draft Terms and Privacy Policy into the app.** *Done 2026-11-29: full drafts are live in `content/terms.md` and `content/privacy.md`, marked DRAFT at the top.*
- [ ] **Fill the blanks in the Terms and Privacy Policy and have them checked.** Search both files for `[` to find every blank: company name, company number, registered address, contact email, the email service, the Supabase region, and how long Sentry and PostHog keep records. Then have the wording checked by a solicitor and remove the DRAFT line. When the text changes, update the "Last updated" date in each file and the matching version in `src/app/terms-acceptance.ts`, which records who agreed to which version. The Privacy Policy should also name every service that handles people's data; it currently lists only PostHog and Sentry, and the email service will need adding.
- [ ] **Put the real contact email on the Support page.** The page at `/support` says **[CONTACT EMAIL — TO ADD]** where the address should be. Once the support@ mailbox exists (see the email service job above), open `content/support.md`, replace that placeholder with the real address written as `[support@yourdomain](mailto:support@yourdomain)` so it can be tapped, and push. No code needs touching.
- [ ] **Privacy policy URL and support URL for the App Store listing.** Apple asks for both. The privacy policy is already public at `/privacy`, but can't be submitted until the placeholder is replaced. The support page is public at `/support`, but can't be submitted until it has the real contact email.

## Launch prep checks (2026-11-29)

- [x] **Wording sweep.** No Spanish or old peña wording is left anywhere a player can see it; the one leftover was in a code comment.
- [x] **Empty screens and errors.** Every list screen already had a friendly empty message and a separate "couldn't load" message with Try Again. Added: an "You're offline" strip on every screen, a catch-all error page, and connection advice on the common "Couldn't…" messages.
- [x] **Form messages.** Sign-up and log-in now explain a missing name, a mistyped email, a short password, an email that already has an account, and too many tries, inside the app instead of the phone's pop-ups. Create Game says exactly which field is missing. Edit Profile refuses a blank name and explains a file that isn't a photo or is too big.
- [x] **Accessibility.** Every icon-only button and every text field already had a label for screen readers. The small pills, filter chips, search buttons, Join and the chat Report link now catch taps in a 44-point area (Apple's minimum) without looking any different. Text contrast passes the standard 4.5 to 1 everywhere in light and dark mode; the one miss, grey placeholder text in search boxes, is now slightly darker.
- [x] **Security check (report only).** See `docs/security-check.md`. Every table whose rules are in the repo is properly locked down. Six tables were made by hand in the dashboard (profiles, games, game_players, messages, connections, notifications) plus photo storage, so their rules can only be confirmed on the live database.
- [ ] **Run the read-only security check.** Paste `docs/security-check-readonly.sql` into the Supabase SQL editor, run it (it changes nothing), and send the results to Claude to confirm the six dashboard-made tables.
- [x] **"What data we collect" list for Apple's privacy questions.** See `docs/app-privacy-answers.md`: what to tick, what each is used for, and no tracking.
- [x] **App Store description, subtitle, keywords and demo-account plan.** See `docs/app-store-listing.md`. Still to fill in: the company domain for the demo accounts and the App Review contact.
- [x] **List unused code and files.** See `docs/unused-code.md`. Nothing deleted: ten pieces of old code and five starter-template pictures are safe to remove when you say so.

## Getting into the App Store

Padel Loop is a web app today. To be in the App Store it has to be wrapped as an iPhone app and sent to Apple. Do these roughly in this order. Jobs marked **🏢 needs company number** can't start until the Ltd company is registered.

- [ ] **🏢 Get a D-U-N-S number for the company.** A free ID from Dun & Bradstreet that Apple uses to check a company is real. Apply at Apple's D-U-N-S lookup page with the company's registered name, number and address. Allow up to 2 weeks.
- [ ] **🏢 Join the Apple Developer Program as an organisation.** €99 a year. Needs the D-U-N-S number, a company website, and the owner's Apple ID with two-factor sign-in on. Signing up as a company (not an individual) makes the store show "Padel Loop Ltd" as the seller. Apple's check can take a few days.
- [ ] **Wrap the web app as an iPhone app.** *Prepared 2026-11-29 on branch `prep/03-iphone-wrapping`: Capacitor is set up and the `ios/` project has the icon, launch screen and permission messages. The rest needs a Mac: follow `docs/iphone-app-mac-guide.md`.* Recommended: Capacitor, a free tool that puts the existing app inside a real iPhone app shell, so the screens stay the same code. Apple refuses apps that are only a website in a frame, so the wrapped app must also use at least one phone feature such as push notifications, and it must work smoothly offline-to-online (clear "no connection" messages are already built).
- [ ] **Add push notifications.** Today notifications only show inside the app. Real alerts on the lock screen ("A spot opened up", "Your game is full") need Apple's push service set up in the developer account, a key added to the app's server side, and a "Turn on notifications?" prompt at a sensible moment, not on first open. Needs the developer account above, so it waits on the company number too.
- [ ] **Build the app on a Mac with Xcode.** Apple only accepts apps built with Xcode, which only runs on a Mac. Options: borrow or buy a Mac, rent one online (for example MacinCloud, about €25 a month), or use a cloud build service. Also needs the app icon at every size Apple asks for (the master is `public/icons/padel-loop-icon.svg`).
- [ ] **Test with TestFlight.** Apple's free beta app. Upload a build from Xcode, then invite friends by email to install it on their own iPhones before it's public. Needs the developer account.
- [ ] **Fill in the store listing in App Store Connect.** Name, subtitle, description, keywords, screenshots (6.9-inch and 6.5-inch iPhone sizes), the privacy answers, age rating, the Privacy Policy and Support links, and a demo account for Apple's reviewers. Drafts are in `docs/app-store-listing.md` and `docs/app-privacy-answers.md`. The Privacy Policy and Support links can't go in until the placeholders on those pages are replaced (see the jobs above).
- [x] **Report and block (Apple rule 1.2).** *Checked 2026-11-29: players can already report a player from their profile or any chat message, and block anyone (their messages disappear for you). Added: admins can now remove a reported message and suspend a player from the Reports page (`/admin/reports`), once `20261129130000_moderation.sql` is run. Apple expects reports to be dealt with within 24 hours, so someone needs to check that page daily after launch.*
- [ ] **Make game links open in the iPhone app.** Built on branch `prep/07-share-game`. Once the app exists: add `APPLE_TEAM_ID` (the developer team's 10-character ID) in Vercel's settings, and in Xcode add the **Associated Domains** capability with `applinks:padel-loop-one.vercel.app` (and the custom domain later). Then a tapped game link opens the app if it's installed, and Safari if not.
- [ ] **Submit for review.** Apple usually replies within 1 to 3 days. If it's rejected, the message says why; fix it and resubmit.

## After launch

- [x] **Make the Leaderboard count every match.** Supabase normally returns at most 1,000 rows per request, and each match uses 4 rows, so counts could come up short after about 250 confirmed matches. *Done: the Leaderboard now reads every page of players and results (`src/lib/fetchAll.ts`).*
- [x] **Let Discover page through more than 200 games.** Discover loaded only the 200 soonest upcoming games. *Done: Discover now reads every upcoming game, page by page, and looks up players 100 games at a time.*
- [x] **Decide how guest and 2-player games record results.** *Decided 2026-11-29: they're recorded and show in history, but don't count towards ratings or the Leaderboard. Built; switches on once `20261129120000_unrated_results.sql` is run (see MIGRATIONS_PENDING.md). They still count in a profile's Played and Won.*
