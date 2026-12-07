// A stand-in for Supabase that runs on this computer, for the screen tests.
//
// It answers the same web requests the app sends to the real Supabase (sign-in,
// reading and writing tables, the database functions, photo uploads), but keeps
// everything in memory and forgets it when it stops. The live database is never
// contacted: the app is built pointing at this server instead.
//
// It's deliberately simple. It understands the parts of Supabase's request
// format the app uses (filters, ordering, paging, counting, inserts, upserts,
// updates, deletes) and acts out each database function the app calls, with the
// same rules as the real ones where a test depends on them.
//
// Start: node tests/e2e/fake-supabase.mjs [port]   (default 3199)
// Extra test-only endpoints, never in the real Supabase:
//   POST /__reset          wipe everything
//   POST /__seed           { table: [rows...] } add rows directly
//   GET  /__dump?table=x   read a table
//   POST /__login          { email } get a session for an existing user

import { applyMatch, oldGameBand, skillWordForLevel } from "../../src/lib/level.ts";
import { confirmationState } from "../../src/lib/formats/competitive.ts";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const PORT = Number(process.argv[2] ?? process.env.FAKE_SUPABASE_PORT ?? 3199);

// ── the data ────────────────────────────────────────────────────────────────
let db = {};
let users = []; // { id, email, password, created_at }
let files = new Map(); // "bucket/path" -> { type, body }
let nextId = 1000;
let dashboardMode = "data"; // "data" or "empty", for the founder dashboard tests

// Primary keys, so upserts and duplicate checks behave like the real tables.
const KEYS = {
  profiles: ["id"],
  game_players: ["game_id", "user_id"],
  game_waitlist: ["game_id", "user_id"],
  game_removals: ["game_id", "user_id"],
  connections: ["requester_id", "addressee_id"],
  blocks: ["blocker_id", "blocked_id"],
  group_members: ["group_id", "user_id"],
  match_results: ["game_id"], // one result per game (UNIQUE game_id)
  match_result_participants: ["result_id", "user_id"],
  match_result_sets: ["result_id", "set_number"],
  match_result_entries: ["result_id", "user_id", "set_number"],
  suspensions: ["user_id"],
  device_tokens: ["token"],
  launch_signups: ["email"],
};
// Tables whose rows get a numeric id when none is given.
const NUMERIC_ID = new Set([
  "games", "messages", "notifications", "match_results", "reports", "groups",
  "terms_acceptances", "chat_pins", "chat_archives", "push_outbox", "launch_signups",
  "events", "event_players", "event_matches",
  "corporate_enquiries", "tournaments", "tournament_entries", "tournament_matches",
  "leagues", "league_entrants", "league_fixtures", "ladders", "ladder_rungs", "ladder_challenges",
]);
const DEFAULTS = {
  games: () => ({ status: "active", guest_count: 0, is_manually_closed: false, recurs_weekly: false, group_id: null, creator_notified: false, is_competitive: true }),
  profiles: () => ({ is_admin: false, rating: null, avatar_url: null, bio: null, home_club: null, home_area: null, level: null, level_matches: 0, level_source: null }),
  notifications: () => ({ read: false }),
  events: () => ({ status: "open", current_round: 0, play_type: "friendly", finished_at: null, venue_id: null, mexicano_start: null }),
  leagues: () => ({ status: "active", group_id: null }),
  ladders: () => ({ accept_hours: 72, inactive_days: 21, group_id: null }),
  ladder_rungs: () => ({ partner_id: null }),
  league_entrants: () => ({ partner_id: null }),
  tournaments: () => ({ status: "entry", group_count: null, venue_id: null }),
  tournament_entries: () => ({ partner_id: null, partner_name: null, level: null }),
  tournament_matches: () => ({ group_no: 0, entry1: null, entry2: null, score1: null, score2: null, winner: null }),
  event_players: () => ({ status: "in", joined_round: 0, left_round: null, user_id: null, level: null }),
  match_results: () => ({ status: "pending", winning_team: null, confirmed_at: null, rating_applied: false, counts_for_rating: true }),
  reports: () => ({ status: "open" }),
  connections: () => ({ status: "accepted" }),
};
const BASE_RATING = { beginner: 800, improver: 900, intermediate: 1000, advanced: 1100, pro: 1200 };

function table(name) {
  return (db[name] ??= []);
}
function now() {
  return new Date().toISOString();
}

