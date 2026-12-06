// The founders' dashboard data: one call to founder_overview(), which refuses
// anyone who isn't an approved founder (20261206150000_founders_area.sql).

import { supabase } from "@/lib/supabaseClient";

export type Overview = {
  days: number;
  generated_at: string;
  signups_by_day: { day: string; count: number }[];
  weeks: { week: string; signups: number; active: number; games_created: number; games_filled: number; came_back: number; next_week_over: boolean }[];
  totals: {
    players: number;
    signups: number;
    active: number;
    games_created: number;
    games_filled: number;
    games_cancelled: number;
    events_run: number;
    event_players: number;
    leagues: number;
    ladders: number;
    tournaments: number | null;
    reports_waiting: number;
    enquiries_new: number;
  };
  top_venues: { name: string; games: number; filled: number }[];
  enquiries: {
    id: number;
    company: string;
    contact_name: string;
    email: string;
    phone: string | null;
    team_size: number;
    preferred_dates: string | null;
    venue_preference: string | null;
    package: string;
    message: string | null;
    status: "new" | "contacted" | "closed";
    created_at: string;
  }[];
};

export type Access = "yes" | "no" | "off" | "signed-out" | "error";
const missing = (code?: string) => code === "42883" || code === "PGRST202" || code === "42P01";

export async function checkAccess(): Promise<Access> {
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return "signed-out";
  const { data, error } = await supabase.rpc("is_founder");
  if (error) return missing(error.code) ? "off" : "error";
  return data === true ? "yes" : "no";
}

export async function getOverview(days: number): Promise<Overview> {
  const { data, error } = await supabase.rpc("founder_overview", { p_days: days });
  if (error) throw new Error(error.message);
  return data as Overview;
}

export async function setEnquiryStatus(id: number, status: "new" | "contacted" | "closed"): Promise<string | null> {
  const { error } = await supabase.rpc("founder_set_enquiry_status", { p_id: id, p_status: status });
  return error ? error.message : null;
}

export type ErrorsReport = { connected: boolean; failed?: boolean; issues: { title: string; culprit: string | null; count: number; users: number; lastSeen: string; link: string }[] };

export async function getErrors(): Promise<ErrorsReport | null> {
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return null;
  const res = await fetch("/api/founders/errors", { headers: { Authorization: `Bearer ${s.session.access_token}` } }).catch(() => null);
  if (!res || !res.ok) return null;
  return (await res.json()) as ErrorsReport;
}
