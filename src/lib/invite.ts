// Personal invite links: padelloop/invite/<player id>.
//
// A friend who opens one and then signs up (or logs in) is connected with the
// person who invited them, automatically. The link carries only the inviter's
// player id, which is already public on their profile address; nothing is
// tracked or minted.

import { connect, areConnected } from "@/app/connections";
import { capture } from "@/lib/analytics";
import { supabase } from "@/lib/supabaseClient";
import { nativeShareIfAvailable } from "@/lib/shareSheet";

const KEY = "padel-loop:invited-by";

export function inviteUrl(userId: string): string {
  return `${window.location.origin}/invite/${userId}`;
}

// Remembered on this phone while the friend signs up, so it survives the trip
// through the sign-up form.
export function rememberInviter(userId: string) {
  try {
    localStorage.setItem(KEY, userId);
  } catch {}
}

function takeInviter(): string | null {
  try {
    const id = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    return id;
  } catch {
    return null;
  }
}

// After sign-up or log-in: connect with whoever invited them, once. A failure
// never gets in the way of signing in.
export async function connectWithInviter(myId: string): Promise<void> {
  const inviter = takeInviter();
  if (!inviter || inviter === myId || !/^[0-9a-f-]{36}$/i.test(inviter)) return;
  try {
    if (await areConnected(myId, inviter)) return;
    const result = await connect(myId, inviter);
    if ("ok" in result) {
      capture("invite_accepted", {});
      // For the founder dashboard. Never stops anything if it fails.
      void supabase.from("invite_events").insert({ kind: "accepted", inviter_id: inviter, invitee_id: myId }).then(() => {}, () => {});
    }
  } catch {}
}

// The share sheet (or copying the link) from the inviter's profile.
export async function shareInvite(userId: string): Promise<"shared" | "copied" | { url: string }> {
  const url = inviteUrl(userId);
  const text = "Join me on Padel Loop to find padel games at our level.";
  capture("invite_shared", {});
  void supabase.from("invite_events").insert({ kind: "sent", inviter_id: userId }).then(() => {}, () => {});
  if (await nativeShareIfAvailable({ title: "Join me on Padel Loop", text, url })) return "shared";
  try {
    // Some browsers never answer a copy request when the page isn't in focus,
    // so give up after a moment and show the link instead.
    await Promise.race([
      navigator.clipboard.writeText(url),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timed out")), 1500)),
    ]);
    return "copied";
  } catch {
    return { url };
  }
}
