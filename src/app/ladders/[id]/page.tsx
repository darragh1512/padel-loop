"use client";

// A ladder (/ladders/2): everyone's place, top first. You can challenge anyone
// up to 3 places above you. The challenged side accepts or declines (declining
// hands over the place); after the match either side reports who won.
// Shareable: anyone with the link can see it.

import ModeScope, { modeAttr, type Mode } from "@/components/ios/Mode";
import { use, useCallback, useEffect, useState } from "react";
import BottomNav from "@/components/BottomNav";
import Icon from "@/components/ios/Icon";
import MessageCard, { TryAgain } from "@/components/ios/MessageCard";
import PageTitle from "@/components/ios/PageTitle";
import RemovePlayerSheet from "@/components/RemovePlayerSheet";
import ShareLink from "@/components/ShareLink";
import { CHALLENGE_REACH } from "@/lib/formats/ladder";
import { getSignedInUser } from "@/lib/session";
import { gameWhen } from "@/lib/when";
import { NotSwitchedOn, challenge, getLadder, removeFromLadder, report, respond, type Challenge, type LadderDetail } from "../../leagues";

const OPEN = new Set(["pending", "accepted"]);

export default function LadderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [detail, setDetail] = useState<LadderDetail | null | undefined>(undefined);
  const [failed, setFailed] = useState<"off" | "error" | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [score, setScore] = useState("");
  const [removing, setRemoving] = useState(false);

  const load = useCallback(async () => {
    try {
      setDetail(await getLadder(id));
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
  const mode: Mode = !detail ? "everyday" : detail.ladder.playType === "competitive" ? "competitive" : "social";
  const shell = (title: string, body: React.ReactNode, right?: React.ReactNode) => (
    <main className="ios" {...modeAttr(mode)}>
      <ModeScope mode={mode} />
      <PageTitle title={title} fallback="/leagues" right={right} />
      {body}
      <div style={{ height: 24 }} />
      <BottomNav />
    </main>
  );
  if (failed === "off") return shell("Ladder", <MessageCard title="Not Switched On Yet" body="Ladders start working once the database update is applied." />);
  if (failed === "error") return shell("Ladder", <MessageCard alert title="Couldn’t Load This Ladder" body="Check your connection and try again." action={<TryAgain onClick={load} />} />);
  if (detail === undefined) return shell("Ladder", <div className="ios-card ios-skel" style={{ height: 200, marginTop: 16 }} aria-label="Loading" />);
  if (detail === null) return shell("Ladder", <MessageCard title="Ladder Not Found" body="This link may be wrong, or the ladder was removed." />);

  const { ladder, rungs, challenges, removed } = detail;
  const name = (rungId: string) => [...rungs, ...removed].find((r) => r.id === rungId)?.name ?? "Player";
  const meRemoved = me ? removed.find((r) => r.userId === me || r.partnerId === me) ?? null : null;
  const mine = rungs.find((r) => r.userId === me || r.partnerId === me) ?? null;
  const busyRungs = new Set(challenges.filter((c) => OPEN.has(c.status)).flatMap((c) => [c.challengerId, c.defenderId]));
  const myOpen = mine ? challenges.find((c) => OPEN.has(c.status) && (c.challengerId === mine.id || c.defenderId === mine.id)) ?? null : null;
  const organiser = me === ladder.organiserId;
  const openForOrganiser = organiser ? challenges.filter((c) => c.status === "accepted" && c !== myOpen) : [];
  const recent = challenges.filter((c) => !OPEN.has(c.status)).slice(0, 8);

  async function act(run: () => Promise<{ ok: true } | { error: string }>) {
    setBusy(true);
    setProblem(null);
    const r = await run();
    if ("error" in r) setProblem(r.error);
    setScore("");
    await load();
    setBusy(false);
  }

  const challengeCard = (c: Challenge, asOrganiser = false) => {
    const iDefend = !asOrganiser && mine?.id === c.defenderId;
    return (
      <div key={c.id} className="ios-card" style={{ marginTop: 14, padding: 16 }}>
        <div className="ios-hl">
          {name(c.challengerId)} challenged {name(c.defenderId)}
        </div>
        {c.status === "pending" ? (
          <>
            <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>
              {iDefend ? "Accept by" : "Waiting for an answer until"} {gameWhen(c.respondBy)}. Not answering in time hands over the place.
            </div>
            {iDefend && (
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <button type="button" className="ios-wide-btn" style={{ height: 44 }} disabled={busy} onClick={() => act(() => respond(c.id, true))}>
                  Accept
                </button>
                <button type="button" className="ios-wide-btn" data-tone="tint" style={{ height: 44 }} disabled={busy} onClick={() => act(() => respond(c.id, false))}>
                  Decline
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>Accepted. Play the match, then report who won.</div>
            <label className="ios-row ios-form-row" style={{ padding: 0, marginTop: 8 }}>
              <span className="ios-bd" style={{ width: 70 }}>Score</span>
              <input className="ios-input" placeholder="6-4 6-3 (optional)" value={score} maxLength={40} onChange={(e) => setScore(e.target.value)} />
            </label>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button type="button" className="ios-wide-btn" style={{ height: 44 }} disabled={busy} onClick={() => act(() => report(c.id, true, score))}>
                {name(c.challengerId)} Won
              </button>
              <button type="button" className="ios-wide-btn" data-tone="tint" style={{ height: 44 }} disabled={busy} onClick={() => act(() => report(c.id, false, score))}>
                {name(c.defenderId)} Won
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  return shell(
    ladder.name,
    <>
      <div className="ios-sh ios-sec" style={{ padding: "2px 20px 0" }}>
        Challenge up to {CHALLENGE_REACH} places above. {ladder.acceptHours} hours to accept; {ladder.inactiveDays} days without playing drops you a place.
      </div>
      {problem && (
        <div className="ios-card ios-sh ios-destructive" role="alert" style={{ marginTop: 12, padding: 14 }}>
          {problem}
        </div>
      )}
      {meRemoved && !mine && (
        <div className="ios-card" role="status" style={{ marginTop: 14, padding: 16 }}>
          <div className="ios-hl">You’re No Longer on This Ladder</div>
          <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>
            The organiser removed you{meRemoved.removedReason ? `: “${meRemoved.removedReason}”` : ""}. Your past results stay in Recent.
          </div>
        </div>
      )}
      {myOpen && challengeCard(myOpen)}
      {openForOrganiser.map((c) => challengeCard(c, true))}

      <div className="ios-list" style={{ marginTop: 16 }} aria-label="Ladder">
        {rungs.map((r) => {
          const reach = mine && r.position < mine.position && mine.position - r.position <= CHALLENGE_REACH;
          const canGo = reach && !busyRungs.has(r.id) && !busyRungs.has(mine!.id);
          return (
            <div key={r.id} className="ios-row" style={{ padding: "10px 16px", gap: 12, background: r.id === mine?.id ? "var(--ios-accent-tint)" : undefined }}>
              <span className="ios-ladder-pos" data-top={r.position === 1}>{r.position}</span>
              <div className="ios-grow" style={{ minWidth: 0 }}>
                <div className="ios-bd ios-clip">
                  {r.name}
                  {r.id === mine?.id ? " (you)" : ""}
                </div>
                {busyRungs.has(r.id) && <div className="ios-fn ios-sec">Challenge on</div>}
              </div>
              {canGo && (
                <button type="button" className="ios-pill ios-pill-tint ios-press" disabled={busy} onClick={() => act(() => challenge(r.id))}>
                  Challenge
                </button>
              )}
            </div>
          );
        })}
      </div>

      {recent.length > 0 && (
        <section style={{ marginTop: 18 }}>
          <div className="ios-sect">
            <h2 className="ios-t3">Recent</h2>
          </div>
          <div className="ios-list">
            {recent.map((c) => (
              <div key={c.id} className="ios-row" style={{ padding: "9px 16px" }}>
                <Icon name={c.status === "cancelled" ? "clear" : c.challengerWon ? "arrow-up" : "check"} size={15} />
                <div className="ios-grow" style={{ marginLeft: 10 }}>
                  <div className="ios-bd">
                    {c.status === "cancelled"
                      ? `${name(c.challengerId)} v ${name(c.defenderId)}`
                      : c.challengerWon
                        ? `${name(c.challengerId)} took ${name(c.defenderId)}’s place`
                        : `${name(c.defenderId)} held off ${name(c.challengerId)}`}
                  </div>
                  <div className="ios-fn ios-sec">
                    {c.status === "cancelled"
                      ? "Cancelled: a player left the ladder"
                      : c.status === "expired"
                        ? "Not accepted in time"
                        : c.status === "declined"
                          ? "Declined"
                          : c.score ?? "Played"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {!mine && !meRemoved && me && (
        <p className="ios-fn ios-sec" style={{ padding: "14px 32px 0" }}>
          You’re not on this ladder. Ask the organiser to add you.
        </p>
      )}
      {organiser && rungs.length > 0 && (
        <button type="button" className="ios-text-btn ios-destructive ios-sh" style={{ display: "block", margin: "18px auto 0" }} onClick={() => setRemoving(true)}>
          Remove a Player
        </button>
      )}
      {removing && (
        <RemovePlayerSheet
          kind="ladder"
          pairs={ladder.mode === "pairs"}
          people={rungs.map((r) => ({ userId: r.userId, name: r.name, detail: `Place ${r.position}${busyRungs.has(r.id) ? ", challenge on" : ""}` }))}
          onClose={() => setRemoving(false)}
          onRemove={async (userId, reason) => {
            const r = await removeFromLadder(ladder.id, userId, reason);
            if ("error" in r) return r.error;
            await load();
            return null;
          }}
        />
      )}
    </>,
    <ShareLink path={`/ladders/${ladder.id}`} name={ladder.name} text={`${ladder.name} on Padel Loop`} />,
  );
}
