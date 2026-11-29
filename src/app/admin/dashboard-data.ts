// The founder dashboard's numbers. All of them are worked out inside the
// database by admin_dashboard(), which refuses anyone who isn't an admin
// (supabase/migrations/20261129160000_founder_dashboard.sql).

import { supabase } from "@/lib/supabaseClient";

export type Range = "week" | "4weeks" | "all";

type Week = { active_players: number; games_played: number; fill_rate: number | null; second_game_rate: number | null };
type Cell = { day: number; band: "morning" | "afternoon" | "evening" | "night"; count: number };
type Count = { reason: string; count: number };

export type Dashboard = {
  range: Range;
  generated_at: string;
  working: { this_week: Week; last_week: Week };
  filling: {
    avg_hours_to_fill: number | null;
    games_in_range: number;
    cancelled: number;
    never_filled: number;
    cancel_reasons: Count[];
    unfilled_reasons: Count[];
    created_grid: Cell[];
    filled_grid: Cell[];
  };
  where_who: {
    clubs: { venue: string | null; area: string | null; games: number; players: number }[];
    levels: { level: string; players: number; games: number; short_of_games: boolean }[];
  };
  funnel: { signed_up: number; finished_welcome: number; joined_first_game: number; played_first_game: number; played_second_game: number };
  word_of_mouth: {
    invites_sent: number;
    invites_accepted: number;
    links_opened: number;
    links_opened_signed_out: number;
    top_inviters: { id: string; name: string; accepted: number }[];
  };
  organisers: { id: string; name: string; games: number; filled: number }[];
  reliability: { no_shows: number; late_cancellations: number; repeat_offenders: { id: string; name: string; no_shows: number; late: number }[] };
  results: { played: number; with_result: number; started: number };
  safety: { open_reports: number; reviewing: number };
  launch_list: { total: number; in_range: number };
};

export class NotSwitchedOn extends Error {}

export async function getDashboard(range: Range): Promise<Dashboard> {
  const { data, error } = await supabase.rpc("admin_dashboard", { p_range: range });
  if (error) {
    if (error.code === "PGRST202") throw new NotSwitchedOn("The dashboard's database change hasn't been run yet.");
    throw new Error(error.message);
  }
  return data as Dashboard;
}

// The launch list as a spreadsheet file (CSV opens in Excel, Numbers and
// Google Sheets).
export async function launchListCsv(): Promise<string> {
  const { data, error } = await supabase.rpc("admin_launch_signups");
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { email: string; signed_up_at: string; source: string }[];
  // Quote every cell, and stop a spreadsheet treating a cell as a formula.
  const cell = (v: string) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const lines = [["Email", "Signed up", "Where"], ...rows.map((r) => [r.email, new Date(r.signed_up_at).toISOString().slice(0, 16).replace("T", " "), r.source])];
  return lines.map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n";
}
