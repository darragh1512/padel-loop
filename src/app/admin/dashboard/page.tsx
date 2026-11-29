"use client";

// The founder dashboard: is Padel Loop working? Admins only.
//
// THE GATE IS THE DATABASE: admin_dashboard() refuses anyone who isn't an
// admin, so this page can't leak numbers to a curious player who types the
// address. The check below only decides what to show them.

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import Icon from "@/components/ios/Icon";
import MessageCard, { TryAgain } from "@/components/ios/MessageCard";
import PageTitle from "@/components/ios/PageTitle";
import { getSignedInUser } from "@/lib/session";
import { amIAdmin } from "@/app/reports";
import { getDashboard, launchListCsv, NotSwitchedOn, type Dashboard, type Range } from "../dashboard-data";

const RANGES: { value: Range; label: string; words: string }[] = [
  { value: "week", label: "This Week", words: "in the last 7 days" },
  { value: "4weeks", label: "4 Weeks", words: "in the last 4 weeks" },
  { value: "all", label: "All Time", words: "since launch" },
];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const BANDS = [
  { key: "morning", label: "Morning" },
  { key: "afternoon", label: "Afternoon" },
  { key: "evening", label: "Evening" },
  { key: "night", label: "Night" },
] as const;
const REASONS: Record<string, string> = {
  not_enough_players: "Not enough players",
  court_unavailable: "Court not available",
  weather: "Weather or travel",
  plans_changed: "Plans changed",
  other: "Something else",
  none_given: "No reason given",
  posted_late: "Posted less than a day before",
  nobody_joined: "Nobody else joined",
  partly_filled: "Some joined, not enough",
};

const pct = (n: number, of: number) => (of > 0 ? Math.round((100 * n) / of) : null);
const hoursText = (h: number) => (h < 1 ? "under an hour" : h < 48 ? `${Math.round(h)} hours` : `${Math.round(h / 24)} days`);

/* ── building blocks ─────────────────────────────────────────────────────── */

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: 22 }}>
      <div className="ios-sect">
        <h2 className="ios-t3">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="ios-card ios-sh ios-sec" style={{ margin: "0 16px", padding: 16 }}>
      {children}
    </div>
  );
}

// One number with what it means.
function Figure({ value, label, about, change }: { value: string; label: string; about: string; change?: ReactNode }) {
  return (
    <div className="ios-card" style={{ padding: "12px 14px" }}>
      <div className="ios-fn ios-sec">{label}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 2 }}>
        <span className="ios-lt" style={{ fontSize: 30, lineHeight: "36px" }}>{value}</span>
        {change}
      </div>
      <div className="ios-fn ios-sec" style={{ marginTop: 4 }}>{about}</div>
    </div>
  );
}

// Up or down against last week, in words for screen readers as well as an arrow.
function Change({ now, before, unit = "" }: { now: number | null; before: number | null; unit?: string }) {
  if (now == null || before == null) return <span className="ios-fn ios-sec">no comparison yet</span>;
  const diff = now - before;
  if (diff === 0) return <span className="ios-fn ios-sec" aria-label="Same as last week">= last week</span>;
  const up = diff > 0;
  return (
    <span
      className={`ios-fn ios-sb${up ? " ios-acc" : " ios-destructive"}`}
      aria-label={`${up ? "Up" : "Down"} ${Math.abs(diff)}${unit} on last week (was ${before}${unit})`}
    >
      {up ? "▲" : "▼"} {Math.abs(diff)}
      {unit} <span className="ios-sec" style={{ fontWeight: 400 }}>vs {before}{unit}</span>
    </span>
  );
}

function Row({ left, right, sub, href }: { left: ReactNode; right: ReactNode; sub?: string; href?: string }) {
  const inner = (
    <>
      <span className="ios-grow" style={{ minWidth: 0 }}>
        <span className="ios-bd ios-clip" style={{ display: "block" }}>{left}</span>
        {sub && <span className="ios-fn ios-sec" style={{ display: "block" }}>{sub}</span>}
      </span>
      <span className="ios-bd ios-sb" style={{ whiteSpace: "nowrap" }}>{right}</span>
      {href && (
        <span className="ios-chev">
          <Icon name="chevron-right" size={13} />
        </span>
      )}
    </>
  );
  const style = { padding: sub ? "9px 16px" : "0 16px", minHeight: 48, gap: 12 } as const;
  return href ? (
    <Link href={href} className="ios-row ios-link" style={style}>{inner}</Link>
  ) : (
    <div className="ios-row" style={style}>{inner}</div>
  );
}

