"use client";

// Under a competitive match's score: the four players, each ticked once
// they've confirmed the score, one plain sentence on where it stands, and (for
// a player on court who hasn't confirmed yet) "Confirm 15–9" or "Not Right?".
// Used by social night courts and tournament matches.

import Icon from "@/components/ios/Icon";
import { Floodlights, LevelDelta, useLevelUp } from "@/components/ios/Moments";
import { LEVEL_STATE_TEXT, type LevelState, type ScoreEntry } from "@/lib/formats/competitive";
import { CONFIRM_CLOSED_TEXT, canStillConfirm, confirmByText } from "@/lib/formats/confirm-window";

type Entry = ScoreEntry & { levelChange: number | null };

export default function LevelConfirm({
  momentKey,
  state,
  players,
  entries,
  me,
  score,
  busy,
  onConfirm,
  onDifferent,
  matchTime,
  now,
}: {
  /** Identifies the match, so a level going up is celebrated once. */
  momentKey?: string;
  state: LevelState;
  /** The four places, pair 1 first: their app user (null for a guest) and short name. */
  players: { userId: string | null; name: string }[];
  entries: Entry[];
  me: string | null;
  /** The score on the table, or null if none yet. */
  score: [number, number] | null;
  busy: boolean;
  onConfirm: () => void;
  /** The player disagrees: let them enter the score they saw. */
  onDifferent: () => void;
  /** When the match was played: scores can be confirmed for 48 hours after. */
  matchTime?: Date | null;
  now?: Date;
}) {
  const entryOf = (userId: string | null) => (userId ? entries.find((e) => e.userId === userId) ?? null : null);
  const confirmed = players.filter((p) => entryOf(p.userId)).length;
  const onCourt = !!me && players.some((p) => p.userId === me);
  const mine = entryOf(me);
  const agreesWithTable = !!mine && !!score && mine.score1 === score[0] && mine.score2 === score[1];
  // 48 hours after the match, a score that isn't confirmed stays that way.
  const closed = state !== "confirmed" && !!matchTime && !canStillConfirm(matchTime, now);
  const canAct = !closed && state === "waiting" && onCourt && !!score && !agreesWithTable;
  const by = canAct && matchTime ? confirmByText(matchTime, now) : null;
  const levelUp = useLevelUp(state === "confirmed" && momentKey ? momentKey : null, mine?.levelChange);

  const sentence = closed
    ? CONFIRM_CLOSED_TEXT
    : state === "waiting"
      ? score
        ? `${confirmed} of 4 confirmed. ${LEVEL_STATE_TEXT.waiting}`
        : LEVEL_STATE_TEXT.waiting
      : LEVEL_STATE_TEXT[state];

  return (
    <div className="ios-confirm ios-level-up" data-state={state}>
      {levelUp && <Floodlights strike />}
      <ul className="ios-confirm-people" aria-label="Who has confirmed the score">
        {players.map((p, i) => {
          const done = !!entryOf(p.userId);
          const label = `${p.name}: ${p.userId ? (done ? "confirmed" : "not confirmed yet") : "guest"}`;
          return (
            <li key={i} className="ios-confirm-person" data-done={done} data-guest={!p.userId} aria-label={label} title={label}>
              {done ? <Icon name="check" size={12} /> : initialsOf(p.name)}
            </li>
          );
        })}
      </ul>
      <p className="ios-fn ios-sec ios-confirm-text">
        {state === "disputed" && !closed && <strong className="ios-confirm-flag">Disputed. </strong>}
        {sentence}
        {!closed && mine && !agreesWithTable && state === "waiting" && score && ` You entered ${mine.score1}–${mine.score2}.`}
        {by && ` ${by}.`}
        {state === "confirmed" && mine?.levelChange != null && (
          <strong className="ios-confirm-mine">
            {" "}Your level <LevelDelta change={mine.levelChange} play={levelUp} />.
          </strong>
        )}
      </p>
      {canAct && (
        <div className="ios-confirm-actions">
          <button type="button" className="ios-wide-btn" style={{ height: 44 }} disabled={busy} onClick={onConfirm}>
            Confirm {score![0]}–{score![1]}
          </button>
          <button type="button" className="ios-wide-btn" data-tone="tint" style={{ height: 44, flex: "0 0 112px" }} disabled={busy} onClick={onDifferent}>
            Not Right?
          </button>
        </div>
      )}
    </div>
  );
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}
