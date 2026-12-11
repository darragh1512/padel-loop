# Go-live 1: checklist

Prepared 7 December 2026. Follow it when you're ready, in order, ticking each
box as you go.

> **11 December 2026: the owner changed the plan.** Go-live 1 and go-live 2
> were done together: the backup, then **all twelve** database changes (not
> just 1 and 2), then the **whole formats version** published to `main`
> (`0685aeb`), not only the overnight branch. Claude ran the database changes
> from the command line with the owner's permission for that day only. The
> domain (Part 2) is LATER. Email (Part 1) and the phone check (Part 7) are
> still to do.

**What go-live 1 is:**
- the 0 to 7 levels
- the 24 venues, with "near you"
- the redesigned screens from the overnight build (branch
  `overnight/2026-12-06`)
- emails coming from padelloop.ie
- padelloop.ie showing the app

**What it is not:** the Social and Competitive modes, the court wall, the
switch and the 48-hour rule. Those are on `features/2026-12-06-formats` and
wait for **go-live 2**, together with database changes 11 and 12.

**Checked on 7 December:** the overnight branch builds and passes all its
tests on its own, without the formats branch:
- type check and lint: pass
- unit tests: 24 of 24
- database tests: all pass, including the levels and venues changes
- screen tests: 47 of 47

**Who does what:** **You** do anything that needs a login: Supabase, Vercel,
Resend and your domain's DNS page. **Claude** does anything run on this
computer: backups, checks, the merge and the publish. Claude only publishes
when you say so on the day.

**Passwords:** you type them yourself, straight into the website or the
terminal prompt that asks. Never paste one into the chat or into a file.

---

## Before the day

- [ ] **Have everything on the "What you need" list** at the bottom of this
  file.
- [ ] **Optional: check the 24 venue map pins** (NEXT-STEPS.md on the
  overnight branch, item 1). They're placed to within about 1 km.
  - **Who:** you. **Time:** 20 minutes.
  - **Undo:** not needed. Tell Claude any pin that's wrong and it fixes the
    file before the venues change.

---

## Part 1. Email from padelloop.ie (Resend + Supabase)

You can do this on any day before the rest, because the DNS records can take
a while to be accepted. Detailed screens for each step are in the overnight
branch's PROGRESS.md, under "Email: Resend with padelloop.ie". The live app
keeps working the whole time.

- [ ] **1.1 Sign up to Resend and add the sending address.**
  1. Go to resend.com and sign up, using the email you'll keep for the
     business.
  2. Go to **Domains** → **Add Domain**, type `send.padelloop.ie`, and choose
     the Ireland region if it's offered.
  3. Leave Resend's table of DNS records open for the next step.
  - **Who:** you. **Time:** 10 minutes.
  - **Undo:** delete the domain in Resend. Nothing else has changed yet.
- [ ] **1.2 Add Resend's records to padelloop.ie's DNS.**
  1. **First, take a screenshot of the DNS page as it is now**, so you can
     put everything back.
  2. Add each row from Resend's table exactly: same type, name and value.
     Use the copy buttons.
  3. In Resend, press **Verify DNS Records**. It's often green within 15
     minutes, but it can take up to 72 hours.
  - **Who:** you. **Time:** 10 minutes, plus the wait.
  - **Undo:** delete the records you added. These are new records on `send`
    and `resend._domainkey`, so nothing else is affected.
- [ ] **1.3 In Resend, turn off Click Tracking and Open Tracking** (your
  domain → **Configuration**). If tracking is on, it rewrites links, which
  breaks the password-reset link.
  - **Who:** you. **Time:** 1 minute.
  - **Undo:** switch them back on. Not recommended.
- [ ] **1.4 Make a Resend key for Supabase.**
  1. Go to **API Keys** → **Create**.
  2. Name it `supabase-smtp`, choose **Sending access**, and choose the
     domain `send.padelloop.ie`.
  3. Paste it straight into step 1.5. It's shown only once. Never put it in
     the chat or a file.
  - **Who:** you. **Time:** 2 minutes.
  - **Undo:** delete the key in Resend.
- [ ] **1.5 Supabase: switch on custom email (SMTP).**
  1. Go to Supabase → **Authentication** → **Emails** → **SMTP Settings** →
     **Enable Custom SMTP**.
  2. Fill in:
     - sender `hello@send.padelloop.ie`
     - name `Padel Loop`
     - host `smtp.resend.com`
     - port `465`
     - username `resend`
     - password: the key from 1.4
  3. Press **Save**. (Or use Resend → **Integrations** → **Supabase**, which
     fills these in for you.)
  - **Who:** you. **Time:** 5 minutes.
  - **Undo:** switch **Enable Custom SMTP** off. Supabase goes back to its
    own test sender at once.
