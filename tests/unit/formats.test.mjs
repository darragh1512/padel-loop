// Tests for the Americano and Mexicano rotation maths. Run with: npm run test:unit
//
// For every player count from 4 to 32 these play a whole night and check it's
// fair: everyone plays the same number of matches (within one), sit-outs are
// shared (within one, never two in a row while others haven't sat), partners
// change as much as possible, and nobody meets the same opponents again and
// again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { nextAmericanoRound, courtsInUse } from "../../src/lib/formats/americano.ts";
import { nextMexicanoRound } from "../../src/lib/formats/mexicano.ts";
import { standings } from "../../src/lib/formats/standings.ts";
import { tally } from "../../src/lib/formats/tally.ts";

const ids = (n) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

function playNight(n, courts, rounds, seed = 1) {
  const players = ids(n);
  const history = [];
  for (let r = 0; r < rounds; r++) history.push(nextAmericanoRound(players, courts, history, seed + r));
  return { players, history };
}

function checkRoundShape(players, round, courts) {
  const seen = [...round.sittingOut];
  for (const m of round.matches) seen.push(...m.team1, ...m.team2);
  assert.equal(seen.length, players.length, "everyone is either on a court or sitting out");
  assert.equal(new Set(seen).size, players.length, "nobody is in two places");
  assert.equal(round.matches.length, courtsInUse(players.length, courts));
  round.matches.forEach((m, i) => assert.equal(m.court, i + 1));
}

// How many rounds a typical night has: enough for everyone to play about
// (players - 1) matches, capped at 12 rounds (about three hours).
const nightLength = (n, courts) => Math.min(12, Math.ceil(((n - 1) * n) / (4 * courtsInUse(n, courts))));

test("courts in use: one per four players, never more than booked", () => {
  assert.equal(courtsInUse(4, 1), 1);
  assert.equal(courtsInUse(7, 2), 1);
  assert.equal(courtsInUse(8, 2), 2);
  assert.equal(courtsInUse(32, 8), 8);
  assert.equal(courtsInUse(32, 3), 3);
  assert.equal(courtsInUse(3, 1), 0);
});

for (let n = 4; n <= 32; n++) {
  const courts = Math.floor(n / 4);
  test(`Americano, ${n} players on ${courts} court${courts > 1 ? "s" : ""}: fair partners, opponents and sit-outs`, () => {
    const rounds = nightLength(n, courts);
    const { players, history } = playNight(n, courts, rounds, n * 7);
    const sitters = n - 4 * courts;
    for (let r = 0; r < history.length; r++) {
      checkRoundShape(players, history[r], courts);
      const t = tally(history.slice(0, r + 1));
      const played = players.map((p) => t.played.get(p) ?? 0);
      assert.ok(Math.max(...played) - Math.min(...played) <= 1, `round ${r + 1}: matches played differ by more than one`);
      // Nobody sits out twice in a row while there are people who haven't sat
      // as often (only possible when at most half the players sit each round).
      if (r > 0 && sitters > 0 && 2 * sitters <= n) {
        for (const p of history[r].sittingOut) {
          assert.ok(!history[r - 1].sittingOut.includes(p), `round ${r + 1}: ${p} sat out twice in a row`);
        }
      }
    }
    const t = tally(history);
    for (const p of players) {
      const games = t.played.get(p) ?? 0;
      const partners = t.partners.get(p) ?? new Map();
      // Partners: as many different ones as possible. With n - 1 possible
      // partners, nobody repeats a partner until they've had most of them.
      const distinct = partners.size;
      const best = Math.min(games, n - 1);
      assert.ok(distinct >= best - Math.max(1, Math.floor(best / 6)), `${p}: ${distinct} different partners in ${games} matches (best possible ${best})`);
      const maxPartner = Math.max(0, ...partners.values());
      assert.ok(maxPartner <= Math.ceil(games / (n - 1)) + 1, `${p}: same partner ${maxPartner} times`);
      // Opponents: spread out. Each match gives two opponents.
      const opps = t.opponents.get(p) ?? new Map();
      const fair = Math.ceil((2 * games) / (n - 1));
      const maxOpp = Math.max(0, ...opps.values());
      assert.ok(maxOpp <= fair + 2, `${p}: faced the same opponent ${maxOpp} times (fair share ${fair})`);
    }
  });
}

test("Americano with fewer courts than players need: sit-outs still shared evenly", () => {
  for (const [n, courts] of [[16, 2], [12, 1], [20, 3], [32, 4], [9, 1]]) {
    const { players, history } = playNight(n, courts, 10, 3);
    const t = tally(history);
    const sat = players.map((p) => t.satOut.get(p) ?? 0);
    assert.ok(Math.max(...sat) - Math.min(...sat) <= 1, `${n} players, ${courts} courts: sit-outs ${sat}`);
  }
});

test("Americano: a drop-out leaves and a late joiner plays straight away", () => {
  const players = ids(9);
  const history = [];
  for (let r = 0; r < 3; r++) history.push(nextAmericanoRound(players, 2, history, r));
  // p9 goes home; p10 arrives.
  const tonight = [...players.filter((p) => p !== "p9"), "p10"];
  const next = nextAmericanoRound(tonight, 2, history, 99);
  checkRoundShape(tonight, next, 2);
  assert.ok(!next.sittingOut.includes("p10"), "the late joiner isn't sat out first");
  assert.ok(!JSON.stringify(next).includes('"p9"'), "the drop-out isn't drawn");
});

