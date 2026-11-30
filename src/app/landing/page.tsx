import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Image from "next/image";
import Link from "next/link";
import HeroCard from "./hero-card";
import LaunchSignup from "./launch-signup";
import s from "./landing.module.css";

// The public landing page. Visitors to padelloop.ie see this (next.config.ts
// sends that domain's front page here); the app itself stays at its usual
// addresses. Built from design-lab/landing-design-D.html. Styles live in
// landing.module.css and only apply to this page.

const TITLE = "Padel Loop: never be short a fourth";
const DESCRIPTION = "Post a game, fill the court in minutes, and keep playing with the people you click with. Coming soon to iPhone.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/landing" },
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: "Padel Loop", type: "website", images: [{ url: "/landing/hero-turf.jpg", width: 1080, height: 680 }] },
};

export const viewport: Viewport = {
  themeColor: "#06101d",
  colorScheme: "dark",
  // The app stops pinch-zoom so it feels native; a public web page should let
  // people zoom in to read.
  maximumScale: 5,
};

// Space Grotesk and Space Mono (both under the SIL Open Font License), saved in
// ./fonts and served from this site: the page never asks Google for them, and
// the build never has to download them (next/font/google intermittently fails
// to build on this project). Latin set only, which covers fadas and €.
// Grotesk is one variable file covering weights 500 to 700.
const grotesk = localFont({
  src: "./fonts/space-grotesk-latin.woff2",
  weight: "300 700",
  display: "swap",
  variable: "--font-grotesk",
  fallback: ["system-ui", "sans-serif"],
});
const mono = localFont({
  src: "./fonts/space-mono-700-latin.woff2",
  weight: "700",
  display: "swap",
  variable: "--font-mono",
  fallback: ["ui-monospace", "monospace"],
});

const STRIP = ["Find a fourth", "Weekly games", "Group chats", "Your level", "Leaderboards"];

const PHONES = [
  { src: "/landing/1-discover.png", alt: "Discover screen listing open games by day", title: "Discover", body: "Every open game near you.", tilt: "-3deg", main: false },
  { src: "/landing/2-game.png", alt: "Game screen with the court and players", title: "The game", body: "See who’s in. Join in one tap.", tilt: "0deg", main: true },
  { src: "/landing/5-profile.png", alt: "Profile screen with level and stats", title: "Your profile", body: "Level, results and badges.", tilt: "3deg", main: false },
];

// Ring length for r = 52 is 2πr ≈ 326.7. Each ring fills by its share.
const RING = 326.7;
const RINGS = [
  { label: "LEVEL", value: "3.8", spoken: "Level 3.8 out of 7", color: "#ff6a1a", share: 3.8 / 7 },
  { label: "WIN RATE", value: "68%", spoken: "Win rate 68%", color: "#c8f03c", share: 0.68 },
  { label: "PLAYED", value: "24", spoken: "24 games played", color: "#2ec5f0", share: 24 / 60 },
];

