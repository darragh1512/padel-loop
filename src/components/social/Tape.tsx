// The marquee tape across the top of the Social list: what's on, from real
// games and nights (tapeItems in lib/world.ts). Decorative: the same facts are
// in the tickets below, so screen readers skip it. Stands still with Reduce
// Motion; a tap on it stops it (and another starts it), since anything that
// keeps moving must be possible to pause. Nothing to say, no tape.

"use client";

import { useState } from "react";
import type { TapeItem } from "@/lib/world";

export default function Tape({ items }: { items: TapeItem[] }) {
  const [paused, setPaused] = useState(false);
  if (items.length === 0) return null;
  const run = (k: string) =>
    items.flatMap((t, i) => [
      <span key={`${k}${i}`}>
        <b>{t.strong}</b>
        {t.rest}
      </span>,
      <span key={`${k}s${i}`}>★</span>,
    ]);
  // Speed follows length, so short and long tapes read at the same pace.
  const chars = items.reduce((n, t) => n + t.strong.length + t.rest.length, 0);
  return (
    <div className="sx-tape" aria-hidden data-testid="tape" data-paused={paused || undefined} onClick={() => setPaused((p) => !p)}>
      <div className="sx-tape-run" style={{ "--sx-tape-s": `${Math.max(16, Math.round(chars * 0.32))}s` } as React.CSSProperties}>
        {run("a")}
        {run("b")}
      </div>
    </div>
  );
}
