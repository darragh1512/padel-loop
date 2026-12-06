// Tests for distances and rough drive times. Run with: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { distanceKm, driveMinutes, formatDistance, formatDrive, NEAR_KM, isNear } from "../../src/lib/distance.ts";

const spire = { latitude: 53.3498, longitude: -6.2603 }; // O'Connell Street
const houseOfPadel = { latitude: 53.2965, longitude: -6.3745 };
const halpenny = { latitude: 53.438, longitude: -6.228 };

test("the same place is 0 km away", () => {
  assert.equal(distanceKm(spire, spire), 0);
});

test("distances are straight-line kilometres, the same both ways", () => {
  const d = distanceKm(spire, houseOfPadel);
  assert.ok(d > 9.5 && d < 9.8, `expected about 9.6 km, got ${d}`);
  assert.equal(d, distanceKm(houseOfPadel, spire));
  const airport = distanceKm(spire, halpenny);
  assert.ok(airport > 9.8 && airport < 10.2, `expected about 10 km, got ${airport}`);
});

test("drive time allows for roads and city speeds, rounded, never under 5 minutes", () => {
  assert.equal(driveMinutes(0), 5);
  assert.equal(driveMinutes(0.4), 5);
  // 9.4 km straight = about 12 km of road at 28 km/h = about 26 minutes, so 25
  assert.equal(driveMinutes(9.4), 25);
  assert.equal(driveMinutes(20), 55);
  for (const km of [1, 3, 7, 15, 30]) assert.equal(driveMinutes(km) % 5, 0);
});

test("distances read naturally", () => {
  assert.equal(formatDistance(0.35), "350 m");
  assert.equal(formatDistance(0.96), "950 m");
  assert.equal(formatDistance(1), "1.0 km");
  assert.equal(formatDistance(4.26), "4.3 km");
  assert.equal(formatDistance(12.6), "13 km");
  assert.equal(formatDrive(25), "About 25 min drive");
  assert.equal(formatDrive(65), "About 1 hr 5 min drive");
  assert.equal(formatDrive(60), "About 1 hr drive");
});

test("within 10 km means 10 km or less", () => {
  assert.equal(NEAR_KM, 10);
  assert.equal(isNear(10), true);
  assert.equal(isNear(10.01), false);
  assert.equal(isNear(null), false);
});
