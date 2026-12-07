// "Padel for your team": the public page for companies (/teams). Three
// packages, how Padel Loop runs the day, and enquiry buttons that open an
// email to us, already laid out with what we need to know. Nothing is sent
// to any service from this page: the visitor's own email app sends it.
// (enquiry-form.tsx, the older form that saved to the database, is kept but
// no longer shown; see DECISIONS.md, 7 December.)

import type { Metadata } from "next";
import Link from "next/link";

const TITLE = "Padel for your team · Padel Loop";
const DESCRIPTION = "Team socials, a corporate cup or a season league in Dublin. We run sign-ups, partners, live scores and a results card with your company’s name.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/teams" },
  openGraph: { title: "Padel for your team", description: DESCRIPTION, siteName: "Padel Loop", type: "website", url: "/teams", locale: "en_IE" },
};

// Where enquiries go. TBC: this mailbox needs to exist before the page is
// sent to anyone (GO-LIVE-1.md, "What you need": mailboxes).
const ENQUIRY_EMAIL = "hello@padelloop.ie";

// Prices: every one is "TBC" until you set it. Replace "TBC" with the price as
// it should read, for example "€… per person" or "€… for the night".
const PACKAGES = [
  {
    id: "team_social",
    price: "TBC",
    name: "Team Social",
    format: "Americano night",
    size: "8 to 32 people, 2 to 8 courts",
    length: "About 2 hours",
    blurb: "Everyone plays with a new partner every round, so the whole team mixes. No experience needed.",
    included: ["Courts booked at a Dublin venue", "Partners drawn so everyone plays with as many people as possible", "Live scores and table on everyone’s phone", "Results card with your company’s name"],
  },
  {
    id: "corporate_cup",
    price: "TBC",
    name: "Corporate Cup",
    format: "Mini tournament",
    size: "8 to 16 pairs",
    length: "About 3 hours",
    blurb: "Pairs play a group stage, then the best go through to knockout rounds and a final.",
    included: ["Groups seeded by level so every match is close", "A bracket everyone can follow on their phone", "Scores entered court-side, next round drawn automatically", "Winners’ results card to share"],
  },
  {
    id: "season_league",
    price: "TBC",
    name: "Season League",
    format: "Weekly league",
    size: "8 to 40 people",
    length: "6 to 10 weeks, one evening a week",
    blurb: "A league that runs itself: fixtures each week, results from confirmed scores, and a table everyone checks on Monday.",
    included: ["Fixtures for fixed pairs or rotating partners", "Reminders before each fixture", "A live table: played, won, lost, points", "End-of-season results card"],
  },
] as const;

const STEPS = [
  { title: "Sign-ups", body: "We send you one link. Your team joins in a tap, and we sort levels and numbers." },
  { title: "The draw", body: "Padel Loop draws the courts and partners, sharing sit-outs fairly." },
  { title: "Live scores", body: "Scores go in from the side of the court; the table updates on every phone." },
  { title: "The results card", body: "A card with your company’s name and the winners, ready for Slack or LinkedIn." },
];

/** An email to us, laid out with everything we need to reply with a date
 *  and a price. Opens in the visitor's own email app. */
