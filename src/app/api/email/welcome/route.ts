// Sends the welcome email (emails/welcome.html) to a player who has just
// signed up. The sign-up screen calls this once, with the new player's sign-in.
//
// It does nothing until an email service is connected. Settings in Vercel:
//   RESEND_API_KEY  from resend.com (the recommended service in LAUNCH_CHECKLIST.md)
//   EMAIL_FROM      for example "Padel Loop <hello@padelloop.ie>", on the verified domain
//
// Safety: it only emails the signed-in player's own address, only for an
// account made in the last 15 minutes, and Resend's idempotency key stops a
// second copy if the screen calls twice.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FRESH_MS = 15 * 60 * 1000;

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function POST(request: Request) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return Response.json({ skipped: "Email isn't set up yet" });

  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "Not signed in" }, { status: 401 });

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await db.auth.getUser(token);
  const user = data?.user;
  if (error || !user?.email) return Response.json({ error: "Not signed in" }, { status: 401 });
  if (Date.now() - new Date(user.created_at).getTime() > FRESH_MS) {
    return Response.json({ skipped: "Only sent just after sign-up" });
  }

  const { data: profile } = await db.from("profiles").select("name").eq("id", user.id).maybeSingle();
  const firstName = ((profile?.name as string | undefined) ?? "").trim().split(/\s+/)[0] || "there";
  const appUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://padel-loop-one.vercel.app").replace(/\/$/, "");
  const template = await readFile(join(process.cwd(), "emails", "welcome.html"), "utf8");
  const html = template.replaceAll("{{firstName}}", escapeHtml(firstName)).replaceAll("{{appUrl}}", appUrl);

  // RESEND_API_URL is only for tests, to point at a stand-in.
  const res = await fetch(`${process.env.RESEND_API_URL ?? "https://api.resend.com"}/emails`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `welcome-${user.id}`,
    },
    body: JSON.stringify({
      from,
      to: [user.email],
      subject: `Welcome to Padel Loop, ${firstName}`,
      html,
      text: `Welcome to Padel Loop, ${firstName}.\n\nFind a game near you at your level: ${appUrl}/discover\nOr post your own game and share the link with your group.\n\nQuestions? Just reply to this email.`,
    }),
  });
  if (!res.ok) {
    console.error("Welcome email not sent:", res.status, await res.text().catch(() => ""));
    return Response.json({ error: "Couldn't send the welcome email" }, { status: 502 });
  }
  return Response.json({ sent: true });
}
