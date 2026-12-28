// Tests for a league's Friendly or Competitive setting (src/lib/play-type.ts),
// the day and time on shared links' pictures (src/lib/share-band.ts) and the
// 48-hour window for confirming scores (src/lib/formats/confirm-window.ts).
// Run with: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readPlayType } from "../../src/lib/play-type.ts";
import { shareBand } from "../../src/lib/share-band.ts";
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

// ── Friendly or Competitive ──

test("a league or ladder from before the database change reads as Competitive", () => {
  assert.equal(readPlayType(undefined), "competitive");
  assert.equal(readPlayType(null), "competitive");
  assert.equal(readPlayType("friendly"), "friendly");
  assert.equal(readPlayType("nonsense"), "competitive");
});

// ── What a shared link prints ──

test("the shared picture says Tonight after 5 pm, Today before, then Tomorrow and weekdays", () => {
  assert.deepEqual(shareBand("2026-12-11T19:30:00Z", NOW), ["TONIGHT", "19:30", "FRI 11 DEC"]);
  assert.equal(shareBand("2026-12-11T16:00:00Z", NOW)[0], "TODAY");
  assert.equal(shareBand("2026-12-12T10:00:00Z", NOW)[0], "TOMORROW");
  assert.equal(shareBand("2026-12-14T10:00:00Z", NOW)[0], "MON");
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
