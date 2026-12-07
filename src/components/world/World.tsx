"use client";

// The Social | Competitive switch at the top of Home and Discover.
//
// Social shows friendly games and social nights first, on the court wall.
// Competitive shows competitive games, tournaments, leagues and ladders first,
// under the floodlights. The other world is still there further down.
//
// Each player's last choice is kept on the phone (lib/world.ts); new players
// start on Social. The choice is put on <html> before the first paint by
// WORLD_PREPAINT (in the layout), so Home never flashes the wrong world.
//
// Switching changes world in one move, under a second (Emil Kowalski's
// rules): the old screen fades out (200 ms) while the new one comes in.
// Into Competitive the lamps strike (the new screen brightens in two steps,
// 520 ms) and the beams sweep down (the existing lights overlay, 850 ms).
// Into Social the tickets slap back onto the wall (260 ms each, 45 ms apart).
// Reduce Motion: a 200 ms crossfade and nothing else. Nothing blocks a tap.

import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { prefersReducedMotion } from "@/components/ios/Mode";
import { WORLD_KEY, readWorldStore, withWorld, worldFor, type World } from "@/lib/world";

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
};
const readRaw = () => {
  try {
    return localStorage.getItem(WORLD_KEY);
  } catch {
    return null;
  }
};

/** The player's world, and a way to change it. undefined on the server's
 *  first render (it can't know); the page head has already set the colours. */
export function useWorld(userId: string | null | undefined): [World | undefined, (w: World) => void] {
  const raw = useSyncExternalStore(subscribe, readRaw, () => undefined);
  const known = userId !== undefined;
  const store = readWorldStore(raw ?? null);
  // Before we know who's signed in, show the last player's choice.
  const world = raw === undefined ? undefined : worldFor(store, known ? userId : store.last || null);

  const set = useCallback(
    (w: World) => {
      try {
        localStorage.setItem(WORLD_KEY, JSON.stringify(withWorld(readWorldStore(readRaw()), userId ?? null, w)));
      } catch {
        // private browsing: the switch still works for this visit
        memory = w;
      }
      listeners.forEach((fn) => fn());
    },
    [userId],
  );
  return [memory ?? world, set];
}
let memory: World | undefined;

/** Puts the world on <html> while Home or Discover is open, so sheets and the
 *  tab bar match. Plays the lights when switching into Competitive. */
export function WorldScope({ world, lights }: { world: World | undefined; lights: number }) {
  useLayoutEffect(() => {
    if (!world) return;
    const html = document.documentElement;
    html.dataset.mode = world;
    return () => {
      if (html.dataset.mode === world) delete html.dataset.mode;
    };
  }, [world]);
  return lights > 0 ? <div key={lights} className="ios-lights-on" aria-hidden data-testid="lights-on" /> : null;
}

/** Changes world in one view transition where the browser has them. */
export function switchWorld(next: World, apply: () => void) {
  const html = document.documentElement;
  const run = () => {
    flushSync(apply);
    html.dataset.mode = next;
  };
  type VT = { types?: string[]; update: () => void };
  const doc = document as Document & { startViewTransition?: (arg: VT | (() => void)) => unknown };
  if (!doc.startViewTransition) {
    run();
    return;
  }
  const type = prefersReducedMotion() ? "world-fade" : next === "competitive" ? "world-competitive" : "world-social";
  try {
    doc.startViewTransition({ update: run, types: [type] });
  } catch {
    // Older Safari: no transition types. A plain crossfade is set on the root.
    html.dataset.worldSwitch = type;
    const vt = doc.startViewTransition(run) as { finished?: Promise<void> } | undefined;
    vt?.finished?.finally(() => delete html.dataset.worldSwitch);
  }
}

/** The switch itself: two halves of one control, like the phone's own. */
export function WorldSwitch({ world, onChange }: { world: World | undefined; onChange: (w: World) => void }) {
  return (
    <div className="wd-switch" role="group" aria-label="Show games" data-testid="world-switch">
      {(["social", "competitive"] as const).map((w) => (
        <button
          key={w}
          type="button"
          aria-pressed={world === w}
          onClick={() => world !== w && onChange(w)}
          data-testid={`world-${w}`}
        >
          {w === "social" ? "Social" : "Competitive"}
        </button>
      ))}
    </div>
  );
}

/** True for a moment after `ready` first turns true in this visit to the app
 *  (keyed per screen) and after each switch into Social: the window in which
 *  tickets slap onto the board. Tickets that appear later, say after a filter
 *  changes, are simply there; an arrival moment shouldn't repeat as feedback. */
const slapped = new Set<string>();
export function useSlapWindow(screen: string, ready: boolean, switches: number) {
  const [on, setOn] = useState(() => !slapped.has(screen));
  useEffect(() => {
    if (!ready) return;
    slapped.add(screen);
    const t = setTimeout(() => setOn(false), 900);
    return () => clearTimeout(t);
  }, [screen, ready]);
  useEffect(() => {
    if (switches === 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opens the window for this switch
    setOn(true);
    const t = setTimeout(() => setOn(false), 900);
    return () => clearTimeout(t);
  }, [switches]);
  return on;
}

/** Counts switches into each world, to replay their moments. */
export function useSwitchMoments() {
  const [lights, setLights] = useState(0);
  const [slap, setSlap] = useState(0);
  const played = useCallback((next: World) => {
    if (prefersReducedMotion()) return;
    if (next === "competitive") setLights((n) => n + 1);
    else setSlap((n) => n + 1);
  }, []);
  return { lights, slap, played };
}