// ── sessions ────────────────────────────────────────────────────────────────
// An unsigned token with the same shape as Supabase's, so the app can read the
// user id and expiry from it.
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function tokenFor(user) {
  const exp = Math.floor(Date.now() / 1000) + 3600 * 24;
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: user.id, email: user.email, role: "authenticated", aud: "authenticated", exp })}.sig`;
}
function publicUser(u) {
  return {
    id: u.id, aud: "authenticated", role: "authenticated", email: u.email,
    email_confirmed_at: u.created_at, created_at: u.created_at, updated_at: u.created_at,
    app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [],
  };
}
function session(u) {
  const expires_in = 3600 * 24;
  return {
    access_token: tokenFor(u), token_type: "bearer", expires_in,
    expires_at: Math.floor(Date.now() / 1000) + expires_in,
    refresh_token: `refresh-${u.id}`, user: publicUser(u),
  };
}
function uidFrom(req) {
  const auth = req.headers.authorization ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString());
    return users.some((u) => u.id === claims.sub) ? claims.sub : null;
  } catch {
    return null;
  }
}

// ── request helpers ─────────────────────────────────────────────────────────
function send(res, status, body, headers = {}) {
  const h = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS",
    "Access-Control-Expose-Headers": "Content-Range, Content-Type",
    ...headers,
  };
  if (body === undefined || body === null) {
    res.writeHead(status, h);
    return res.end();
  }
  if (Buffer.isBuffer(body)) {
    res.writeHead(status, h);
    return res.end(body);
  }
  res.writeHead(status, { "Content-Type": "application/json", ...h });
  res.end(JSON.stringify(body));
}
function pgError(res, status, code, message) {
  send(res, status, { code, message, details: null, hint: null });
}
async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}
class DbError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// ── filters (Supabase's "column=op.value" format) ───────────────────────────
function parseValue(v) {
  if (v === "null") return null;
  if (v === "true") return true;
  if (v === "false") return false;
  return v;
}
function same(a, b) {
  if (a === null || a === undefined || b === null || b === undefined) return a == b;
  return String(a) === String(b);
}
function compare(a, b) {
  if (a === null || a === undefined) return b === null || b === undefined ? 0 : 1;
  if (b === null || b === undefined) return -1;
  const na = Number(a), nb = Number(b);
  if (typeof a !== "boolean" && a !== "" && b !== "" && !isNaN(na) && !isNaN(nb) && !/^\d{4}-/.test(String(a))) return na - nb;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}
function splitTop(s) {
  // Split on commas that aren't inside brackets.
  const out = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
function test(row, column, expr) {
  let negate = false;
  if (expr.startsWith("not.")) {
    negate = true;
    expr = expr.slice(4);
  }
  const dot = expr.indexOf(".");
  const op = expr.slice(0, dot);
  const raw = expr.slice(dot + 1);
  const v = row[column];
  let ok;
  switch (op) {
    case "eq": ok = same(v, parseValue(raw)); break;
    case "neq": ok = !same(v, parseValue(raw)); break;
    case "gt": ok = v != null && compare(v, raw) > 0; break;
    case "gte": ok = v != null && compare(v, raw) >= 0; break;
    case "lt": ok = v != null && compare(v, raw) < 0; break;
    case "lte": ok = v != null && compare(v, raw) <= 0; break;
    case "is": ok = raw === "null" ? v == null : same(v, parseValue(raw)); break;
    case "in": {
      const list = raw.replace(/^\(|\)$/g, "").split(",").map((x) => x.replace(/^"|"$/g, ""));
      ok = list.some((x) => same(v, x));
      break;
    }
    case "ilike":
    case "like": {
      const pattern = decodeURIComponent(raw).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/[*%]/g, ".*");
      ok = new RegExp(`^${pattern}$`, op === "ilike" ? "i" : "").test(String(v ?? ""));
      break;
    }
    default:
      throw new DbError("PGRST100", `fake-supabase: unsupported filter ${op}`);
  }
  return negate ? !ok : ok;
}
function testOr(row, list) {
  return splitTop(list.replace(/^\(|\)$/g, "")).some((part) => {
    if (part.startsWith("and(")) return splitTop(part.slice(4, -1)).every((p) => condition(row, p));
    return condition(row, part);
  });
}
function condition(row, part) {
  const dot = part.indexOf(".");
  return test(row, part.slice(0, dot), part.slice(dot + 1));
}
const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
function applyFilters(rows, params) {
  let out = rows;
  for (const [key, value] of params) {
    if (RESERVED.has(key)) continue;
    if (key === "or") out = out.filter((r) => testOr(r, value));
    else if (key === "and") out = out.filter((r) => splitTop(value.replace(/^\(|\)$/g, "")).every((p) => condition(r, p)));
    else out = out.filter((r) => test(r, key, value));
  }
  return out;
}
function applyOrder(rows, order) {
  if (!order) return rows;
  const keys = order.split(",").map((o) => {
    const [col, dir = "asc", nulls] = o.split(".");
    return { col, desc: dir === "desc", nullsFirst: nulls === "nullsfirst" };
  });
  return [...rows].sort((a, b) => {
    for (const k of keys) {
      const av = a[k.col], bv = b[k.col];
      if (av == null || bv == null) {
        if (av == null && bv == null) continue;
        const nullFirst = k.nullsFirst ?? k.desc; // Postgres: nulls last ascending, first descending
        return (av == null ? -1 : 1) * (nullFirst ? 1 : -1);
      }
      const c = compare(av, bv);
      if (c !== 0) return k.desc ? -c : c;
    }
    return 0;
  });
}
function project(rows, select) {
  if (!select || select.trim() === "*") return rows.map((r) => ({ ...r }));
  const cols = select.split(",").map((c) => c.trim()).filter(Boolean);
  if (cols.includes("*")) return rows.map((r) => ({ ...r }));
  return rows.map((r) => {
    const o = {};
    for (const c of cols) {
      const [name, alias] = c.includes(":") ? c.split(":").reverse() : [c, c];
      if (!(name in r) && !KNOWN_COLUMNS.has(name)) {
        throw new DbError("42703", `column ${name} does not exist`);
      }
      o[alias] = r[name] ?? null;
    }
    return o;
  });
}
// Columns that exist even when no row has set them yet.
const KNOWN_COLUMNS = new Set([
  "id", "name", "avatar_url", "home_club", "home_area", "bio", "skill_level", "rating", "is_admin",
  "created_at", "status", "winning_team", "confirmed_at", "game_id", "user_id", "team", "attended",
  "rating_change", "counts_for_rating", "group_id", "created_by", "body", "read", "type", "message",
  "result_id", "set_number", "team1_games", "team2_games", "joined_at", "venue", "location", "game_time",
  "max_players", "guest_count", "price_per_player", "duration_mins", "court_number", "recurs_weekly",
  "series_id", "is_manually_closed", "onboarded_at", "requester_id", "addressee_id", "blocker_id",
  "blocked_id", "reporter_id", "reported_id", "context", "message_id", "message_text", "reason",
  "details", "role", "archived_at", "pinned_at", "accepted_at", "terms_version", "privacy_version",
  "level", "level_matches", "level_source", "level_min", "level_max", "is_competitive", "level_change",
  "venue_id", "slug", "address", "area", "latitude", "longitude", "courts", "setting", "members_only",
  "website", "location_checked", "source_url",
]);
function keyOf(tableName, row) {
  const k = KEYS[tableName] ?? ["id"];
  return k.map((c) => String(row[c])).join("|");
}

// ── triggers: the database rules the tests rely on ──────────────────────────
function tournamentAdvance(m) {
  if (m.stage !== "knockout" || m.winner == null) return;
  const ko = table("tournament_matches").filter((x) => same(x.tournament_id, m.tournament_id) && x.stage === "knockout");
  if (m.round === Math.max(...ko.map((x) => x.round))) {
    table("tournaments").find((x) => same(x.id, m.tournament_id)).status = "finished";
    return;
  }
  const next = ko.find((x) => x.round === m.round + 1 && x.slot === Math.floor(m.slot / 2));
  if (next) next[m.slot % 2 === 0 ? "entry1" : "entry2"] = m.winner;
}

// Competitive nights and tournaments (20261207100000_competitive_formats.sql).
const eventUsers = (m) => [m.team1_a, m.team1_b, m.team2_a, m.team2_b].map((pid) => table("event_players").find((p) => same(p.id, pid))?.user_id ?? null);
const tournamentUsers = (m) =>
  [m.entry1, m.entry2].flatMap((eid) => {
    const e = table("tournament_entries").find((x) => same(x.id, eid));
    return [e?.user_id ?? null, e?.partner_id ?? null];
  });
function recordEntry(entriesTable, matchId, uid, score1, score2) {
  const t = table(entriesTable);
  const old = t.find((x) => same(x.match_id, matchId) && x.user_id === uid);
  if (old) Object.assign(old, { score1, score2 });
  else t.push({ match_id: Number(matchId), user_id: uid, score1, score2, level_change: null });
}
function levelCheck(entriesTable, m, users, weight) {
  if (m.level_state !== "waiting" && m.level_state != null) return m.level_state;
  const entries = table(entriesTable).filter((x) => same(x.match_id, m.id)).map((x) => ({ userId: x.user_id, score1: x.score1, score2: x.score2 }));
  const state = confirmationState(users, entries);
  m.level_state = state;
  if (state !== "confirmed" && state !== "draw") return state;
  const agreed = entries.find((x) => users.includes(x.userId));
  Object.assign(m, { score1: agreed.score1, score2: agreed.score2 });
  if (state === "draw") return state;
  const prof = users.map((u) => table("profiles").find((p) => p.id === u));
  const lv = prof.map((p) => (p.level == null ? 3.5 : Number(p.level)));
  const avg = [(lv[0] + lv[1]) / 2, (lv[2] + lv[3]) / 2];
  prof.forEach((p, i) => {
    const team = i < 2 ? 0 : 1;
    const r = applyMatch({ level: lv[i], matches: p.level_matches ?? 0, teamAvg: avg[team], oppAvg: avg[1 - team], won: (team === 0) === agreed.score1 > agreed.score2, competitive: true, weight });
    const shorts = (p.level_short_matches ?? 0) + (weight < 1 ? 1 : 0);
    Object.assign(p, { level: r.level, level_matches: (p.level_matches ?? 0) + (weight >= 1 || shorts % 4 === 0 ? 1 : 0), level_short_matches: shorts });
    const e = table(entriesTable).find((x) => same(x.match_id, m.id) && x.user_id === p.id);
    if (e) e.level_change = r.change;
  });
  return state;
}

function beforeInsert(name, row, uid) {
  if (NUMERIC_ID.has(name) && row.id == null) row.id = nextId++;
  if (row.created_at == null) row.created_at = now();
  Object.assign(row, { ...(DEFAULTS[name]?.() ?? {}), ...row });

  if (uid && name !== "suspensions" && SUSPENDABLE.has(name) && table("suspensions").some((s) => s.user_id === uid)) {
    throw new DbError("42501", "Your account is suspended. Contact Padel Loop support if you think this is a mistake.");
  }
  if (name === "profiles" && row.rating == null) {
    row.rating = BASE_RATING[(row.skill_level ?? "").toLowerCase()] ?? 1000;
  }
  // As the levels migration's protect trigger does: a player's own new profile
  // never arrives with a level. (Test set-up, with no uid, can give one.)
  if (name === "profiles" && uid) Object.assign(row, { level: null, level_matches: 0, level_source: null });
  // As games_venue_fields() does: a game at a listed venue shows its name and area.
  if (name === "games" && row.venue_id != null) {
    const v = table("venues").find((x) => same(x.id, row.venue_id));
    if (v) Object.assign(row, { venue: v.name, location: v.area });
  }
  // As games_level_fields() does: a range from the word when none is sent.
  if (name === "games" && (row.level_min == null || row.level_max == null)) {
    [row.level_min, row.level_max] = oldGameBand(row.skill_level);
  }
  // As tournament_entry_rules() does: entries close at the draw; past the cap, wait.
  if (name === "tournament_entries") {
    const t = table("tournaments").find((x) => same(x.id, row.tournament_id));
    if (!t || t.status !== "entry") throw new DbError("P0001", "Entries are closed");
    const live = table("tournament_entries").filter((e) => same(e.tournament_id, row.tournament_id) && e.status !== "withdrawn");
    const people = [row.user_id, row.partner_id].filter(Boolean);
    if (live.some((e) => people.includes(e.user_id) || (e.partner_id && people.includes(e.partner_id)))) throw new DbError("23505", "One of you is already entered");
    row.status = live.filter((e) => e.status === "in").length >= t.max_pairs ? "waiting" : "in";
  }
  // As event_match_level_state() does: a competitive court waits for all four (or never counts, with a guest).
  if (name === "event_matches") {
    const e = table("events").find((x) => same(x.id, row.event_id));
    row.level_state = e?.play_type === "competitive" ? (confirmationState(eventUsers(row), []) === "unrated" ? "unrated" : "waiting") : null;
  }
  if (name === "ladder_rungs") {
    const rungs = table("ladder_rungs").filter((r) => same(r.ladder_id, row.ladder_id));
    row.position = rungs.reduce((m, r) => Math.max(m, r.position), 0) + 1;
    row.last_active_at = now();
  }
  if (name === "game_players") {
    if (row.joined_at == null) row.joined_at = now();
    const game = table("games").find((g) => same(g.id, row.game_id));
    if (game && uid && row.user_id === uid) {
      if (table("game_removals").some((r) => same(r.game_id, row.game_id) && r.user_id === uid)) {
        throw new DbError("P0001", "You were removed from this game.");
      }
      const players = table("game_players").filter((p) => same(p.game_id, row.game_id)).length;
      if (players + (game.guest_count ?? 0) >= game.max_players) throw new DbError("P0001", "This game is full.");
    }
  }
}
const SUSPENDABLE = new Set(["messages", "games", "game_players", "game_waitlist", "connections", "groups"]);

function afterInsert(name, row) {
  // The organiser hears when someone joins, as the live database does.
  if (name === "game_players") {
    const game = table("games").find((g) => same(g.id, row.game_id));
    if (game && game.created_by && game.created_by !== row.user_id) {
      const who = table("profiles").find((p) => p.id === row.user_id)?.name ?? "A player";
      insertRows("notifications", [{ user_id: game.created_by, game_id: game.id, type: "player_joined", message: `${who} joined your game at ${game.venue}.` }], null);
    }
    table("game_waitlist").splice(0, Infinity, ...table("game_waitlist").filter((w) => !(same(w.game_id, row.game_id) && w.user_id === row.user_id)));
  }
}

function insertRows(name, rows, uid, { upsert = false, ignore = false, onConflict } = {}) {
  const t = table(name);
  const out = [];
  for (const input of rows) {
    const row = { ...input };
    beforeInsert(name, row, uid);
    const conflictCols = onConflict ? onConflict.split(",") : KEYS[name] ?? ["id"];
    const existing = t.find((r) => conflictCols.every((c) => same(r[c], row[c])));
    if (existing) {
      if (ignore) continue;
      if (!upsert) throw new DbError("23505", `duplicate key value violates unique constraint "${name}_pkey"`, 409);
      Object.assign(existing, input);
      out.push(existing);
      continue;
    }
    t.push(row);
    afterInsert(name, row);
    out.push(row);
  }
  return out;
}

// ── the database functions the app calls ────────────────────────────────────
function need(uid) {
  if (!uid) throw new DbError("42501", "Not authenticated");
}
// Leagues and ladders: the same rules as 20261206130000_leagues_ladders.sql.
const sortIds = (a) => [...a].sort();
function notify(userIds, type, message) {
  insertRows("notifications", userIds.filter(Boolean).map((user_id) => ({ user_id, type, message })), null);
}
function myRung(ladderId, uid) {
  return table("ladder_rungs").find((r) => same(r.ladder_id, ladderId) && !r.removed_at && (r.user_id === uid || r.partner_id === uid));
}
function removalReason(p) {
  const r = (p ?? "").trim();
  if (r.length < 3 || r.length > 200) throw new DbError("P0001", "Give a reason, from 3 to 200 characters");
  return r;
}
function climb(rung, to) {
  for (const r of table("ladder_rungs")) if (same(r.ladder_id, rung.ladder_id) && r.position >= to && r.position < rung.position) r.position++;
  rung.position = to;
}
function challengerWins(c) {
  const ch = table("ladder_rungs").find((r) => same(r.id, c.challenger_id));
  const d = table("ladder_rungs").find((r) => same(r.id, c.defender_id));
  if (ch.position > d.position) climb(ch, d.position);
}
const RPC = {
  // Tournaments (20261206160000_tournaments.sql), simplified.
  tournament_withdraw({ p_entry_id }, uid) {
    need(uid);
    const e = table("tournament_entries").find((x) => same(x.id, p_entry_id));
    if (!e) throw new DbError("P0002", "Entry not found");
    const t = table("tournaments").find((x) => same(x.id, e.tournament_id));
    if (![e.user_id, e.partner_id, t.organiser_id].includes(uid)) throw new DbError("42501", "Only the pair or the organiser can withdraw this entry");
    if (t.status !== "entry") throw new DbError("P0001", "The draw has been made: ask the organiser");
    const was = e.status;
    e.status = "withdrawn";
    if (was === "in") {
      const next = table("tournament_entries").filter((x) => same(x.tournament_id, t.id) && x.status === "waiting").sort((a, b) => a.id - b.id)[0];
      if (next) next.status = "in";
    }
    return null;
  },
  tournament_save_draw({ p_tournament_id, p_stage, p_matches }, uid) {
    need(uid);
    const t = table("tournaments").find((x) => same(x.id, p_tournament_id));
    if (!t) throw new DbError("P0002", "Tournament not found");
    if (t.organiser_id !== uid) throw new DbError("42501", "Only the organiser can make the draw");
    if (p_stage === "group") {
      insertRows("tournament_matches", p_matches.map((m) => ({ tournament_id: t.id, stage: "group", group_no: m.group, round: 1, slot: m.slot, entry1: m.a, entry2: m.b })), uid);
      t.status = "groups";
      return null;
    }
    const size = p_matches.length * 2;
    insertRows("tournament_matches", p_matches.map((m) => ({ tournament_id: t.id, stage: "knockout", round: 1, slot: m.slot, entry1: m.a, entry2: m.b })), uid);
    for (let r = 2; size / 2 ** r >= 1; r++) {
      insertRows("tournament_matches", Array.from({ length: size / 2 ** r }, (_, s) => ({ tournament_id: t.id, stage: "knockout", round: r, slot: s })), uid);
    }
    t.status = "knockout";
    for (const m of table("tournament_matches").filter((x) => same(x.tournament_id, t.id) && x.stage === "knockout" && x.round === 1 && x.entry2 == null)) {
      m.winner = m.entry1;
      tournamentAdvance(m);
    }
    return null;
  },
  tournament_score({ p_match_id, p_score1, p_score2 }, uid) {
    need(uid);
    const m = table("tournament_matches").find((x) => same(x.id, p_match_id));
    if (!m) throw new DbError("P0002", "Match not found");
    const t = table("tournaments").find((x) => same(x.id, m.tournament_id));
    const inMatch = table("tournament_entries").some((e) => (same(e.id, m.entry1) || same(e.id, m.entry2)) && [e.user_id, e.partner_id].includes(uid));
    if (t.organiser_id !== uid && !inMatch) throw new DbError("42501", "Only the organiser or a player in this match can enter its score");
    if (p_score1 === p_score2) throw new DbError("P0001", "Enter both scores; there has to be a winner");
    if (m.level_state === "confirmed") throw new DbError("P0001", "All four players confirmed this score, so it can't change");
    Object.assign(m, { score1: p_score1, score2: p_score2, winner: p_score1 > p_score2 ? m.entry1 : m.entry2 });
    tournamentAdvance(m);
    if (t.play_type === "competitive") {
      if (inMatch) recordEntry("tournament_score_entries", m.id, uid, p_score1, p_score2);
      levelCheck("tournament_score_entries", m, tournamentUsers(m), 1);
    }
    return null;
  },
  tournament_confirm_score({ p_match_id, p_score1, p_score2 }, uid) {
    need(uid);
    const m = table("tournament_matches").find((x) => same(x.id, p_match_id));
    if (!m) throw new DbError("P0002", "Match not found");
    const t = table("tournaments").find((x) => same(x.id, m.tournament_id));
    if (!tournamentUsers(m).includes(uid)) throw new DbError("42501", "Only the four players in this match can confirm its score");
    if (t.play_type !== "competitive") throw new DbError("P0001", "This is a friendly tournament: there's nothing to confirm");
    if (m.level_state === "disputed") throw new DbError("P0001", "The four scores didn't match, so this match won't change levels");
    if (m.level_state === "confirmed") return "confirmed";
    recordEntry("tournament_score_entries", m.id, uid, p_score1, p_score2);
    const users = tournamentUsers(m);
    const entries = table("tournament_score_entries").filter((x) => same(x.match_id, m.id)).map((x) => ({ userId: x.user_id, score1: x.score1, score2: x.score2 }));
    // As tournament_level_check(): four agreeing on another score correct the bracket.
    if (confirmationState(users, entries) === "confirmed" && (entries[0].score1 !== m.score1 || entries[0].score2 !== m.score2)) {
      Object.assign(m, { score1: entries[0].score1, score2: entries[0].score2, winner: entries[0].score1 > entries[0].score2 ? m.entry1 : m.entry2 });
      tournamentAdvance(m);
    }
    return levelCheck("tournament_score_entries", m, users, 1);
  },
  league_set_fixtures({ p_league_id, p_fixtures }, uid) {
    need(uid);
    const l = table("leagues").find((x) => same(x.id, p_league_id));
    if (!l) throw new DbError("P0002", "League not found");
    if (l.organiser_id !== uid) throw new DbError("42501", "Only the organiser can set the fixtures");
    if (table("league_fixtures").some((f) => same(f.league_id, p_league_id))) throw new DbError("P0001", "The fixtures are already set");
    const rows = insertRows("league_fixtures", p_fixtures.map((f) => ({ league_id: Number(p_league_id), week: f.week, team1: sortIds(f.team1), team2: sortIds(f.team2) })), uid);
    for (const f of rows) notify([...f.team1, ...f.team2], "league_fixture", `New fixture in ${l.name}: week ${f.week}. Arrange the game with the other side.`);
    return rows.length;
  },
  league_results({ p_league_id }) {
    const out = [];
    for (const f of table("league_fixtures").filter((x) => same(x.league_id, p_league_id) && (x.status ?? "scheduled") === "scheduled")) {
      for (const r of table("match_results").filter((x) => x.status === "confirmed")) {
        const ps = table("match_result_participants").filter((p) => same(p.result_id, r.id));
        const t1 = sortIds(ps.filter((p) => p.team === 1).map((p) => p.user_id)).join();
        const t2 = sortIds(ps.filter((p) => p.team === 2).map((p) => p.user_id)).join();
        const sets = table("match_result_sets").filter((x) => same(x.result_id, r.id));
        const g1 = sets.reduce((s, x) => s + x.team1_games, 0), g2 = sets.reduce((s, x) => s + x.team2_games, 0);
        const a = f.team1.join(), b = f.team2.join();
        if (t1 === a && t2 === b) { out.push({ fixture_id: f.id, result_id: r.id, team1_games: g1, team2_games: g2 }); break; }
        if (t1 === b && t2 === a) { out.push({ fixture_id: f.id, result_id: r.id, team1_games: g2, team2_games: g1 }); break; }
      }
    }
    return out;
  },
  // Removing players (20261207110000_league_ladder_removals.sql).
  league_remove_player({ p_league_id, p_user_id, p_reason, p_outcome }, uid) {
    need(uid);
    const l = table("leagues").find((x) => same(x.id, p_league_id));
    if (!l) throw new DbError("P0002", "League not found");
    if (l.organiser_id !== uid) throw new DbError("42501", "Only the organiser can remove a player");
    const reason = removalReason(p_reason);
    if (!["cancel", "walkover"].includes(p_outcome)) throw new DbError("P0001", "Choose whether their fixtures are cancelled or given as walkovers");
    const en = table("league_entrants").find((e) => same(e.league_id, p_league_id) && !e.removed_at && (e.user_id === p_user_id || e.partner_id === p_user_id));
    if (!en) throw new DbError("P0002", "They're not in this league");
    const members = [en.user_id, en.partner_id].filter(Boolean);
    const played = new Set(RPC.league_results({ p_league_id }).map((r) => String(r.fixture_id)));
    let n = 0;
    for (const f of table("league_fixtures").filter((x) => same(x.league_id, p_league_id) && (x.status ?? "scheduled") === "scheduled" && !played.has(String(x.id)))) {
      const their = f.team1.some((u) => members.includes(u)) ? 1 : f.team2.some((u) => members.includes(u)) ? 2 : 0;
      if (!their) continue;
      Object.assign(f, { status: p_outcome === "walkover" ? "walkover" : "cancelled", walkover_winner: p_outcome === "walkover" ? 3 - their : null, closed_reason: reason });
      const winners = their === 1 ? f.team2 : f.team1;
      for (const u of [...f.team1, ...f.team2].filter((u) => !members.includes(u))) {
        notify([u], "league_fixture_closed", p_outcome === "walkover" && winners.includes(u)
          ? `Week ${f.week} in ${l.name}: ${en.name} left the league, so you get a walkover (a win).`
          : `Week ${f.week} in ${l.name}: ${en.name} left the league, so this fixture is cancelled.`);
      }
      n++;
    }
    Object.assign(en, { removed_at: now(), removed_reason: reason, removed_by: uid });
    notify(members, "league_removed", `You've been removed from ${l.name}. The organiser said: "${reason}". Your past results stay in the table.`);
    return n;
  },
  ladder_remove_player({ p_ladder_id, p_user_id, p_reason }, uid) {
    need(uid);
    const l = table("ladders").find((x) => same(x.id, p_ladder_id));
    if (!l) throw new DbError("P0002", "Ladder not found");
    if (l.organiser_id !== uid) throw new DbError("42501", "Only the organiser can remove a player");
    const reason = removalReason(p_reason);
    const rg = table("ladder_rungs").find((r) => same(r.ladder_id, p_ladder_id) && !r.removed_at && (r.user_id === p_user_id || r.partner_id === p_user_id));
    if (!rg) throw new DbError("P0002", "They're not on this ladder");
    for (const c of table("ladder_challenges").filter((c) => same(c.ladder_id, p_ladder_id) && ["pending", "accepted"].includes(c.status) && (same(c.challenger_id, rg.id) || same(c.defender_id, rg.id)))) {
      c.status = "cancelled";
      const other = table("ladder_rungs").find((r) => same(r.id, same(c.challenger_id, rg.id) ? c.defender_id : c.challenger_id));
      notify([other.user_id, other.partner_id], "ladder_result", `Your challenge with ${rg.name} on ${l.name} is cancelled: they've left the ladder.`);
    }
    const old = rg.position;
    Object.assign(rg, { position: null, removed_at: now(), removed_reason: reason });
    for (const r of table("ladder_rungs")) if (same(r.ladder_id, p_ladder_id) && !r.removed_at && r.position > old) r.position--;
    notify([rg.user_id, rg.partner_id], "ladder_removed", `You've been removed from ${l.name}. The organiser said: "${reason}".`);
    return null;
  },
  // The founders' area (20261206150000_founders_area.sql): an approved admin only.
  is_founder(_args, uid) {
    return !!uid && RPC.is_admin({}, uid) && table("founder_access").some((f) => f.user_id === uid);
  },
  founder_overview({ p_days = 28 }, uid) {
    if (!RPC.is_founder({}, uid)) throw new DbError("42501", "Only approved founders can see this.");
    const DAY = 864e5;
    const dayKey = (t) => new Date(t).toISOString().slice(0, 10);
    const monday = (t) => { const d = new Date(dayKey(t)); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return dayKey(d); };
    const from = Date.now() - p_days * DAY;
    const games = table("games").map((g) => ({ ...g, filled: table("game_players").filter((p) => same(p.game_id, g.id)).length + (g.guest_count ?? 0) >= g.max_players }));
    const activity = [
      ...table("game_players").map((p) => { const g = games.find((x) => same(x.id, p.game_id)); return g && g.status !== "cancelled" ? { u: p.user_id, w: monday(g.game_time) } : null; }),
      ...games.map((g) => ({ u: g.created_by, w: monday(g.created_at) })),
    ].filter(Boolean);
    const weeks = Array.from({ length: 8 }, (_, i) => monday(Date.now() - (7 - i) * 7 * DAY));
    const active = (w) => new Set(activity.filter((a) => a.w === w).map((a) => a.u));
    const inRange = games.filter((g) => Date.parse(g.created_at) >= from);
    const venues = new Map();
    for (const g of inRange.filter((g) => g.status !== "cancelled")) {
      const v = venues.get(g.venue) ?? { name: g.venue, games: 0, filled: 0 };
      v.games++; if (g.filled) v.filled++; venues.set(g.venue, v);
    }
    return {
      days: p_days,
      generated_at: now(),
      signups_by_day: Array.from({ length: p_days }, (_, i) => { const d = dayKey(Date.now() - (p_days - 1 - i) * DAY); return { day: d, count: table("profiles").filter((p) => dayKey(p.created_at ?? now()) === d).length }; }),
      weeks: weeks.map((w, i) => {
        const a = active(w), next = weeks[i + 1] ? active(weeks[i + 1]) : new Set();
        const made = games.filter((g) => monday(g.created_at) === w);
        return { week: w, signups: table("profiles").filter((p) => monday(p.created_at ?? now()) === w).length, active: a.size,
          games_created: made.length, games_filled: made.filter((g) => g.filled && g.status !== "cancelled").length,
          came_back: [...a].filter((u) => next.has(u)).length, next_week_over: i < weeks.length - 1 };
      }),
      totals: {
        players: table("profiles").length,
        signups: table("profiles").filter((p) => Date.parse(p.created_at ?? now()) >= from).length,
        active: new Set(activity.filter((a) => Date.parse(a.w) >= from - 7 * DAY).map((a) => a.u)).size,
        games_created: inRange.length,
        games_filled: inRange.filter((g) => g.filled && g.status !== "cancelled").length,
        games_cancelled: inRange.filter((g) => g.status === "cancelled").length,
        events_run: table("events").filter((e) => ["live", "finished"].includes(e.status)).length,
        event_players: table("event_players").length,
        leagues: table("leagues").length,
        ladders: table("ladders").length,
        tournaments: null,
        reports_waiting: table("reports").filter((r) => r.status === "open").length,
        enquiries_new: table("corporate_enquiries").filter((c) => (c.status ?? "new") === "new").length,
      },
      top_venues: [...venues.values()].sort((a, b) => b.games - a.games).slice(0, 6),
      enquiries: [...table("corporate_enquiries")].reverse().map((c) => ({ status: "new", phone: null, message: null, ...c })),
    };
  },
  founder_set_enquiry_status({ p_id, p_status }, uid) {
    if (!RPC.is_founder({}, uid)) throw new DbError("42501", "Only approved founders can do this.");
    const c = table("corporate_enquiries").find((x) => same(x.id, p_id));
    if (c) c.status = p_status;
    return null;
  },
  ladder_tidy() {
    return 0;
  },
  ladder_challenge({ p_defender_rung }, uid) {
    need(uid);
    const d = table("ladder_rungs").find((r) => same(r.id, p_defender_rung));
    if (!d) throw new DbError("P0002", "Not on this ladder");
    const me = myRung(d.ladder_id, uid);
    if (!me) throw new DbError("42501", "You're not on this ladder");
    if (!(d.position < me.position && me.position - d.position <= 3)) throw new DbError("P0001", "You can challenge someone up to 3 places above you");
    const open = table("ladder_challenges").filter((c) => ["pending", "accepted"].includes(c.status));
    if (open.some((c) => [c.challenger_id, c.defender_id].some((x) => same(x, me.id) || same(x, d.id)))) throw new DbError("P0001", "One of you already has a challenge open");
    const l = table("ladders").find((x) => same(x.id, d.ladder_id));
    const [c] = insertRows("ladder_challenges", [{ ladder_id: d.ladder_id, challenger_id: me.id, defender_id: d.id, status: "pending", respond_by: new Date(Date.now() + l.accept_hours * 3600e3).toISOString(), challenger_won: null, score: null }], uid);
    notify([d.user_id, d.partner_id], "ladder_challenge", `${me.name} challenged you on ${l.name}.`);
    return c.id;
  },
  ladder_respond({ p_challenge_id, p_accept }, uid) {
    need(uid);
    const c = table("ladder_challenges").find((x) => same(x.id, p_challenge_id));
    if (!c) throw new DbError("P0002", "Challenge not found");
    if (!same(myRung(c.ladder_id, uid)?.id, c.defender_id)) throw new DbError("42501", "Only the challenged player can answer");
    if (c.status !== "pending") throw new DbError("P0001", "This challenge has already been answered");
    if (p_accept) c.status = "accepted";
    else {
      challengerWins(c);
      Object.assign(c, { status: "declined", challenger_won: true });
    }
    return null;
  },
  ladder_report({ p_challenge_id, p_challenger_won, p_score }, uid) {
    need(uid);
    const c = table("ladder_challenges").find((x) => same(x.id, p_challenge_id));
    if (!c) throw new DbError("P0002", "Challenge not found");
    const l = table("ladders").find((x) => same(x.id, c.ladder_id));
    const mine = myRung(c.ladder_id, uid);
    if (!same(mine?.id, c.challenger_id) && !same(mine?.id, c.defender_id) && l.organiser_id !== uid) throw new DbError("42501", "Only the two sides or the organiser can report the result");
    if (c.status !== "accepted") throw new DbError("P0001", "Only an accepted challenge can have a result");
    if (p_challenger_won) challengerWins(c);
    Object.assign(c, { status: "played", challenger_won: p_challenger_won, score: p_score?.trim() || null, played_at: now() });
    return null;
  },
  // Social nights: the same checks as 20261206120000_social_events.sql.
  start_event_round({ p_event_id, p_round, p_matches, p_sitting_out = [] }, uid) {
    need(uid);
    const e = table("events").find((x) => same(x.id, p_event_id));
    if (!e) throw new DbError("P0002", "Event not found");
    if (e.organiser_id !== uid) throw new DbError("42501", "Only the organiser can start a round");
    if (!["open", "live"].includes(e.status)) throw new DbError("P0001", "This event has ended");
    if (Number(p_round) !== Number(e.current_round) + 1) throw new DbError("P0001", `Round ${p_round} has already started. Refresh to see it.`);
    const prev = table("event_matches").filter((m) => same(m.event_id, p_event_id) && Number(m.round) === Number(e.current_round));
    if (prev.some((m) => m.score1 == null)) throw new DbError("P0001", "Enter every court's score before the next round");
    const placed = [...p_sitting_out, ...p_matches.flatMap((m) => [...m.team1, ...m.team2])].map(Number).sort((a, b) => a - b);
    const expected = table("event_players").filter((p) => same(p.event_id, p_event_id) && p.status === "in").map((p) => Number(p.id)).sort((a, b) => a - b);
    if (JSON.stringify(placed) !== JSON.stringify(expected)) throw new DbError("P0001", "Every player who's in must be on a court or sitting out, once");
    if (p_matches.length > e.courts) throw new DbError("P0001", "More courts than booked");
    table("event_rounds").push({ event_id: Number(p_event_id), round: Number(p_round), sitting_out: p_sitting_out.map(Number) });
    insertRows("event_matches", p_matches.map((m) => ({
      event_id: Number(p_event_id), round: Number(p_round), court: m.court,
      team1_a: m.team1[0], team1_b: m.team1[1], team2_a: m.team2[0], team2_b: m.team2[1], score1: null, score2: null,
    })), uid);
    e.current_round = Number(p_round);
    e.status = "live";
    return null;
  },
  enter_event_score({ p_match_id, p_score1, p_score2 }, uid) {
    need(uid);
    const m = table("event_matches").find((x) => same(x.id, p_match_id));
    if (!m) throw new DbError("P0002", "Match not found");
    const e = table("events").find((x) => same(x.id, m.event_id));
    if (e.status !== "live") throw new DbError("P0001", "Scores can only be entered while the event is on");
    const onCourt = table("event_players").some((p) => [m.team1_a, m.team1_b, m.team2_a, m.team2_b].some((id) => same(id, p.id)) && p.user_id === uid);
    if (e.organiser_id !== uid && !onCourt) throw new DbError("42501", "Only the organiser or a player on this court can enter its score");
    if (e.scoring === "points" && p_score1 + p_score2 !== e.points_per_match) throw new DbError("P0001", `The two scores must add up to ${e.points_per_match}`);
    if (m.level_state === "confirmed" || m.level_state === "draw") throw new DbError("P0001", "All four players confirmed this score, so it can't change");
    Object.assign(m, { score1: p_score1, score2: p_score2, entered_by: uid, entered_at: new Date().toISOString() });
    if (m.level_state === "waiting" && onCourt) {
      recordEntry("event_score_entries", m.id, uid, p_score1, p_score2);
      levelCheck("event_score_entries", m, eventUsers(m), 0.25);
    }
    return null;
  },
  event_confirm_score({ p_match_id, p_score1, p_score2 }, uid) {
    need(uid);
    const m = table("event_matches").find((x) => same(x.id, p_match_id));
    if (!m) throw new DbError("P0002", "Match not found");
    const e = table("events").find((x) => same(x.id, m.event_id));
    if (!eventUsers(m).includes(uid)) throw new DbError("42501", "Only the four players on this court can confirm its score");
    if (!["live", "finished"].includes(e.status)) throw new DbError("P0001", "This night isn't on");
    if (m.level_state == null) throw new DbError("P0001", "This is a friendly night: there's nothing to confirm");
    if (m.level_state === "unrated") throw new DbError("P0001", "A guest played on this court, so it doesn't count for levels");
    if (m.level_state === "disputed") throw new DbError("P0001", "The four scores didn't match, so this match won't change levels");
    if (m.level_state !== "waiting") return m.level_state;
    if (m.score1 == null) throw new DbError("P0001", "Enter the score first");
    if (e.scoring === "points" && p_score1 + p_score2 !== e.points_per_match) throw new DbError("P0001", `The two scores must add up to ${e.points_per_match}`);
    recordEntry("event_score_entries", m.id, uid, p_score1, p_score2);
    return levelCheck("event_score_entries", m, eventUsers(m), 0.25);
  },
  is_admin(_args, uid) {
    return table("profiles").find((p) => p.id === uid)?.is_admin === true;
  },
  start_match_result({ p_game_id, p_team1, p_team2 }, uid) {
    need(uid);
    const game = table("games").find((g) => same(g.id, p_game_id));
    if (!game) throw new DbError("P0001", `Game ${p_game_id} not found`);
    if (game.created_by !== uid) throw new DbError("P0001", "Only the game owner can start the match");
    const roster = table("game_players").filter((p) => same(p.game_id, p_game_id)).map((p) => p.user_id);
    if (p_team1.length !== 2 || p_team2.length !== 2) throw new DbError("P0001", "Each team needs exactly 2 players");
    if (roster.length !== 4 || ![...p_team1, ...p_team2].every((u) => roster.includes(u))) {
      throw new DbError("P0001", "Teams must be made up of the players in this game");
    }
    return startResult(p_game_id, uid, p_team1, p_team2, true);
  },
  start_unrated_match({ p_game_id, p_team1, p_team2 }, uid) {
    need(uid);
    const game = table("games").find((g) => same(g.id, p_game_id));
    if (!game) throw new DbError("P0001", "This game no longer exists.");
    if (game.created_by !== uid) throw new DbError("P0001", "Only the organiser can start the match.");
    if ((game.guest_count ?? 0) === 0 && game.max_players !== 2) throw new DbError("P0001", "This game counts towards ratings, so start it the usual way.");
    const roster = table("game_players").filter((p) => same(p.game_id, p_game_id)).map((p) => p.user_id);
    if (roster.length + (game.guest_count ?? 0) < game.max_players) throw new DbError("P0001", "The game isn’t full yet.");
    const all = [...(p_team1 ?? []), ...(p_team2 ?? [])];
    if (all.length !== roster.length || !all.every((u) => roster.includes(u))) throw new DbError("P0001", "Put every player in this game on a team.");
    return startResult(p_game_id, uid, p_team1 ?? [], p_team2 ?? [], false);
  },
  submit_result_entry({ p_game_id, p_sets, p_absent = [] }, uid) {
    need(uid);
    const result = table("match_results").find((r) => same(r.game_id, p_game_id));
    if (!result) throw new DbError("P0001", `No match has been started for game ${p_game_id}`);
    if (result.status === "confirmed") throw new DbError("P0001", "Result already finalised");
    const parts = table("match_result_participants").filter((p) => same(p.result_id, result.id));
    if (!parts.some((p) => p.user_id === uid)) throw new DbError("P0001", "Caller is not a participant in this match");
    let t1 = 0, t2 = 0;
    p_sets.forEach((s, i) => {
      if (s.team1_games === s.team2_games) throw new DbError("P0001", `Set ${i + 1} is tied — each set needs a winner`);
      if (s.team1_games > s.team2_games) t1++;
      else t2++;
    });
    if (t1 === t2) throw new DbError("P0001", "These set scores have no overall winner");
    const entries = table("match_result_entries");
    db.match_result_entries = entries.filter((e) => !(same(e.result_id, result.id) && e.user_id === uid));
    p_sets.forEach((s, i) => table("match_result_entries").push({ result_id: result.id, user_id: uid, set_number: i + 1, team1_games: s.team1_games, team2_games: s.team2_games, created_at: now() }));
    const sheets = new Map();
    for (const e of table("match_result_entries").filter((e) => same(e.result_id, result.id))) {
      sheets.set(e.user_id, (sheets.get(e.user_id) ?? "") + `${e.set_number}:${e.team1_games}-${e.team2_games};`);
    }
    if (sheets.size < parts.length) return { status: result.status, submitted: sheets.size, total: parts.length };
    if (new Set(sheets.values()).size > 1) {
      result.status = "disputed";
      return { status: "disputed", submitted: sheets.size, total: parts.length };
    }
    db.match_result_sets = table("match_result_sets").filter((s) => !same(s.result_id, result.id));
    p_sets.forEach((s, i) => table("match_result_sets").push({ result_id: result.id, set_number: i + 1, team1_games: s.team1_games, team2_games: s.team2_games }));
    Object.assign(result, { status: "confirmed", winning_team: t1 > t2 ? 1 : 2, confirmed_at: now() });
    // Levels, with the same maths as the migration (src/lib/level.ts).
    const game = table("games").find((g) => same(g.id, result.game_id));
    const competitive = game?.is_competitive !== false;
    const levelOf = (uidOf) => Number(table("profiles").find((x) => x.id === uidOf)?.level ?? 3.5);
    const avg = (team) => {
      const ids = parts.filter((x) => x.team === team).map((x) => x.user_id);
      return ids.reduce((sum, id) => sum + levelOf(id), 0) / ids.length;
    };
    const avgs = { 1: avg(1), 2: avg(2) };
    for (const p of parts) {
      p.attended = !(p_absent ?? []).includes(p.user_id);
      if (result.counts_for_rating) {
        const prof = table("profiles").find((x) => x.id === p.user_id);
        if (prof) {
          const next = applyMatch({
            level: levelOf(p.user_id),
            matches: prof.level_matches ?? 0,
            teamAvg: avgs[p.team],
            oppAvg: avgs[p.team === 1 ? 2 : 1],
            won: p.team === result.winning_team,
            competitive,
          });
          p.level_change = next.change;
          prof.level_matches = next.matches;
          if (competitive || prof.level != null) prof.level = competitive ? next.level : prof.level;
          if (prof.level != null && prof.level_source == null) prof.level_source = "results";
        }
      }
      insertRows("notifications", [{ user_id: p.user_id, game_id: result.game_id, type: "result_confirmed", message: "Your match result is confirmed." }], null);
    }
    return { status: "confirmed", submitted: sheets.size, total: parts.length, winning_team: result.winning_team };
  },
  set_starting_level({ p_level, p_source }, uid) {
    need(uid);
    if (!["questionnaire", "playtomic"].includes(p_source)) throw new DbError("P0001", "Choose the questionnaire or a Playtomic level.");
    const level = Number(p_level);
    if (!Number.isFinite(level) || level < 0 || level > 7) throw new DbError("P0001", "A level is a number from 0 to 7.");
    const prof = table("profiles").find((p) => p.id === uid);
    if (!prof) throw new DbError("P0001", "We couldn't find your profile.");
    if ((prof.level_matches ?? 0) > 0) throw new DbError("P0001", "Your level now comes from your match results, so it can't be set by hand.");
    prof.level = Math.round(level * 100) / 100;
    prof.level_source = p_source;
    prof.skill_level = skillWordForLevel(prof.level);
    return prof.level;
  },
  remove_player_from_game({ p_game_id, p_user_id }, uid) {
    need(uid);
    const game = table("games").find((g) => same(g.id, p_game_id));
    if (!game || game.created_by !== uid) throw new DbError("P0001", "Only the organiser can remove players");
    db.game_players = table("game_players").filter((p) => !(same(p.game_id, p_game_id) && p.user_id === p_user_id));
    insertRows("game_removals", [{ game_id: game.id, user_id: p_user_id }], null, { ignore: true });
    return null;
  },
  delete_cancelled_game({ p_game_id }, uid) {
    need(uid);
    const game = table("games").find((g) => same(g.id, p_game_id));
    if (!game || game.created_by !== uid || game.status !== "cancelled") throw new DbError("P0001", "Only a cancelled game you organised can be deleted.");
    deleteGame(game.id);
    return null;
  },
  delete_my_account(_args, uid) {
    need(uid);
    for (const [name, rows] of Object.entries(db)) {
      db[name] = rows.filter((r) => ![r.user_id, r.blocker_id, r.reporter_id, r.requester_id, r.addressee_id].includes(uid) && !(name === "profiles" && r.id === uid));
    }
    // Their games with other players are handed on; empty ones go.
    for (const g of [...table("games")].filter((g) => g.created_by === uid)) {
      const next = table("game_players").find((p) => same(p.game_id, g.id));
      if (next) g.created_by = next.user_id;
      else deleteGame(g.id);
    }
    users = users.filter((u) => u.id !== uid);
    return null;
  },
  admin_remove_message({ p_message_id }, uid) {
    if (!RPC.is_admin({}, uid)) throw new DbError("42501", "Only an admin can remove messages.");
    db.messages = table("messages").filter((m) => !same(m.id, p_message_id));
    return null;
  },
  admin_suspend_player({ p_user_id, p_reason = null }, uid) {
    if (!RPC.is_admin({}, uid)) throw new DbError("42501", "Only an admin can suspend a player.");
    insertRows("suspensions", [{ user_id: p_user_id, reason: p_reason, created_by: uid }], null, { upsert: true });
    return null;
  },
  admin_unsuspend_player({ p_user_id }, uid) {
    if (!RPC.is_admin({}, uid)) throw new DbError("42501", "Only an admin can lift a suspension.");
    db.suspensions = table("suspensions").filter((s) => s.user_id !== p_user_id);
    return null;
  },
  roll_recurring_games() {
    return 0;
  },
  // The founder dashboard. The numbers come from the real database function,
  // run in Postgres on demo data by tests/e2e/dashboard-sql-check.mjs and saved
  // in tests/e2e/fixtures. POST /__dashboard { mode: "empty" } shows a new app.
  admin_dashboard({ p_range = "week" }, uid) {
    if (!RPC.is_admin({}, uid)) throw new DbError("42501", "Only an admin can see the dashboard.");
    const name = dashboardMode === "empty" ? "empty" : p_range;
    return JSON.parse(readFileSync(new URL(`./fixtures/dashboard-${name}.json`, import.meta.url), "utf8"));
  },
  admin_launch_signups(_args, uid) {
    if (!RPC.is_admin({}, uid)) throw new DbError("42501", "Only an admin can download the launch list.");
    return table("launch_signups").map((r) => ({ email: r.email, signed_up_at: r.created_at, source: r.source ?? "landing" }));
  },
};
function startResult(gameId, uid, team1, team2, rated) {
  const [result] = insertRows("match_results", [{ game_id: Number(gameId), submitted_by: uid, status: "pending", counts_for_rating: rated }], uid);
  insertRows("match_result_participants", [
    ...team1.map((u) => ({ result_id: result.id, user_id: u, team: 1, confirmation: "pending" })),
    ...team2.map((u) => ({ result_id: result.id, user_id: u, team: 2, confirmation: "pending" })),
  ], uid);
  return { result_id: result.id, status: "pending" };
}
function deleteGame(id) {
  for (const name of Object.keys(db)) {
    if (name === "games") db.games = db.games.filter((g) => !same(g.id, id));
    else db[name] = db[name].filter((r) => !("game_id" in r) || !same(r.game_id, id));
  }
}

