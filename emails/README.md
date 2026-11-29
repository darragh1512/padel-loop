# Padel Loop emails

Three branded emails, ready for when the email service is set up (see "Set up
an email service" in `LAUNCH_CHECKLIST.md`). Each is a single HTML file built
the old-fashioned way (tables and inline styles), because that's what displays
reliably in Gmail, Outlook and Apple Mail. Previews: `emails/previews/`.

| File | When it's sent | Who sends it |
|---|---|---|
| `confirm-signup.html` | Only if email confirmation is switched on in Supabase (it's off today: new players are signed in straight away) | Supabase |
| `reset-password.html` | Forgot Password | Supabase |
| `welcome.html` | Straight after sign-up | The app (`src/app/api/email/welcome`) |

## Putting the Supabase ones in place

Supabase → **Authentication → Email Templates**:

1. **Reset Password:** Subject `Reset your Padel Loop password`. Paste the whole
   of `reset-password.html` into the message box. Save.
2. **Confirm signup:** Subject `Confirm your email for Padel Loop`. Paste
   `confirm-signup.html`. Save. (Only used if you switch confirmation on.)

`{{ .ConfirmationURL }}` in the files is filled in by Supabase with the real
link; leave it exactly as it is.

## Switching on the welcome email

Add two settings in Vercel (Project → Settings → Environment Variables):

- `RESEND_API_KEY`: from resend.com, once the domain is verified there.
- `EMAIL_FROM`: for example `Padel Loop <hello@padelloop.ie>`.

Until both are set, sign-up works as normal and no welcome email is sent.

## Before going live

Fill in the company name and registered address at the bottom of each file
(search for `[`), and send yourself a real copy of each to check it on an
iPhone and in Gmail.
