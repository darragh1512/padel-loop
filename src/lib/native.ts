// Is Padel Loop running inside the iPhone app (rather than in Safari)?
//
// The iPhone app (made with Capacitor, see capacitor.config.ts) opens the same
// website, and adds `window.Capacitor` so the site can reach the phone's own
// features. Everything here is safe to call in a normal browser: it just
// answers "no" there.

type CapacitorGlobal = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
};

// "ios", "android", or "web" in a browser.
export function nativePlatform(): "ios" | "android" | "web" {
  if (typeof window === "undefined") return "web";
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  const p = cap?.getPlatform?.();
  return p === "ios" || p === "android" ? p : "web";
}

export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  return cap?.isNativePlatform?.() === true;
}

// Opens the iPhone's own share sheet from inside the app. Returns false when
// that isn't possible, so the caller can fall back to the browser's way.
export async function nativeShare(options: { title: string; text: string; url: string }): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const { Share } = await import("@capacitor/share");
    await Share.share({ ...options, dialogTitle: options.title });
    return true;
  } catch (err) {
    // Backing out of the sheet isn't a failure.
    if (err instanceof Error && /cancel/i.test(err.message)) return true;
    return false;
  }
}
