// A card standing in for a list that has nothing to show, or couldn't load.
//
// Empty lists of games can show the rally above the words: two players
// knocking up on a mini court, waiting for a game. Two rallies, then they
// rest. Never on a failed load (alert), which isn't an empty list.

import type { ReactNode } from "react";
import Rally from "@/components/ios/Rally";

export function EmptyCourt() {
  return (
    <div className="ios-empty-court" aria-hidden>
      <Rally play="twice" scale={0.55} />
    </div>
  );
}

export default function MessageCard({
  title,
  body,
  action,
  alert = false,
  court = false,
}: {
  title: string;
  body: string;
  action?: ReactNode;
  alert?: boolean;
  court?: boolean; // an empty list of games: show the rally
}) {
  return (
    <div className="ios-card" style={{ marginTop: 16, padding: 20 }} role={alert ? "alert" : undefined}>
      {court && !alert && <EmptyCourt />}
      <div className="ios-t3">{title}</div>
      <div className="ios-sh ios-sec" style={{ marginTop: 4 }}>
        {body}
      </div>
      {action && <div style={{ display: "flex", marginTop: 14 }}>{action}</div>}
    </div>
  );
}

export function TryAgain({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="ios-pill ios-press" style={{ border: 0, cursor: "pointer" }} onClick={onClick}>
      Try Again
    </button>
  );
}
