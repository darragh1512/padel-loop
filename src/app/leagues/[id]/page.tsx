"use client";

// A friend league (/leagues/3): the table (played, won, lost, points, game
// difference) and the fixtures week by week. Shareable: anyone with the link
// can see it. Results fill in by themselves when a game between exactly those
// two teams is confirmed.

import ModeScope, { modeAttr, type Mode } from "@/components/ios/Mode";
import { use, useCallback, useEffect, useState } from "react";
import BottomNav from "@/components/BottomNav";
import MessageCard, { TryAgain } from "@/components/ios/MessageCard";
import PageTitle from "@/components/ios/PageTitle";
import RemovePlayerSheet, { type RemovablePerson } from "@/components/RemovePlayerSheet";
import ShareLink from "@/components/ShareLink";
import { POINTS_FOR_WIN } from "@/lib/formats/league";
import { getSignedInUser } from "@/lib/session";
import { shortDate } from "@/lib/when";
import { NotSwitchedOn, activeEntrants, generateFixtures, getLeague, removeFromLeague, sideName, type Fixture, type LeagueDetail } from "../../leagues";

export default function LeaguePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [detail, setDetail] = useState<LeagueDetail | null | undefined>(undefined);
  const [failed, setFailed] = useState<"off" | "error" | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const load = useCallback(async () => {
    try {
      setDetail(await getLeague(id));
      setFailed(null);
    } catch (e) {
      setFailed(e instanceof NotSwitchedOn ? "off" : "error");
    }
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    load();
    getSignedInUser().then(({ data }) => setMe(data.user?.id ?? null));
  }, [load]);

  // Its own Friendly or Competitive setting decides the look, like a game's.
  // Plain Everyday while it loads, so neither world flashes up wrongly.
  const mode: Mode = !detail ? "everyday" : detail.league.playType === "competitive" ? "competitive" : "social";
  const shell = (title: string, body: React.ReactNode, right?: React.ReactNode) => (
    <main className="ios" {...modeAttr(mode)}>
      <ModeScope mode={mode} />
      <PageTitle title={title} fallback="/leagues" right={right} />
      {body}
      <div style={{ height: 24 }} />
      <BottomNav />
    </main>
  );

  if (failed === "off") return shell("League", <MessageCard title="Not Switched On Yet" body="Leagues start working once the database update is applied." />);
  if (failed === "error") return shell("League", <MessageCard alert title="Couldn’t Load This League" body="Check your connection and try again." action={<TryAgain onClick={load} />} />);
  if (detail === undefined) return shell("League", <div className="ios-card ios-skel" style={{ height: 200, marginTop: 16 }} aria-label="Loading" />);
  if (detail === null) return shell("League", <MessageCard title="League Not Found" body="This link may be wrong, or the league was removed." />);

  const { league, fixtures, table } = detail;
  const organiser = me === league.organiserId;
  const weeks = [...new Set(fixtures.map((f) => f.week))].sort((a, b) => a - b);
  const played = fixtures.filter((f) => f.team1Games != null || f.status === "walkover").length;
  const open = (f: Fixture) => f.status === "scheduled" && f.team1Games == null;
  const live = fixtures.filter((f) => f.status !== "cancelled");
  const myEntry = me ? detail.entrants.find((e) => e.userId === me || e.partnerId === me) : undefined;
  const removable: RemovablePerson[] = activeEntrants(detail.entrants).map((e) => {
    const members = [e.userId, e.partnerId].filter(Boolean) as string[];
    const left = fixtures.filter((f) => open(f) && [...f.team1, ...f.team2].some((u) => members.includes(u))).length;
    return { userId: e.userId, name: e.name, detail: left === 0 ? "No fixtures left to play" : `${left} ${left === 1 ? "fixture" : "fixtures"} to play`, fixturesLeft: left };
  });

  async function draw() {
    if (!detail) return;
    setBusy(true);
    setProblem(null);
    const r = await generateFixtures(detail);
    if ("error" in r) setProblem(r.error);
    await load();
    setBusy(false);
  }

  return shell(
    league.name,
    <>
      <div className="ios-sh ios-sec" style={{ padding: "2px 20px 0" }}>
        {league.mode === "pairs" ? "Fixed pairs" : "Individuals, partners rotate"}, {league.weeks} weeks from {shortDate(league.startsOn)}
      </div>
      {myEntry?.removedAt && (
        <div className="ios-card" role="status" style={{ marginTop: 14, padding: 16 }}>
          <div className="ios-hl">You’re No Longer in This League</div>
          <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>
            The organiser removed you{myEntry.removedReason ? `: “${myEntry.removedReason}”` : ""}. Your past results stay in the table.
          </div>
        </div>
      )}

      <section style={{ marginTop: 16 }}>
        <div className="ios-sect">
          <h2 className="ios-t3">Table</h2>
          <div className="ios-fn ios-sec">{POINTS_FOR_WIN} points a win</div>
        </div>
        <div className="ios-list" role="table" aria-label="League table">
          <div className="ios-row ios-fn ios-sec" role="row" style={{ padding: "8px 16px", gap: 6 }}>
            <span style={{ width: 22 }} role="columnheader">#</span>
            <span className="ios-grow" role="columnheader">{league.mode === "pairs" ? "Pair" : "Player"}</span>
            {["P", "W", "L", "+/−", "Pts"].map((h) => (
              <span key={h} role="columnheader" style={{ width: h === "Pts" ? 34 : h === "+/−" ? 36 : 24, textAlign: "right" }} title={{ P: "Played", W: "Won", L: "Lost", "+/−": "Game difference", Pts: "Points" }[h]}>
                {h}
              </span>
            ))}
          </div>
          {table.map((r) => (
            <div key={r.id} className="ios-row" role="row" data-removed={r.removed || undefined} style={{ padding: "10px 16px", gap: 6 }}>
              <span className="ios-bd ios-sec" style={{ width: 22 }} role="cell">{r.removed ? "–" : r.rank}</span>
              <span className="ios-grow" role="cell" style={{ minWidth: 0 }}>
                <span className={`ios-bd ios-clip${r.removed ? " ios-sec" : ""}`} style={{ display: "block" }}>{r.name}</span>
                {r.removed && <span className="ios-fn ios-sec" style={{ display: "block" }}>Removed</span>}
              </span>
              {[r.played, r.won, r.lost].map((v, i) => (
                <span key={i} className="ios-sh ios-sec" role="cell" style={{ width: 24, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{v}</span>
              ))}
              <span className="ios-sh ios-sec" role="cell" style={{ width: 36, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{r.diff > 0 ? `+${r.diff}` : r.diff}</span>
              <span className="ios-hl" role="cell" style={{ width: 34, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{r.points}</span>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginTop: 18 }}>
        <div className="ios-sect">
          <h2 className="ios-t3">Fixtures</h2>
          {fixtures.length > 0 && <div className="ios-fn ios-sec">{played} of {live.length} played</div>}
        </div>
        {fixtures.length === 0 ? (
          <div className="ios-card" style={{ padding: 16 }}>
            <div className="ios-hl">No Fixtures Yet</div>
            <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>
              {organiser ? "Draw them once everyone’s in. Each player gets a notification." : "The organiser draws the fixtures once everyone’s in."}
            </div>
            {organiser && (
              <div style={{ display: "flex", marginTop: 12 }}>
                <button type="button" className="ios-pill ios-press" disabled={busy} onClick={draw}>
                  Draw Fixtures
                </button>
              </div>
            )}
          </div>
        ) : (
          weeks.map((w) => (
            <div key={w} style={{ marginTop: 8 }}>
              <div className="ios-fn ios-sec" style={{ padding: "6px 32px" }}>Week {w}</div>
              <div className="ios-list">
                {fixtures
                  .filter((f) => f.week === w)
                  .map((f) => {
                    const done = f.team1Games != null && f.team2Games != null;
                    const t1won = f.status === "walkover" ? f.walkoverWinner === 1 : done && f.team1Games! > f.team2Games!;
                    const decided = done || f.status === "walkover";
                    const off = f.status === "cancelled";
                    return (
                      <div key={f.id} className="ios-row" style={{ padding: "10px 16px", gap: 10, alignItems: "center" }}>
                        <div className="ios-grow" style={{ minWidth: 0 }}>
                          <div className={`ios-bd ios-clip${decided && t1won ? " ios-sb" : ""}${off ? " ios-sec" : ""}`}>{sideName(detail, f.team1)}</div>
                          <div className={`ios-bd ios-clip${decided && !t1won ? " ios-sb" : ""}${off ? " ios-sec" : ""}`}>{sideName(detail, f.team2)}</div>
                        </div>
                        {off ? (
                          <div className="ios-fn ios-sec">Cancelled</div>
                        ) : f.status === "walkover" ? (
                          <div className="ios-sh" style={{ textAlign: "right", lineHeight: "22px" }} aria-label={`Walkover: ${sideName(detail, t1won ? f.team1 : f.team2)} win`}>
                            <div className={t1won ? "ios-sb" : "ios-sec"}>{t1won ? "Win" : "W/O"}</div>
                            <div className={t1won ? "ios-sec" : "ios-sb"}>{t1won ? "W/O" : "Win"}</div>
                          </div>
                        ) : done ? (
                          <div style={{ textAlign: "right", fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 17, lineHeight: "22px" }}>
                            <div>{f.team1Games}</div>
                            <div>{f.team2Games}</div>
                          </div>
                        ) : (
                          <div className="ios-fn ios-sec">To play</div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          ))
        )}
        {problem && (
          <div className="ios-card ios-sh ios-destructive" role="alert" style={{ marginTop: 10, padding: 14 }}>
            {problem}
          </div>
        )}
      </section>
      <p className="ios-fn ios-sec" style={{ padding: "14px 32px 0" }}>
        Play a fixture as a normal game on Padel Loop with exactly these teams. Once all four confirm the score, it appears here. Scores are games won across all sets.
      </p>
      {organiser && fixtures.length > 0 && removable.length > 0 && (
        <button type="button" className="ios-text-btn ios-destructive ios-sh" style={{ display: "block", margin: "18px auto 0" }} onClick={() => setRemoving(true)}>
          Remove a Player
        </button>
      )}
      {removing && (
        <RemovePlayerSheet
          kind="league"
          pairs={league.mode === "pairs"}
          people={removable}
          onClose={() => setRemoving(false)}
          onRemove={async (userId, reason, outcome) => {
            const r = await removeFromLeague(league.id, userId, reason, outcome);
            if ("error" in r) return r.error;
            await load();
            return null;
          }}
        />
      )}
    </>,
    <ShareLink path={`/leagues/${league.id}`} name={league.name} text={`${league.name}: the table on Padel Loop`} />,
  );
}
