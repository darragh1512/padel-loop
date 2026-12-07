"use client";

// The three modes of the design system (DESIGN.md, "Three modes"), and the
// small pieces of motion that belong to them.
//
//   Everyday     every screen by default: the design as it is.
//   Social       Americano and Mexicano nights: the peña layer.
//   Competitive  competitive games, tournaments, leagues and ladders: floodlit.
//
// A page puts data-mode on its <main> so the server's first paint is already
// right. ModeScope copies it to <html> while the page is open, so sheets,
// alerts and the tab bar (portalled to <body>) match, and plays the lights
// switching on the first time a session moves into Competitive.

import { useLayoutEffect, useState } from "react";
import Icon from "@/components/ios/Icon";

export type Mode = "everyday" | "social" | "competitive";

/** The attribute a page's <main> carries: none for Everyday. */
export function modeAttr(mode: Mode): { "data-mode"?: Mode } {
  return mode === "everyday" ? {} : { "data-mode": mode };
}

const LIGHTS_KEY = "pl-lights-on";

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export default function ModeScope({ mode }: { mode: Mode }) {
  const [lights, setLights] = useState(false);
  useLayoutEffect(() => {
    const html = document.documentElement;
    const before = html.dataset.mode ?? "everyday";
    if (mode === "everyday") delete html.dataset.mode;
    else html.dataset.mode = mode;

    // Floodlights strike when the app moves into Competitive from another
    // mode, once a session: it marks the change of world, and seeing it on
    // every competitive game would make browsing feel slow.
    if (mode === "competitive" && before !== "competitive" && !prefersReducedMotion()) {
      let seen = false;
      try {
        seen = sessionStorage.getItem(LIGHTS_KEY) === "1";
        sessionStorage.setItem(LIGHTS_KEY, "1");
      } catch {
        seen = true; // no storage: stay quiet rather than repeat it
      }
      if (!seen) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- a one-off overlay decided before paint
        setLights(true);
      }
    }
    return () => {
      if (html.dataset.mode === mode) delete html.dataset.mode;
    };
  }, [mode]);
  // Gone when its own animation ends (not on a timer, which a busy phone
  // could beat), and with the page if it closes first.
  return lights ? <div className="ios-lights-on" aria-hidden data-testid="lights-on" onAnimationEnd={() => setLights(false)} /> : null;
}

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

/** Two beams from the top corners. Shows only in Competitive (CSS). */
export function Floodlights({ strike = false }: { strike?: boolean }) {
  return <div className="ios-flood" aria-hidden data-switch={strike ? "on" : undefined} />;
}

/** The club stamp: a ring of small type around the word. Small stamps (the
 *  court card's "Won") leave the ring type out; it would only be noise. */
export function Stamp({ word, className, play, ring = true }: { word: string; className: string; play?: boolean; ring?: boolean }) {
  return (
    <svg className={className} viewBox="0 0 120 120" fill="none" aria-hidden data-play={play || undefined}>
      <circle cx="60" cy="60" r="56" stroke="currentColor" strokeWidth={ring ? 3 : 5} />
      <circle cx="60" cy="60" r={ring ? 36 : 46} stroke="currentColor" strokeWidth={ring ? 1.5 : 2} />
      {ring && (
        <>
          <defs>
            <path id="pl-stamp-ring" d="M60 14 a46 46 0 1 1 -0.01 0" />
          </defs>
          <text fontFamily="var(--font-mono), monospace" fontSize="9" fontWeight="700" letterSpacing="2" fill="currentColor">
            <textPath href="#pl-stamp-ring">PADEL LOOP · SOCIAL NIGHT · DUBLIN ·</textPath>
          </text>
        </>
      )}
      <text x="60" y={ring ? 66 : 70} textAnchor="middle" fontFamily="var(--font-mono), monospace" fontSize={ring ? 17 : 30} fontWeight="700" letterSpacing="1" fill="currentColor">
        {word}
      </text>
    </svg>
  );
}

/** A win, confirmed. One component; the mode decides the look (modes.css):
 *  a trophy chip, the club stamp, or "Won" under the lights. Plays once per
 *  match on this phone, then just shows. */
export function WinMark({ momentKey }: { momentKey: string }) {
  const first = useFirstTime(`win:${momentKey}`);
  return (
    <span className="ios-win" data-pending={first === undefined || undefined} data-play={first || undefined} data-testid="win-mark">
      <span className="ios-vh">Your side won</span>
      <span className="ios-win-chip" aria-hidden>
        <Icon name="trophy" size={13} /> Won
      </span>
      <Stamp word="WON" className="ios-win-stamp" ring={false} />
      <span className="ios-win-word" aria-hidden>
        Won
      </span>
    </span>
  );
}

/** A confirmed level change for the viewer. Going up, the first time it's
 *  seen: the figure rises in, and in Competitive the card's floodlights strike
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
