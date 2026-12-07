"use client";

// The big court's two moments, drawn inside its picture (Court.tsx):
//   - a spot filling sends one ring out from it (450 ms);
//   - the last spot filling passes a band of light across ("Game Full").
// Only for a change seen on screen, never on arrival. `pulse` rings one spot
// on purpose (a player promoted from the waiting list). Decided before paint
// so the ring starts with the disc.

import { useLayoutEffect, useRef, useState } from "react";
import type { CourtSpot } from "@/components/ios/Court";

export default function CourtMoments({
  spots,
  positions,
  r,
  pulse,
}: {
  spots: CourtSpot[];
  positions: [number, number][];
  r: number;
  pulse?: number | null;
}) {
  const before = useRef<CourtSpot[] | null>(null);
  const [moment, setMoment] = useState<{ id: number; rings: number[]; full: boolean }>({ id: 0, rings: [], full: false });
  const key = spots.map((s) => s ?? "_").join("|");

  useLayoutEffect(() => {
    const prev = before.current;
    before.current = spots;
    if (!prev || prev.length !== spots.length) return;
    const rings = spots.flatMap((s, i) => (s != null && prev[i] == null ? [i] : []));
    if (rings.length === 0) return;
    const full = spots.every((s) => s != null) && prev.some((s) => s == null);
    setMoment((m) => ({ id: m.id + 1, rings, full }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the spots' contents, not the array
  }, [key]);

  useLayoutEffect(() => {
    if (pulse == null || pulse < 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a one-off moment asked for by the page
    setMoment((m) => ({ id: m.id + 1, rings: [pulse], full: false }));
  }, [pulse]);

  if (moment.id === 0) return null;
  const sweep = `pl-sweep-${moment.id}`;
  return (
    <g aria-hidden>
      {moment.rings.map((i) => {
        const at = positions[i];
        return at ? <circle key={`ring-${moment.id}-${i}`} className="ios-court-ripple" cx={at[0]} cy={at[1]} r={r} data-testid="court-ripple" /> : null;
      })}
      {moment.full && (
        <g key={`full-${moment.id}`}>
          <defs>
            <linearGradient id={sweep} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset=".5" stopColor="#fff" stopOpacity=".32" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect className="ios-court-sweep" x="0" y="0" width="60" height="100" fill={`url(#${sweep})`} data-testid="court-full" />
        </g>
      )}
    </g>
  );
}
