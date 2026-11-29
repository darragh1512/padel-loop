"use client";

// The organiser sets the teams before a match. Tapping a player moves them across.

import { useCallback, useState } from "react";
import Icon from "@/components/ios/Icon";
import Monogram from "@/components/ios/Monogram";
import Sheet, { useSheetClosing } from "@/components/ios/Sheet";
import type { Player } from "@/lib/types";
import { friendlyError } from "./result-text";

type Team = 1 | 2;

export default function StartMatchSheet({
  players,
  perTeam = 2,
  guests = 0,
  onStart,
  onClose,
}: {
  players: Player[];
  perTeam?: number; // how many people make up each side
  guests?: number; // friends not on the app: they fill whatever spots players leave
  onStart: (team1Ids: string[], team2Ids: string[]) => Promise<string | null>; // the error, if any
  onClose: () => void;
}) {
  // The first half on Team 1 and the rest on Team 2, as a starting point.
  const [teams, setTeams] = useState<Record<string, Team>>(() =>
    Object.fromEntries(players.map((p, i) => [p.id, i < Math.ceil(players.length / 2) ? 1 : 2])),
  );
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closing, close] = useSheetClosing(useCallback(() => onClose(), [onClose]));

  const onTeam = (team: Team) => players.filter((p) => teams[p.id] === team);
  // With guests, a team may have fewer app players: guests fill the gap.
  const guestsOn = (team: Team) => (guests > 0 ? Math.max(perTeam - onTeam(team).length, 0) : 0);
  const balanced =
    guests > 0
      ? onTeam(1).length <= perTeam && onTeam(2).length <= perTeam
      : onTeam(1).length === perTeam && onTeam(2).length === perTeam;

  function requestClose() {
    if (!starting) close();
  }

  async function handleStart() {
    if (starting || !balanced) return;
    setStarting(true);
    setError(null);
    const problem = await onStart(
      onTeam(1).map((p) => p.id),
      onTeam(2).map((p) => p.id),
    );
    if (problem) {
      setError(friendlyError(problem));
      setStarting(false);
      return;
    }
    close();
  }

  return (
    <Sheet
      title="Start Match"
      left={{ label: "Cancel", onPress: requestClose }}
      right={{ label: "Start", onPress: handleStart, busy: starting, disabled: !balanced }}
      closing={closing}
      onRequestClose={requestClose}
    >
      {([1, 2] as Team[]).map((team) => (
        <section key={team} style={{ marginTop: 16 }}>
          <div className="ios-sect">
            <h2 className="ios-t3">Team {team}</h2>
          </div>
          <div className="ios-list">
            {onTeam(team).map((p) => (
              <button
                key={p.id}
                type="button"
                className="ios-row ios-toggle-row"
                style={{ padding: "8px 16px", "--ios-inset": "68px" } as React.CSSProperties}
                aria-label={`Move ${p.name} to Team ${team === 1 ? 2 : 1}`}
                onClick={() => setTeams((t) => ({ ...t, [p.id]: team === 1 ? 2 : 1 }))}
              >
                <Monogram name={p.name} photoUrl={p.avatarUrl} />
                <span className="ios-bd ios-grow ios-clip">{p.name}</span>
                <span className="ios-chev">
                  <Icon name="updown" size={15} />
                </span>
              </button>
            ))}
            {Array.from({ length: guestsOn(team) }).map((_, i) => (
              <div key={`guest-${i}`} className="ios-row" style={{ padding: "8px 16px", "--ios-inset": "68px" } as React.CSSProperties}>
                <div className="ios-mono" data-guest aria-hidden style={{ width: 40, height: 40, fontSize: 16 }}>
                  +1
                </div>
                <span className="ios-bd ios-grow ios-sec">Guest</span>
              </div>
            ))}
            {onTeam(team).length === 0 && guestsOn(team) === 0 && (
              <div className="ios-row ios-bd ios-sec">No players yet</div>
            )}
          </div>
        </section>
      ))}

      <p className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }}>
        {balanced
          ? "Tap a player to move them. Everyone then enters the score, and the result is confirmed once they all match."
          : guests > 0
            ? `Each team can have at most ${perTeam} players. Tap a player to move them.`
            : `Each team needs ${perTeam} ${perTeam === 1 ? "player" : "players"}. Tap a player to move them.`}
      </p>
      {error && (
        <p className="ios-fn ios-destructive" role="alert" style={{ padding: "8px 32px 0" }}>
          {error}
        </p>
      )}
    </Sheet>
  );
}
