"use client";

// Three states, kept apart.
//
// THE PROBLEM THIS EXISTS TO FIX: nearly every read in this app logs its error
// and returns an empty array, so by the time a screen renders it cannot tell
// "nobody has posted a game" from "the request failed". Both arrive as `[]`,
// and the screen says "no games" either way — telling somebody the
// Loop is dead when the network merely blinked.
//
// So reads that matter THROW a DataError on failure instead of returning empty,
// and each screen turns that into a state it can branch on. The rule for any
// such data function: return data, or throw. Never return empty to mean broken.


export type Loadable<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error" };

/* Thrown by a read that failed. Carries nothing a screen needs — the point is
   only that it is distinguishable from an empty result. */
export class DataError extends Error {
  constructor(what: string, cause?: string) {
    super(cause ? `${what}: ${cause}` : what);
    this.name = "DataError";
  }
}
