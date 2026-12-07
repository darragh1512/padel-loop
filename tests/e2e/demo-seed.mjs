// The demo world for showing Padel Loop (DEMO.md): made-up players at the real
// Dublin venues, a busy week of games in both worlds, a social night halfway
// through, a tournament bracket, a league table, a ladder and some chats.
//
// It only ever goes into the stand-in database (fake-supabase.mjs), which
// lives in this computer's memory. Nothing here is a real person, and nothing
// here is ever sent to the live database.
//
// Times are worked out from "now", in Dublin time, so the week is always the
// coming week whenever the demo is started.

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The demo account (a stand-in login: works only on the stand-in database). */
export const DEMO_LOGIN = { email: "demo@padelloop.test", password: "padel-demo-2026" };

// ── Venues: the 24 real Dublin venues, read from the database change that adds them ──
export function realVenues() {
  const sql = readFileSync(join(root, "supabase/migrations/20261206110000_venues.sql"), "utf8");
  const rows = [];
  const re = /\('([a-z0-9-]+)', '((?:[^']|'')+)', '((?:[^']|'')+)', '((?:[^']|'')+)',\s*([\d.-]+), ([\d.-]+), (\d+), '(\w+)', (true|false),\s*(null|'[^']*')/g;
  let m;
  while ((m = re.exec(sql))) {
    const un = (s) => s.replace(/''/g, "'");
    rows.push({
      id: rows.length + 1,
      slug: m[1],
      name: un(m[2]),
      address: un(m[3]),
      area: un(m[4]),
      latitude: Number(m[5]),
      longitude: Number(m[6]),
      courts: Number(m[7]),
      setting: m[8],
      members_only: m[9] === "true",
      website: m[10] === "null" ? null : m[10].slice(1, -1),
    });
  }
  return rows;
}

// ── Dublin time ──
function dublinOffsetMinutes(at) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Dublin", timeZoneName: "shortOffset" }).formatToParts(at);
  const tz = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = /GMT([+-]\d+)?(?::(\d+))?/.exec(tz);
  return m && m[1] ? Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] ?? 0) : 0;
}
function dublinDateKey(at) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

const FIRST = ["Aoife", "Cian", "Niamh", "Darragh", "Saoirse", "Eoin", "Clodagh", "Tomás", "Fiona", "Ronan", "Siobhán", "Conor", "Gráinne", "Pádraig", "Róisín", "Oisín", "Méabh", "Fionn", "Orla", "Seán", "Ciara", "Liam", "Áine", "Colm", "Sinéad", "Diarmuid", "Ailbhe", "Ruairí", "Emer", "Cathal", "Deirdre", "Shane", "Caoimhe", "Kevin", "Laoise", "Brian", "Nuala", "Declan", "Muireann", "Dara"];
const LAST = ["Byrne", "Walsh", "Kelly", "Nolan", "Ryan", "Murphy", "Doyle", "Brennan", "Hayes", "Daly", "O'Brien", "Kavanagh", "Farrell", "Quinn", "McCarthy", "Lynch", "Gallagher", "Duffy", "Kennedy", "Moran", "Fitzgerald", "Power", "Keane", "Maguire", "Healy", "Sheehan", "Dunne", "Behan", "Corcoran", "Tierney", "Whelan", "Flood", "Cullen", "Mulligan", "Coughlan", "Redmond", "Hogan", "Clancy", "Furlong", "Kinsella"];
const AREAS = ["Ranelagh", "Rathmines", "Clontarf", "Drumcondra", "Tallaght", "Dún Laoghaire", "Swords", "Lucan", "Terenure", "Ballsbridge"];

