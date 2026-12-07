"use client";

// The founders' area (/founders): a private dashboard for Darragh, Lenny and
// Jonny. Separate from the app's own screens (no tab bar, not linked for
// players) and closed at the database: founder_overview() refuses anyone who
// isn't an approved founder, so a curious player who types the address gets
// nothing. The checks here only decide what to show.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Icon from "@/components/ios/Icon";
import MessageCard, { TryAgain } from "@/components/ios/MessageCard";
import { gameWhen } from "@/lib/when";
import BarChart from "./bar-chart";
import { checkAccess, getErrors, getOverview, setEnquiryStatus, type Access, type ErrorsReport, type Overview } from "./founders-data";

const RANGES = [
  { days: 28, label: "4 Weeks" },
  { days: 84, label: "12 Weeks" },
] as const;
const PACKAGE: Record<string, string> = { team_social: "Team Social", corporate_cup: "Corporate Cup", season_league: "Season League", not_sure: "Not sure" };

const dayShort = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-IE", { day: "numeric", timeZone: "UTC" });
const dayLong = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-IE", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const weekLong = (d: string) => `Week of ${dayLong(d)}`;
const pct = (n: number, of: number) => (of > 0 ? `${Math.round((100 * n) / of)}%` : "–");

export default function FoundersPage() {
  const [access, setAccess] = useState<Access | "checking">("checking");
  const [days, setDays] = useState<number>(28);
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [errors, setErrors] = useState<ErrorsReport | null | undefined>(undefined);
  // The made-up DEMO numbers (founders-demo.ts): only in a local demo build,
  // opened from this computer or the home Wi-Fi. Never on the live app.
  const demo = useRef<typeof import("./founders-demo") | null>(null);
  const [isDemo, setIsDemo] = useState(false);

  const load = useCallback(async (d: number) => {
    setFailed(false);
    if (demo.current) return setData(demo.current.demoOverview(d));
    try {
      setData(await getOverview(d));
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    (async () => {
      if (process.env.NEXT_PUBLIC_FOUNDERS_DEMO === "1") {
        const m = await import("./founders-demo");
        if (m.demoAllowedHere()) {
          demo.current = m;
          setIsDemo(true);
          setAccess("yes");
          setData(m.demoOverview(28));
          setErrors(m.DEMO_ERRORS);
          return;
        }
      }
      const a = await checkAccess();
      setAccess(a);
      if (a === "yes") {
        load(28);
        getErrors().then(setErrors);
      }
    })();
  }, [load]);

  const frame = (body: ReactNode) => (
    <main className="ios ios-founders">
      <header className="ios-founders-head">
        <div>
          <div className="ios-fn ios-sec">Padel Loop</div>
          <h1 className="ios-lt" style={{ padding: 0 }}>Founders{isDemo ? " · DEMO" : ""}</h1>
        </div>
        <Link href="/" className="ios-pill ios-pill-tint ios-press">Open the App</Link>
      </header>
      {isDemo && (
        <div className="ios-founders-demo" role="note" data-testid="founders-demo">
          <b>DEMO</b> Made-up numbers, shown on this computer only. Nothing here is real, and nothing is saved.
        </div>
      )}
      {body}
    </main>
  );

  if (access === "checking") return frame(<div className="ios-card ios-skel" style={{ height: 160, marginTop: 16 }} aria-label="Loading" />);
  if (access === "signed-out")
    return frame(<MessageCard title="Private Area" body="Log in with an approved account to see the founders’ dashboard." action={<Link href="/login" className="ios-pill ios-press">Log In</Link>} />);
  if (access === "no") return frame(<MessageCard title="Private Area" body="This account isn’t approved for the founders’ dashboard." />);
  if (access === "off") return frame(<MessageCard title="Not Switched On Yet" body="The founders’ area starts working once its database update is applied (see PROGRESS.md)." />);
  if (access === "error") return frame(<MessageCard alert title="Couldn’t Check Your Access" body="Check your connection and try again." action={<TryAgain onClick={() => location.reload()} />} />);

  return frame(
    <>
      <div className="ios-seg" role="group" aria-label="Period" style={{ margin: "6px 16px 0", maxWidth: 260 }}>
        {RANGES.map((r) => (
          <button
            key={r.days}
            type="button"
            aria-pressed={days === r.days}
            onClick={() => {
              setDays(r.days);
              load(r.days);
            }}
          >
            {r.label}
          </button>
        ))}
      </div>
      {failed && <MessageCard alert title="Couldn’t Load the Numbers" body="Check your connection and try again." action={<TryAgain onClick={() => load(days)} />} />}
      {!data && !failed && <div className="ios-card ios-skel" style={{ height: 300, marginTop: 16 }} aria-label="Loading" />}
      {data && <Dashboard data={data} errors={errors} onEnquiry={async (id, s) => {
        if (demo.current) {
          // Demo: changes the screen only. Nothing is written anywhere.
          setData((cur) => (cur ? { ...cur, enquiries: cur.enquiries.map((e) => (e.id === id ? { ...e, status: s } : e)) } : cur));
          return null;
        }
        const problem = await setEnquiryStatus(id, s);
        if (!problem) load(days);
        return problem;
      }} />}
    </>,
  );
}

function Tile({ label, value, about, href }: { label: string; value: string; about: string; href?: string }) {
  const body = (
    <>
      <div className="ios-fn ios-sec">{label}</div>
      <div className="ios-founders-num">{value}</div>
      <div className="ios-fn ios-sec">{about}</div>
    </>
  );
  return href ? (
    <Link href={href} className="ios-card ios-founders-tile ios-link">{body}</Link>
  ) : (
    <div className="ios-card ios-founders-tile">{body}</div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: 22 }}>
      <div className="ios-sect">
        <h2 className="ios-t3">{title}</h2>
        {note && <div className="ios-fn ios-sec">{note}</div>}
      </div>
      {children}
    </section>
  );
}