export default function LandingPage() {
  return (
    <div className={`${s.root} ${grotesk.variable} ${mono.variable}`}>
      <a href="#content" className={s.skip}>
        Skip to main content
      </a>
      <main>
      {/* 1. Hero */}
      <section className={s.hero}>
        <Image src="/landing/hero-turf.jpg" alt="" fill preload fetchPriority="high" sizes="100vw" className={s.heroPhoto} />
        <div className={s.heroFade} aria-hidden="true" />
        <header className={`${s.container} ${s.header}`}>
          <div className={s.wordmark} translate="no">
            PADEL <span>LOOP</span>
          </div>
          <a href="#join" className={`${s.pill} ${s.pillLime} ${s.headerCta}`}>
            Get early access
          </a>
        </header>
        <div className={`${s.container} ${s.heroBody}`}>
          <div id="content" className={s.heroText}>
            <p className={`${s.mono} ${s.eyebrow} ${s.up}`}>DUBLIN · COMING SOON TO IPHONE</p>
            <h1 className={`${s.headline} ${s.up} ${s.d1}`}>
              Never be
              <br />
              short a fourth.
            </h1>
            <p className={`${s.lede} ${s.up} ${s.d2}`}>Post a game, fill the court in minutes, and keep playing with the people you click with.</p>
            <div className={`${s.heroCtas} ${s.up} ${s.d2}`}>
              <a href="#join" className={`${s.pill} ${s.pillLime}`}>
                Join the waitlist
              </a>
              <a href="#app" className={`${s.pill} ${s.pillGlass}`}>
                See the app
              </a>
            </div>
          </div>
          <div className={s.heroCardCol}>
            <div className={`${s.ball} ${s.heroBall}`} aria-hidden="true" />
            <HeroCard />
          </div>
        </div>
      </section>

      {/* 2. Lime strip */}
      <div className={s.strip}>
        <div className={s.track}>
          {[0, 1].map((copy) => (
            <ul key={copy} className={s.trackSet} aria-hidden={copy === 1 || undefined} aria-label={copy === 0 ? "What Padel Loop does" : undefined}>
              {STRIP.flatMap((word) => [
                <li key={word}>{word}</li>,
                <li key={`${word}-dot`} aria-hidden="true">
                  ●
                </li>,
              ])}
            </ul>
          ))}
        </div>
      </div>

      {/* 3. Phone screens */}
      <section id="app" className={`${s.container} ${s.app}`}>
        <h2 className={`${s.h2} ${s.appTitle}`}>Built like an iPhone app should be.</h2>
        <div className={s.phones}>
          {PHONES.map((p) => (
            <figure key={p.src} className={`${s.phoneFig} ${p.main ? s.phoneFigMain : ""}`}>
              <div className={`${s.phone} ${p.main ? s.phoneMain : ""} ${s.lift}`} style={{ "--tilt": p.tilt } as React.CSSProperties}>
                <Image src={p.src} alt={p.alt} width={1242} height={2688} sizes={p.main ? "290px" : "260px"} />
              </div>
              <figcaption>
                <div className={s.capTitle}>{p.title}</div>
                <div className={s.capBody}>{p.body}</div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* 4. Stats card */}
      <section className={s.stats}>
        <div className={`${s.container} ${s.statsRow}`}>
          <div className={s.statsCardCol}>
            <figure className={`${s.statsCard} ${s.lift}`} style={{ "--tilt": "-4deg", margin: 0 } as React.CSSProperties}>
              <Image src="/landing/stats-court.jpg" alt="" fill sizes="380px" className={s.statsPhoto} />
              <div className={s.statsFade} aria-hidden="true" />
              <div className={s.statsLogo} aria-hidden="true" translate="no">
                PADEL <span>LOOP</span>
              </div>
              <ul className={s.rings} aria-label="Example stats">
                {RINGS.map((r) => (
                  <li key={r.label} className={s.ringItem}>
                    <span className={s.visuallyHidden}>{r.spoken}</span>
                    <div className={s.ring} aria-hidden="true">
                      <svg viewBox="0 0 120 120">
                        <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,.85)" strokeWidth="9" />
                        <circle
                          cx="60"
                          cy="60"
                          r="52"
                          fill="none"
                          stroke={r.color}
                          strokeWidth="9"
                          strokeLinecap="round"
                          strokeDasharray={RING}
                          strokeDashoffset={(RING * (1 - Math.min(r.share, 1))).toFixed(1)}
                        />
                      </svg>
                      <div className={s.ringValue}>{r.value}</div>
                    </div>
                    <p className={`${s.mono} ${s.ringLabel}`} aria-hidden="true">
                      {r.label}
                    </p>
                  </li>
                ))}
              </ul>
              <figcaption className={`${s.mono} ${s.statsHandle}`}>@darragh · padelloop.ie</figcaption>
            </figure>
          </div>
          <div className={s.statsText}>
            <p className={`${s.mono} ${s.statsEyebrow}`}>SHARE YOUR SEASON</p>
            <h2 className={s.h2}>
              Your stats,
              <br />
              on your story.
            </h2>
            <p className={s.statsBody}>Snap the court after a match and Padel Loop lays your level, win rate and games played over it. One tap to Instagram.</p>
          </div>
        </div>
      </section>

      {/* 5. Sign-up */}
      <section id="join" className={s.join}>
        <div className={`${s.ball} ${s.joinBall}`} aria-hidden="true" />
        <h2 className={s.joinTitle}>See you on court.</h2>
        <p className={s.joinSub}>One email on launch day. That’s it.</p>
        <LaunchSignup />
      </section>
      </main>

      {/* 6. Footer */}
      <footer className={`${s.container} ${s.footer} ${s.mono}`}>
        <div>© 2026 PADEL LOOP LTD</div>
        <nav aria-label="Legal">
          <Link href="/terms">TERMS</Link>
          <Link href="/privacy">PRIVACY</Link>
          <Link href="/support">SUPPORT</Link>
        </nav>
      </footer>
    </div>
  );
}
