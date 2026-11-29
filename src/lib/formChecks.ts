// Checks for the sign-up and log-in forms, and plain-English versions of the
// sign-in service's error messages. The forms check here first, so a missing or
// wrong field is explained inside the app, not by the phone's own pop-up.

export const MIN_PASSWORD = 6; // matches the Supabase project's setting

// A sensible shape, not a full check: something@something.something, no spaces.
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

// The first problem with what was typed, or null when it's fine to send.
export function checkEmail(value: string): string | null {
  if (value.trim() === "") return "Enter your email address.";
  if (!looksLikeEmail(value)) return "That email address doesn’t look right. Check for typos.";
  return null;
}

type AuthErrorLike = { code?: string; message?: string; status?: number } | null | undefined;

// Turns the sign-in service's errors into sentences a player can act on.
export function authErrorText(error: AuthErrorLike, fallback: string): string {
  if (!error) return fallback;
  const code = error.code ?? "";
  const message = error.message ?? "";

  if (code === "invalid_credentials") return "That email or password isn’t right.";
  if (code === "user_already_exists" || code === "email_exists" || /already registered/i.test(message)) {
    return "There’s already an account with that email. Log in instead, or use Forgot Password.";
  }
  if (code === "weak_password" || /password should be/i.test(message)) {
    return `Choose a longer password: at least ${MIN_PASSWORD} characters.`;
  }
  if (code === "email_address_invalid" || /invalid format|validate email/i.test(message)) {
    return "That email address doesn’t look right. Check for typos.";
  }
  if (code === "email_not_confirmed") return "Confirm your email address first, using the link we sent you.";
  if (code.startsWith("over_") || error.status === 429) {
    return "Too many tries in a short time. Wait a few minutes and try again.";
  }
  if (error.status === 0 || /fetch|network|load failed/i.test(message)) {
    return "Couldn’t reach Padel Loop. Check your connection and try again.";
  }
  return fallback;
}
