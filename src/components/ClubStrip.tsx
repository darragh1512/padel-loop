"use client";

// Home's "Padel Clubs": a sideways row of the listed venues, each a small
// court with its name, area and open games, linking to the venue's page.
// Nearest first when the player has already shared their location on
// Discover; this never asks for it. Hidden until venues exist (before the
// venues migration there are none).

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getVenues, type Venue } from "@/app/venues";
import { distanceKm, formatDistance } from "@/lib/distance";
import { useLocation } from "@/lib/useLocation";

const SHOWN = 8;

export default function ClubStrip({ openByVenue }: { openByVenue: Record<string, number> }) {
  const [venues, setVenues] = useState<Venue[]>([]);
  const { state } = useLocation(); // only ever a quiet re-read on Home
  const here = state.status === "on" ? state.point : null;

  useEffect(() => {
    let active = true;
    getVenues().then((list) => {
      if (active) setVenues(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const shown = useMemo(() => {
    const withKm = venues.map((v) => ({ v, km: here ? distanceKm(here, v) : null, open: openByVenue[v.id] ?? 0 }));
    withKm.sort((a, b) =>
      a.km != null && b.km != null ? a.km - b.km : b.open - a.open || a.v.name.localeCompare(b.v.name),
    );
    return withKm.slice(0, SHOWN);
  }, [venues, here, openByVenue]);

  if (shown.length === 0) return null;

  return (
    <section style={{ marginTop: 20 }}>
      <div className="ios-sect">
        <h2 className="ios-t3">Padel Clubs</h2>
        <div className="ios-fn ios-sec">{here ? "Nearest first" : "Dublin"}</div>
      </div>
      <ul className="ios-club-strip" aria-label="Padel clubs">
        {shown.map(({ v, km, open }) => (
          <li key={v.id}>
            <Link href={`/venues/${v.slug}`} className="ios-club-card ios-link ios-press">
              <svg viewBox="0 0 200 100" aria-hidden className="ios-club-court">
                <rect width="200" height="100" rx="12" fill="var(--ios-court)" />
                <path d="M30.5 0V100M169.5 0V100M30.5 50H169.5" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2" />
                <path d="M100 0V100" stroke="#fff" strokeWidth="3" />
              </svg>
              <span className="ios-sh ios-sb ios-clip2">{v.name}</span>
              <span className="ios-fn ios-sec ios-clip">{km != null ? `${formatDistance(km)} · ${v.area}` : v.area}</span>
              <span className={open > 0 ? "ios-fn ios-sb ios-acc" : "ios-fn ios-sec"}>
                {open > 0 ? `${open} open game${open === 1 ? "" : "s"}` : `${v.courts} court${v.courts === 1 ? "" : "s"}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
