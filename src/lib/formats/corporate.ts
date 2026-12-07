// Corporate social nights: a company's team night, branded with its name and
// (if given) its logo. The database rules are in
// supabase/migrations/20261207120000_corporate_events.sql.

/** "Acme Team Social, powered by Padel Loop" */
export function corporateLine(companyName: string): string {
  return `${companyName.trim()} Team Social, powered by Padel Loop`;
}

/** The same limit as profile photos. */
export const LOGO_MAX_BYTES = 5 * 1024 * 1024;
/** Logos need sharp edges and see-through backgrounds: no phone-photo formats. */
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
const EXT: Record<(typeof LOGO_TYPES)[number], string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Null if the file can be used as a logo, otherwise what's wrong in plain words. */
export function checkLogoFile(file: { type: string; size: number }): string | null {
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return "Choose the logo as a PNG, JPEG or WebP picture.";
  if (file.size > LOGO_MAX_BYTES) return "That logo is too big. Choose one under 5 MB.";
  return null;
}

/** Where a logo is stored: the organiser's own folder, a name nobody else uses. */
export function logoPath(userId: string, type: string, time: number, random: string): string {
  const ext = EXT[type as (typeof LOGO_TYPES)[number]] ?? "png";
  return `${userId}/logo-${time}-${random.replace(/[^A-Za-z0-9]/g, "").slice(0, 12)}.${ext}`;
}