// ── the HTTP server ─────────────────────────────────────────────────────────
async function handleRest(req, res, url, tableName) {
  const uid = uidFrom(req);
  const params = [...url.searchParams.entries()];
  const prefer = req.headers.prefer ?? "";
  const wantRows = /return=representation/.test(prefer);
  const countExact = /count=exact/.test(prefer);
  const select = url.searchParams.get("select");

  if (req.method === "GET" || req.method === "HEAD") {
    let rows = applyFilters(table(tableName), params);
    const total = rows.length;
    rows = applyOrder(rows, url.searchParams.get("order"));
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = url.searchParams.has("limit") ? Number(url.searchParams.get("limit")) : 1000;
    rows = rows.slice(offset, offset + Math.min(limit, 1000)); // Supabase's 1,000-row cap
    const body = project(rows, select);
    const headers = { "Content-Range": `${rows.length ? offset : "*"}-${offset + rows.length - 1}/${countExact ? total : "*"}` };
    if (req.method === "HEAD") return send(res, 200, null, headers);
    if ((req.headers.accept ?? "").includes("vnd.pgrst.object")) {
      if (body.length !== 1) return pgError(res, 406, "PGRST116", "JSON object requested, multiple (or no) rows returned");
      return send(res, 200, body[0], headers);
    }
    return send(res, 200, body, headers);
  }

  const raw = await readBody(req);
  const payload = raw.length ? JSON.parse(raw.toString()) : null;
  let affected;
  if (req.method === "POST") {
    const rows = Array.isArray(payload) ? payload : [payload];
    affected = insertRows(tableName, rows, uid, {
      upsert: /resolution=merge-duplicates/.test(prefer),
      ignore: /resolution=ignore-duplicates/.test(prefer),
      onConflict: url.searchParams.get("on_conflict") ?? undefined,
    });
  } else if (req.method === "PATCH") {
    if (uid && tableName === "profiles" && table("suspensions").some((s) => s.user_id === uid)) {
      throw new DbError("42501", "Your account is suspended. Contact Padel Loop support if you think this is a mistake.");
    }
    affected = applyFilters(table(tableName), params);
    for (const r of affected) Object.assign(r, payload);
  } else if (req.method === "DELETE") {
    affected = applyFilters(table(tableName), params);
    const gone = new Set(affected);
    db[tableName] = table(tableName).filter((r) => !gone.has(r));
  } else {
    return pgError(res, 405, "PGRST000", "method not allowed");
  }
  if (!wantRows) return send(res, 201, null);
  const body = project(affected, select);
  if ((req.headers.accept ?? "").includes("vnd.pgrst.object")) {
    if (body.length !== 1) return pgError(res, 406, "PGRST116", "JSON object requested, multiple (or no) rows returned");
    return send(res, 201, body[0]);
  }
  return send(res, 201, body);
}

