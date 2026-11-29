// "Universal links": lets a tapped Padel Loop game link open straight in the
// iPhone app (when it's installed) instead of Safari. Apple's phones read this
// file from the website to check the app and the site belong together.
//
// It needs APPLE_TEAM_ID in Vercel's settings (the developer team's 10-character
// ID, from developer.apple.com). Until that's set it answers "not found", which
// simply means links keep opening in Safari, as now. The iPhone app also needs
// the Associated Domains capability; see docs/iphone-app-mac-guide.md.

export const dynamic = "force-dynamic";

const BUNDLE_ID = process.env.APNS_BUNDLE_ID || "ie.padelloop.app";

export function GET() {
  const team = process.env.APPLE_TEAM_ID;
  if (!team) return new Response("Not found", { status: 404 });
  return Response.json({
    applinks: {
      details: [
        {
          appIDs: [`${team}.${BUNDLE_ID}`],
          // Game pages, invites and profiles open in the app; everything else
          // (Terms, Support…) stays in Safari.
          components: [{ "/": "/games/*" }, { "/": "/invite/*" }, { "/": "/players/*" }],
        },
      ],
    },
  });
}
