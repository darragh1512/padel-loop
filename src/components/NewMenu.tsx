"use client";

// The + button on Home, Discover and My Games. It opens a pull-down menu
// (the same look as the group chat's ••• menu) so every kind of thing a player
// can start is one tap away: a game, a social night (Americano or Mexicano),
// a league, a ladder or a tournament. Before 11 December 2026 the + only made
// games, and the other four were reachable only from Profile.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Icon, { type IconName } from "@/components/ios/Icon";

const ITEMS: { href: string; label: string; sub?: string; icon: IconName }[] = [
  { href: "/create", label: "New Game", icon: "court" },
  { href: "/events/new", label: "Social Night", sub: "Americano or Mexicano", icon: "people" },
  { href: "/leagues/new", label: "League", icon: "trophy" },
  { href: "/leagues/new?kind=ladder", label: "Ladder", icon: "level" },
  { href: "/tournaments/new", label: "Tournament", icon: "medal" },
];

export default function NewMenu({ className, style }: { className: string; style?: CSSProperties }) {
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  // Keyboard and screen-reader users land on the first choice when it opens.
  useEffect(() => {
    if (at) menu.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
  }, [at]);

  function open() {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    setAt({ top: r.bottom + 8, right: Math.max(16, window.innerWidth - r.right) });
  }

  function close() {
    setAt(null);
    button.current?.focus();
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        style={{ border: 0, padding: 0, cursor: "pointer", ...style }}
        aria-label="New"
        aria-haspopup="menu"
        aria-expanded={at !== null}
        onClick={open}
      >
        <Icon name="plus" size={21} />
      </button>

      {/* Outside the header's glass capsule, which would otherwise clip it. */}
      {at &&
        createPortal(
          <div className="ios-sheet-root">
            <button type="button" className="ios-menu-scrim" aria-label="Close menu" tabIndex={-1} onClick={close} />
            <div
              ref={menu}
              className="ios-menu ios-new-menu"
              role="menu"
              aria-label="New"
              style={{ top: at.top, right: at.right }}
              onKeyDown={(e) => {
                if (e.key === "Escape") close();
              }}
            >
              {ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  className="ios-menu-item ios-new-menu-item"
                  onClick={() => setAt(null)}
                >
                  <span className="ios-rico">
                    <Icon name={item.icon} size={19} />
                  </span>
                  <span className="ios-grow">
                    {item.label}
                    {item.sub && <span className="ios-new-menu-sub">{item.sub}</span>}
                  </span>
                </Link>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
