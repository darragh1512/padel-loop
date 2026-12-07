"use client";

// The social night itself, built for a phone at the side of a court.
//
//   Courts:  this round's courts, drawn with the app's court picture, and a
//            quick score box per court (the organiser or anyone on it).
//   Table:   the live leaderboard: points won, then matches won, then point
//            difference.
//   Players: who's in; the organiser adds late joiners and marks drop-outs
//            between rounds.
// Once finished: the results card (shareable) and the final table.
//
// Scores refresh every few seconds while the night is on, so every phone at
// the venue sees the same thing.

import { LoadingRally } from "@/components/ios/Rally";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import Court from "@/components/ios/Court";
import Icon from "@/components/ios/Icon";
import MessageCard, { TryAgain } from "@/components/ios/MessageCard";
import PageTitle from "@/components/ios/PageTitle";
import LevelConfirm from "@/components/LevelConfirm";
import ModeScope, { Stamp, WinMark, useFirstTime } from "@/components/ios/Mode";
import RubberStamp from "@/components/social/RubberStamp";
import { FloodlitBadge } from "@/components/social/Ticket";
import { ticketBand, ticketNo } from "@/lib/world";
import ShareLink from "@/components/ShareLink";
import { getSignedInUser } from "@/lib/session";
import { corporateLine } from "@/lib/formats/corporate";
import { gameWhen } from "@/lib/when";
import {
  FORMAT_NAME,
  NotSwitchedOn,
  addPlayers,
  confirmScore,
  courtUsers,
  currentRound,
  enterScore,
  getEvent,
  initials,
  leaderboard,
  roundComplete,
  scoringText,
  setEventStatus,
  setPlayerIn,
  startNextRound,
  type EventDetail,
  type EventMatch,
  type SocialEvent,
} from "../../events";

type Tab = "courts" | "table" | "players";