async function handleAuth(req, res, url) {
  const path = url.pathname.replace("/auth/v1", "");
  const raw = await readBody(req);
  const body = raw.length ? JSON.parse(raw.toString()) : {};
  const authErr = (status, code, msg) => send(res, status, { code: status, error_code: code, msg, message: msg });

  if (path === "/signup" && req.method === "POST") {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (users.some((u) => u.email === email)) return authErr(422, "user_already_exists", "User already registered");
    if (String(body.password ?? "").length < 6) return authErr(422, "weak_password", "Password should be at least 6 characters.");
    const user = { id: randomUUID(), email, password: body.password, created_at: now() };
    users.push(user);
    return send(res, 200, session(user));
  }
  if (path === "/token" && req.method === "POST") {
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      const email = String(body.email ?? "").trim().toLowerCase();
      const user = users.find((u) => u.email === email && u.password === body.password);
      if (!user) return authErr(400, "invalid_credentials", "Invalid login credentials");
      return send(res, 200, session(user));
    }
    if (grant === "refresh_token") {
      const user = users.find((u) => `refresh-${u.id}` === body.refresh_token);
      if (!user) return authErr(400, "refresh_token_not_found", "Invalid Refresh Token");
      return send(res, 200, session(user));
    }
  }
  if (path === "/user") {
    const uid = uidFrom(req);
    const user = users.find((u) => u.id === uid);
    if (!user) return authErr(401, "bad_jwt", "invalid JWT");
    if (req.method === "PUT") {
      if (body.password) user.password = body.password;
      if (body.email) user.email = body.email;
    }
    return send(res, 200, publicUser(user));
  }
  // The admin endpoints (used with the service key, e.g. scripts/demo-account.mjs).
  if (path === "/admin/users" && req.method === "GET") {
    return send(res, 200, { users: users.map(publicUser), aud: "authenticated" });
  }
  if (path === "/admin/users" && req.method === "POST") {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (users.some((u) => u.email === email)) return authErr(422, "email_exists", "A user with this email address has already been registered");
    const user = { id: randomUUID(), email, password: body.password, created_at: now() };
    users.push(user);
    return send(res, 200, publicUser(user));
  }
  if (path.startsWith("/admin/users/") && req.method === "DELETE") {
    const id = path.slice("/admin/users/".length);
    users = users.filter((u) => u.id !== id);
    return send(res, 200, {});
  }
  if (path === "/logout") return send(res, 204, null);
  if (path === "/recover") return send(res, 200, {});
  if (path === "/settings") return send(res, 200, { external: { email: true }, disable_signup: false });
  return authErr(404, "not_found", `fake-supabase: no auth route ${path}`);
}

