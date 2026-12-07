"use client";

// "My tickets": the pocket your stub flies into when you join a game. Shows
// how many upcoming games you're in and opens My Games. The count goes up
// when a stub lands (tear.ts sends "sx:ticket-in").

import Link from "next/link";
import { useEffect, useState } from "react";

export default function MyTickets({ count }: { count: number }) {
  const [extra, setExtra] = useState(0);
  const [bump, setBump] = useState(0);
  useEffect(() => {
    const land = () => {
      setExtra((n) => n + 1);
      setBump((n) => n + 1);
    };
    const undo = () => setExtra((n) => Math.max(0, n - 1));
    window.addEventListener("sx:ticket-in", land);
    window.addEventListener("sx:ticket-back", undo);
    return () => {
      window.removeEventListener("sx:ticket-in", land);
      window.removeEventListener("sx:ticket-back", undo);
    };
  }, []);
  const n = count + extra;
  return (
    <Link
      href="/my-games"
      className="sx-mine"
      data-my-tickets
      data-bump={bump || undefined}
      key={bump}
      aria-label={`My tickets: ${n} upcoming ${n === 1 ? "game" : "games"}`}
    >
      My tickets <b>{n}</b>
    </Link>
  );
}
