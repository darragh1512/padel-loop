// The demo account for Apple's App Review: a reviewer login plus three helper
// players, with games, a group chat and a confirmed result, so Apple can try
// everything without waiting for real players.
//
// NOT RUN YET. It writes to whichever Supabase it's pointed at, so it only
// does anything with --apply, and it needs the secret service key, which lives
// in Vercel / the Supabase dashboard, never in this repo.
//
//   Preview (changes nothing):
//     node scripts/demo-account.mjs --domain padelloop.ie
//   Create it (the day before submitting):
//     SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... DEMO_PASSWORD=... \
//       node scripts/demo-account.mjs --domain padelloop.ie --apply
//   Remove it after review:
//     SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
//       node scripts/demo-account.mjs --domain padelloop.ie --remove
//
// Everything it creates is labelled "Demo" so real players can tell, and it
// can all be removed with --remove. Running --apply twice is safe: it removes
// the old demo first.

import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const DOMAIN = option("domain", "padelloop.ie");
const APPLY = flag("apply");
const REMOVE = flag("remove");
const DAY = 24 * 60 * 60 * 1000;

// Who's in it. The reviewer gets the address Apple types in; the helpers'
// addresses only need to be unique, nobody signs in as them.
export const PEOPLE = [
  { key: "reviewer", email: `appreview@${DOMAIN}`, name: "App Review", skill: "Intermediate", rating: 1024 },
  { key: "niamh", email: `demo.niamh@${DOMAIN}`, name: "Niamh (Demo)", skill: "Intermediate", rating: 1041 },
  { key: "cian", email: `demo.cian@${DOMAIN}`, name: "Cian (Demo)", skill: "Intermediate", rating: 1012 },
  { key: "aoife", email: `demo.aoife@${DOMAIN}`, name: "Aoife (Demo)", skill: "Intermediate", rating: 987 },
];
const CLUB = { venue: "Demo Club (App Review)", location: "Dublin" };

// Fixed times relative to now, on the hour, Dublin evening.
function at(daysFromNow, hour) {
  const d = new Date(Date.now() + daysFromNow * DAY);
  d.setUTCHours(hour - 0, 0, 0, 0); // Dublin is UTC in winter; close enough for demo data
  return d.toISOString();
}

// The plan, as rows. Ids for people are filled in once their logins exist.
export function plan(ids) {
  const [r, n, c, a] = ["reviewer", "niamh", "cian", "aoife"].map((k) => ids[k]);
  const game = (key, organiser, when, extra = {}) => ({
    key, created_by: organiser, game_time: when, venue: CLUB.venue, location: CLUB.location,
    skill_level: "Intermediate", max_players: 4, status: "active", price_per_player: 12, duration_mins: 90, ...extra,
  });
  return {
    games: [
      // A: one spot open on Discover, for the reviewer to Join.
      game("open", n, at(3, 19), { court_number: "2" }),
      // B: the reviewer's own full game, with a chat.
      game("mine", r, at(5, 20)),
      // C: played last week, with a confirmed result.
      game("played", r, at(-6, 19)),
    ],
    players: { open: [n, c, a], mine: [r, n, c, a], played: [r, n, c, a] },
    messages: {
      mine: [
        [n, "Court 1 booked for 8. See you all there!"],
        [c, "Brilliant, I'll bring balls 🎾"],
        [a, "Can't wait. Anyone want a lift from town?"],
        [r, "Thanks Niamh, see you Saturday."],
      ],
    },
    group: { name: "Demo Crew (App Review)", members: [r, n, c, a], messages: [[n, "Same time next week?"], [c, "I'm in!"]] },
    result: { game: "played", team1: [r, n], team2: [c, a], sets: [[6, 4], [6, 3]], winner: 1 },
    connections: [n, c, a].map((other) => [r, other]),
  };
}

