// Tests for the 0–7 level maths. Run with: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LEVEL_MIN,
  LEVEL_MAX,
  formatLevel,
  reliabilityFrom,
  kFactor,
  expectedScore,
  levelChange,
  applyMatch,
  QUESTIONS,
  levelFromAnswers,
  parsePlaytomicLevel,
  levelBand,
  oldSkillToLevel,
  oldRatingToLevel,
  oldGameBand,
  skillWordForLevel,
  gameFitsLevel,
} from "../../src/lib/level.ts";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not close to ${b}`);

test("the scale is 0 to 7, shown with one decimal", () => {
  assert.equal(LEVEL_MIN, 0);
  assert.equal(LEVEL_MAX, 7);
  assert.equal(formatLevel(3.456), "3.5");
  assert.equal(formatLevel(4), "4.0");
  assert.equal(formatLevel(null), "Not set");
});

test("reliability starts at 0 and rises with matches, never past 100", () => {
  assert.equal(reliabilityFrom(0), 0);
  assert.equal(reliabilityFrom(1), 10);
  assert.equal(reliabilityFrom(5), 41);
  assert.equal(reliabilityFrom(10), 65);
  assert.equal(reliabilityFrom(20), 88);
  assert.equal(reliabilityFrom(200), 100);
  assert.equal(reliabilityFrom(-3), 0);
});

test("new players move faster than settled ones", () => {
  near(kFactor(0), 0.3);
  near(kFactor(100), 0.06);
  assert.ok(kFactor(10) > kFactor(65));
});

test("expected score is a half for equal teams and favours the stronger team", () => {
  near(expectedScore(3, 3), 0.5);
  assert.ok(expectedScore(4, 3) > 0.8);
  assert.ok(expectedScore(3, 4) < 0.2);
  near(expectedScore(4, 3) + expectedScore(3, 4), 1);
});

test("an even competitive win for a new player moves them up 0.15", () => {
  assert.equal(levelChange({ reliability: 0, teamAvg: 3, oppAvg: 3, won: true, competitive: true }), 0.15);
});

test("an even competitive loss for a new player moves them down 0.15", () => {
  assert.equal(levelChange({ reliability: 0, teamAvg: 3, oppAvg: 3, won: false, competitive: true }), -0.15);
});

test("a settled player moves much less for the same result", () => {
  assert.equal(levelChange({ reliability: 100, teamAvg: 3, oppAvg: 3, won: true, competitive: true }), 0.03);
});

test("an upset win earns more than an expected win", () => {
  const upset = levelChange({ reliability: 50, teamAvg: 3, oppAvg: 4, won: true, competitive: true });
  const expected = levelChange({ reliability: 50, teamAvg: 4, oppAvg: 3, won: true, competitive: true });
  assert.ok(upset > expected, `${upset} should beat ${expected}`);
  assert.ok(upset > 0.1);
  assert.ok(expected < 0.03);
});

test("a favourite losing drops more than an underdog losing", () => {
  const favLoss = levelChange({ reliability: 50, teamAvg: 4, oppAvg: 3, won: false, competitive: true });
  const dogLoss = levelChange({ reliability: 50, teamAvg: 3, oppAvg: 4, won: false, competitive: true });
  assert.ok(favLoss < dogLoss);
});

test("friendlies never change a level", () => {
  assert.equal(levelChange({ reliability: 0, teamAvg: 3, oppAvg: 5, won: true, competitive: false }), 0);
});

test("applyMatch keeps the level within 0 and 7 and counts the match for reliability", () => {
  const top = applyMatch({ level: 6.95, matches: 0, teamAvg: 6.95, oppAvg: 6.95, won: true, competitive: true });
  assert.equal(top.level, 7);
  assert.equal(top.change, 0.05);
  assert.equal(top.matches, 1);
  const bottom = applyMatch({ level: 0.05, matches: 0, teamAvg: 0.05, oppAvg: 0.05, won: false, competitive: true });
  assert.equal(bottom.level, 0);
  assert.equal(bottom.change, -0.05);
  const friendly = applyMatch({ level: 3, matches: 4, teamAvg: 3, oppAvg: 3, won: true, competitive: false });
  assert.deepEqual(friendly, { level: 3, change: 0, matches: 5 });
});

test("the questionnaire has 5 to 7 questions and places people between 0.5 and 5.5", () => {
  assert.ok(QUESTIONS.length >= 5 && QUESTIONS.length <= 7);
  const lowest = Object.fromEntries(QUESTIONS.map((q) => [q.id, 0]));
  const highest = Object.fromEntries(QUESTIONS.map((q) => [q.id, q.options.length - 1]));
  assert.equal(levelFromAnswers(lowest), 0.5);
  assert.equal(levelFromAnswers(highest), 5.5);
  const middle = Object.fromEntries(QUESTIONS.map((q) => [q.id, 1]));
  const m = levelFromAnswers(middle);
  assert.ok(m > 0.5 && m < 5.5);
});

test("unanswered questions count as the lowest answer", () => {
  assert.equal(levelFromAnswers({}), 0.5);
});

test("a typed Playtomic level is used directly", () => {
  assert.deepEqual(parsePlaytomicLevel("3.5"), { value: 3.5 });
  assert.deepEqual(parsePlaytomicLevel(" 4,25 "), { value: 4.25 });
  assert.deepEqual(parsePlaytomicLevel("7"), { value: 7 });
  assert.deepEqual(parsePlaytomicLevel("0"), { value: 0 });
  for (const bad of ["", "7.5", "-1", "abc", "3.456", "10"]) {
    assert.ok("error" in parsePlaytomicLevel(bad), `"${bad}" should be refused`);
  }
});

test("bands for filters and words", () => {
  assert.equal(levelBand(1.0), "Beginner");
  assert.equal(levelBand(2.5), "Intermediate");
  assert.equal(levelBand(3.9), "Intermediate");
  assert.equal(levelBand(4.0), "Advanced");
});

test("old levels convert with the documented mapping", () => {
  assert.equal(oldSkillToLevel("Beginner"), 1.5);
  assert.equal(oldSkillToLevel("improver"), 2.5);
  assert.equal(oldSkillToLevel("Intermediate"), 3.5);
  assert.equal(oldSkillToLevel("Advanced"), 4.5);
  assert.equal(oldSkillToLevel("Pro"), 5.5);
  assert.equal(oldSkillToLevel(""), null);
  assert.equal(oldRatingToLevel(1000), 3.5);
  assert.equal(oldRatingToLevel(1032), 3.82);
  assert.equal(oldRatingToLevel(500), 0);
  assert.equal(oldRatingToLevel(1500), 7);
  assert.deepEqual(oldGameBand("Beginner"), [0.5, 2.5]);
  assert.deepEqual(oldGameBand("Intermediate"), [2.5, 4.0]);
  assert.deepEqual(oldGameBand("Advanced"), [4.0, 7.0]);
  assert.deepEqual(oldGameBand(null), [0, 7]);
});

test("the old word column stays filled for older app versions", () => {
  assert.equal(skillWordForLevel(1.2), "Beginner");
  assert.equal(skillWordForLevel(2.4), "Improver");
  assert.equal(skillWordForLevel(3.5), "Intermediate");
  assert.equal(skillWordForLevel(4.2), "Advanced");
  assert.equal(skillWordForLevel(6), "Pro");
});

test("a game fits a level inside its range, with half a level either side", () => {
  assert.equal(gameFitsLevel({ levelMin: 3, levelMax: 4 }, 3.5), true);
  assert.equal(gameFitsLevel({ levelMin: 3, levelMax: 4 }, 4.4), true);
  assert.equal(gameFitsLevel({ levelMin: 3, levelMax: 4 }, 4.6), false);
  assert.equal(gameFitsLevel({ levelMin: 3, levelMax: 4 }, null), true);
});

test("a game's range reads as a label, with the full scale as All Levels", async () => {
  const { levelRangeLabel } = await import("../../src/lib/level.ts");
  assert.equal(levelRangeLabel(2.5, 4), "Level 2.5–4.0");
  assert.equal(levelRangeLabel(0, 7), "All Levels");
  assert.equal(levelRangeLabel(0, 6.5), "Level 0.0–6.5");
});
