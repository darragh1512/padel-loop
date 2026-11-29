// Android's version of "universal links": lets a tapped Padel Loop link open
// straight in the Android app (when it's installed) instead of the browser.
// Android reads this file to check the app and the site belong together.
//
// It needs ANDROID_CERT_SHA256 in Vercel's settings: the app's signing
// fingerprint, shown in Google Play Console → the app → Setup → App signing.
// Several can be given, separated by commas. Until it's set this answers "not
// found", which simply means links keep opening in the browser.

export const dynamic = "force-dynamic";

const PACKAGE = "ie.padelloop.app";

export function GET() {
  const prints = (process.env.ANDROID_CERT_SHA256 ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (prints.length === 0) return new Response("Not found", { status: 404 });
  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: PACKAGE, sha256_cert_fingerprints: prints },
    },
  ]);
}