async function main() {
  const people = PEOPLE.map((p) => `  ${p.name.padEnd(14)} ${p.email}`).join("\n");
  if (!APPLY && !REMOVE) {
    console.log(`PREVIEW ONLY. Nothing has been changed.

Would create these logins (reviewer password from DEMO_PASSWORD):
${people}

…and, all at "${CLUB.venue}":
  • a game in 3 days organised by Niamh with 1 spot open (the reviewer can Join it)
  • the reviewer's own full game in 5 days, with a 4-message chat
  • a game played 6 days ago with a confirmed 6–4, 6–3 win
  • a group chat "Demo Crew (App Review)" with two messages
  • connections between the reviewer and the three helpers

Add --apply to create it, or --remove to delete it.`);
    return;
  }

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.");
  if (APPLY && !(process.env.DEMO_PASSWORD?.length >= 10)) throw new Error("Set DEMO_PASSWORD (10+ characters) for the reviewer login.");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const must = (label, { error }) => {
    if (error) throw new Error(`${label}: ${error.message}`);
  };

  // Find any existing demo logins (to remove, or to replace).
  const { data: list, error: listError } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw new Error(`listing users: ${listError.message}`);
  const existing = new Map((list?.users ?? []).filter((u) => PEOPLE.some((p) => p.email === u.email)).map((u) => [u.email, u.id]));

  if (existing.size) {
    const ids = [...existing.values()];
    const { data: demoGames } = await db.from("games").select("id").eq("venue", CLUB.venue);
    const gameIds = (demoGames ?? []).map((g) => g.id);
    if (gameIds.length) {
      const { data: results } = await db.from("match_results").select("id").in("game_id", gameIds);
      const resultIds = (results ?? []).map((x) => x.id);
      if (resultIds.length) {
        for (const t of ["match_result_entries", "match_result_sets", "match_result_participants"]) must(`clearing ${t}`, await db.from(t).delete().in("result_id", resultIds));
        must("clearing results", await db.from("match_results").delete().in("id", resultIds));
      }
      must("clearing games", await db.from("games").delete().in("id", gameIds));
    }
    const { data: groups } = await db.from("groups").select("id").in("created_by", ids);
    const groupIds = (groups ?? []).map((g) => g.id);
    if (groupIds.length) {
      must("clearing group messages", await db.from("messages").delete().in("group_id", groupIds));
      must("clearing group members", await db.from("group_members").delete().in("group_id", groupIds));
      must("clearing groups", await db.from("groups").delete().in("id", groupIds));
    }
    must("clearing connections", await db.from("connections").delete().in("requester_id", ids));
    must("clearing profiles", await db.from("profiles").delete().in("id", ids));
    for (const id of ids) must("removing a login", await db.auth.admin.deleteUser(id));
    console.log(`Removed the old demo (${ids.length} logins and their games, chats and results).`);
  }
  if (REMOVE) return;

  // 1. Logins and profiles.
  const ids = {};
  for (const p of PEOPLE) {
    const password = p.key === "reviewer" ? process.env.DEMO_PASSWORD : `${crypto.randomUUID()}Aa1!`;
    const { data, error } = await db.auth.admin.createUser({ email: p.email, password, email_confirm: true });
    if (error) throw new Error(`creating ${p.email}: ${error.message}`);
    ids[p.key] = data.user.id;
  }
  must("profiles", await db.from("profiles").upsert(PEOPLE.map((p) => ({
    id: ids[p.key], name: p.name, skill_level: p.skill, rating: p.rating, home_club: CLUB.venue, home_area: CLUB.location,
    onboarded_at: new Date().toISOString(),
    bio: p.key === "reviewer" ? "Demo account for Apple's App Review." : "Demo player for App Review.",
  }))));

  const p = plan(ids);

  // 2. Games and who's in them.
  const gameIds = {};
  for (const g of p.games) {
    const { key, ...row } = g;
    const { data, error } = await db.from("games").insert(row).select("id").single();
    if (error) throw new Error(`game ${key}: ${error.message}`);
    gameIds[key] = data.id;
  }
  for (const [key, members] of Object.entries(p.players)) {
    must(`players for ${key}`, await db.from("game_players").insert(members.map((user_id) => ({ game_id: gameIds[key], user_id }))));
  }

  // 3. Chat in the reviewer's game, a few minutes apart.
  const base = Date.now() - 3 * 60 * 60 * 1000;
  must("game chat", await db.from("messages").insert(p.messages.mine.map(([user_id, body], i) => ({
    game_id: gameIds.mine, user_id, body, created_at: new Date(base + i * 7 * 60 * 1000).toISOString(),
  }))));

  // 4. A group with a short conversation.
  const { data: group, error: groupError } = await db.from("groups").insert({ name: p.group.name, created_by: ids.niamh }).select("id").single();
  if (groupError) throw new Error(`group: ${groupError.message}`);
  must("group members", await db.from("group_members").insert(p.group.members.map((user_id) => ({ group_id: group.id, user_id, added_by: ids.niamh }))));
  must("group chat", await db.from("messages").insert(p.group.messages.map(([user_id, body], i) => ({
    group_id: group.id, user_id, body, created_at: new Date(base + i * 5 * 60 * 1000).toISOString(),
  }))));

  // 5. The confirmed result, with rating changes to show on the profile.
  const { data: result, error: resultError } = await db.from("match_results").insert({
    game_id: gameIds[p.result.game], submitted_by: ids.reviewer, status: "confirmed",
    winning_team: p.result.winner, confirmed_at: at(-6, 21), rating_applied: true,
  }).select("id").single();
  if (resultError) throw new Error(`result: ${resultError.message}`);
  const team = (list, n) => list.map((user_id) => ({ result_id: result.id, user_id, team: n, confirmation: "confirmed", attended: true, rating_change: n === p.result.winner ? 14 : -14 }));
  must("result players", await db.from("match_result_participants").insert([...team(p.result.team1, 1), ...team(p.result.team2, 2)]));
  must("result sets", await db.from("match_result_sets").insert(p.result.sets.map(([a, b], i) => ({ result_id: result.id, set_number: i + 1, team1_games: a, team2_games: b }))));

  // 6. Connections.
  must("connections", await db.from("connections").insert(p.connections.map(([a, b]) => ({ requester_id: a, addressee_id: b, status: "accepted" }))));

  console.log(`Demo ready. Apple signs in as ${PEOPLE[0].email} with the DEMO_PASSWORD you set.
Remove it after review with --remove.`);
}

main().catch((e) => {
  console.error(`Stopped: ${e.message}`);
  process.exit(1);
});
