// Push notifications on the iPhone app: asking permission, saving the phone's
// code so the server can reach it, and opening the right screen when an alert
// is tapped. In a normal browser every function here quietly does nothing:
// web players keep the in-app bell only.

import { isNativeApp, nativePlatform } from "@/lib/native";
import { supabase } from "@/lib/supabaseClient";

export type PushPermission = "granted" | "denied" | "prompt" | "unsupported";

const ASKED_KEY = "padel-loop:push-asked";
const TOKEN_KEY = "padel-loop:push-token";

async function plugin() {
  return (await import("@capacitor/push-notifications")).PushNotifications;
}

// Android needs Google's Firebase set up (google-services.json) before push can
// work, and the app crashes if it tries without it. So push stays off on
// Android until NEXT_PUBLIC_ANDROID_PUSH is set to "on". See
// docs/android-app-guide.md.
function pushAvailable(): boolean {
  if (!isNativeApp()) return false;
  return nativePlatform() !== "android" || process.env.NEXT_PUBLIC_ANDROID_PUSH === "on";
}

export async function pushPermission(): Promise<PushPermission> {
  if (!pushAvailable()) return "unsupported";
  try {
    const { receive } = await (await plugin()).checkPermissions();
    return receive === "granted" ? "granted" : receive === "denied" ? "denied" : "prompt";
  } catch {
    return "unsupported";
  }
}

// Has the app already asked (with its own prompt) on this phone?
export function alreadyAsked(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === "1";
  } catch {
    return true; // can't remember, so don't nag
  }
}
export function rememberAsked() {
  try {
    localStorage.setItem(ASKED_KEY, "1");
  } catch {}
}

// Shows iPhone's own "Allow notifications?" question, then registers.
export async function turnOnPush(): Promise<PushPermission> {
  if (!pushAvailable()) return "unsupported";
  rememberAsked();
  const push = await plugin();
  const { receive } = await push.requestPermissions();
  if (receive !== "granted") return receive === "denied" ? "denied" : "prompt";
  await push.register();
  return "granted";
}

// Called once when the app opens: listens for the phone's code and for taps.
// `open` moves the app to a screen.
let listening = false;
export async function startPushListeners(open: (url: string) => void) {
  if (!pushAvailable() || listening) return;
  listening = true;
  const push = await plugin();
  await push.addListener("registration", async ({ value }) => {
    try {
      localStorage.setItem(TOKEN_KEY, value);
    } catch {}
    const { error } = await supabase.rpc("register_device_token", { p_token: value, p_platform: nativePlatform() === "android" ? "android" : "ios" });
    if (error) console.error("Could not save this iPhone for notifications:", error.message);
  });
  await push.addListener("registrationError", (err) => {
    console.error("iPhone didn't give a notification code:", err.error);
  });
  await push.addListener("pushNotificationActionPerformed", ({ notification }) => {
    const url = (notification.data as { url?: string } | undefined)?.url;
    // Only addresses inside the app, never an outside link.
    if (url && url.startsWith("/") && !url.startsWith("//")) open(url);
  });
  // Already allowed on an earlier visit: re-register so the server has the
  // current code (Apple can change it).
  if ((await pushPermission()) === "granted") await push.register();
}

// On log-out, this phone stops getting the old account's alerts.
export async function forgetThisPhone() {
  if (!isNativeApp()) return;
  let token: string | null = null;
  try {
    token = localStorage.getItem(TOKEN_KEY);
  } catch {}
  if (token) await supabase.rpc("unregister_device_token", { p_token: token });
}