export default function EventScreen({ id }: { id: string }) {
  const [detail, setDetail] = useState<EventDetail | null | undefined>(undefined);
  const [failed, setFailed] = useState<"off" | "error" | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("courts");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setDetail(await getEvent(id));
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

  // Keep every phone in step while the night is on.
  const live = detail?.event.status === "live";
  useEffect(() => {
    if (!live) return;
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [live, load]);

  const names = useMemo(() => new Map(detail?.players.map((p) => [p.id, p.name]) ?? []), [detail]);
  const table = useMemo(() => (detail ? leaderboard(detail) : []), [detail]);

  if (failed === "off") {
    return (
      <Shell title="Social Night">
        <MessageCard title="Not Switched On Yet" body="Social nights start working once the database update is applied. Nothing is lost in the meantime." />
      </Shell>
    );
  }
  if (failed === "error") {
    return (
      <Shell title="Social Night">
        <MessageCard alert title="Couldn’t Load This Night" body="Check your connection and try again." action={<TryAgain onClick={load} />} />
      </Shell>
    );
  }
  if (detail === undefined) {
    return (
      <Shell title="Social Night">
        <LoadingRally height={220} label="Loading this night" style={{ marginTop: 16 }} />
      </Shell>
    );
  }
  if (detail === null) {
    return (
      <Shell title="Social Night">
        <MessageCard title="Night Not Found" body="This link may be wrong, or the night was removed." />
      </Shell>
    );
  }

  const { event } = detail;
  const organiser = me === event.organiserId;
  const round = currentRound(detail);
  const complete = roundComplete(detail);
  const playersIn = detail.players.filter((p) => p.status === "in");
  const canScore = (m: EventMatch) =>
    organiser || detail.players.some((p) => p.userId === me && [...m.team1, ...m.team2].includes(p.id));
  const competitive = event.playType === "competitive";
  const courtCard = (m: EventMatch, live: boolean) => (
    <CourtCard
      key={m.id}
      match={m}
      names={names}
      event={detail.event}
      users={courtUsers(detail, m)}
      me={me}
      live={live}
      editable={live && canScore(m) && m.levelState !== "confirmed" && m.levelState !== "draw"}
      onSave={(a, b) => act(() => enterScore(m.id, a, b))}
      onConfirm={(a, b) => act(() => confirmScore(m.id, a, b))}
      busy={busy}
    />
  );
  // After the night: courts where I still owe a confirmation.
  const toConfirm = competitive
    ? detail.rounds.flatMap((r) => r.matches).filter((m) => m.levelState === "waiting" && m.score1 != null && courtUsers(detail, m).includes(me) && !m.entries.some((e) => e.userId === me))
    : [];

  async function act(run: () => Promise<{ ok: true } | { error: string }>) {
    setBusy(true);
    setProblem(null);
    const r = await run();
    if ("error" in r) setProblem(r.error);
    await load();
    setBusy(false);
  }

  const share = (
    <ShareLink
      path={`/events/${event.id}`}
      name={event.title}
      text={event.status === "finished" ? `${event.title}: the results` : `${event.title}: live scores on Padel Loop`}
    />
  );

  return (
    <Shell title={event.title} right={share}>
      {event.company && <CompanyBand company={event.company} />}
      <div className="ios-sh ios-sec" style={{ padding: "2px 20px 0" }}>
        {FORMAT_NAME[event.format]} at {event.venueName}
      </div>
      <div className="ios-fn ios-sec" style={{ padding: "2px 20px 0" }}>
        {gameWhen(event.startsAt)}, {event.courts} {event.courts === 1 ? "court" : "courts"}, {scoringText(event)}.{" "}
        {competitive
          ? "Competitive: a match moves levels a little once all four players confirm its score. Courts with a guest don’t count."
          : "Friendly: levels don’t change."}
      </div>
      {competitive && (
        <div style={{ padding: "8px 20px 0" }}>
          <FloodlitBadge />
        </div>
      )}

      {event.status === "finished" ? (
        <>
          {problem && (
            <div className="ios-card ios-sh ios-destructive" role="alert" style={{ marginTop: 12, padding: 14 }}>
              {problem}
            </div>
          )}
          {toConfirm.length > 0 && (
            <>
              <div className="ios-sect" style={{ marginTop: 18 }}>
                <h2 className="ios-t3">Confirm Your Scores</h2>
                <div className="ios-fn ios-sec">{toConfirm.length} to go</div>
              </div>
              {toConfirm.map((m) => courtCard(m, false))}
            </>
          )}
          <Results detail={detail} table={table} names={names} />
        </>
      ) : event.status === "cancelled" ? (
        <MessageCard title="Cancelled" body="The organiser cancelled this night." />
      ) : (
        <>
          <div className="ios-seg" role="group" aria-label="Show" style={{ margin: "14px 16px 0" }}>
            {(["courts", "table", "players"] as const).map((t) => (
              <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>
                {t === "courts" ? (round ? `Round ${round.round}` : "Courts") : t === "table" ? "Table" : `Players (${playersIn.length})`}
              </button>
            ))}
          </div>

          {problem && (
            <div className="ios-card ios-sh ios-destructive" role="alert" style={{ marginTop: 12, padding: 14 }}>
              {problem}
            </div>
          )}

          {tab === "courts" && (
            <>
              {!round ? (
                <div className="ios-card" style={{ marginTop: 16, padding: 18 }}>
                  <div className="ios-t3">Ready When You Are</div>
                  <div className="ios-sh ios-sec" style={{ marginTop: 4 }}>
                    {playersIn.length < 4
                      ? `Add at least ${4 - playersIn.length} more ${4 - playersIn.length === 1 ? "player" : "players"} to start.`
                      : `${playersIn.length} players on ${Math.min(event.courts, Math.floor(playersIn.length / 4))} ${Math.min(event.courts, Math.floor(playersIn.length / 4)) === 1 ? "court" : "courts"}${playersIn.length % 4 || playersIn.length > event.courts * 4 ? ", with sit-outs shared fairly" : ""}. ${organiser ? "Start round 1 when everyone’s at the courts." : "The organiser starts round 1."}`}
                  </div>
                </div>
              ) : (
                <>
                  {round.matches.map((m) => courtCard(m, true))}
                  {round.sittingOut.length > 0 && (
                    <div className="ios-card" style={{ marginTop: 12, padding: "12px 16px" }}>
                      <div className="ios-fn ios-sec">Sitting Out This Round</div>
                      <div className="ios-bd" style={{ marginTop: 2 }}>
                        {round.sittingOut.map((p) => names.get(p) ?? "Player").join(", ")}
                      </div>
                    </div>
                  )}
                </>
              )}
              {organiser && (
                <div style={{ display: "flex", flexDirection: "column", gap: 10, margin: "18px 16px 0" }}>
                  <button
                    type="button"
                    className="ios-wide-btn"
                    disabled={busy || !complete || playersIn.length < 4}
                    aria-busy={busy || undefined}
                    onClick={() => act(() => startNextRound(detail))}
                  >
                    {round ? (complete ? `Start Round ${round.round + 1}` : waitingText(round.matches)) : "Start Round 1"}
                  </button>
                  {round && (
                    <button type="button" className="ios-wide-btn" data-tone="tint" disabled={busy} onClick={() => act(() => setEventStatus(event.id, "finished"))}>
                      Finish and Show Results
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {tab === "table" && <Table table={table} names={names} />}

          {tab === "players" && (
            <PlayersTab detail={detail} organiser={organiser} busy={busy} act={act} />
          )}

          {organiser && !round && (
            <button
              type="button"
              className="ios-text-btn ios-destructive ios-sh"
              style={{ display: "block", margin: "18px auto 0" }}
              disabled={busy}
              onClick={() => act(() => setEventStatus(event.id, "cancelled"))}
            >
              Cancel This Night
            </button>
          )}
        </>
      )}
      <div style={{ height: 24 }} />
    </Shell>
  );
}

function waitingText(matches: EventMatch[]) {
  const left = matches.filter((m) => m.score1 == null).length;
  return `Waiting for ${left} ${left === 1 ? "Score" : "Scores"}`;
}

function Shell({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <main className="ios" data-mode="social">
      <ModeScope mode="social" />
      <PageTitle title={title} fallback="/events" right={right} />
      {children}
      <BottomNav />
    </main>
  );
}

function CourtCard({
  match,
  names,
  event,
  users,
  me,
  live,
  editable: canEditTable,
  onSave,
  onConfirm,
  busy,
}: {
  match: EventMatch;
  names: Map<string, string>;
  event: EventDetail["event"];
  /** The app user in each place, team 1 first (null for a guest). */
  users: (string | null)[];
  me: string | null;
  /** The night is on (scores on the table can still change). */
  live: boolean;
  editable: boolean;
  onSave: (a: number, b: number) => void;
  onConfirm: (a: number, b: number) => void;
  busy: boolean;
}) {
  const total = event.scoring === "points" ? event.pointsPerMatch : null;
  const [a, setA] = useState(match.score1 == null ? "" : String(match.score1));
  const [b, setB] = useState(match.score2 == null ? "" : String(match.score2));
  const [editing, setEditing] = useState(match.score1 == null && canEditTable);
  // A player on a competitive court can always give the score they saw; after
  // the night it only counts towards confirming (the table no longer changes).
  const onCourt = !!me && users.includes(me);
  const canDispute = match.levelState === "waiting" && onCourt && match.score1 != null;
  const editable = canEditTable || (!live && canDispute);
  const n = (id: string) => names.get(id) ?? "Player";
  const spots = [...match.team1, ...match.team2].map((p) => initials(n(p)));
  const scored = match.score1 != null && match.score2 != null;
  const valid = a !== "" && b !== "" && Number(a) >= 0 && Number(b) >= 0 && (total == null || Number(a) + Number(b) === total);

  // In a points match, typing one side fills in the other.
  const typeA = (v: string) => {
    const clean = v.replace(/\D/g, "").slice(0, 2);
    setA(clean);
    if (total != null && clean !== "" && Number(clean) <= total) setB(String(total - Number(clean)));
  };
  const typeB = (v: string) => {
    const clean = v.replace(/\D/g, "").slice(0, 2);
    setB(clean);
    if (total != null && clean !== "" && Number(clean) <= total) setA(String(total - Number(clean)));
  };

  const team = (ids: [string, string]) => `${n(ids[0])} & ${n(ids[1])}`;
  // My pair won this court, and the score stands: saved on a friendly night,
  // confirmed by all four on a competitive one.
  const mySide = me ? users.indexOf(me) : -1;
  const settled = match.levelState == null || match.levelState === "confirmed";
  const won = scored && settled && mySide >= 0 && (mySide < 2 ? match.score1! > match.score2! : match.score2! > match.score1!);
  return (
    <section className="ios-card ios-stub" style={{ marginTop: 14, padding: "14px 16px 16px" }} aria-label={`Court ${match.court}`}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 28 }}>
        <h2 className="ios-t3">Court {match.court}</h2>
        {scored && !editing && (
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span className="ios-fn ios-sec">
              <Icon name="check" size={12} /> Score in
            </span>
            {won && <WinMark momentKey={`event:${match.id}`} />}
            {match.levelState === "confirmed" && <RubberStamp word="CONFIRMED" rotate={-6} momentKey={`confirmed:event:${match.id}`} />}
          </span>
        )}
      </div>
      <div style={{ marginTop: 10 }}>
        <Court big spots={spots} label={`Court ${match.court}: ${team(match.team1)} against ${team(match.team2)}`} />
      </div>
      <div className="ios-stub-tear" aria-hidden />
      <div className="ios-score-row" style={{ gridTemplateColumns: "1fr 64px", padding: "12px 0 0" }}>
        <div className="ios-bd ios-clip">{team(match.team1)}</div>
        {editing && editable ? (
          <input className="ios-score" inputMode="numeric" aria-label={`${team(match.team1)} points`} value={a} placeholder="0" onChange={(e) => typeA(e.target.value)} />
        ) : (
          <div className="ios-t2 ios-num" style={{ textAlign: "center" }} data-winner={scored && match.score1! > match.score2!}>
            {match.score1 ?? "–"}
          </div>
        )}
      </div>
      <div className="ios-score-row" style={{ gridTemplateColumns: "1fr 64px", padding: "6px 0 0" }}>
        <div className="ios-bd ios-clip">{team(match.team2)}</div>
        {editing && editable ? (
          <input className="ios-score" inputMode="numeric" aria-label={`${team(match.team2)} points`} value={b} placeholder="0" onChange={(e) => typeB(e.target.value)} />
        ) : (
          <div className="ios-t2 ios-num" style={{ textAlign: "center" }}>
            {match.score2 ?? "–"}
          </div>
        )}
      </div>
      {editable &&
        (editing ? (
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button
              type="button"
              className="ios-wide-btn"
              style={{ height: 44 }}
              disabled={!valid || busy}
              onClick={() => {
                if (canEditTable) onSave(Number(a), Number(b));
                else onConfirm(Number(a), Number(b));
                setEditing(false);
              }}
            >
              Save Score
            </button>
            {scored && (
              <button type="button" className="ios-wide-btn" data-tone="tint" style={{ height: 44, flex: "0 0 96px" }} onClick={() => setEditing(false)}>
                Cancel
              </button>
            )}
          </div>
        ) : canEditTable && !canDispute ? (
          <button type="button" className="ios-text-btn ios-acc ios-sh" style={{ marginTop: 8 }} onClick={() => setEditing(true)}>
            Change Score
          </button>
        ) : null)}
      {editing && editable && total != null && a !== "" && b !== "" && !valid && (
        <div className="ios-fn ios-destructive" role="alert" style={{ marginTop: 6 }}>
          The two scores need to add up to {total}.
        </div>
      )}
      {match.levelState && !editing && (
        <LevelConfirm
          momentKey={`event:${match.id}`}
          state={match.levelState}
          players={users.map((u, i) => ({ userId: u, name: n([...match.team1, ...match.team2][i]) }))}
          entries={match.entries}
          me={me}
          score={scored ? [match.score1!, match.score2!] : null}
          busy={busy}
          onConfirm={() => onConfirm(match.score1!, match.score2!)}
          onDifferent={() => setEditing(true)}
          matchTime={match.startedAt ? new Date(match.startedAt) : null}
        />
      )}
    </section>
  );
}

function Table({ table, names }: { table: ReturnType<typeof leaderboard>; names: Map<string, string> }) {
  if (table.every((r) => r.played === 0)) {
    return <MessageCard title="No Scores Yet" body="The table fills in as each court’s score is saved." />;
  }
  return (
    <div className="ios-list" style={{ marginTop: 14 }} role="table" aria-label="Leaderboard">
      <div className="ios-row ios-fn ios-sec" role="row" style={{ padding: "8px 16px", gap: 8 }}>
        <span style={{ width: 24 }} role="columnheader">#</span>
        <span className="ios-grow" role="columnheader">Player</span>
        <span style={{ width: 34, textAlign: "right" }} role="columnheader" title="Matches won">Won</span>
        <span style={{ width: 38, textAlign: "right" }} role="columnheader" title="Point difference">+/−</span>
        <span style={{ width: 44, textAlign: "right" }} role="columnheader">Points</span>
      </div>
      {table.map((r) => (
        <div key={r.id} className="ios-row" role="row" style={{ padding: "10px 16px", gap: 8 }}>
          <span className="ios-bd ios-sec" style={{ width: 24, fontVariantNumeric: "tabular-nums" }} role="cell">{r.rank}</span>
          <span className="ios-bd ios-grow ios-clip" role="cell">{names.get(r.id) ?? "Player"}</span>
          <span className="ios-sh ios-sec" style={{ width: 34, textAlign: "right", fontVariantNumeric: "tabular-nums" }} role="cell">{r.won}</span>
          <span className="ios-sh ios-sec" style={{ width: 38, textAlign: "right", fontVariantNumeric: "tabular-nums" }} role="cell">{r.diff > 0 ? `+${r.diff}` : r.diff}</span>
          <span className="ios-hl ios-num" style={{ width: 44, textAlign: "right" }} role="cell">{r.pointsFor}</span>
        </div>
      ))}
    </div>
  );
}

/** A company's team night: their logo and "<Company> Team Social, powered by Padel Loop". */
function CompanyBand({ company }: { company: NonNullable<SocialEvent["company"]> }) {
  return (
    <div className="ios-corp-band" role="note" aria-label={corporateLine(company.name)}>
      {company.logoUrl && (
        <div className="ios-logo-tile" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element -- a small public logo, like profile photos */}
          <img src={company.logoUrl} alt="" />
        </div>
      )}
      <div style={{ minWidth: 0 }}>
        <div className="ios-hl ios-corp-line ios-clip">{company.name} Team Social</div>
        <div className="ios-fn ios-sec">powered by Padel Loop</div>
      </div>
    </div>
  );
}

function Results({ detail, table, names }: { detail: EventDetail; table: ReturnType<typeof leaderboard>; names: Map<string, string> }) {
  const podium = table.filter((r) => r.rank <= 3 && r.played > 0);
  const matches = detail.rounds.reduce((s, r) => s + r.matches.filter((m) => m.score1 != null).length, 0);
  // The club stamp comes down the first time this phone sees the results.
  const firstLook = useFirstTime(`results:${detail.event.id}`);
  return (
    <>
      <section className="ios-results-card" aria-label="Results">
        <Stamp word="FINAL" className="ios-results-stamp" play={firstLook === true} />
        <div className="ios-results-court" aria-hidden>
          <svg viewBox="0 0 200 100" preserveAspectRatio="none">
            <path d="M30.5 0V100M169.5 0V100M30.5 50H169.5" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1" />
            <path d="M100 0V100" stroke="#fff" strokeOpacity=".5" strokeWidth="1.6" />
          </svg>
        </div>
        <div className="ios-results-body">
          {/* The poster's top band (Social): its number and night, like a ticket. */}
          <div className="ios-results-band" aria-hidden>
            <span>{ticketNo(detail.event.id)}</span>
            <span>{ticketBand(detail.event.startsAt, new Date(detail.event.startsAt))[2]}</span>
          </div>
          {detail.event.company && (
            <div className="ios-results-company">
              {detail.event.company.logoUrl && (
                <div className="ios-logo-tile ios-logo-tile-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a small public logo, like profile photos */}
                  <img src={detail.event.company.logoUrl} alt={`${detail.event.company.name} logo`} />
                </div>
              )}
              <div className="ios-results-company-line">{corporateLine(detail.event.company.name)}</div>
            </div>
          )}
          <div className="ios-fn" style={{ opacity: 0.8 }}>
            {FORMAT_NAME[detail.event.format]} at {detail.event.venueName}
          </div>
          <div className="ios-results-title">{detail.event.title}</div>
          <ol className="ios-results-podium">
            {podium.map((r) => (
              <li key={r.id} data-rank={r.rank}>
                <span className="ios-results-rank">{r.rank}</span>
                <span className="ios-results-name">{names.get(r.id) ?? "Player"}</span>
                <span className="ios-results-pts">{r.pointsFor}</span>
              </li>
            ))}
          </ol>
          <div className="ios-fn" style={{ opacity: 0.8, marginTop: 10 }}>
            {detail.players.length} players, {detail.rounds.length} {detail.rounds.length === 1 ? "round" : "rounds"}, {matches} {matches === 1 ? "match" : "matches"}
          </div>
        </div>
      </section>
      <div className="ios-sect" style={{ marginTop: 18 }}>
        <h2 className="ios-t3">Final Table</h2>
      </div>
      <Table table={table} names={names} />
    </>
  );
}

function PlayersTab({
  detail,
  organiser,
  busy,
  act,
}: {
  detail: EventDetail;
  organiser: boolean;
  busy: boolean;
  act: (run: () => Promise<{ ok: true } | { error: string }>) => void;
}) {
  const [guest, setGuest] = useState("");
  const { event } = detail;
  const inCount = detail.players.filter((p) => p.status === "in").length;
  return (
    <>
      <div className="ios-list" style={{ marginTop: 14 }}>
        {detail.players.map((p) => (
          <div key={p.id} className="ios-row" style={{ padding: "8px 16px", gap: 10, minHeight: 52 }}>
            <span className="ios-mono" aria-hidden style={{ width: 32, height: 32, fontSize: 13 }}>
              {initials(p.name)}
            </span>
            <div className="ios-grow">
              <div className="ios-bd" style={{ opacity: p.status === "out" ? 0.5 : 1 }}>
                {p.userId ? <Link href={`/players/${p.userId}`} className="ios-link">{p.name}</Link> : p.name}
              </div>
              <div className="ios-fn ios-sec">
                {p.status === "out" ? "Gone home" : p.userId ? "On Padel Loop" : "Guest"}
                {p.joinedRound > 1 ? `, joined at round ${p.joinedRound}` : ""}
              </div>
            </div>
            {organiser && (
              <button
                type="button"
                className="ios-pill ios-pill-tint ios-press"
                disabled={busy || (p.status === "out" && inCount >= 32)}
                onClick={() => act(() => setPlayerIn(p.id, p.status === "out", event.currentRound))}
              >
                {p.status === "out" ? "Back In" : "Drop Out"}
              </button>
            )}
          </div>
        ))}
      </div>
      {organiser && (
        <form
          className="ios-list"
          style={{ marginTop: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            const name = guest.trim();
            if (!name) return;
            setGuest("");
            act(() => addPlayers(event.id, [{ userId: null, name, level: null }], event.currentRound + 1));
          }}
        >
          <label className="ios-row ios-form-row">
            <span className="ios-bd" style={{ width: 96 }}>Late Joiner</span>
            <input className="ios-input" placeholder="Their name" value={guest} maxLength={40} onChange={(e) => setGuest(e.target.value)} />
          </label>
          <div style={{ padding: "0 16px 12px", display: "flex" }}>
            <button type="submit" className="ios-pill ios-press" disabled={busy || !guest.trim() || inCount >= 32}>
              <Icon name="plus" size={15} /> Add for Next Round
            </button>
          </div>
        </form>
      )}
      <p className="ios-fn ios-sec" style={{ padding: "10px 32px 0" }}>
        Changes apply from the next round. People who drop out keep their points.
      </p>
    </>
  );
}