async function handleStorage(req, res, url) {
  const m = url.pathname.match(/^\/storage\/v1\/object\/(public\/|sign\/)?([^/]+)\/(.+)$/);
  if (url.pathname.startsWith("/storage/v1/object/") && req.method === "DELETE" && !m) {
    // Bulk remove: { prefixes: [...] }
    const bucket = url.pathname.split("/").pop();
    const body = JSON.parse((await readBody(req)).toString() || "{}");
    for (const p of body.prefixes ?? []) files.delete(`${bucket}/${p}`);
    return send(res, 200, []);
  }
  if (!m) return send(res, 404, { message: "not found" });
  const [, , bucket, path] = m;
  const key = `${bucket}/${decodeURIComponent(path)}`;
  if (req.method === "GET") {
    const f = files.get(key);
    return f ? send(res, 200, f.body, { "Content-Type": f.type }) : send(res, 404, { message: "Object not found" });
  }
  if (req.method === "POST" || req.method === "PUT") {
    let body = await readBody(req);
    let type = req.headers["content-type"] ?? "application/octet-stream";
    // supabase-js sends a File as a form; the real storage reads the file
    // part's own type and bytes, so do the same.
    const boundary = type.match(/^multipart\/form-data;\s*boundary=(.+)$/)?.[1];
    if (boundary) {
      const parts = body.toString("latin1").split(`--${boundary}`);
      const file = parts.find((p) => /content-type:/i.test(p.split("\r\n\r\n")[0]));
      if (file) {
        const [head, ...rest] = file.split("\r\n\r\n");
        type = head.match(/content-type:\s*([^\r\n]+)/i)[1].trim();
        body = Buffer.from(rest.join("\r\n\r\n").replace(/\r\n$/, ""), "latin1");
      }
    }
    // The event-logos bucket's limits (20261207120000_corporate_events.sql).
    if (bucket === "event-logos") {
      if (!["image/png", "image/jpeg", "image/webp"].includes(type)) return send(res, 400, { statusCode: "415", error: "invalid_mime_type", message: `mime type ${type} is not supported` });
      if (body.length > 5 * 1024 * 1024) return send(res, 400, { statusCode: "413", error: "Payload too large", message: "The object exceeded the maximum allowed size" });
    }
    files.set(key, { type, body });
    return send(res, 200, { Key: key, Id: randomUUID() });
  }
  if (req.method === "DELETE") {
    files.delete(key);
    return send(res, 200, {});
  }
  return send(res, 405, { message: "method not allowed" });
}

