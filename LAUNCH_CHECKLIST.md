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

- [ ] **Replace the placeholder Terms and Privacy Policy with real ones.** Both pages currently say "PLACEHOLDER" at the top, and people tick a box agreeing to them at sign-up. Drafts exist and are waiting on the company number and a contact email. Have the real wording checked by a solicitor. When the text changes, update the "Last updated" date in each file and the matching version in `src/app/terms-acceptance.ts`, which records who agreed to which version. The Privacy Policy should also name every service that handles people's data; it currently lists only PostHog and Sentry, and the email service will need adding.
- [ ] **Put the real contact email on the Support page.** The page at `/support` says **[CONTACT EMAIL — TO ADD]** where the address should be. Once the support@ mailbox exists (see the email service job above), open `content/support.md`, replace that placeholder with the real address written as `[support@yourdomain](mailto:support@yourdomain)` so it can be tapped, and push. No code needs touching.
- [ ] **Privacy policy URL and support URL for the App Store listing.** Apple asks for both. The privacy policy is already public at `/privacy`, but can't be submitted until the placeholder is replaced. The support page is public at `/support`, but can't be submitted until it has the real contact email.

## After launch

- [x] **Make the Leaderboard count every match.** Supabase normally returns at most 1,000 rows per request, and each match uses 4 rows, so counts could come up short after about 250 confirmed matches. *Done: the Leaderboard now reads every page of players and results (`src/lib/fetchAll.ts`).*
- [x] **Let Discover page through more than 200 games.** Discover loaded only the 200 soonest upcoming games. *Done: Discover now reads every upcoming game, page by page, and looks up players 100 games at a time.*
- [x] **Decide how guest and 2-player games record results.** *Decided 2026-11-29: they're recorded and show in history, but don't count towards ratings or the Leaderboard. Built; switches on once `20261129120000_unrated_results.sql` is run (see MIGRATIONS_PENDING.md). They still count in a profile's Played and Won.*