- [ ] **1.6 Supabase: raise the email limit.** Go to **Authentication** →
  **Rate Limits** and set the email limit to **100 an hour**.
  - **Who:** you. **Time:** 2 minutes.
  - **Undo:** set it back to 30.
- [ ] **1.7 Supabase: paste in the email templates.**
  1. Before pasting, ask Claude to fill the company name and address at the
     bottom of `emails/reset-password.html` and `emails/confirm-signup.html`.
  2. Go to **Authentication** → **Email Templates** and paste them in, as
     `emails/README.md` describes.
  - **Who:** Claude fills the blanks; you paste. **Time:** 10 minutes.
  - **Undo:** each template has a **Reset to default** button.
- [ ] **1.8 Supabase: allow the reset page.** Go to **Authentication** →
  **URL Configuration** → **Redirect URLs** and add
  `https://padel-loop-one.vercel.app/reset-password`. The padelloop.ie ones
  come in Part 2.
  - **Who:** you. **Time:** 2 minutes.
  - **Undo:** remove the line.
- [ ] **1.9 Switch on the welcome email.**
  1. In Resend, make a **second** Sending-access key.
  2. In Vercel → **Settings** → **Environment Variables**, add:
     - `RESEND_API_KEY`: that second key
     - `EMAIL_FROM`: `Padel Loop <hello@send.padelloop.ie>`
  3. It takes effect at the next publish (Part 6), so there's no need to
     redeploy now.
  - **Who:** you. **Time:** 5 minutes.
  - **Undo:** delete the two settings. The app then simply doesn't send the
    welcome email.
- [ ] **1.10 Test it.** On your phone, use **Forgot Password** on the live
  app with a Gmail address, then with an iCloud address. The email should
  arrive within a minute, from "Padel Loop", and its link should open
  "choose a new password". If it doesn't arrive, Resend → **Emails** shows
  why.
  - **Who:** you, and Claude helps if it fails. **Time:** 10 minutes.
  - **Undo:** if it's broken, switch custom SMTP off (1.5) and tell Claude.

---

## Part 2. Connect padelloop.ie to Vercel: LATER (not done)

**Later:** on 11 December 2026 the owner decided not to point padelloop.ie at
the app yet. Go-live 1 goes ahead on padel-loop-one.vercel.app. Steps 2.1 to
2.4 stay unticked until then.

You can do this any day too. The current address
(padel-loop-one.vercel.app) keeps working throughout. Detailed screens are in
the overnight branch's PROGRESS.md, under "Pointing padelloop.ie at the app".

- [ ] **2.1 In Vercel: add the domain.**
  1. Go to the padel-loop project → **Settings** → **Domains** → add
     `padelloop.ie`.
  2. Say yes when Vercel offers to add `www` and redirect it.
  3. Note the records it asks for: usually an **A** record on `@` and a
     **CNAME** on `www`. Use Vercel's values, not ones from a guide.
  - **Who:** you. **Time:** 5 minutes.
  - **Undo:** remove the domain in Vercel.
