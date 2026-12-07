// Tests for the Social | Competitive split (src/lib/world.ts) and the 48-hour
// window for confirming scores (src/lib/formats/confirm-window.ts).
// Run with: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_WORLD,
  readPlayType,
  readWorldStore,
  splitByWorld,
  tapeItems,
  ticketBand,
  ticketNo,
  ticketStamp,
  withWorld,
  worldFor,
  worldOf,
} from "../../src/lib/world.ts";
import {
  CONFIRM_WINDOW_HOURS,
  canStillConfirm,
  confirmByText,
  gameMatchEnd,
  tournamentMatchTime,
} from "../../src/lib/formats/confirm-window.ts";

const H = 3_600_000;
// Friday 11 December 2026, 15:00 in Dublin (UTC in winter).
const NOW = new Date("2026-12-11T15:00:00Z");

// ── Which world ──
test("friendly games, nights and friendly leagues are Social; the rest Competitive", () => {
  assert.equal(worldOf({ kind: "game", isCompetitive: false }), "social");
  assert.equal(worldOf({ kind: "game", isCompetitive: true }), "competitive");
  assert.equal(worldOf({ kind: "night" }), "social");
  assert.equal(worldOf({ kind: "tournament" }), "competitive");
  assert.equal(worldOf({ kind: "league", playType: "friendly" }), "social");
  assert.equal(worldOf({ kind: "ladder", playType: "competitive" }), "competitive");
});

test("a league or ladder from before the database change reads as Competitive", () => {
  assert.equal(readPlayType(undefined), "competitive");
  assert.equal(readPlayType(null), "competitive");
  assert.equal(readPlayType("friendly"), "friendly");
  assert.equal(readPlayType("nonsense"), "competitive");
});

test("splitByWorld keeps order: this world first, the other in 'Also on'", () => {
  const items = [{ c: true, n: 1 }, { c: false, n: 2 }, { c: true, n: 3 }, { c: false, n: 4 }];
  const { first, also } = splitByWorld(items, "social", (g) => worldOf({ kind: "game", isCompetitive: g.c }));
  assert.deepEqual(first.map((g) => g.n), [2, 4]);
  assert.deepEqual(also.map((g) => g.n), [1, 3]);
});

// ── Remembering the choice ──
test("new players start on Social", () => {
  assert.equal(DEFAULT_WORLD, "social");
  assert.equal(worldFor(readWorldStore(null), "u1"), "social");
});

test("each player's last choice is remembered separately on a shared phone", () => {
  let s = readWorldStore(null);
  s = withWorld(s, "u1", "competitive");
  s = withWorld(s, "u2", "social");
  const back = readWorldStore(JSON.stringify(s));
  assert.equal(worldFor(back, "u1"), "competitive");
  assert.equal(worldFor(back, "u2"), "social");
  assert.equal(back.last, "u2");
});

test("a broken saved value is ignored, never a crash", () => {
  assert.deepEqual(readWorldStore("{not json"), { last: "", worlds: {} });
  assert.deepEqual(readWorldStore(JSON.stringify({ worlds: { u1: "purple" } })).worlds, {});
});

// ── What a ticket prints ──
test("ticket number is printed from the id", () => {
  assert.equal(ticketNo(412), "Nº 0412");
  assert.equal(ticketNo("7"), "Nº 0007");
});

test("one stamp at most: full beats last spot beats tonight", () => {
  const later = "2026-12-11T19:30:00Z";
  assert.equal(ticketStamp({ open: 0, startsAt: later, now: NOW }), "FULL");
  assert.equal(ticketStamp({ open: 3, closed: true, startsAt: later, now: NOW }), "FULL");
  assert.equal(ticketStamp({ open: 1, startsAt: later, now: NOW }), "LAST SPOT");
  assert.equal(ticketStamp({ open: 2, startsAt: later, now: NOW }), "TONIGHT");
  assert.equal(ticketStamp({ open: 2, startsAt: "2026-12-13T10:00:00Z", now: NOW }), null);
  assert.equal(ticketStamp({ open: 0, startsAt: later, now: NOW, live: true }), "LIVE");
});

test("ticket band says Tonight after 5 pm, Today before, then Tomorrow and weekdays", () => {
  assert.deepEqual(ticketBand("2026-12-11T19:30:00Z", NOW), ["TONIGHT", "19:30", "FRI 11 DEC"]);
  assert.equal(ticketBand("2026-12-11T16:00:00Z", NOW)[0], "TODAY");
  assert.equal(ticketBand("2026-12-12T10:00:00Z", NOW)[0], "TOMORROW");
  assert.equal(ticketBand("2026-12-14T10:00:00Z", NOW)[0], "MON");
});

test("the tape only says what's true, and is empty when there's nothing on", () => {
  assert.deepEqual(tapeItems([], [], NOW), []);
  const games = [
    { venue: "Padel Club Dublin", startsAt: "2026-12-11T19:00:00Z", open: 1, isCompetitive: false },
    { venue: "Ranelagh", startsAt: "2026-12-11T20:00:00Z", open: 2, isCompetitive: true },
  ];
  const tape = tapeItems(games, [{ title: "Friday Americano", venue: "House of Padel", startsAt: "2026-12-11T19:00:00Z", open: 0, live: true, round: 3 }], NOW);
  const text = tape.map((t) => t.strong + t.rest);
  assert.ok(text.includes("1 game tonight"), "competitive games aren't counted on the Social tape");
  assert.ok(text.includes("Friday Americano live at House of Padel · round 3"));
  assert.ok(text.includes("1 spot left at Padel Club Dublin 19:00"));
});

// ── 48 hours to confirm ──
test("a game's match ends at its start plus its length, or 90 minutes", () => {
  assert.equal(gameMatchEnd("2026-12-11T19:00:00Z", 60).toISOString(), "2026-12-11T20:00:00.000Z");
  assert.equal(gameMatchEnd("2026-12-11T19:00:00Z", null).toISOString(), "2026-12-11T20:30:00.000Z");
});

test("scores can be confirmed up to 48 hours after the match, not after", () => {
  assert.equal(CONFIRM_WINDOW_HOURS, 48);
  const end = new Date(NOW.getTime() - 47 * H);
  assert.equal(canStillConfirm(end, NOW), true);
  assert.equal(canStillConfirm(new Date(NOW.getTime() - 48 * H), NOW), true, "exactly 48 hours is still in time");
  assert.equal(canStillConfirm(new Date(NOW.getTime() - 48 * H - 1000), NOW), false);
});

test("an unknown match time never blocks a player (the database decides)", () => {
  assert.equal(canStillConfirm(new Date("not a date"), NOW), true);
});

test("a tournament match counts from the later of the start and its draw", () => {
  assert.equal(tournamentMatchTime("2026-12-10T10:00:00Z", "2026-12-09T20:00:00Z").toISOString(), "2026-12-10T10:00:00.000Z");
  assert.equal(tournamentMatchTime("2026-12-10T10:00:00Z", "2026-12-10T14:00:00Z").toISOString(), "2026-12-10T14:00:00.000Z");
  assert.equal(tournamentMatchTime("2026-12-10T10:00:00Z", null).toISOString(), "2026-12-10T10:00:00.000Z");
});

test("the screen says when the window closes, in Dublin time", () => {
  assert.equal(confirmByText(new Date("2026-12-11T20:30:00Z"), NOW), "Confirm by Sun 20:30");
  assert.equal(confirmByText(new Date(NOW.getTime() - 50 * H), NOW), null);
});
