"use client";

// The player's location, for distances on Discover. Asked for politely:
//   • never on arrival, only when the player taps "Use My Location";
//   • if they said yes before and the phone still allows it, it's read again
//     quietly (no prompt appears, because permission is already given);
//   • "Not Now" is remembered, so the card doesn't keep coming back.
// The position stays on the phone, in memory only: it's never saved or sent
// anywhere, and it's rounded to about 100 m before it's used.

import { useCallback, useEffect, useState } from "react";
import type { Point } from "@/lib/distance";

export type LocationState =
  | { status: "idle" } //      not asked (show the card)
  | { status: "asking" }
  | { status: "on"; point: Point }
  | { status: "declined" } //  "Not Now": don't show the card again
  | { status: "blocked" } //   the phone or browser said no
  | { status: "unavailable" }; // no location on this device

const CHOICE_KEY = "location-choice"; // "allowed" | "declined"

let remembered: Point | null = null; // for this visit, so tabs don't re-read it

function readChoice(): string | null {
  try {
    return localStorage.getItem(CHOICE_KEY);
  } catch {
    return null;
  }
}
function writeChoice(choice: "allowed" | "declined" | null) {
  try {
    if (choice) localStorage.setItem(CHOICE_KEY, choice);
    else localStorage.removeItem(CHOICE_KEY);
  } catch {
    // Private browsing can refuse this; the card just shows again next time.
  }
}

const round = (n: number) => Math.round(n * 1000) / 1000; // about 100 m

function readPosition(): Promise<Point> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: round(p.coords.latitude), longitude: round(p.coords.longitude) }),
      reject,
      { enableHighAccuracy: false, maximumAge: 10 * 60 * 1000, timeout: 15000 },
    );
  });
}

export function useLocation() {
  const [state, setState] = useState<LocationState>(() =>
    remembered ? { status: "on", point: remembered } : { status: "idle" },
  );

  // On arrival: only ever a quiet re-read of a location already allowed.
  useEffect(() => {
    if (remembered) return;
    let active = true;
    (async () => {
      // Read after the first paint, so the server's page and the phone's agree.
      await Promise.resolve();
      if (!active) return;
      if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
        setState({ status: "unavailable" });
        return;
      }
      const choice = readChoice();
      if (choice === "declined") {
        setState({ status: "declined" });
        return;
      }
      if (choice !== "allowed") return;
      // Where the browser can say, only re-read when permission still stands,
      // so a prompt never appears without a tap.
      try {
        const perm = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
        if (perm && perm.state !== "granted") return;
      } catch {
        // No permissions API (older Safari): fall through and read; the
        // earlier "allowed" means a prompt, if any, is expected.
      }
      try {
        const point = await readPosition();
        remembered = point;
        if (active) setState({ status: "on", point });
      } catch {
        // Quietly stay as we are; the card offers to try again.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const ask = useCallback(async () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setState({ status: "unavailable" });
      return;
    }
    setState({ status: "asking" });
    try {
      const point = await readPosition();
      remembered = point;
      writeChoice("allowed");
      setState({ status: "on", point });
    } catch (e) {
      const denied = (e as GeolocationPositionError)?.code === 1;
      if (denied) writeChoice(null);
      setState({ status: denied ? "blocked" : "unavailable" });
    }
  }, []);

  const decline = useCallback(() => {
    writeChoice("declined");
    setState({ status: "declined" });
  }, []);

  const forget = useCallback(() => {
    remembered = null;
    writeChoice("declined");
    setState({ status: "declined" });
  }, []);

  return { state, ask, decline, forget };
}