- [ ] **2.2 At the DNS page: point the domain.**
  1. Using your screenshot from 1.2 as the "before", remove any existing
     **A**/**AAAA** record on `@` (often a "parked" page) and any record on
     `www`.
  2. Add Vercel's two records.
  3. Don't touch the Resend records.
  - **Who:** you. **Time:** 5 minutes.
  - **Undo:** remove Vercel's records and put back the old ones from your
    screenshot.
- [ ] **2.3 Wait for Vercel to say Valid Configuration.** This takes minutes
  to a few hours, and Vercel adds the padlock (HTTPS) itself. Then check:
  - `https://padelloop.ie` shows the landing page
  - `https://padelloop.ie/discover` shows the app
  - **Who:** you. **Time:** the wait, plus 2 minutes.
  - **Undo:** as 2.2.
- [ ] **2.4 Tell the app and Supabase the new address.**
  1. In Vercel → **Environment Variables**, add `NEXT_PUBLIC_SITE_URL` =
     `https://padelloop.ie`. It takes effect at the next publish.
  2. In Supabase → **Authentication** → **URL Configuration**:
     - set **Site URL** to `https://padelloop.ie`
     - add `https://padelloop.ie/reset-password` and
       `https://www.padelloop.ie/reset-password` to **Redirect URLs**
     - keep the vercel.app ones
  - **Who:** you. **Time:** 5 minutes.
  - **Undo:** set Site URL back to `https://padel-loop-one.vercel.app` and
    delete the setting in Vercel.

Leave the iPhone and Android app links alone for now. LAUNCH_CHECKLIST.md
covers switching them before the App Store.

---

## The go-live sitting (Parts 3 to 7, about 1½ hours, in one go)

Do these together, without a long break between the database changes and the
publish. Pick a quiet hour, such as a weekday morning. The live app keeps
working between steps: the old app copes with the new database.

## Part 3. Take a backup

*Done 11 December: `Desktop/padel-loop-backups/2026-12-11_golive2`, three files, row counts the same as 6 December.*

- [x] **3.1 Back up the live database.**
  1. Ask Claude to "take a backup of the live database like the 29 November
     one". It **only reads**.
  2. If the terminal asks for the **database password**, type it there
     yourself. Never type it in the chat.
  3. The backup goes in the project's own `backups/` folder (git ignores it,
     and it stays off your Desktop), in a dated folder such as
     `backups/2026-12-14_1000/`.
  4. Your earlier backups stay where they are, in
     `Desktop\padel-loop-backups\`. Nothing is moved or deleted.
  - **Who:** Claude, with you typing the password if asked. **Time:** 10
    minutes.
  - **Undo:** not needed, since a backup changes nothing.
- [x] **3.2 Check the backup.** Claude confirms three files (`roles.sql`,
  `schema.sql`, `data.sql`) and that `data.sql` isn't tiny. The last one, on
  6 December, was about 53 KB. **Don't continue without this.** If your
  Supabase plan has daily backups (**Database** → **Backups**), also check
  there's one from today.
  - **Who:** Claude checks; you look at Supabase. **Time:** 2 minutes.
  - **Undo:** not needed.

## Part 4. The levels change (database change 1 of 2)

*Done 11 December by Claude; check: 1 of 1 players has a level, 6 of 6 games have a range, marker dated 11 December. (The marker's column is `done_at`, not `value`.)*

- [x] **4.1 Run it.**
  1. Go to Supabase → **SQL Editor** → **New query**.
  2. Paste the whole of `supabase/migrations/20261206100000_levels_0_to_7.sql`.
     Claude can open it for you to copy.
  3. Press **Run** and expect "Success. No rows returned".
  4. If you see **STOPPED, nothing changed**, then nothing changed. Send the
     message to Claude and stop there.
  - **Who:** you. **Time:** 5 minutes.
  - **Undo:** run `supabase/undo/20261206100000_levels_0_to_7.undo.sql` the
    same way (after the venues undo, if you've run venues too). It puts the
    old ratings back and keeps the new columns, so nothing is lost.
- [x] **4.2 Check it.** Claude gives you the three check queries from the
  overnight branch's PROGRESS.md ("Apply the levels change"). Expect:
  - almost every player has a level
  - every game has a range
  - a date on the conversion marker
  - **Who:** you run them; Claude reads the answers with you. **Time:** 5
    minutes.
  - **Undo:** as 4.1.

## Part 5. The venues change (database change 2 of 2)

*Done 11 December; check: 24 venues, 1 game linked.*

- [x] **5.1 Run it.** The same steps as 4.1, with
  `supabase/migrations/20261206110000_venues.sql`. It checks that the levels
  change is in and stops if it isn't.
  - **Who:** you. **Time:** 5 minutes.
  - **Undo:** run `supabase/undo/20261206110000_venues.undo.sql`.
- [x] **5.2 Check it.** `select count(*) from venues;` should give **24**,
  and some games should be linked to a venue.
  - **Who:** you, with Claude. **Time:** 2 minutes.
  - **Undo:** as 5.1.

## Part 6. Merge the overnight branch, and only that branch

*Done differently on 11 December, by the owner's decision: the whole formats version went to `main` (`0685aeb`), after database changes 3 to 12 were also applied. Vercel showed Ready on padel-loop-one.vercel.app.*

- [x] **6.1 Say "publish go-live 1 now" to Claude.**
  1. Claude moves `main` forward to the overnight branch. It's a
     fast-forward, because `main` has nothing the overnight branch lacks, so
     nothing needs combining.
  2. Claude does this without switching this folder off the branch you're
     on, so this file stays open.
  3. Claude then pushes `main`, and Vercel publishes within about a minute.
  4. **The formats branch is not merged.** Neither are 11 and 12.
  - **Who:** Claude, on your word. **Time:** 5 minutes, plus a couple of
    minutes for Vercel.
  - **Undo:** in Vercel → **Deployments**, pick the one before today → **⋯**
    → **Promote** (or **Instant Rollback**). The old version is back in
    seconds, and the database changes can stay, because the old app works
    with them. Claude then tidies `main` with you.
- [x] **6.2 Watch the publish finish.** In Vercel → **Deployments**, the top
  one turns **Ready**. If it says **Error**, the old version stays live.
  Tell Claude.
  - **Who:** you. **Time:** 2 minutes.
  - **Undo:** not needed; a failed publish changes nothing.

## Part 7. Check it on a phone

- [ ] **7.1 Do these checks on your phone**, on mobile data, at
  `https://padelloop.ie` (or the vercel.app address if Part 2 isn't done):
  1. The front page shows the landing page, and `/discover` shows the app.
  2. Log in. Your **profile shows a level** (0 to 7) and a reliability bar.
  3. **Discover** lists games with level ranges and offers **Use My
     Location**.
  4. `/venues/house-of-padel` opens, with its details and open games.
  5. Open a game you're in. It shows levels, not the old ratings.
  6. Log out → **Forgot Password**. The email arrives from Padel Loop and
     its link works.
  7. Sign up a test account with a spare email. The **welcome email**
     arrives.
  8. Share a game's link to yourself in WhatsApp. The preview picture shows.
  - **Who:** you, with Claude on hand. **Time:** 20 minutes.
  - **Undo:** if anything is badly wrong, roll back as in 6.1 and tell
    Claude what you saw.
- [ ] **7.2 Tidy the records.** Claude does these and commits them:
  - moves database changes 1 and 2 to **Applied** in MIGRATIONS_PENDING.md,
    with the date
  - ticks LAUNCH_CHECKLIST.md
  - notes the backup's folder

  Changes **11 and 12 stay in Pending for go-live 2.**
  - **Who:** Claude. **Time:** 5 minutes.
  - **Undo:** not needed.

---

## What you need

Get these ready beforehand, so there's no hunting on the day. **Never write
a password down in this project or in a chat;** a password manager is the
right place.

### To buy or sign up for
- **Resend** (sign up, free). The free plan covers launch: roughly 100 emails
  a day and 3,000 a month. Check the current numbers on its pricing page.
  It's paid only if you outgrow that.
- **Probably worth paying for, but not needed for go-live 1:**
  - **Vercel Pro** (about $20 a month): Vercel's free Hobby plan is meant
    for non-commercial projects, and Padel Loop is now a company's product.
  - **Supabase Pro** (about $25 a month): it adds daily backups and stops
    the database pausing when it's quiet.

  Check both prices on their own pages, since they change. You need a bank
  card for either.
- **Mailboxes for hello@ and support@padelloop.ie** (optional for go-live 1).
  These are for receiving replies, from your domain company's email
  forwarding or Google Workspace. Go-live 1 only *sends* email (from
  `send.padelloop.ie`), so this can wait.

### Logins to have working (with any two-factor phone or app to hand)
- **Supabase:** the dashboard, for SQL Editor, Authentication and Backups.
- **Vercel:** the padel-loop project.
- **Your domain company,** where padelloop.ie was bought, with access to its
  **DNS settings**. If someone else manages the DNS, get them on hand or have
  the access passed to you.
- **Resend:** the account you'll create.
- **GitHub:** nothing to do. This computer already published on 29 November,
  so Claude can push from here.

### Things to have to hand
- **The database password**, for the backup if the terminal asks for it.
  You type it yourself. If you've lost it, tell Claude first: resetting it is
  possible, but there's one thing to check before doing it.
- **The company's registered name and address,** for the bottom of the
  emails. If the company number has arrived, have it too (it's needed for the
  legal pages, though not for go-live 1).
- **A phone, and two email addresses** you can open on it (one Gmail, one
  iCloud), plus a spare address for a test sign-up.
- **About 1½ hours in one sitting** for Parts 3 to 7, and a few minutes on an
  earlier day for Parts 1 and 2 (they involve waiting for DNS).
