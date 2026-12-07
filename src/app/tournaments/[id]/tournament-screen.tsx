"use client";

// The tournament screen. Before the draw: who's in, the waiting list, and an
// entry form (pick a partner from your connections or type their name).
// After it: group tables, then the bracket round by round (a list on a phone,
// not a wide tree), with scores entered by the organiser or a player in that
// match. Winners move on by themselves.

import { LoadingRally } from "@/components/ios/Rally";
import ModeScope from "@/components/ios/Mode";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import MessageCard, { TryAgain } from "@/components/ios/MessageCard";
import PageTitle from "@/components/ios/PageTitle";
import LevelConfirm from "@/components/LevelConfirm";
import { tournamentMatchTime } from "@/lib/formats/confirm-window";
import ShareLink from "@/components/ShareLink";
import { getSignedInUser } from "@/lib/session";
import { readLevel } from "@/lib/level";
import { gameWhen } from "@/lib/when";
import { getConnections } from "../../connections";
import { getProfile } from "../../profiles";
import { shortName } from "../../events";
import {
  NotSwitchedOn,
  ROUND_NAME,
  cancelTournament,
  enterTournament,
  getTournament,
  groupTables,
  makeDraw,
  scoreMatch,
  confirmMatch,
  matchLevelState,
  matchPlayers,
  withdraw,
  type TMatch,
  type TournamentDetail,
} from "../../tournaments";

type Me = { userId: string; name: string; level: number | null };
type Friend = { userId: string; name: string; level: number | null };

