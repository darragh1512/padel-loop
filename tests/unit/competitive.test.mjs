// Tests for competitive social nights and tournaments: the reduced weight for
// short matches, and when a match's score counts as confirmed.
// Run with: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMatch, levelChange, round2 } from "../../src/lib/level.ts";
import { SHORT_MATCH_WEIGHT, confirmationState, matchWeight } from "../../src/lib/formats/competitive.ts";

const base = { reliability: 0, teamAvg: 3.5, oppAvg: 3.5, won: true, competitive: true };

test("Americano and Mexicano count a quarter; tournament matches count in full", () => {
  assert.equal(SHORT_MATCH_WEIGHT, 0.25);
  assert.equal(matchWeight("americano"), 0.25);
  assert.equal(matchWeight("mexicano"), 0.25);
  assert.equal(matchWeight("tournament"), 1);
});

test("a weighted change is the full change times the weight, to two decimals", () => {
  const full = levelChange(base);
  assert.equal(full, 0.15); // 0.30 × (1 − 0.5)
  assert.equal(levelChange({ ...base, weight: 0.25 }), round2(0.3 * 0.25 * 0.5)); // 0.04 (0.0375 rounded)
  assert.equal(levelChange({ ...base, won: false, weight: 0.25 }), -0.04);
  assert.equal(levelChange({ ...base, weight: 1 }), full);
  assert.equal(levelChange({ ...base, competitive: false, weight: 0.25 }), 0);
});

test("a short match doesn't count as a whole match towards reliability", () => {
  const short = applyMatch({ level: 3.5, matches: 2, teamAvg: 3.5, oppAvg: 3.5, won: true, competitive: true, weight: 0.25 });
  assert.equal(short.matches, 2);
  const full = applyMatch({ level: 3.5, matches: 2, teamAvg: 3.5, oppAvg: 3.5, won: true, competitive: true });
  assert.equal(full.matches, 3);
});

const four = ["u1", "u2", "u3", "u4"];
const entry = (userId, score1, score2) => ({ userId, score1, score2 });

test("all four on the app and all four agree: confirmed", () => {
  assert.equal(confirmationState(four, four.map((u) => entry(u, 15, 9))), "confirmed");
});

test("a guest on court: never counts, whatever is entered", () => {
  assert.equal(confirmationState(["u1", "u2", "u3", null], []), "unrated");
  assert.equal(confirmationState(["u1", "u2", "u3", null], ["u1", "u2", "u3"].map((u) => entry(u, 15, 9))), "unrated");
});

test("the same person twice on a court can't count", () => {
  assert.equal(confirmationState(["u1", "u1", "u3", "u4"], []), "unrated");
});

test("fewer than four entries: still waiting", () => {
  assert.equal(confirmationState(four, []), "waiting");
  assert.equal(confirmationState(four, ["u1", "u2", "u3"].map((u) => entry(u, 15, 9))), "waiting");
});

test("one different score: disputed", () => {
  assert.equal(confirmationState(four, [entry("u1", 15, 9), entry("u2", 15, 9), entry("u3", 15, 9), entry("u4", 14, 10)]), "disputed");
});

test("four agree on a level score: a draw, which moves no level", () => {
  assert.equal(confirmationState(four, four.map((u) => entry(u, 12, 12))), "draw");
});

test("entries from someone not on the court (like the organiser) are ignored", () => {
  assert.equal(confirmationState(four, [...["u1", "u2", "u3"].map((u) => entry(u, 15, 9)), entry("org", 15, 9)]), "waiting");
});
