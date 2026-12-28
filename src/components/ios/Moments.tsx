"use client";

// The small pieces that mark a real moment: the floodlights, a win, a level
// going up. The look is in floodlit.css (DESIGN.md, "The look").

import { useLayoutEffect, useState } from "react";

/** True only the first time this key is seen on this phone; decided before
 *  paint. undefined while deciding (render the moment hidden until then). */
export function useFirstTime(key: string | null): boolean | undefined {
  const [first, setFirst] = useState<boolean | undefined>(key ? undefined : false);
  useLayoutEffect(() => {
    if (!key) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no moment to decide
      setFirst(false);
      return;
    }
    let isFirst = false;
    try {
      const k = `pl-seen:${key}`;
      isFirst = localStorage.getItem(k) == null;
      if (isFirst) localStorage.setItem(k, "1");
    } catch {
      isFirst = false;
    }
    setFirst(isFirst);
  }, [key]);
  return first;
}

/** Two beams from the top corners. */
export function Floodlights({ strike = false }: { strike?: boolean }) {
  return <div className="ios-flood" aria-hidden data-switch={strike ? "on" : undefined} />;
}

/** A win, confirmed: "Won" under the lights. Plays once per match on this
 *  phone, then just shows. */
export function WinMark({ momentKey }: { momentKey: string }) {
  const first = useFirstTime(`win:${momentKey}`);
  return (
    <span className="ios-win" data-pending={first === undefined || undefined} data-play={first || undefined} data-testid="win-mark">
      <span className="ios-vh">Your side won</span>
      <span className="ios-win-word" aria-hidden>
        Won
      </span>
    </span>
  );
}

/** A confirmed level change for the viewer. Going up, the first time it's
 *  seen: the figure rises in, and the card's floodlights strike
 *  (the card renders <Floodlights strike> when this returns play). */
export function useLevelUp(momentKey: string | null, change: number | null | undefined) {
  const first = useFirstTime(change != null && change > 0 ? momentKey && `level:${momentKey}` : null);
  return first === true;
}

export function LevelDelta({ change, play }: { change: number; play: boolean }) {
  const up = change > 0;
  return (
    <span className={`ios-delta${up ? " ios-delta-up" : ""}`} data-play={play || undefined}>
      {change >= 0 ? "+" : "−"}
      {Math.abs(change).toFixed(2)}
    </span>
  );
}
