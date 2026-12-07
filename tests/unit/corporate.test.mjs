// Tests for corporate social nights: the wording and the logo checks.
// Run with: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { LOGO_MAX_BYTES, checkLogoFile, corporateLine, logoPath } from "../../src/lib/formats/corporate.ts";

test("the line reads '<Company> Team Social, powered by Padel Loop'", () => {
  assert.equal(corporateLine("Acme"), "Acme Team Social, powered by Padel Loop");
  assert.equal(corporateLine("  Acme Ltd  "), "Acme Ltd Team Social, powered by Padel Loop");
});

test("logos: PNG, JPEG and WebP up to 5 MB, like profile photos", () => {
  assert.equal(LOGO_MAX_BYTES, 5 * 1024 * 1024);
  for (const type of ["image/png", "image/jpeg", "image/webp"]) assert.equal(checkLogoFile({ type, size: 1000 }), null);
  assert.equal(checkLogoFile({ type: "image/png", size: LOGO_MAX_BYTES }), null);
  assert.match(checkLogoFile({ type: "image/png", size: LOGO_MAX_BYTES + 1 }), /5 MB/);
  assert.match(checkLogoFile({ type: "application/pdf", size: 1000 }), /PNG, JPEG or WebP/);
  assert.match(checkLogoFile({ type: "image/svg+xml", size: 1000 }), /PNG, JPEG or WebP/);
  assert.match(checkLogoFile({ type: "image/heic", size: 1000 }), /PNG, JPEG or WebP/);
  assert.match(checkLogoFile({ type: "", size: 1000 }), /PNG, JPEG or WebP/);
});

test("a logo is stored in the organiser's own folder, with a safe file name", () => {
  const uid = "70000000-0000-4000-8000-000000000001";
  const p = logoPath(uid, "image/png", 1765000000000, "a1b2c3");
  assert.equal(p, `${uid}/logo-1765000000000-a1b2c3.png`);
  assert.match(p, /^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,100}$/); // the database's rule
  assert.ok(logoPath(uid, "image/jpeg", 1, "x").endsWith(".jpg"));
  assert.ok(logoPath(uid, "image/webp", 1, "x").endsWith(".webp"));
});
