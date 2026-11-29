import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import LaunchSignup from "./launch-signup";

// The public landing page. Visitors to padelloop.ie see this (next.config.ts
// sends that domain's front page here); the app itself stays at its usual
// addresses. Plain and quick to load: three screenshots, three reasons, and
// one way to hear when the iPhone app is out.

const TITLE = "Padel Loop: find a padel game at your level";
const DESCRIPTION = "Find and join padel games near you, at your level. Coming soon to the App Store.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/landing" },
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: "Padel Loop", type: "website", images: [{ url: "/landing/1-discover.png", width: 1242, height: 2688 }] },
};

const SHOTS = [
  { src: "/landing/1-discover.png", alt: "Discover: open games near you, with spots left, level and price", caption: "Games near you, at your level" },
  { src: "/landing/2-game.png", alt: "A game page: the court, players, time, price and a Join button", caption: "Join in a tap" },
  { src: "/landing/5-profile.png", alt: "A player profile with rating, games and recent results", caption: "Your rating, your results" },
];

const REASONS = [
  { title: "Never short a player", body: "Post your game, share the link with your group, and fill the last spot in minutes." },
  { title: "Right level, every time", body: "Every player has a rating from real results, so games stay close and fun." },
  { title: "Everything in one place", body: "Each game has its own chat, a waiting list for full games, and the score afterwards." },
];

export default function LandingPage() {
  return (
    <main className="ios" style={{ paddingBottom: 40 }}>
      <header style={{ display: "flex", alignItems: "center", gap: 10, padding: "calc(var(--ios-top-gap) + 18px) 20px 0" }}>
        <Image src="/icons/icon-192.png" alt="" width={36} height={36} style={{ borderRadius: 9 }} />
        <span className="ios-hl">Padel Loop</span>
      </header>

      <section style={{ padding: "28px 20px 0" }}>
        <h1 className="ios-lt" style={{ fontSize: 38, lineHeight: "42px" }}>Find a padel game at your level.</h1>
        <p className="ios-bd ios-sec" style={{ marginTop: 12 }}>
          Padel Loop shows you open games at clubs near you, matched to how you play. Tap Join, and you’re in.
        </p>
        <p className="ios-sh ios-acc ios-sb" style={{ marginTop: 16 }}>Coming soon to the App Store</p>
      </section>

      <LaunchSignup />

      <p className="ios-sh ios-sec" style={{ textAlign: "center", marginTop: 14 }}>
        Can’t wait?{" "}
        <Link href="/discover" className="ios-link ios-acc ios-sb">
          Try it now in your browser
        </Link>
      </p>

      <section aria-label="Screenshots" className="ios-landing-shots">
        {SHOTS.map((shot) => (
          <figure key={shot.src} style={{ margin: 0, flex: "none", width: 220, scrollSnapAlign: "center" }}>
            <Image
              src={shot.src}
              alt={shot.alt}
              width={1242}
              height={2688}
              sizes="220px"
              style={{ width: 220, height: "auto", borderRadius: 28, boxShadow: "0 8px 28px rgb(0 0 0 / 0.14)" }}
            />
            <figcaption className="ios-sh ios-sb" style={{ textAlign: "center", marginTop: 10 }}>
              {shot.caption}
            </figcaption>
          </figure>
        ))}
      </section>

      <section style={{ marginTop: 24 }}>
        <div className="ios-list">
          {REASONS.map((r) => (
            <div key={r.title} className="ios-row" style={{ padding: "14px 16px", display: "block" }}>
              <div className="ios-hl">{r.title}</div>
              <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>{r.body}</div>
            </div>
          ))}
        </div>
      </section>

      <footer className="ios-fn ios-sec" style={{ textAlign: "center", marginTop: 28, display: "flex", justifyContent: "center", gap: 16 }}>
        <Link href="/terms" className="ios-link">Terms</Link>
        <Link href="/privacy" className="ios-link">Privacy</Link>
        <Link href="/support" className="ios-link">Support</Link>
      </footer>
    </main>
  );
}
