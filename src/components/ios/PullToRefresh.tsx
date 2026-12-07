"use client";

// Pull down at the top of a list to fetch it again. The list follows the
// finger (with growing resistance, like iOS), the rally players wait above it,
// and past the line they play while the list reloads, then everything springs
// back. Touch only: a mouse has no pull. A second finger is ignored.
//
// Nothing here runs on React state per frame: the finger writes the transform
// straight onto the list, which is the cheapest thing a phone can animate.

import { useEffect, useRef, useState, type ReactNode } from "react";
import Rally from "@/components/ios/Rally";

const SLOT = 64; // where the list rests while refreshing
const TRIGGER = 56; // how far (after resistance) counts as a pull
const resist = (dy: number) => 110 * (1 - Math.exp(-dy / 190));

export default function PullToRefresh({ onRefresh, children }: { onRefresh: () => Promise<unknown>; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const refresh = useRef(onRefresh);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    refresh.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    const el = root.current;
    const list = body.current;
    const spot = slot.current;
    if (!el || !list || !spot) return;
    // The page itself mustn't rubber-band or reload under our pull.
    const html = document.documentElement;
    const before = html.style.overscrollBehaviorY;
    html.style.overscrollBehaviorY = "contain";

    let startY: number | null = null;
    let pull = 0;
    const place = (y: number, settle: boolean) => {
      el.dataset.state = settle ? "settling" : "pulling";
      list.style.willChange = settle && y === 0 ? "" : "transform";
      list.style.transform = y ? `translateY(${y}px)` : "";
      spot.style.opacity = String(Math.min(1, y / TRIGGER));
    };
    const start = (e: TouchEvent) => {
      if (busy.current || e.touches.length > 1 || window.scrollY > 0) {
        startY = null;
        return;
      }
      startY = e.touches[0].clientY;
      pull = 0;
    };
    const move = (e: TouchEvent) => {
      if (startY == null) return;
      if (e.touches.length > 1) return; // multi-touch: keep the first finger's pull
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0 || window.scrollY > 0) {
        if (pull) place(0, false);
        pull = 0;
        return;
      }
      pull = resist(dy);
      place(pull, false);
    };
    const end = async () => {
      if (startY == null) return;
      startY = null;
      if (pull < TRIGGER) {
        place(0, true);
        pull = 0;
        return;
      }
      pull = 0;
      busy.current = true;
      place(SLOT, true);
      setRefreshing(true);
      const shown = Date.now();
      try {
        await refresh.current();
      } finally {
        // Let the players finish one crossing, so it never looks cut off.
        const wait = Math.max(0, 700 - (Date.now() - shown));
        setTimeout(() => {
          place(0, true);
          setRefreshing(false);
          busy.current = false;
        }, wait);
      }
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    return () => {
      html.style.overscrollBehaviorY = before;
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, []);

  return (
    <div className="ios-ptr" ref={root}>
      <div className="ios-ptr-slot" ref={slot} data-testid="ptr-slot">
        <Rally play={refreshing ? "loop" : false} scale={0.5} />
      </div>
      <span className="ios-vh" role="status">{refreshing ? "Refreshing" : ""}</span>
      <div className="ios-ptr-body" ref={body}>
        {children}
      </div>
    </div>
  );
}