export default function TournamentScreen({ id }: { id: string }) {
  const [detail, setDetail] = useState<TournamentDetail | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "off" | "error">("loading");
  const [me, setMe] = useState<Me | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await getTournament(id);
      setDetail(d);
      setState(d ? "ok" : "missing");
    } catch (e) {
      setState(e instanceof NotSwitchedOn ? "off" : "error");
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    load();
    getSignedInUser().then(async ({ data }) => {
      if (!data.user) return;
      const uid = data.user.id;
      const p = await getProfile(uid).catch(() => null);
      setMe({ userId: uid, name: shortName(p?.name), level: readLevel(p?.level) });
      getConnections(uid)
        .then((cs) => setFriends(cs.map((c) => ({ userId: c.id, name: shortName(c.name), level: readLevel(c.level) }))))
        .catch(() => setFriends([]));
    });
  }, [load]);

  const live = detail && (detail.tournament.status === "groups" || detail.tournament.status === "knockout");
  useEffect(() => {
    if (!live) return;
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [live, load]);

  const act = async (fn: () => Promise<{ ok: unknown } | { error: string }>) => {
    setProblem(null);
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if ("error" in r) setProblem(r.error);
    await load();
  };

  if (state !== "ok" || !detail) {
    return (
      <main className="ios" data-mode="competitive">
      <ModeScope mode="competitive" />
        <PageTitle title="Tournament" fallback="/leagues" />
        {state === "loading" && <LoadingRally height={160} label="Loading the tournament" style={{ marginTop: 16 }} />}
        {state === "missing" && <MessageCard title="Tournament Not Found" body="It may have been removed." />}
        {state === "off" && <MessageCard title="Not Switched On Yet" body="Tournaments start working once the database update is applied." />}
        {state === "error" && <MessageCard alert title="Couldn’t Load the Tournament" body="Check your connection and try again." action={<TryAgain onClick={load} />} />}
        <BottomNav />
      </main>
    );
  }

  const t = detail.tournament;
  const organiser = me?.userId === t.organiserId;
  const name = (eid: string | null) => detail.entries.find((e) => e.id === eid)?.name ?? "";
  const ins = detail.entries.filter((e) => e.status === "in");
  const waiting = detail.entries.filter((e) => e.status === "waiting");
  const mine = me ? detail.entries.find((e) => e.status !== "withdrawn" && (e.userId === me.userId || e.partnerId === me.userId)) : undefined;
  const canScore = (m: TMatch) =>
    !!me && !!m.entry1 && !!m.entry2 && (organiser || detail.entries.some((e) => (e.id === m.entry1 || e.id === m.entry2) && (e.userId === me.userId || e.partnerId === me.userId)));
  const groupsDone = t.status === "groups" && detail.matches.filter((m) => m.stage === "group").every((m) => m.winner);
  const ko = detail.matches.filter((m) => m.stage === "knockout");
  const rounds = ko.length ? Math.max(...ko.map((m) => m.round)) : 0;
  const champion = t.status === "finished" ? ko.find((m) => m.round === rounds)?.winner ?? null : null;
  const levelProps = (m: TMatch): LevelProps | undefined => {
    const state = matchLevelState(detail, m);
    if (!state || m.score1 == null) return undefined;
    return { state, players: matchPlayers(detail, m), me: me?.userId ?? null, onConfirm: (a, b) => act(() => confirmMatch(m.id, a, b)), startsAt: t.startsAt };
  };

  return (
    <main className="ios" data-mode="competitive">
      <ModeScope mode="competitive" />
      <PageTitle title={t.name} fallback="/leagues" />
      <div className="ios-card" style={{ padding: 16 }}>
        <div className="ios-hl">{t.format === "knockout" ? "Knockout for pairs" : "Groups, then knockout, for pairs"}</div>
        <div className="ios-sh ios-sec">
          {t.venueName}, {gameWhen(t.startsAt)}
        </div>
        <div className="ios-sh ios-sec">
          {ins.length} of {t.maxPairs} pairs{waiting.length ? `, ${waiting.length} waiting` : ""}. Entry fee: pay at venue.
        </div>
        <div className="ios-sh ios-sec">
          {t.playType === "competitive"
            ? "Competitive: each match moves levels once all four players confirm its score."
            : "Friendly: levels don’t change."}
        </div>
        {t.status === "cancelled" && <div className="ios-sh ios-destructive" style={{ marginTop: 6 }}>Cancelled</div>}
        <div style={{ marginTop: 10 }}>
          <ShareLink path={`/tournaments/${t.id}`} name={t.name} text={`Enter ${t.name} on Padel Loop`} />
        </div>
      </div>

      {champion && (
        <div className="ios-results-card" style={{ margin: "16px 16px 0", minHeight: 0 }}>
          <div className="ios-results-body">
            <div className="ios-fn">Winners</div>
            <div className="ios-results-title">{name(champion)}</div>
          </div>
        </div>
      )}

      {problem && (
        <div className="ios-card ios-sh ios-destructive" role="alert" style={{ padding: 14, marginTop: 12 }}>
          {problem}
        </div>
      )}

      {t.status === "entry" && (
        <>
          {me && !mine && <EntryForm me={me} friends={friends} busy={busy} full={ins.length >= t.maxPairs} onEnter={(p) => act(() => enterTournament(t.id, me, p))} />}
          {!me && (
            <MessageCard title="Log In to Enter" body="Enter with a partner from your connections, or type their name." action={<Link href="/login" className="ios-pill ios-press">Log In</Link>} />
          )}
          <Sect title="Pairs In" />
          {ins.length === 0 ? (
            <div className="ios-card ios-sh ios-sec" style={{ padding: 16 }}>No pairs yet. Share the link to get entries.</div>
          ) : (
            <div className="ios-list">
              {ins.map((e, i) => (
                <div key={e.id} className="ios-row" style={{ padding: "10px 16px", gap: 10 }}>
                  <span className="ios-fn ios-sec" style={{ width: 20 }}>{i + 1}</span>
                  <span className="ios-bd ios-grow ios-clip">{e.name}</span>
                  {e.level != null && <span className="ios-fn ios-sec">Level {e.level.toFixed(1)}</span>}
                  {(organiser || e.id === mine?.id) && (
                    <button type="button" className="ios-pill" data-tone="plain" disabled={busy} onClick={() => act(() => withdraw(e.id))}>
                      Withdraw
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {waiting.length > 0 && (
            <>
              <Sect title="Waiting List" />
              <div className="ios-list">
                {waiting.map((e, i) => (
                  <div key={e.id} className="ios-row" style={{ padding: "10px 16px", gap: 10 }}>
                    <span className="ios-fn ios-sec" style={{ width: 20 }}>{i + 1}</span>
                    <span className="ios-bd ios-grow ios-clip">{e.name}</span>
                    {(organiser || e.id === mine?.id) && (
                      <button type="button" className="ios-pill" data-tone="plain" disabled={busy} onClick={() => act(() => withdraw(e.id))}>
                        Withdraw
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
          {organiser && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "16px 16px 0" }}>
              <button type="button" className="ios-wide-btn" disabled={busy || ins.length < 2} onClick={() => act(() => makeDraw(detail))}>
                {t.format === "groups" ? "Draw the Groups" : "Make the Draw"}
              </button>
              <p className="ios-fn ios-sec" style={{ margin: 0, padding: "0 16px" }}>
                Pairs are seeded by level. Entries close once the draw is made.
              </p>
              <button type="button" className="ios-pill" data-tone="destructive" disabled={busy} onClick={() => act(() => cancelTournament(t.id))}>
                Cancel Tournament
              </button>
            </div>
          )}
        </>
      )}

      {detail.matches.some((m) => m.stage === "group") && (
        <>
          {groupTables(detail).map((g) => (
            <div key={g.groupNo}>
              <Sect title={`Group ${String.fromCharCode(64 + g.groupNo)}`} />
              <div className="ios-list">
                <div className="ios-row ios-fn ios-sec" style={{ padding: "6px 16px" }}>
                  <span className="ios-grow">Pair</span>
                  <span style={{ width: 28, textAlign: "right" }}>W</span>
                  <span style={{ width: 36, textAlign: "right" }}>+/−</span>
                </div>
                {g.rows.map((r, i) => (
                  <div key={r.id} className="ios-row" style={{ padding: "8px 16px" }} data-through={i < 2 || undefined}>
                    <span className="ios-bd ios-grow ios-clip">{name(r.id)}</span>
                    <span className="ios-bd" style={{ width: 28, textAlign: "right" }}>{r.won}</span>
                    <span className="ios-bd" style={{ width: 36, textAlign: "right" }}>{r.diff > 0 ? `+${r.diff}` : r.diff}</span>
                  </div>
                ))}
              </div>
              <div className="ios-fn ios-sec" style={{ padding: "12px 32px 0" }}>Matches</div>
              <div className="ios-list" style={{ marginTop: 6 }}>
                {detail.matches
                  .filter((m) => m.stage === "group" && m.groupNo === g.groupNo)
                  .map((m) => (
                    <MatchCard key={m.id} m={m} name={name} editable={t.status === "groups" && canScore(m)} busy={busy} onSave={(a, b) => act(() => scoreMatch(m.id, a, b))} level={levelProps(m)} />
                  ))}
              </div>
            </div>
          ))}
          {organiser && t.status === "groups" && (
            <div style={{ display: "flex", padding: "16px 16px 0" }}>
              <button type="button" className="ios-wide-btn" disabled={busy || !groupsDone} onClick={() => act(() => makeDraw(detail))}>
                {groupsDone ? "Draw the Knockout" : "Waiting for Group Scores"}
              </button>
            </div>
          )}
        </>
      )}

      {rounds > 0 &&
        Array.from({ length: rounds }, (_, i) => i + 1).map((r) => (
          <div key={r}>
            <Sect title={ROUND_NAME(r, rounds)} />
            <div className="ios-list ios-bracket">
              {ko
                .filter((m) => m.round === r)
                .map((m) => (
                  <MatchCard key={m.id} m={m} name={name} bye={r === 1 && !m.entry2} editable={t.status === "knockout" && !m.winner && canScore(m)} busy={busy} onSave={(a, b) => act(() => scoreMatch(m.id, a, b))} level={levelProps(m)} />
                ))}
            </div>
          </div>
        ))}

      <div style={{ height: 24 }} />
      <BottomNav />
    </main>
  );
}

function Sect({ title }: { title: string }) {
  return (
    <div className="ios-sect" style={{ marginTop: 18 }}>
      <h2 className="ios-t3">{title}</h2>
    </div>
  );
}

type LevelProps = {
  state: NonNullable<ReturnType<typeof matchLevelState>>;
  players: { userId: string | null; name: string }[];
  me: string | null;
  onConfirm: (a: number, b: number) => void;
  /** The tournament's start: with the match's draw time, starts the 48-hour confirm window. */
  startsAt: string;
};

function MatchCard({
  m,
  name,
  editable,
  bye,
  busy,
  onSave,
  level,
}: {
  m: TMatch;
  name: (id: string | null) => string;
  editable: boolean;
  bye?: boolean;
  busy: boolean;
  onSave: (a: number, b: number) => void;
  /** A competitive match with a score: who has confirmed it. */
  level?: LevelProps;
}) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [editing, setEditing] = useState(false);
  // "Not Right?": the player gives the score they saw. It goes in as their
  // confirmation, so the bracket only changes if all four agree.
  const [disputing, setDisputing] = useState(false);
  const side = (eid: string | null, score: number | null, value: string, set: (v: string) => void) => (
    <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 32 }}>
      <span className={`ios-bd ios-grow ios-clip${m.winner && m.winner === eid ? " ios-sb" : ""}`} style={{ color: eid ? undefined : "var(--ios-secondary)" }}>
        {eid ? name(eid) : bye ? "Bye" : "To be decided"}
      </span>
      {editing ? (
        <input className="ios-score" inputMode="numeric" aria-label={`${name(eid)} games`} value={value} placeholder="0" onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 2))} />
      ) : (
        <span className="ios-hl" style={{ fontFamily: "var(--font-display)", minWidth: 24, textAlign: "right" }}>{score ?? ""}</span>
      )}
    </div>
  );
  return (
    <div className="ios-row" style={{ padding: "8px 16px", flexDirection: "column", alignItems: "stretch" }} data-winner-known={!!m.winner || undefined}>
      {side(m.entry1, m.score1, a, setA)}
      {side(m.entry2, m.score2, b, setB)}
      {editable && !editing && m.score1 == null && (
        <button type="button" className="ios-pill ios-pill-tint" style={{ alignSelf: "flex-start", marginTop: 6 }} onClick={() => setEditing(true)}>
          Enter Score
        </button>
      )}
      {editing && (
        <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
          <button
            type="button"
            className="ios-pill"
            disabled={busy || a === "" || b === "" || a === b}
            onClick={() => {
              if (disputing && level) level.onConfirm(Number(a), Number(b));
              else onSave(Number(a), Number(b));
              setEditing(false);
              setDisputing(false);
            }}
          >
            Save Score
          </button>
          <button
            type="button"
            className="ios-pill"
            data-tone="plain"
            onClick={() => {
              setEditing(false);
              setDisputing(false);
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {level && !editing && (
        <LevelConfirm
          momentKey={`tournament:${m.id}`}
          state={level.state}
          players={level.players}
          entries={m.entries}
          me={level.me}
          score={[m.score1!, m.score2!]}
          busy={busy}
          onConfirm={() => level.onConfirm(m.score1!, m.score2!)}
          onDifferent={() => {
            setDisputing(true);
            setEditing(true);
          }}
          matchTime={level.startsAt ? tournamentMatchTime(level.startsAt, m.createdAt) : null}
        />
      )}
    </div>
  );
}

function EntryForm({ me, friends, busy, full, onEnter }: { me: Me; friends: Friend[]; busy: boolean; full: boolean; onEnter: (p: { userId: string | null; name: string; level: number | null }) => void }) {
  const [partnerId, setPartnerId] = useState<string>("");
  const [typed, setTyped] = useState("");
  const partner = useMemo(() => friends.find((f) => f.userId === partnerId) ?? null, [friends, partnerId]);
  const ready = !!partner || typed.trim().length > 0;
  return (
    <>
      <Sect title="Enter With a Partner" />
      <div className="ios-list">
        <label className="ios-row ios-form-row">
          <span className="ios-bd" style={{ width: 96 }}>Partner</span>
          <select className="ios-input" aria-label="Partner" value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
            <option value="">{friends.length ? "Pick a connection" : "No connections yet"}</option>
            {friends.map((f) => (
              <option key={f.userId} value={f.userId}>{f.name}</option>
            ))}
          </select>
        </label>
        {!partner && (
          <label className="ios-row ios-form-row">
            <span className="ios-bd" style={{ width: 96 }}>Or a name</span>
            <input className="ios-input" placeholder="A partner not on the app" maxLength={40} value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
        )}
      </div>
      <div style={{ display: "flex", padding: "12px 16px 0" }}>
        <button
          type="button"
          className="ios-wide-btn"
          disabled={busy || !ready}
          onClick={() => onEnter(partner ? partner : { userId: null, name: typed.trim(), level: null })}
        >
          {full ? "Join the Waiting List" : "Enter Our Pair"}
        </button>
      </div>
      <p className="ios-fn ios-sec" style={{ padding: "6px 32px 0" }}>
        Entering as {me.name}. Entry fee: pay at venue.
      </p>
    </>
  );
}
