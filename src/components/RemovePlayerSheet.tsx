"use client";

// The organiser removes someone from a league or ladder that has started:
// pick who, give a reason (they'll see it), and for a league choose what
// happens to their fixtures still to play. A last alert says exactly what
// will happen before anything changes.

import { useState } from "react";
import Alert from "@/components/ios/Alert";
import Icon from "@/components/ios/Icon";
import Sheet, { useSheetClosing } from "@/components/ios/Sheet";

export type RemovablePerson = {
  /** Any app user in the entry (the first player of a pair). */
  userId: string;
  name: string;
  /** e.g. "3 fixtures to play" or "Place 4". */
  detail: string;
  /** League only: how many of their fixtures are still to play. */
  fixturesLeft?: number;
};

type Outcome = "cancel" | "walkover";
const MIN = 3;
const MAX = 200;

export default function RemovePlayerSheet({
  kind,
  people,
  pairs,
  onRemove,
  onClose,
}: {
  kind: "league" | "ladder";
  people: RemovablePerson[];
  /** Fixed pairs: removing one player removes their pair. */
  pairs: boolean;
  onRemove: (userId: string, reason: string, outcome: Outcome) => Promise<string | null>;
  onClose: () => void;
}) {
  const [closing, close] = useSheetClosing(onClose);
  const [who, setWho] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [outcome, setOutcome] = useState<Outcome>("walkover");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const person = people.find((p) => p.userId === who) ?? null;
  const trimmed = reason.trim();
  const ready = !!person && trimmed.length >= MIN && trimmed.length <= MAX;
  const left = person?.fixturesLeft ?? 0;

  async function remove() {
    if (!person) return;
    setSaving(true);
    setError(null);
    const problem = await onRemove(person.userId, trimmed, outcome);
    setSaving(false);
    if (problem) {
      setError(problem);
      return;
    }
    setConfirming(false);
    close();
  }

  const whatHappens = !person
    ? ""
    : kind === "ladder"
      ? `${person.name} comes off the ladder and everyone below moves up a place. Any open challenge with them is cancelled. Their past results stay.`
      : `${person.name}${pairs ? " (and their partner)" : ""} ${left === 0 ? "has no fixtures left to play." : `has ${left} ${left === 1 ? "fixture" : "fixtures"} still to play: ${outcome === "walkover" ? "the other side wins each one" : "they’re cancelled and nobody gets points"}.`} Their past results stay in the table.`;

  return (
    <Sheet
      title="Remove a Player"
      left={{ label: "Cancel", onPress: close }}
      right={{ label: "Remove", onPress: () => setConfirming(true), disabled: !ready }}
      closing={closing}
      onRequestClose={close}
      after={
        <Alert
          open={confirming}
          onClose={() => {
            if (!saving) setConfirming(false);
          }}
          title={`Remove ${person?.name ?? "This Player"}?`}
          error={error}
          actions={[
            { label: "Keep Them", bold: true, disabled: saving, onPress: () => setConfirming(false) },
            { label: "Remove", destructive: true, busy: saving, onPress: remove },
          ]}
        >
          {whatHappens} They’ll get a notification with your reason. This can’t be undone.
        </Alert>
      }
    >
      <section style={{ marginTop: 16 }}>
        <div className="ios-sect">
          <h2 className="ios-t3">Who</h2>
        </div>
        <div className="ios-list" role="radiogroup" aria-label="Who to remove">
          {people.map((p) => (
            <button
              key={p.userId}
              type="button"
              role="radio"
              aria-checked={who === p.userId}
              className="ios-row ios-sheet-row ios-toggle-row"
              style={{ "--ios-inset": "16px" } as React.CSSProperties}
              onClick={() => setWho(p.userId)}
            >
              <span className="ios-grow" style={{ minWidth: 0, textAlign: "left" }}>
                <span className="ios-bd ios-clip" style={{ display: "block" }}>{p.name}</span>
                <span className="ios-fn ios-sec" style={{ display: "block" }}>{p.detail}</span>
              </span>
              <span className="ios-acc" aria-hidden style={{ width: 22, display: "flex", justifyContent: "center" }}>
                {who === p.userId && <Icon name="check" size={17} />}
              </span>
            </button>
          ))}
        </div>
        {pairs && (
          <p className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }}>
            {kind === "league" ? "This league is for fixed pairs" : "This ladder is for pairs"}, so removing a player removes their pair.
          </p>
        )}
      </section>

      <section style={{ marginTop: 16 }}>
        <div className="ios-sect">
          <h2 className="ios-t3">Reason</h2>
          <div className="ios-fn ios-sec" aria-live="polite">{trimmed.length}/{MAX}</div>
        </div>
        <div className="ios-list">
          <textarea
            className="ios-textarea"
            aria-label="Reason for removing them"
            placeholder="For example: moved away, can’t play any more"
            rows={3}
            maxLength={MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <p className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }}>
          They’ll see this in their notification.
        </p>
      </section>

      {kind === "league" && (
        <section style={{ marginTop: 16 }}>
          <div className="ios-sect">
            <h2 className="ios-t3">Their Fixtures Still to Play</h2>
          </div>
          <div className="ios-list" role="radiogroup" aria-label="Their fixtures still to play">
            {(
              [
                ["walkover", "Give Walkovers", "The other side wins each one (3 points, no games)."],
                ["cancel", "Cancel Them", "The fixtures are dropped. Nobody gets points."],
              ] as const
            ).map(([value, label, sub]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={outcome === value}
                className="ios-row ios-sheet-row ios-toggle-row"
                style={{ "--ios-inset": "16px" } as React.CSSProperties}
                onClick={() => setOutcome(value)}
              >
                <span className="ios-grow" style={{ textAlign: "left" }}>
                  <span className="ios-bd" style={{ display: "block" }}>{label}</span>
                  <span className="ios-fn ios-sec" style={{ display: "block" }}>{sub}</span>
                </span>
                <span className="ios-acc" aria-hidden style={{ width: 22, display: "flex", justifyContent: "center" }}>
                  {outcome === value && <Icon name="check" size={17} />}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {person && (
        <p className="ios-fn ios-sec" style={{ padding: "12px 32px 0" }}>
          {whatHappens}
        </p>
      )}
    </Sheet>
  );
}
