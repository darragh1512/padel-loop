// Sends one queued push notification to the player's iPhone(s).
//
// Supabase calls this address each time a row lands in push_outbox (a
// "Database Webhook", set up in the dashboard; see
// docs/push-notifications-setup.md). It proves it's Supabase with a shared
// secret, then this looks up the player's iPhones and asks Apple to deliver.
//
// Settings it needs in Vercel, besides Apple's (see src/lib/apns.ts):
//   SUPABASE_SERVICE_ROLE_KEY  lets this read push_outbox and device_tokens,
//                              which players can't. Server only, never public.
//   PUSH_WEBHOOK_SECRET        a long random password, also typed into the
//                              webhook's "x-push-secret" header in Supabase.
// Until they're all set, this answers "not configured" and sends nothing; the
// in-app bell is unaffected.

import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { apnsConfigured, sendToDevices } from "@/lib/apns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type OutboxRow = { id: number; user_id: string; kind: string; title: string; body: string; url: string | null; sent_at: string | null; attempts: number };

function secretMatches(given: string | null): boolean {
  const expected = process.env.PUSH_WEBHOOK_SECRET;
  if (!expected || !given) return false;
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-push-secret"))) {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey || !apnsConfigured()) {
    return Response.json({ skipped: "Push isn't configured yet" });
  }

  // Supabase's webhook sends { type, table, record, ... }.
  const payload = (await request.json().catch(() => null)) as { record?: OutboxRow } | null;
  const row = payload?.record;
  if (!row?.id || row.sent_at) return Response.json({ skipped: "Nothing to send" });

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, { auth: { persistSession: false } });
  const [{ data: devices }, { count: unread }] = await Promise.all([
    db.from("device_tokens").select("token").eq("user_id", row.user_id),
    db.from("notifications").select("*", { count: "exact", head: true }).eq("user_id", row.user_id).eq("read", false),
  ]);
  const tokens = (devices ?? []).map((d) => d.token as string);

  const outcomes = await sendToDevices(tokens, { title: row.title, body: row.body, url: row.url, badge: unread ?? undefined });
  const failures = [...outcomes.entries()].filter(([, o]) => !o.ok);
  const dead = failures.filter(([, o]) => !o.ok && o.tokenIsDead).map(([t]) => t);
  if (dead.length) await db.from("device_tokens").delete().in("token", dead);

  const delivered = [...outcomes.values()].some((o) => o.ok);
  await db
    .from("push_outbox")
    .update({
      attempts: (row.attempts ?? 0) + 1,
      sent_at: delivered || tokens.length === 0 ? new Date().toISOString() : null,
      last_error: failures.length ? failures.map(([, o]) => (!o.ok ? `${o.status} ${o.reason}` : "")).join("; ").slice(0, 500) : null,
    })
    .eq("id", row.id);

  return Response.json({ sent: outcomes.size - failures.length, failed: failures.length, removedDevices: dead.length });
}