test("Americano: the same inputs always give the same round (so a refresh doesn't reshuffle)", () => {
  const a = playNight(13, 3, 4, 5).history;
  const b = playNight(13, 3, 4, 5).history;
  assert.deepEqual(a, b);
});

test("Americano refuses fewer than 4 players or no courts", () => {
  assert.throws(() => nextAmericanoRound(ids(3), 1, [], 1), /at least 4 players/);
  assert.throws(() => nextAmericanoRound(ids(8), 0, [], 1), /at least one court/);
});

// ── Mexicano ────────────────────────────────────────────────────────────────

test("Mexicano round 1 by level: strongest four on court 1, 1st and 3rd v 2nd and 4th", () => {
  const players = ids(8);
  const levels = new Map(players.map((p, i) => [p, 5 - i * 0.5])); // p1 strongest
  const round = nextMexicanoRound(players, 2, [], { start: "level", levels }, 1);
  assert.deepEqual(round.matches[0], { court: 1, team1: ["p1", "p3"], team2: ["p2", "p4"] });
  assert.deepEqual(round.matches[1], { court: 2, team1: ["p5", "p7"], team2: ["p6", "p8"] });
});

test("Mexicano round 1 at random: everyone placed once, and it differs by seed", () => {
  const players = ids(12);
  const a = nextMexicanoRound(players, 3, [], { start: "random" }, 1);
  const b = nextMexicanoRound(players, 3, [], { start: "random" }, 2);
  checkRoundShape(players, a, 3);
  assert.notDeepEqual(a, b);
});

test("Mexicano later rounds pair by the standings: 1st with 3rd against 2nd with 4th", () => {
  const players = ids(8);
  const r1 = { matches: [
    { court: 1, team1: ["p1", "p2"], team2: ["p3", "p4"], score1: 20, score2: 4 },
    { court: 2, team1: ["p5", "p6"], team2: ["p7", "p8"], score1: 9, score2: 15 },
  ], sittingOut: [] };
  // Standings: p1,p2 (20) > p7,p8 (15) > p5,p6 (9) > p3,p4 (4); ties by id order.
  const round = nextMexicanoRound(players, 2, [r1], { start: "random" }, 1);
  assert.deepEqual(round.matches[0], { court: 1, team1: ["p1", "p7"], team2: ["p2", "p8"] });
  assert.deepEqual(round.matches[1], { court: 2, team1: ["p5", "p3"], team2: ["p6", "p4"] });
});

for (let n = 4; n <= 32; n++) {
  test(`Mexicano, ${n} players: shapes right and sit-outs fair over a night`, () => {
    const players = ids(n);
    const courts = Math.floor(n / 4);
    const history = [];
    for (let r = 0; r < 8; r++) {
      const round = nextMexicanoRound(players, courts, history, { start: "random" }, r + 1);
      checkRoundShape(players, round, courts);
      // Made-up scores so the standings move.
      round.matches.forEach((m, i) => { m.score1 = 12 + ((r + i) % 9); m.score2 = 24 - m.score1; });
      history.push(round);
      const sat = players.map((p) => tally(history).satOut.get(p) ?? 0);
      assert.ok(Math.max(...sat) - Math.min(...sat) <= 1, `round ${r + 1}: sit-outs ${sat}`);
    }
  });
}

// ── Standings ───────────────────────────────────────────────────────────────

test("standings: points won, then matches won, then point difference", () => {
  const rounds = [
    { sittingOut: ["e"], matches: [{ court: 1, team1: ["a", "b"], team2: ["c", "d"], score1: 13, score2: 11 }] },
    { sittingOut: ["a"], matches: [{ court: 1, team1: ["b", "c"], team2: ["d", "e"], score1: 12, score2: 12 }] },
  ];
  const s = standings(["a", "b", "c", "d", "e"], rounds);
  // b 25 points; c and d 23 each, level on everything, so they share 2nd; a 13; e 12.
  assert.deepEqual(s.map((r) => r.id), ["b", "c", "d", "a", "e"]);
  assert.deepEqual(s.map((r) => r.rank), [1, 2, 2, 4, 5]);
  const b = s[0];
  assert.deepEqual({ played: b.played, won: b.won, drawn: b.drawn, lost: b.lost, pointsFor: b.pointsFor, pointsAgainst: b.pointsAgainst, diff: b.diff },
    { played: 2, won: 1, drawn: 1, lost: 0, pointsFor: 25, pointsAgainst: 23, diff: 2 });
  assert.equal(s.find((r) => r.id === "e").played, 1);
  assert.equal(s.find((r) => r.id === "a").rank, 4);
});

test("standings: matches with no score yet don't count", () => {
  const s = standings(["a", "b", "c", "d"], [{ sittingOut: [], matches: [{ court: 1, team1: ["a", "b"], team2: ["c", "d"], score1: null, score2: null }] }]);
  assert.ok(s.every((r) => r.played === 0 && r.pointsFor === 0));
});

test("standings: equal players share a rank", () => {
  const s = standings(["a", "b"], []);
  assert.deepEqual(s.map((r) => r.rank), [1, 1]);
});