function enquiryMailto(packageName?: string) {
  const subject = packageName ? `Padel for our team: ${packageName}` : "Padel for our team";
  const body = [
    "Hi Padel Loop,",
    "",
    "We'd like to ask about padel for our team.",
    "",
    `Package: ${packageName ?? "Not sure yet"}`,
    "Company:",
    "Your name:",
    "Phone (optional):",
    "Roughly how many people:",
    "Dates that suit:",
    "Area or venue (optional):",
    "",
    "Anything else we should know:",
    "",
  ].join("\n");
  return `mailto:${ENQUIRY_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export default function TeamsPage() {
  return (
    <main className="ios ios-teams">
      <header className="ios-teams-hero">
        <svg className="ios-teams-court" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden>
          <path d="M30.5 0V100M169.5 0V100M30.5 50H169.5" fill="none" stroke="#fff" strokeOpacity=".12" strokeWidth=".7" />
          <path d="M100 0V100" stroke="#fff" strokeOpacity=".16" strokeWidth="1.2" />
        </svg>
        <div className="ios-teams-hero-in">
          <Link href="/landing" className="ios-teams-brand">Padel Loop</Link>
          <h1 className="ios-teams-title">Padel for your team</h1>
          <p className="ios-teams-lede">
            A team social, a corporate cup or a season league at a Dublin club. We run sign-ups, partners and live scores, and finish with a results card with your company’s name on it.
          </p>
          <a href="#enquire" className="ios-teams-cta">Ask About a Date</a>
          <ul className="ios-teams-points" aria-label="At a glance">
            <li>Any level, no experience needed</li>
            <li>We book the courts and run the night</li>
            <li>Your company’s name on the results</li>
          </ul>
        </div>
      </header>

      <section className="ios-teams-section" aria-labelledby="packages">
        <h2 id="packages" className="ios-t1">Packages</h2>
        <div className="ios-teams-packages">
          {PACKAGES.map((p) => (
            <article key={p.id} className="ios-card ios-teams-pack">
              <div className="ios-fn ios-acc ios-md">{p.format}</div>
              <h3 className="ios-t2">{p.name}</h3>
              <p className="ios-sh ios-sec">{p.blurb}</p>
              <dl className="ios-teams-facts">
                <div>
                  <dt className="ios-fn ios-sec">Group size</dt>
                  <dd className="ios-bd">{p.size}</dd>
                </div>
                <div>
                  <dt className="ios-fn ios-sec">How long</dt>
                  <dd className="ios-bd">{p.length}</dd>
                </div>
              </dl>
              <div className="ios-fn ios-sec" style={{ marginTop: 8 }}>What’s included</div>
              <ul className="ios-teams-list">
                {p.included.map((i) => (
                  <li key={i} className="ios-sh">{i}</li>
                ))}
              </ul>
              <div className="ios-teams-price">
                <span className="ios-fn ios-sec">Price</span>
                <span className="ios-hl" data-testid="package-price">{p.price}</span>
              </div>
              <a href={enquiryMailto(p.name)} className="ios-pill ios-pill-tint ios-press ios-teams-ask">
                Ask About {p.name}
              </a>
            </article>
          ))}
        </div>
      </section>

      <section className="ios-teams-section" aria-labelledby="how">
        <h2 id="how" className="ios-t1">How we run it</h2>
        <ol className="ios-teams-steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="ios-teams-step-n" aria-hidden>{i + 1}</span>
              <div>
                <div className="ios-hl">{s.title}</div>
                <div className="ios-sh ios-sec">{s.body}</div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="enquire" className="ios-teams-section" aria-labelledby="enquire-title">
        <h2 id="enquire-title" className="ios-t1">Ask about a date</h2>
        <p className="ios-sh ios-sec" style={{ marginTop: 4 }}>
          Send us a line about your team: roughly how many, and when suits. We reply by email with dates, venues and a price.
        </p>
        <div className="ios-card ios-teams-enquire">
          <a href={enquiryMailto()} className="ios-teams-cta ios-teams-cta-dark" data-testid="enquiry-email">
            Email Us About a Date
          </a>
          <div className="ios-fn ios-sec">
            It opens your email app with the questions laid out. Or write to{" "}
            <a href={`mailto:${ENQUIRY_EMAIL}`} className="ios-link ios-acc">{ENQUIRY_EMAIL}</a>.
          </div>
        </div>
      </section>

      <footer className="ios-fn ios-sec ios-teams-foot">
        <p style={{ margin: 0 }}>
          <Link href="/landing" className="ios-link ios-acc">Padel Loop</Link> helps padel players in Dublin find a game at their level.
        </p>
        <p style={{ margin: "14px 0 0" }}>
          <Link href="/privacy" className="ios-link ios-acc">Privacy Policy</Link>
        </p>
      </footer>
    </main>
  );
}
