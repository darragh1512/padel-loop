// The latest unresolved errors from Sentry, for the founders' dashboard.
//
// Only an approved founder gets anything: the caller's own sign-in is checked
// against is_founder() in the database (with their token, never a master
// key). Sentry is read with SENTRY_AUTH_TOKEN, which stays on the server. If
// Sentry isn't set up here, it says so and the dashboard shows "not connected".

import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Issue = { title: string; culprit: string | null; count: number; users: number; lastSeen: string; link: string };

export async function GET(request: Request) {
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "Not signed in" }, { status: 401 });
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: ok, error } = await db.rpc("is_founder");
  if (error || ok !== true) return Response.json({ error: "Only approved founders can see this." }, { status: 403 });

  const { SENTRY_AUTH_TOKEN: key, SENTRY_ORG: org, SENTRY_PROJECT: project } = process.env;
  if (!key || !org || !project) return Response.json({ connected: false, issues: [] });
  try {
    const url = `https://sentry.io/api/0/projects/${encodeURIComponent(org)}/${encodeURIComponent(project)}/issues/?query=is:unresolved&statsPeriod=14d&sort=date&limit=5`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
    if (!res.ok) return Response.json({ connected: true, failed: true, issues: [] });
    const rows = (await res.json()) as { title: string; culprit?: string; count: string; userCount: number; lastSeen: string; permalink: string }[];
    const issues: Issue[] = rows.map((r) => ({ title: r.title, culprit: r.culprit ?? null, count: Number(r.count), users: r.userCount, lastSeen: r.lastSeen, link: r.permalink }));
    return Response.json({ connected: true, issues });
  } catch {
    return Response.json({ connected: true, failed: true, issues: [] });
  }
}
