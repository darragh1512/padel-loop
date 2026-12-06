// Tests for league fixtures, league tables and ladder moves.
// Run with: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { pairsFixtures, individualFixtures, leagueTable } from "../../src/lib/formats/league.ts";
import { canChallenge, applyChallengeResult, inactivityDrops, CHALLENGE_REACH } from "../../src/lib/formats/ladder.ts";

const ids = (n) => Array.from({ length: n }, (_, i) => `e${i + 1}`);

for (let n = 2; n <= 12; n++) {
  test(`fixed pairs, ${n} pairs: everyone meets everyone once, at most once a week`, () => {
    const weeks = pairsFixtures(ids(n));
    assert.equal(weeks.length, n % 2 === 0 ? n - 1 : n);
    const met = new Map();
    for (const week of weeks) {
      const seen = new Set();
      for (const [a, b] of week) {
        assert.notEqual(a, b);
        assert.ok(!seen.has(a) && !seen.has(b), "someone plays twice in a week");
        seen.add(a);
        seen.add(b);
        const key = [a, b].sort().join("-");
        met.set(key, (met.get(key) ?? 0) + 1);
      }
    }
    assert.equal(met.size, (n * (n - 1)) / 2);
    assert.ok([...met.values()].every((c) => c === 1));
  });
}

test("individual league: a match a week per four players, partners rotate, no one in two matches a week", () => {
  for (const n of [4, 5, 8, 9, 12, 16]) {
    const weeks = individualFixtures(ids(n), 6, 1);
    assert.equal(weeks.length, 6);
    const partners = new Map();
    for (const week of weeks) {
      const seen = new Set();
      assert.equal(week.length, Math.floor(n / 4));
      for (const m of week) {
        for (const p of [...m.team1, ...m.team2]) {
          assert.ok(!seen.has(p));
          seen.add(p);
        }
        for (const t of [m.team1, m.team2]) {
          const key = [...t].sort().join("-");
          partners.set(key, (partners.get(key) ?? 0) + 1);
        }
      }
    }
    if (n >= 8) assert.ok(Math.max(...partners.values()) <= 1, `${n} players: a pair repeated within 6 weeks`);
  }
});

test("league table: played, won, lost, points (3 a win), game difference; sorted", () => {
  const rows = leagueTable(["a", "b", "c"], [
    { home: ["a"], away: ["b"], homeGames: 12, awayGames: 7 },
    { home: ["b"], away: ["c"], homeGames: 6, awayGames: 10 },
    { home: ["a"], away: ["c"], homeGames: null, awayGames: null }, // not played yet
  ]);
  assert.deepEqual(rows.map((r) => [r.id, r.played, r.won, r.lost, r.points, r.diff]), [
    ["a", 1, 1, 0, 3, 5],
    ["c", 1, 1, 0, 3, 4],
    ["b", 2, 0, 2, 0, -9],
  ]);
});

test("ladder: you can challenge up to 3 places above, not below or yourself", () => {
  assert.equal(CHALLENGE_REACH, 3);
  const order = ids(6); // e1 is top
  assert.ok(canChallenge(order, "e5", "e2"));
  assert.ok(canChallenge(order, "e5", "e4"));
  assert.ok(!canChallenge(order, "e5", "e1"), "4 places above");
  assert.ok(!canChallenge(order, "e2", "e3"), "below");
  assert.ok(!canChallenge(order, "e2", "e2"));
  assert.ok(!canChallenge(order, "e2", "zz"));
});

test("ladder: a winning challenger takes the higher place and the rest move down one", () => {
  assert.deepEqual(applyChallengeResult(ids(5), "e4", "e2", true), ["e1", "e4", "e2", "e3", "e5"]);
  assert.deepEqual(applyChallengeResult(ids(5), "e4", "e2", false), ids(5));
});

test("ladder: inactive players drop one place, top to bottom, the last stays last", () => {
  const order = ids(5);
  assert.deepEqual(inactivityDrops(order, new Set(["e1", "e3"])), ["e2", "e1", "e4", "e3", "e5"]);
  assert.deepEqual(inactivityDrops(order, new Set(["e5"])), ids(5));
  // Two inactive players next to each other both drop: neither jumps the other.
  assert.deepEqual(inactivityDrops(order, new Set(["e2", "e3"])), ["e1", "e4", "e2", "e3", "e5"]);
});

test("a walkover is a win (3 points) for the other side and a loss for whoever left, with no games", () => {
  const rows = leagueTable(["a", "b", "c"], [
    { home: ["a"], away: ["b"], homeGames: 12, awayGames: 7 },
    { home: ["b"], away: ["c"], homeGames: null, awayGames: null, walkover: "away" },
  ]);
  const by = Object.fromEntries(rows.map((r) => [r.id, [r.played, r.won, r.lost, r.points, r.diff]]));
  assert.deepEqual(by.c, [1, 1, 0, 3, 0]);
  assert.deepEqual(by.b, [2, 0, 2, 0, -5]);
  assert.deepEqual(by.a, [1, 1, 0, 3, 5]);
});

test("individual walkover: only the player who left takes the loss, not their partner that week", () => {
  const rows = leagueTable(["p1", "p2", "p3", "p4"], [
    { home: ["p1", "p2"], away: ["p3", "p4"], homeGames: null, awayGames: null, walkover: "away", forfeit: ["p1"] },
  ]);
  const by = Object.fromEntries(rows.map((r) => [r.id, [r.played, r.won, r.lost, r.points]]));
  assert.deepEqual(by.p1, [1, 0, 1, 0]);
  assert.deepEqual(by.p2, [0, 0, 0, 0]);
  assert.deepEqual(by.p3, [1, 1, 0, 3]);
  assert.deepEqual(by.p4, [1, 1, 0, 3]);
});

test("removed entrants keep their results but go to the bottom of the table", () => {
  const rows = leagueTable(["a", "b", "c"], [
    { home: ["a"], away: ["b"], homeGames: 12, awayGames: 2 },
    { home: ["a"], away: ["c"], homeGames: 12, awayGames: 2 },
  ], new Set(["a"]));
  assert.equal(rows.at(-1).id, "a");
  assert.equal(rows.at(-1).points, 6);
  assert.equal(rows.at(-1).rank, 3);
});