/** Builds every table for the demo. `now` defaults to the moment it's called. */
export function demoSeed(now = new Date()) {
  const todayKey = dublinDateKey(now);
  /** A Dublin wall-clock time, `day` days from today: at(1, "19:30"). */
  const at = (day, hhmm) => {
    const d = new Date(`${todayKey}T${hhmm}:00Z`);
    d.setUTCDate(d.getUTCDate() + day);
    return new Date(d.getTime() - dublinOffsetMinutes(d) * 60_000).toISOString();
  };
  const hoursAgo = (h) => new Date(now.getTime() - h * 3_600_000).toISOString();
  /** A round clock time (on the half hour) about `h` hours ago. */
  const roundAgo = (h) => new Date(Math.floor((now.getTime() - h * 3_600_000) / 1_800_000) * 1_800_000).toISOString();

  const venues = realVenues();
  const V = (slug) => venues.find((v) => v.slug === slug) ?? venues[0];

  // ── 40 players ──
  const people = FIRST.map((first, i) => {
    const level = Math.round((1.6 + ((i * 37) % 47) / 10) * 10) / 10; // spread 1.6 to 6.2
    return {
      id: `d0000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      email: i === 0 ? DEMO_LOGIN.email : `player${i + 1}@demo.padelloop.test`,
      name: `${first} ${LAST[i]}`,
      level: i === 0 ? 3.6 : level,
      area: AREAS[i % AREAS.length],
    };
  });
  const me = people[0];
  const P = (i) => people[i].id;
  const short = (i) => `${FIRST[i]} ${LAST[i][0]}`;

  const profiles = people.map((p, i) => ({
    id: p.id,
    name: p.name,
    level: p.level,
    level_matches: 4 + ((i * 7) % 30),
    level_source: "results",
    skill_level: p.level < 2.5 ? "Improver" : p.level < 4 ? "Intermediate" : "Advanced",
    onboarded_at: hoursAgo(24 * (90 - i)),
    created_at: hoursAgo(24 * (90 - i)),
    home_area: p.area,
    bio: i === 0 ? "Usually Tuesdays and weekends. Left side." : null,
  }));
  const connections = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => ({ requester_id: me.id, addressee_id: P(i), status: "accepted" }));

  // ── A busy week of games ──
  // [day, time, venue, competitive, players (indexes), organiser, levels, price, minutes]
  const plan = [
    [0, "18:00", "druid-padel-kimmage", false, [3, 8], 3, [2.5, 4.5], 12, 90],
    [0, "19:30", "house-of-padel", false, [5, 12, 19], 5, [3, 5], 11, 90], // last spot tonight
    [0, "20:00", "ob-padel", true, [6, 14], 6, [4, 6], 14, 90],
    [0, "21:00", "dublin-sports-dome", false, [9, 21, 22, 23], 9, [2, 4], 10, 60], // full
    [1, "07:00", "star-padel", true, [10, 11, 13], 10, [3.5, 5], 12, 90],
    [1, "19:00", "druid-padel-kimmage", false, [0, 1, 2], 1, [3, 4.5], 12, 90], // my next game
    [1, "20:30", "portmarnock-padel", false, [16], 16, [1.5, 3.5], 9, 90],
    [2, "12:30", "ob-padel", false, [17, 18], 17, [2.5, 4.5], 13, 60],
    [2, "18:30", "house-of-padel", true, [4, 7, 15], 4, [3.5, 5.5], 12, 90],
    [2, "20:00", "druid-padel-coolmine", false, [20], 20, [2, 4], 10, 90],
    [3, "19:00", "dublin-sports-dome", true, [24, 25], 24, [4.5, 6.5], 12, 90],
    [3, "20:30", "star-padel", false, [26, 27, 28], 26, [3, 4.5], 11, 90],
    [4, "10:00", "bushy-park", false, [29, 30], 29, [2.5, 4], 12, 90],
    [4, "11:30", "house-of-padel", true, [0, 31, 32], 0, [3, 4.5], 12, 90], // I organise, competitive
    [4, "18:00", "ob-padel", false, [33], 33, [2, 3.5], 13, 90],
    [5, "09:00", "druid-padel-kimmage", false, [34, 35, 36], 34, [3, 4.5], 12, 90],
    [5, "10:30", "portmarnock-padel", true, [37, 38], 37, [4, 6], 10, 90],
    [5, "16:00", "dublin-sports-dome", false, [39, 1], 39, [2.5, 4], 10, 60],
    [6, "10:00", "star-padel", false, [2, 3, 4], 2, [3, 4.5], 11, 90],
    [6, "12:00", "druid-padel-coolmine", true, [5, 6], 5, [4, 6], 10, 90],
    [6, "19:00", "house-of-padel", false, [7], 7, [1, 3], 11, 90],
  ];
  const games = [];
  const game_players = [];
  plan.forEach(([day, time, slug, comp, players, org, [lo, hi], price, mins], k) => {
    const v = V(slug);
    const id = 2001 + k;
    games.push({
      id,
      venue: v.name,
      venue_id: v.id,
      location: v.area,
      game_time: at(day, time),
      skill_level: lo < 2.5 ? "Improver" : lo < 4 ? "Intermediate" : "Advanced",
      level_min: lo,
      level_max: hi,
      max_players: 4,
      created_by: P(org),
      is_competitive: comp,
      price_per_player: price,
      duration_mins: mins,
      court_number: String(1 + (k % 4)),
      created_at: hoursAgo(30 + k),
    });
    for (const i of players) game_players.push({ game_id: id, user_id: P(i) });
  });

  // Two finished games, for results: yesterday's waits for my score (within
  // 48 hours); last week's is confirmed. League fixtures' results come next.
  const pastGames = [
    { id: 2101, day: -1, time: "19:00", slug: "druid-padel-kimmage", comp: true, four: [0, 1, 2, 3] },
    { id: 2102, day: -6, time: "19:00", slug: "house-of-padel", comp: true, four: [0, 4, 5, 6] },
    { id: 2103, day: -4, time: "20:00", slug: "star-padel", comp: false, four: [0, 7, 8, 9] },
  ];
  const match_results = [];
  const match_result_participants = [];
  const match_result_sets = [];
  const match_result_entries = [];
  for (const g of pastGames) {
    const v = V(g.slug);
    games.push({ id: g.id, venue: v.name, venue_id: v.id, location: v.area, game_time: at(g.day, g.time), skill_level: "Intermediate", level_min: 3, level_max: 4.5, max_players: 4, created_by: P(g.four[1]), is_competitive: g.comp, price_per_player: 12, duration_mins: 90, created_at: at(g.day - 3, "12:00") });
    for (const i of g.four) game_players.push({ game_id: g.id, user_id: P(i) });
  }
  // Yesterday: three of four have entered 6–4, 6–3; I haven't yet.
  match_results.push({ id: 7101, game_id: 2101, submitted_by: P(1), status: "pending", counts_for_rating: true });
  [[0, 1], [1, 1], [2, 2], [3, 2]].forEach(([i, team]) => match_result_participants.push({ result_id: 7101, user_id: P(i), team, confirmation: i === 0 ? "pending" : "confirmed" }));
  for (const i of [1, 2, 3]) {
    match_result_entries.push({ result_id: 7101, user_id: P(i), set_number: 1, team1_games: 6, team2_games: 4 });
    match_result_entries.push({ result_id: 7101, user_id: P(i), set_number: 2, team1_games: 6, team2_games: 3 });
  }
  // Four days ago: never confirmed, so past the 48 hours it stays that way.
  match_results.push({ id: 7103, game_id: 2103, submitted_by: P(7), status: "pending", counts_for_rating: true });
  [[0, 1], [7, 1], [8, 2], [9, 2]].forEach(([i, team]) => match_result_participants.push({ result_id: 7103, user_id: P(i), team, confirmation: i === 7 ? "confirmed" : "pending" }));
  match_result_entries.push({ result_id: 7103, user_id: P(7), set_number: 1, team1_games: 6, team2_games: 2 });
  // Last week: confirmed, my level went up.
  match_results.push({ id: 7102, game_id: 2102, submitted_by: P(4), status: "confirmed", confirmed_at: at(-6, "21:00"), winning_team: 1, counts_for_rating: true, rating_applied: true });
  [[0, 1, 0.06], [4, 1, 0.05], [5, 2, -0.05], [6, 2, -0.04]].forEach(([i, team, ch]) => match_result_participants.push({ result_id: 7102, user_id: P(i), team, confirmation: "confirmed", level_change: ch }));
  match_result_sets.push({ result_id: 7102, set_number: 1, team1_games: 6, team2_games: 4 }, { result_id: 7102, set_number: 2, team1_games: 7, team2_games: 5 });

  // ── A league: six pairs, five weeks, three played ──
  const pairs = [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9], [10, 11]];
  const LEAGUE = 300;
  const league_entrants = pairs.map(([a, b], k) => ({ id: 310 + k, league_id: LEAGUE, user_id: P(a), partner_id: P(b), name: `${FIRST[a]} & ${FIRST[b]}`, removed_at: null }));
  // Round robin (circle method): five weeks of three fixtures.
  const order = [0, 1, 2, 3, 4, 5];
  const league_fixtures = [];
  const scores = [[6, 3, 6, 4], [4, 6, 6, 2, 6, 4], [6, 2, 6, 1], [3, 6, 4, 6], [7, 5, 6, 4], [6, 4, 3, 6, 6, 3], [2, 6, 6, 7], [6, 1, 6, 2], [6, 4, 6, 4]];
  let played = 0;
  for (let week = 1; week <= 5; week++) {
    for (let k = 0; k < 3; k++) {
      const a = pairs[order[k]];
      const b = pairs[order[5 - k]];
      const team1 = [P(a[0]), P(a[1])].sort();
      const team2 = [P(b[0]), P(b[1])].sort();
      const fid = 330 + league_fixtures.length;
      league_fixtures.push({ id: fid, league_id: LEAGUE, week, team1, team2, status: "scheduled", walkover_winner: null });
      if (week <= 3) {
        const gid = 2200 + played;
        const rid = 7200 + played;
        const s = scores[played % scores.length];
        const v = V(["house-of-padel", "druid-padel-kimmage", "star-padel"][k]);
        games.push({ id: gid, venue: v.name, venue_id: v.id, location: v.area, game_time: at(-7 * (4 - week), "20:00"), skill_level: "Intermediate", level_min: 3, level_max: 5, max_players: 4, created_by: P(a[0]), is_competitive: true, duration_mins: 90, created_at: at(-7 * (4 - week) - 2, "12:00") });
        for (const i of [...a, ...b]) game_players.push({ game_id: gid, user_id: P(i) });
        const sets = [];
        for (let x = 0; x < s.length; x += 2) sets.push([s[x], s[x + 1]]);
        const won1 = sets.filter(([p, q]) => p > q).length > sets.length / 2;
        match_results.push({ id: rid, game_id: gid, submitted_by: P(a[0]), status: "confirmed", confirmed_at: at(-7 * (4 - week), "22:00"), winning_team: won1 ? 1 : 2, counts_for_rating: true, rating_applied: true });
        for (const i of a) match_result_participants.push({ result_id: rid, user_id: P(i), team: 1, confirmation: "confirmed" });
        for (const i of b) match_result_participants.push({ result_id: rid, user_id: P(i), team: 2, confirmation: "confirmed" });
        sets.forEach(([p, q], n) => match_result_sets.push({ result_id: rid, set_number: n + 1, team1_games: p, team2_games: q }));
        played++;
      }
    }
    order.splice(1, 0, order.pop()); // rotate all but the first
  }
  const leagues = [{ id: LEAGUE, name: "Tuesday Night League", organiser_id: me.id, mode: "pairs", starts_on: at(-21, "12:00").slice(0, 10), weeks: 5, status: "active", play_type: "competitive" }];

  // ── A friendly ladder ──
  const ladders = [{ id: 400, name: "Kimmage Club Ladder", organiser_id: P(3), mode: "individual", accept_hours: 72, inactive_days: 21, play_type: "friendly" }];
  const ladder_rungs = [3, 12, 0, 14, 8, 21, 17, 26].map((i, k) => ({ id: 410 + k, ladder_id: 400, user_id: P(i), name: short(i), position: k + 1, last_active_at: hoursAgo(24 * (1 + k)) }));
  const ladder_challenges = [{ id: 430, ladder_id: 400, challenger_id: 412, defender_id: 411, status: "pending", respond_by: at(2, "21:00"), challenger_won: null, score: null, created_at: hoursAgo(20) }];

  // ── A social night, halfway through round 2 ──
  // Friday Americano at House of Padel: 16 players on 4 courts, 24 points a match.
  const NIGHT = 500;
  const nightIdx = [0, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26];
  const event_players = nightIdx.map((i, k) => ({ id: 520 + k, event_id: NIGHT, name: short(i), user_id: P(i), level: people[i].level, status: "in", joined_round: 0 }));
  const ep = (k) => 520 + k;
  const r1 = [[0, 1, 2, 3, 15, 9], [4, 5, 6, 7, 11, 13], [8, 9, 10, 11, 14, 10], [12, 13, 14, 15, 12, 12]];
  const r2 = [[0, 4, 8, 12, 13, 11], [1, 5, 9, 13, 9, 15], [2, 6, 10, 14, null, null], [3, 7, 11, 15, null, null]];
  const event_matches = [];
  [r1, r2].forEach((round, ri) =>
    round.forEach(([a, b, c, d, s1, s2], court) =>
      event_matches.push({ id: 540 + ri * 10 + court, event_id: NIGHT, round: ri + 1, court: court + 1, team1_a: ep(a), team1_b: ep(b), team2_a: ep(c), team2_b: ep(d), score1: s1, score2: s2, level_state: null }),
    ),
  );
  const hop = V("house-of-padel");
  const events = [
    { id: NIGHT, format: "americano", title: "Friday Americano", organiser_id: P(12), venue_id: hop.id, venue_name: hop.name, starts_at: roundAgo(1), courts: 4, max_players: 16, scoring: "points", points_per_match: 24, minutes_per_match: null, status: "live", current_round: 2, play_type: "friendly" },
    // Upcoming: a competitive Mexicano (floodlit badge) and a company night.
    { id: 501, format: "mexicano", title: "Saturday Mexicano", organiser_id: P(24), venue_id: V("dublin-sports-dome").id, venue_name: V("dublin-sports-dome").name, starts_at: at(1, "18:00"), courts: 3, max_players: 12, scoring: "points", points_per_match: 24, status: "open", current_round: 0, play_type: "competitive" },
    { id: 502, format: "americano", title: "Brightwater Team Night", organiser_id: me.id, venue_id: V("ob-padel").id, venue_name: V("ob-padel").name, starts_at: at(5, "19:00"), courts: 3, max_players: 12, scoring: "points", points_per_match: 24, status: "open", current_round: 0, play_type: "friendly", is_corporate: true, company_name: "Brightwater Energy" },
  ];
  event_players.push(
    ...[24, 25, 27, 28, 29, 30, 31, 32, 33].map((i, k) => ({ id: 600 + k, event_id: 501, name: short(i), user_id: P(i), level: people[i].level, status: "in", joined_round: 0 })),
    ...[0, 1, 2, 3, 4, 5, 6].map((i, k) => ({ id: 620 + k, event_id: 502, name: short(i), user_id: P(i), level: people[i].level, status: "in", joined_round: 0 })),
  );
  // Last week's night, finished: the results poster.
  const LAST_NIGHT = 503;
  const lastIdx = [0, 1, 2, 3, 4, 5, 6, 7];
  events.push({ id: LAST_NIGHT, format: "americano", title: "Friday Americano", organiser_id: P(12), venue_id: hop.id, venue_name: hop.name, starts_at: at(-3, "19:00"), courts: 2, max_players: 8, scoring: "points", points_per_match: 24, minutes_per_match: null, status: "finished", current_round: 3, finished_at: at(-3, "21:30"), play_type: "friendly" });
  event_players.push(...lastIdx.map((i, k) => ({ id: 640 + k, event_id: LAST_NIGHT, name: short(i), user_id: P(i), level: people[i].level, status: "in", joined_round: 0 })));
  const L = (k) => 640 + k;
  [
    [[0, 1, 2, 3, 15, 9], [4, 5, 6, 7, 13, 11]],
    [[0, 2, 4, 6, 14, 10], [1, 3, 5, 7, 12, 12]],
    [[0, 3, 5, 6, 16, 8], [1, 2, 4, 7, 11, 13]],
  ].forEach((round, ri) =>
    round.forEach(([a, b, c, d, s1, s2], court) =>
      event_matches.push({ id: 570 + ri * 10 + court, event_id: LAST_NIGHT, round: ri + 1, court: court + 1, team1_a: L(a), team1_b: L(b), team2_a: L(c), team2_b: L(d), score1: s1, score2: s2, level_state: null }),
    ),
  );
  const event_rounds = [
    ...[1, 2, 3].map((round) => ({ event_id: LAST_NIGHT, round, sitting_out: [], created_at: at(-3, `19:${String(round * 15).padStart(2, "0")}`) })),
    { event_id: NIGHT, round: 1, sitting_out: [], created_at: hoursAgo(0.9) },
    { event_id: NIGHT, round: 2, sitting_out: [], created_at: hoursAgo(0.4) },
  ];

  // ── A tournament, in the knockout: eight pairs ──
  const CUP = 700;
  const cupPairs = [[1, 4], [6, 9], [10, 13], [14, 24], [25, 31], [32, 37], [38, 5], [7, 11]];
  const tournament_entries = cupPairs.map(([a, b], k) => ({ id: 710 + k, tournament_id: CUP, user_id: P(a), partner_id: P(b), partner_name: null, name: `${short(a)} & ${short(b)}`, status: "in", level: Math.round(((people[a].level + people[b].level) / 2) * 10) / 10 }));
  const E = (k) => 710 + k;
  const tournament_matches = [
    // Quarter-finals: all played.
    { id: 730, round: 1, slot: 0, entry1: E(0), entry2: E(7), score1: 6, score2: 3, winner: E(0) },
    { id: 731, round: 1, slot: 1, entry1: E(3), entry2: E(4), score1: 4, score2: 6, winner: E(4) },
    { id: 732, round: 1, slot: 2, entry1: E(2), entry2: E(5), score1: 6, score2: 2, winner: E(2) },
    { id: 733, round: 1, slot: 3, entry1: E(1), entry2: E(6), score1: 7, score2: 5, winner: E(1) },
    // Semi-finals: one played, one to play.
    { id: 734, round: 2, slot: 0, entry1: E(0), entry2: E(4), score1: 6, score2: 4, winner: E(0) },
    { id: 735, round: 2, slot: 1, entry1: E(2), entry2: E(1), score1: null, score2: null, winner: null },
    // Final.
    { id: 736, round: 3, slot: 0, entry1: E(0), entry2: null, score1: null, score2: null, winner: null },
  ].map((m) => ({ ...m, tournament_id: CUP, stage: "knockout", group_no: 0, level_state: m.winner ? "confirmed" : null, created_at: hoursAgo(m.round === 1 ? 5 : 2) }));
  const ws = V("west-wood-leopardstown");
  const tournaments = [
    { id: CUP, name: "Winter Cup", organiser_id: P(10), venue_id: ws.id, venue_name: ws.name, starts_at: roundAgo(5), format: "knockout", max_pairs: 8, status: "knockout", play_type: "competitive" },
    { id: 701, name: "Christmas Cracker", organiser_id: P(24), venue_id: V("dublin-sports-dome").id, venue_name: V("dublin-sports-dome").name, starts_at: at(6, "10:00"), format: "groups", max_pairs: 12, group_count: 3, status: "entry", play_type: "competitive" },
  ];
  tournament_entries.push(...[[24, 25], [27, 28], [29, 30], [33, 34], [35, 36]].map(([a, b], k) => ({ id: 760 + k, tournament_id: 701, user_id: P(a), partner_id: P(b), partner_name: null, name: `${short(a)} & ${short(b)}`, status: "in", level: 4 })));

  // ── Chats ──
  const groups = [{ id: 800, name: "Tuesday Crew", created_by: me.id, created_at: hoursAgo(24 * 30) }];
  const group_members = [0, 1, 2, 3, 4, 5].map((i) => ({ group_id: 800, user_id: P(i), added_by: me.id, joined_at: hoursAgo(24 * 30) }));
  const say = (where, i, body, h) => ({ ...where, user_id: P(i), body, created_at: hoursAgo(h) });
  const nextGame = { game_id: 2006 }; // tomorrow 19:00, Druid Padel Kimmage
  const messages = [
    say(nextGame, 1, "Booked court 2. Bring balls if you have new ones 🎾", 20),
    say(nextGame, 2, "I've a fresh tube, sorted", 19.5),
    say(nextGame, 0, "Perfect. See you at 7", 19),
    say(nextGame, 1, "Still need a fourth, sharing it in the group", 6),
    say({ group_id: 800 }, 3, "Anyone free Thursday evening?", 30),
    say({ group_id: 800 }, 5, "I can do after 8", 29),
    say({ group_id: 800 }, 0, "Put up a game at Kimmage tomorrow, one spot left", 6),
    say({ group_id: 800 }, 4, "Great result last week btw 👏", 2),
    say({ game_id: 2002 }, 5, "Last spot going for tonight, level 3 to 5", 3),
  ];
  const notifications = [
    { user_id: me.id, type: "result", message: "Cian W entered the score for yesterday at Druid Padel Kimmage. Enter yours to confirm it.", created_at: hoursAgo(10) },
    { user_id: me.id, type: "player_joined", message: "Niamh K joined your game on Saturday at House of Padel.", created_at: hoursAgo(5) },
    { user_id: me.id, type: "ladder", message: "Méabh G challenged you on Kimmage Club Ladder.", created_at: hoursAgo(20), read: true },
  ];

  return {
    users: people.map((p) => ({ id: p.id, email: p.email, password: DEMO_LOGIN.password })),
    profiles,
    venues,
    connections,
    games,
    game_players,
    match_results,
    match_result_participants,
    match_result_sets,
    match_result_entries,
    leagues,
    league_entrants,
    league_fixtures,
    ladders,
    ladder_rungs,
    ladder_challenges,
    events,
    event_players,
    event_rounds,
    event_matches,
    tournaments,
    tournament_entries,
    tournament_matches,
    groups,
    group_members,
    messages,
    notifications,
  };
}

/** Puts the demo into a running stand-in database. */
export async function loadDemo(fakeUrl = "http://127.0.0.1:3199", now = new Date()) {
  const post = (path, body) => fetch(`${fakeUrl}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  await post("/__reset", {});
  const r = await post("/__seed", demoSeed(now));
  if (!r.ok) throw new Error(`The stand-in database refused the demo data (${r.status})`);
}

// Run directly: prints a summary (handy for checking it builds).
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const d = demoSeed();
  console.log(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.length])));
}
