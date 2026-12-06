// Tests for tournament draws: seeding, knockout brackets with byes, group
// stages and the knockout drawn from the groups. Run with: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { seedOrder, knockoutDraw, bracketSize, playKnockout, groupDraw, groupStandings, knockoutFromGroups } from "../../src/lib/formats/tournament.ts";

const pairs = (n) => Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, level: 6 - i * 0.1 })); // t1 strongest

test("seeding is by level, strongest first; pairs without a level go last", () => {
  const order = seedOrder([{ id: "a", level: 3 }, { id: "b", level: null }, { id: "c", level: 4.5 }, { id: "d", level: 3 }]);
  assert.deepEqual(order, ["c", "a", "d", "b"]);
});

for (let n = 2; n <= 32; n++) {
  test(`knockout, ${n} pairs: everyone placed once, byes to the top seeds, 1 and 2 only meet in the final`, () => {
    const seeds = seedOrder(pairs(n));
    const size = bracketSize(n);
    const r1 = knockoutDraw(seeds);
    assert.equal(r1.length, size / 2);
    const placed = r1.flatMap((m) => [m.a, m.b]).filter(Boolean);
    assert.equal(placed.length, n);
    assert.equal(new Set(placed).size, n);
    const byes = r1.filter((m) => m.b === null).map((m) => m.a);
    assert.equal(byes.length, size - n);
    assert.deepEqual(byes.sort(), seeds.slice(0, size - n).sort(), "byes go to the top seeds");
    assert.ok(r1.every((m) => m.a !== null), "never two byes in one match");
    if (n >= 3) { // with 2 pairs the only match is the final
      const half = (id) => (r1.findIndex((m) => m.a === id || m.b === id) < r1.length / 2 ? "top" : "bottom");
      assert.notEqual(half(seeds[0]), half(seeds[1]), "seeds 1 and 2 are in different halves");
    }
    // The higher seed always wins: the final is seed 1 against seed 2.
    const rank = new Map(seeds.map((s, i) => [s, i]));
    const rounds = playKnockout(r1, (a, b) => (rank.get(a) < rank.get(b) ? a : b));
    assert.equal(rounds.length, Math.log2(size));
    const final = rounds[rounds.length - 1][0];
    assert.deepEqual([final.a, final.b].sort(), [seeds[0], seeds[1]].sort());
  });
}

test("groups: snake seeding, sizes within one, everyone plays everyone in their group once", () => {
  for (const [n, g] of [[8, 2], [12, 4], [10, 3], [16, 4], [9, 2]]) {
    const seeds = seedOrder(pairs(n));
    const groups = groupDraw(seeds, g);
    assert.equal(groups.length, g);
    const sizes = groups.map((x) => x.entries.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    // Top seeds spread across groups.
    assert.deepEqual(groups.map((x) => x.entries[0]), seeds.slice(0, g));
    for (const grp of groups) {
      const k = grp.entries.length;
      assert.equal(grp.matches.length, (k * (k - 1)) / 2);
    }
  }
});

test("group standings: wins, then game difference, then games won", () => {
  const s = groupStandings(["a", "b", "c"], [
    { a: "a", b: "b", scoreA: 6, scoreB: 3 },
    { a: "b", b: "c", scoreA: 6, scoreB: 2 },
    { a: "a", b: "c", scoreA: 4, scoreB: 6 },
  ]);
  // All one win each. a and b both +1 difference; a won more games (10 v 9). c is -2.
  assert.deepEqual(s.map((r) => r.id), ["a", "b", "c"]);
  assert.deepEqual(s.map((r) => r.won), [1, 1, 1]);
});

test("knockout from groups: winners meet a runner-up from another group in the first round", () => {
  for (const g of [2, 3, 4]) {
    const winners = Array.from({ length: g }, (_, i) => `W${i}`);
    const runners = Array.from({ length: g }, (_, i) => `R${i}`);
    const r1 = knockoutFromGroups(winners, runners);
    for (const m of r1) {
      if (m.b === null) continue;
      const [x, y] = [m.a, m.b];
      assert.notEqual(x.slice(1), y.slice(1), `${x} meets ${y} from their own group`);
    }
    assert.equal(r1.flatMap((m) => [m.a, m.b]).filter(Boolean).length, 2 * g);
  }
});
