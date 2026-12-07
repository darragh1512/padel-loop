"use client";

// A rubber stamp: FULL, LAST SPOT, TONIGHT, RESULT IN, CONFIRMED, LIVE.
// Inky and slightly rotated (social.css, .sx-stamp). The word is real text,
// so screen readers read it. With a momentKey it thumps down the first time
// this phone sees that moment, then just shows.

import { useFirstTime } from "@/components/ios/Mode";
import type { StampWord } from "@/lib/world";

const INK: Record<StampWord, "naranja" | "pista" | "tinta"> = {
  FULL: "naranja",
  "LAST SPOT": "naranja",
  TONIGHT: "pista",
  LIVE: "pista",
  "RESULT IN": "tinta",
  CONFIRMED: "pista",
};

export default function RubberStamp({
  word,
  big = false,
  rotate = -6,
  momentKey,
  className,
}: {
  word: StampWord;
  big?: boolean;
  rotate?: number;
  momentKey?: string | null; // play once per moment on this phone
  className?: string;
}) {
  const first = useFirstTime(momentKey ? `stamp:${momentKey}` : null);
  return (
    <span
      className={`sx-stamp${className ? ` ${className}` : ""}`}
      data-ink={INK[word] === "naranja" ? undefined : INK[word]}
      data-big={big || undefined}
      data-pending={(momentKey && first === undefined) || undefined}
      data-play={(momentKey && first) || undefined}
      data-testid="stamp"
      style={{ "--r": `${rotate}deg` } as React.CSSProperties}
    >
      {word}
    </span>
  );
}