function Bar({ share, flagged }: { share: number; flagged?: boolean }) {
  return (
    <div className="ios-progress" aria-hidden style={{ marginTop: 6 }}>
      <i style={{ width: `${Math.max(2, Math.min(100, share))}%`, background: flagged ? "var(--ios-destructive)" : undefined }} />
    </div>
  );
}

// Day of the week against time of day, darker where more happened.
function Grid({ cells, label }: { cells: Dashboard["filling"]["created_grid"]; label: string }) {
  const max = Math.max(1, ...cells.map((c) => c.count));
  const at = (d: number, b: string) => cells.find((c) => c.day === d && c.band === b)?.count ?? 0;
  return (
    <div className="ios-card" style={{ margin: "0 16px", padding: "12px 10px" }} role="table" aria-label={label}>
      <div className="ios-fn ios-sb" style={{ padding: "0 4px 8px" }}>{label}</div>
      <div role="row" style={{ display: "grid", gridTemplateColumns: "72px repeat(7, 1fr)", gap: 3 }}>
        <span role="columnheader" />
        {DAYS.map((d) => (
          <span key={d} role="columnheader" className="ios-fn ios-sec" style={{ textAlign: "center" }}>{d}</span>
        ))}
      </div>
      {BANDS.map((b) => (
        <div key={b.key} role="row" style={{ display: "grid", gridTemplateColumns: "72px repeat(7, 1fr)", gap: 3, marginTop: 3 }}>
          <span role="rowheader" className="ios-fn ios-sec" style={{ alignSelf: "center" }}>{b.label}</span>
          {DAYS.map((d, i) => {
            const n = at(i + 1, b.key);
            return (
              <span
                key={d}
                role="cell"
                aria-label={`${d} ${b.label}: ${n}`}
                className="ios-fn"
                style={{
                  height: 30, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center",
                  background: n ? `color-mix(in srgb, var(--ios-accent-fill) ${Math.round(18 + (82 * n) / max)}%, transparent)` : "var(--ios-fill)",
                  color: n / max > 0.55 ? "var(--ios-on-accent)" : "var(--ios-label)",
                }}
              >
                {n || ""}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* ── the page ────────────────────────────────────────────────────────────── */

export default function FounderDashboardPage() {
  const [checking, setChecking] = useState(true);
  const [admin, setAdmin] = useState(false);
  const [range, setRange] = useState<Range>("week");
  const [data, setData] = useState<Dashboard | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed" | "off">("loading");
  const [attempt, setAttempt] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: auth } = await getSignedInUser();
      const yes = auth.user ? await amIAdmin().catch(() => false) : false;
      if (!active) return;
      setAdmin(yes);
      setChecking(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!admin) return;
    let active = true;
    getDashboard(range).then(
      (d) => {
        if (!active) return;
        setData(d);
        setState("ready");
      },
      (err) => {
        if (active) setState(err instanceof NotSwitchedOn ? "off" : "failed");
      },
    );
    return () => {
      active = false;
    };
  }, [admin, range, attempt]);

  async function download() {
    setDownloading(true);
    setDownloadError(null);
    try {
      const csv = await launchListCsv();
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `padel-loop-launch-list-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      setDownloadError("Couldn’t download the list. Check your connection and try again.");
    }
    setDownloading(false);
  }

  const title = <PageTitle title="Dashboard" fallback="/profile" />;

  if (checking) {
    return (
      <main className="ios">
        {title}
        <div className="ios-skel" aria-hidden style={{ height: 160, margin: "16px 16px 0" }} />
        <BottomNav />
      </main>
    );
  }
  if (!admin) {
    return (
      <main className="ios">
        <header className="ios-nav">
          <h1 className="ios-lt">Nothing Here</h1>
        </header>
        <MessageCard title="Not Available" body="This page isn’t available to your account." action={<Link href="/" className="ios-pill ios-press">Back to Home</Link>} />
        <BottomNav />
      </main>
    );
  }

  const words = RANGES.find((r) => r.value === range)!.words;
  const d = data;

  return (
    <main className="ios">
      {title}

      <div className="ios-seg" role="group" aria-label="Show" style={{ margin: "10px 16px 0" }}>
        {RANGES.map((r) => (
          <button
            key={r.value}
            type="button"
            aria-pressed={range === r.value}
            onClick={() => {
              if (r.value === range) return;
              setState("loading");
              setRange(r.value);
            }}
          >
            {r.label}
          </button>
        ))}
      </div>

      {state === "off" ? (
        <MessageCard title="Not Switched On Yet" body="The dashboard needs its database change to be run first. It’s listed in MIGRATIONS_PENDING.md." />
      ) : state === "failed" ? (
        <MessageCard alert title="Couldn’t Load the Numbers" body="Check your connection and try again." action={<TryAgain onClick={() => { setState("loading"); setAttempt((n) => n + 1); }} />} />
      ) : state === "loading" || !d ? (
        <div aria-hidden>
          <div className="ios-skel" style={{ height: 220, margin: "16px 16px 0" }} />
          <div className="ios-skel" style={{ height: 160, margin: "16px 16px 0" }} />
        </div>
      ) : (
        <>
          {/* ── Is it working? ── */}
          <Section title="Is It Working?">
            <p className="ios-fn ios-sec" style={{ padding: "0 16px 8px" }}>This week (the last 7 days) against the 7 days before. The date buttons don’t change this section.</p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "0 16px" }}>
              <Figure
                label="Active Players"
                value={String(d.working.this_week.active_players)}
                change={<Change now={d.working.this_week.active_players} before={d.working.last_week.active_players} />}
                about="Played a game, posted one, or sent a message."
              />
              <Figure
                label="Games Played"
                value={String(d.working.this_week.games_played)}
                change={<Change now={d.working.this_week.games_played} before={d.working.last_week.games_played} />}
                about="Games that happened, weren’t cancelled and had 2+ players."
              />
              <Figure
                label="Fill Rate"
                value={d.working.this_week.fill_rate == null ? "–" : `${d.working.this_week.fill_rate}%`}
                change={<Change now={d.working.this_week.fill_rate} before={d.working.last_week.fill_rate} unit="%" />}
                about="Share of this week’s games that got all their spots taken."
              />
              <Figure
                label="Second Game"
                value={d.working.this_week.second_game_rate == null ? "–" : `${d.working.this_week.second_game_rate}%`}
                change={<Change now={d.working.this_week.second_game_rate} before={d.working.last_week.second_game_rate} unit="%" />}
                about="New players who joined this week and have already played twice."
              />
            </div>
          </Section>

          {/* ── Games filling ── */}
          <Section title="Games Filling">
            {d.filling.games_in_range === 0 && d.filling.created_grid.length === 0 ? (
              <Empty>No games {words} yet. Once games are posted, this shows how fast they fill and when.</Empty>
            ) : (
              <>
                <div className="ios-list">
                  <Row
                    left="Average time to fill"
                    right={d.filling.avg_hours_to_fill == null ? "–" : hoursText(d.filling.avg_hours_to_fill)}
                    sub="From posting a game to its last spot going."
                  />
                  <Row left="Never filled" right={String(d.filling.never_filled)} sub={`Games ${words} that happened short of players.`} />
                  <Row left="Cancelled" right={String(d.filling.cancelled)} sub={`Out of ${d.filling.games_in_range} games ${words}.`} />
                </div>
                {(d.filling.unfilled_reasons.length > 0 || d.filling.cancel_reasons.length > 0) && (
                  <div className="ios-list" style={{ marginTop: 12 }}>
                    {d.filling.unfilled_reasons.map((r) => (
                      <Row key={`u-${r.reason}`} left={REASONS[r.reason] ?? r.reason} right={String(r.count)} sub="Why a game didn’t fill" />
                    ))}
                    {d.filling.cancel_reasons.map((r) => (
                      <Row key={`c-${r.reason}`} left={REASONS[r.reason] ?? r.reason} right={String(r.count)} sub="Why a game was cancelled (the organiser’s answer)" />
                    ))}
                  </div>
                )}
                <p className="ios-fn ios-sec" style={{ padding: "14px 32px 8px" }}>When games are posted and when they fill, by day and time of day (Irish time). Darker means more.</p>
                {d.filling.created_grid.length ? <Grid cells={d.filling.created_grid} label="Games posted" /> : <Empty>No games posted {words}.</Empty>}
                <div style={{ height: 10 }} />
                {d.filling.filled_grid.length ? <Grid cells={d.filling.filled_grid} label="Games filled" /> : <Empty>No games filled {words}.</Empty>}
              </>
            )}
          </Section>

          {/* ── Where and who ── */}
          <Section title="Where and Who">
            {d.where_who.clubs.length === 0 ? (
              <Empty>No games at any club {words} yet.</Empty>
            ) : (
              <div className="ios-list">
                {d.where_who.clubs.map((c) => (
                  <Row key={`${c.venue}-${c.area}`} left={c.venue ?? "Unnamed club"} sub={c.area ?? undefined} right={`${c.games} ${c.games === 1 ? "game" : "games"}`} />
                ))}
              </div>
            )}
            <p className="ios-fn ios-sec" style={{ padding: "14px 32px 8px" }}>
              Players at each level, and open games at that level. Red means lots of players at that level but few games for them.
            </p>
            {d.where_who.levels.every((l) => l.players === 0) ? (
              <Empty>No players yet.</Empty>
            ) : (
              <div className="ios-list">
                {(() => {
                  const most = Math.max(1, ...d.where_who.levels.map((l) => l.players));
                  return d.where_who.levels.map((l) => (
                    <div key={l.level} className="ios-row" style={{ padding: "10px 16px", display: "block" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                        <span className="ios-bd">
                          {l.level}
                          {l.short_of_games && <span className="ios-fn ios-destructive ios-sb"> · Short of games</span>}
                        </span>
                        <span className="ios-fn ios-sec" style={{ whiteSpace: "nowrap" }}>
                          {l.players} players · {l.games} games
                        </span>
                      </div>
                      <Bar share={(100 * l.players) / most} flagged={l.short_of_games} />
                    </div>
                  ));
                })()}
              </div>
            )}
          </Section>

          {/* ── New player journey ── */}
          <Section title="New Player Journey">
            {d.funnel.signed_up === 0 ? (
              <Empty>No one signed up {words}. Each new player’s first steps show up here.</Empty>
            ) : (
              <>
                <p className="ios-fn ios-sec" style={{ padding: "0 16px 8px" }}>Of everyone who signed up {words}, how many reached each step. The red figure is who stopped there.</p>
                <div className="ios-list">
                  {(
                    [
                      ["Signed up", d.funnel.signed_up],
                      ["Finished the welcome", d.funnel.finished_welcome],
                      ["Joined a first game", d.funnel.joined_first_game],
                      ["Played a first game", d.funnel.played_first_game],
                      ["Played a second game", d.funnel.played_second_game],
                    ] as [string, number][]
                  ).map(([label, n], i, all) => {
                    const lost = i > 0 ? all[i - 1][1] - n : 0;
                    return (
                      <div key={label} className="ios-row" style={{ padding: "10px 16px", display: "block" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                          <span className="ios-bd">{label}</span>
                          <span className="ios-bd ios-sb">
                            {n} <span className="ios-fn ios-sec" style={{ fontWeight: 400 }}>({pct(n, d.funnel.signed_up)}%)</span>
                          </span>
                        </div>
                        <Bar share={pct(n, d.funnel.signed_up) ?? 0} />
                        {lost > 0 && <div className="ios-fn ios-destructive" style={{ marginTop: 4 }}>{lost} stopped before this step</div>}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Section>

          {/* ── Word of mouth ── */}
          <Section title="Word of Mouth">
            {d.word_of_mouth.invites_sent + d.word_of_mouth.invites_accepted + d.word_of_mouth.links_opened === 0 ? (
              <Empty>No invites or shared links {words} yet. Invites from profiles and shared game links are counted here.</Empty>
            ) : (
              <>
                <div className="ios-list">
                  <Row left="Invites sent" right={String(d.word_of_mouth.invites_sent)} sub="Times a player shared their invite link." />
                  <Row
                    left="Invites accepted"
                    right={String(d.word_of_mouth.invites_accepted)}
                    sub={`Friends who joined through an invite${d.word_of_mouth.invites_sent ? ` (${pct(d.word_of_mouth.invites_accepted, d.word_of_mouth.invites_sent)}% of invites sent)` : ""}.`}
                  />
                  <Row left="Shared game links opened" right={String(d.word_of_mouth.links_opened)} sub={`${d.word_of_mouth.links_opened_signed_out} by people not signed in, likely new.`} />
                </div>
                {d.word_of_mouth.top_inviters.length > 0 && (
                  <>
                    <p className="ios-fn ios-sec" style={{ padding: "14px 32px 8px" }}>Who brought in the most friends {words}.</p>
                    <div className="ios-list">
                      {d.word_of_mouth.top_inviters.map((t) => (
                        <Row key={t.id} left={t.name} right={`${t.accepted} joined`} href={`/players/${t.id}`} />
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </Section>

          {/* ── Top organisers ── */}
          <Section title="Top Organisers">
            {d.organisers.length === 0 ? (
              <Empty>No one posted a game {words}.</Empty>
            ) : (
              <>
                <p className="ios-fn ios-sec" style={{ padding: "0 16px 8px" }}>Who posted the most games {words}, and how many filled.</p>
                <div className="ios-list">
                  {d.organisers.map((o) => (
                    <Row key={o.id} left={o.name} right={`${o.games} ${o.games === 1 ? "game" : "games"}`} sub={`${o.filled} filled`} href={`/players/${o.id}`} />
                  ))}
                </div>
              </>
            )}
          </Section>

          {/* ── Reliability ── */}
          <Section title="Reliability">
            <div className="ios-list">
              <Row left="No-shows" right={String(d.reliability.no_shows)} sub="Marked absent by the other players when the result was entered." />
              <Row left="Late cancellations" right={String(d.reliability.late_cancellations)} sub="Left a game less than 24 hours before it started." />
            </div>
            {d.reliability.repeat_offenders.length === 0 ? (
              <p className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }}>No one has missed or dropped out of more than one game {words}.</p>
            ) : (
              <>
                <p className="ios-fn ios-sec" style={{ padding: "14px 32px 8px" }}>Two or more no-shows or late cancellations {words}.</p>
                <div className="ios-list">
                  {d.reliability.repeat_offenders.map((r) => (
                    <Row key={r.id} left={r.name} right={String(r.no_shows + r.late)} sub={`${r.no_shows} no-show${r.no_shows === 1 ? "" : "s"}, ${r.late} late`} href={`/players/${r.id}`} />
                  ))}
                </div>
              </>
            )}
          </Section>

          {/* ── Results ── */}
          <Section title="Results">
            {d.results.played === 0 ? (
              <Empty>No games played {words} yet.</Empty>
            ) : (
              <div className="ios-list">
                <Row
                  left="Games with a result"
                  right={`${pct(d.results.with_result, d.results.played)}%`}
                  sub={`${d.results.with_result} of ${d.results.played} games played ${words} had their score confirmed.`}
                />
                <Row left="Scoring started, not finished" right={String(d.results.started - d.results.with_result)} sub="Someone started the match but the scores don’t match yet, or aren’t all in." />
              </div>
            )}
          </Section>

          {/* ── Safety ── */}
          <Section title="Safety">
            <div className="ios-list">
              <Row
                left="Open reports"
                right={String(d.safety.open_reports)}
                sub={d.safety.open_reports ? "Waiting for a look. Apple expects reports to be dealt with within a day." : "Nothing waiting. Nice."}
                href="/admin/reports"
              />
              {d.safety.reviewing > 0 && <Row left="Being reviewed" right={String(d.safety.reviewing)} href="/admin/reports" />}
            </div>
          </Section>

          {/* ── Launch list ── */}
          <Section title="Launch List">
            <div className="ios-list">
              <Row left="Email sign-ups" right={String(d.launch_list.total)} sub={`${d.launch_list.in_range} ${words}, from the padelloop.ie landing page.`} />
            </div>
            {d.launch_list.total > 0 ? (
              <div style={{ display: "flex", margin: "12px 16px 0" }}>
                <button type="button" className="ios-wide-btn" data-tone="tint" disabled={downloading} aria-busy={downloading || undefined} onClick={download}>
                  {downloading ? "Preparing…" : "Download as Spreadsheet"}
                </button>
              </div>
            ) : (
              <p className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }}>No sign-ups yet. They’ll appear once padelloop.ie is live.</p>
            )}
            {downloadError && (
              <p className="ios-fn ios-destructive" role="alert" style={{ padding: "8px 32px 0" }}>{downloadError}</p>
            )}
          </Section>

          <p className="ios-fn ios-sec" style={{ textAlign: "center", padding: "20px 32px 0" }}>
            Worked out {new Date(d.generated_at).toLocaleString("en-IE", { dateStyle: "medium", timeStyle: "short" })}.
          </p>
        </>
      )}

      <div style={{ height: 24 }} />
      <BottomNav />
    </main>
  );
}