async function handleTestRoutes(req, res, url) {
  const raw = await readBody(req);
  const body = raw.length ? JSON.parse(raw.toString()) : {};
  if (url.pathname === "/__reset") {
    db = {};
    users = [];
    files = new Map();
    nextId = 1000;
    dashboardMode = "data";
    return send(res, 200, { ok: true });
  }
  if (url.pathname === "/__dashboard") {
    dashboardMode = body.mode === "empty" ? "empty" : "data";
    return send(res, 200, { ok: true });
  }
  if (url.pathname === "/__seed") {
    for (const u of body.users ?? []) users.push({ created_at: now(), password: "password123", ...u, email: u.email.toLowerCase() });
    for (const [name, rows] of Object.entries(body)) {
      if (name === "users") continue;
      for (const r of rows) {
        const row = { ...r };
        if (NUMERIC_ID.has(name) && row.id == null) row.id = nextId++;
        if (row.created_at == null) row.created_at = now();
        table(name).push({ ...(DEFAULTS[name]?.() ?? {}), ...row });
      }
    }
    return send(res, 200, { ok: true });
  }
  // A stand-in for the email service: records what would have been sent.
  if (url.pathname === "/__resend/emails") {
    table("sent_emails").push({ ...body, idempotencyKey: req.headers["idempotency-key"] ?? null });
    return send(res, 200, { id: `email-${table("sent_emails").length}` });
  }
  if (url.pathname === "/__dump") return send(res, 200, url.searchParams.get("table") === "users" ? users.map(publicUser) : table(url.searchParams.get("table")));
  if (url.pathname === "/__login") {
    const user = users.find((u) => u.email === String(body.email).toLowerCase());
    return user ? send(res, 200, session(user)) : send(res, 404, { message: "no such user" });
  }
  return send(res, 404, { message: "unknown test route" });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (req.method === "OPTIONS") return send(res, 204, null);
  try {
    if (url.pathname.startsWith("/__")) return await handleTestRoutes(req, res, url);
    if (url.pathname.startsWith("/auth/v1")) return await handleAuth(req, res, url);
    if (url.pathname.startsWith("/storage/v1")) return await handleStorage(req, res, url);
    if (url.pathname.startsWith("/rest/v1/rpc/")) {
      const name = url.pathname.slice("/rest/v1/rpc/".length);
      const fn = RPC[name];
      const raw = await readBody(req);
      if (!fn) return pgError(res, 404, "PGRST202", `Could not find the function public.${name}`);
      const result = fn(raw.length ? JSON.parse(raw.toString()) : {}, uidFrom(req));
      return send(res, 200, result === undefined ? null : result);
    }
    if (url.pathname.startsWith("/rest/v1/")) return await handleRest(req, res, url, url.pathname.slice("/rest/v1/".length));
    return send(res, 404, { message: `fake-supabase: nothing at ${url.pathname}` });
  } catch (e) {
    if (e instanceof DbError) return pgError(res, e.status, e.code, e.message);
    console.error(e);
    return pgError(res, 500, "XX000", String(e?.message ?? e));
  }
});
// Realtime (live updates) isn't acted out: refuse the connection so the app
// falls back to reloading, which is what the tests check anyway.
server.on("upgrade", (_req, socket) => socket.destroy());
// Only this computer can reach it, unless the demo opens it to phones on the
// same Wi-Fi (FAKE_SUPABASE_HOST=0.0.0.0). It never holds real data either way.
const HOST = process.env.FAKE_SUPABASE_HOST ?? "127.0.0.1";
server.listen(PORT, HOST, () => console.log(`fake-supabase listening on http://${HOST}:${PORT}`));