function Dashboard({ data, errors, onEnquiry }: { data: Overview; errors: ErrorsReport | null | undefined; onEnquiry: (id: number, s: "new" | "contacted" | "closed") => Promise<string | null> }) {
  const t = data.totals;
  const period = data.days === 28 ? "last 4 weeks" : "last 12 weeks";
  const finishedWeeks = data.weeks.filter((w) => w.next_week_over);
  const [problem, setProblem] = useState<string | null>(null);

  // At a glance: the four numbers to read first.
  const nowMs = Date.parse(data.generated_at); // when the numbers were made
  const thisWeek = data.weeks.find((w) => Date.parse(`${w.week}T00:00:00Z`) <= nowMs && nowMs < Date.parse(`${w.week}T00:00:00Z`) + 7 * 86400000) ?? data.weeks[data.weeks.length - 1];
  const fullWeeks = data.weeks.filter((w) => Date.parse(`${w.week}T00:00:00Z`) + 7 * 86400000 <= nowMs);
  const [before, last] = fullWeeks.slice(-2);
  const growth = before && last ? (before.signups > 0 ? Math.round((100 * (last.signups - before.signups)) / before.signups) : null) : undefined;
  const busiest = data.top_venues[0];

  return (
    <>
      <Section title="At a Glance">
        <div className="ios-founders-tiles ios-founders-glance">
          <Tile label="Players" value={String(t.players)} about={`${thisWeek?.signups ?? 0} joined this week`} />
          <Tile label="Games This Week" value={String(thisWeek?.games_created ?? 0)} about={`${thisWeek?.games_filled ?? 0} filled so far`} />
          <Tile
            label="Growth"
            value={growth === undefined ? "–" : growth === null ? "New" : `${growth > 0 ? "+" : ""}${growth}%`}
            about={before && last ? `sign-ups last week vs the week before (${before.signups} → ${last.signups})` : "shows after two full weeks"}
          />
          <Tile label="Busiest Venue" value={busiest ? busiest.name : "–"} about={busiest ? `${busiest.games} ${busiest.games === 1 ? "game" : "games"}, ${period}` : "no games yet"} />
        </div>
      </Section>

      <Section title={`The ${period}`}>
      <div className="ios-founders-tiles">
        <Tile label="Sign-ups" value={String(t.signups)} about={`${t.players} players in all`} />
        <Tile label="Active Players" value={String(t.active)} about="played, created a game or played a night" />
        <Tile label="Fill Rate" value={pct(t.games_filled, t.games_created - t.games_cancelled)} about={`${t.games_filled} of ${t.games_created - t.games_cancelled} games filled`} />
        <Tile label="Reports Waiting" value={String(t.reports_waiting)} about="open the reports queue" href="/admin/reports" />
      </div>
      </Section>

      <Section title="Sign-ups per Day" note={period}>
        <div className="ios-card ios-founders-card">
          <BarChart
            title={`Sign-ups per day, ${period}`}
            bars={data.signups_by_day.map((d) => ({ label: dayLong(d.day), short: dayShort(d.day), value: d.count }))}
            valueText={(b) => `${b.value} ${b.value === 1 ? "sign-up" : "sign-ups"}`}
          />
        </div>
      </Section>

      <Section title="Each Week" note="last 8 weeks">
        <div className="ios-card ios-founders-card">
          <div className="ios-hl">Active players</div>
          <BarChart
            title="Active players per week, last 8 weeks"
            bars={data.weeks.map((w) => ({ label: weekLong(w.week), short: dayShort(w.week), value: w.active }))}
            valueText={(b) => `${b.value} active`}
          />
        </div>
        <div className="ios-card ios-founders-card" style={{ marginTop: 12 }}>
          <div className="ios-hl">Games created and filled</div>
          <BarChart
            title="Games created and filled per week, last 8 weeks"
            partName="Filled"
            wholeName="Created"
            bars={data.weeks.map((w) => ({ label: weekLong(w.week), short: dayShort(w.week), value: w.games_created, part: w.games_filled }))}
            valueText={(b) => `${b.part ?? 0} of ${b.value} filled (${pct(b.part ?? 0, b.value)})`}
          />
        </div>
        <div className="ios-card ios-founders-card" style={{ marginTop: 12 }}>
          <div className="ios-hl">Came back the week after</div>
          <div className="ios-fn ios-sec">Of the players active in a week, the share active again the next week.</div>
          {finishedWeeks.length === 0 ? (
            <div className="ios-sh ios-sec" style={{ paddingTop: 10 }}>Shows once a full week has passed.</div>
          ) : (
            <BarChart
              title="Players who came back the week after, per week"
              bars={finishedWeeks.map((w) => ({ label: weekLong(w.week), short: dayShort(w.week), value: w.active > 0 ? Math.round((100 * w.came_back) / w.active) : 0, note: `${w.came_back} of ${w.active}` }))}
              valueText={(b) => `${b.value}% (${b.note})`}
            />
          )}
        </div>
      </Section>

      <Section title="Formats" note={period}>
        <div className="ios-founders-tiles">
          <Tile label="Social Nights" value={String(t.events_run)} about={`${t.event_players} player places`} />
          <Tile label="Leagues" value={String(t.leagues)} about="started" />
          <Tile label="Ladders" value={String(t.ladders)} about="started" />
          <Tile label="Tournaments" value={t.tournaments == null ? "–" : String(t.tournaments)} about={t.tournaments == null ? "not switched on yet" : "created"} />
        </div>
      </Section>

      <Section title="Top Venues" note={period}>
        {data.top_venues.length === 0 ? (
          <div className="ios-card ios-sh ios-sec" style={{ padding: 16 }}>No games in this period yet.</div>
        ) : (
          <div className="ios-card ios-founders-card">
            {data.top_venues.map((v) => {
              const most = data.top_venues[0].games;
              return (
                <div key={v.name} className="ios-founders-hbar">
                  <div className="ios-bd ios-clip">{v.name}</div>
                  <div className="ios-founders-track" aria-hidden>
                    <span style={{ width: `${(100 * v.games) / most}%` }} />
                  </div>
                  <div className="ios-fn ios-sec">
                    {v.games} {v.games === 1 ? "game" : "games"}, {v.filled} filled
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="Latest Errors" note="Sentry, last 14 days">
        {errors === undefined ? (
          <div className="ios-card ios-skel" style={{ height: 60 }} aria-label="Loading" />
        ) : errors === null ? (
          <div className="ios-card ios-sh ios-sec" style={{ padding: 16 }} role="alert">Couldn’t reach Sentry just now.</div>
        ) : !errors.connected ? (
          <div className="ios-card ios-sh ios-sec" style={{ padding: 16 }}>
            Sentry isn’t connected here yet. Add SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT in Vercel to see errors.
          </div>
        ) : errors.failed ? (
          <div className="ios-card ios-sh ios-sec" style={{ padding: 16 }} role="alert">Sentry didn’t answer. Check the token in Vercel.</div>
        ) : errors.issues.length === 0 ? (
          <div className="ios-card ios-sh ios-sec" style={{ padding: 16 }}>
            <Icon name="check-circle" size={16} /> No unresolved errors.
          </div>
        ) : (
          <div className="ios-list">
            {errors.issues.map((e) => (
              <a key={e.link} href={e.link} target="_blank" rel="noopener noreferrer" className="ios-row ios-link" style={{ padding: "10px 16px" }}>
                <div className="ios-grow" style={{ minWidth: 0 }}>
                  <div className="ios-bd ios-clip">{e.title}</div>
                  <div className="ios-fn ios-sec">
                    {e.count} times, {e.users} {e.users === 1 ? "person" : "people"}, last {gameWhen(e.lastSeen)}
                  </div>
                </div>
              </a>
            ))}
          </div>
        )}
      </Section>

      <Section title="Corporate Enquiries" note={t.enquiries_new > 0 ? `${t.enquiries_new} new` : undefined}>
        {problem && (
          <div className="ios-card ios-sh ios-destructive" role="alert" style={{ padding: 14, marginBottom: 10 }}>
            {problem}
          </div>
        )}
        {data.enquiries.length === 0 ? (
          <div className="ios-card ios-sh ios-sec" style={{ padding: 16 }}>
            None yet. They arrive from the <Link href="/teams" className="ios-acc ios-link">Padel for your team</Link> page.
          </div>
        ) : (
          <div className="ios-list">
            {data.enquiries.map((q) => (
              <div key={q.id} className="ios-row" style={{ padding: "12px 16px", alignItems: "flex-start", gap: 10 }}>
                <div className="ios-grow" style={{ minWidth: 0 }}>
                  <div className="ios-hl">
                    {q.company} <span className="ios-fn ios-sec">({q.team_size} people)</span>
                  </div>
                  <div className="ios-sh">
                    {q.contact_name}, <a className="ios-acc ios-link" href={`mailto:${q.email}`}>{q.email}</a>
                    {q.phone ? `, ${q.phone}` : ""}
                  </div>
                  <div className="ios-fn ios-sec">
                    {PACKAGE[q.package] ?? q.package}
                    {q.preferred_dates ? `, ${q.preferred_dates}` : ""}
                    {q.venue_preference ? `, ${q.venue_preference}` : ""}
                  </div>
                  {q.message && <div className="ios-fn" style={{ marginTop: 4 }}>{q.message}</div>}
                  <div className="ios-fn ios-sec" style={{ marginTop: 2 }}>Received {gameWhen(q.created_at)}</div>
                </div>
                <select
                  className="ios-input"
                  style={{ width: 118, flex: "none" }}
                  aria-label={`Status of ${q.company}'s enquiry`}
                  value={q.status}
                  onChange={async (e) => setProblem(await onEnquiry(q.id, e.target.value as "new" | "contacted" | "closed"))}
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
            ))}
          </div>
        )}
      </Section>
      <p className="ios-fn ios-sec" style={{ padding: "16px 32px 24px" }}>
        Updated {gameWhen(data.generated_at)}. Weeks run Monday to Sunday, Dublin time. Older numbers: <Link href="/admin/dashboard" className="ios-acc ios-link">the launch dashboard</Link>.
      </p>
    </>
  );
}
