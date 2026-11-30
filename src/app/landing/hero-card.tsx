"use client";

// The floating game card in the landing hero. A pretend game, not real data:
// tapping the open spot or Join puts "You" on the court, and tapping again
// takes you off.

import { useState } from "react";
import s from "./landing.module.css";

const PLAYERS = ["NK", "DN", "AB"];

export default function HeroCard() {
  const [joined, setJoined] = useState(false);
  const toggle = () => setJoined((j) => !j);

  return (
    <div className={s.card}>
      <div className={s.court}>
        <div className={s.net} aria-hidden="true" />
        <div className={s.serviceLine} aria-hidden="true" />
        <ul className={s.spots} aria-label="Players on court">
          {PLAYERS.map((p) => (
            <li key={p} className={`${s.spot} ${s.player}`}>
              {p}
            </li>
          ))}
          <li>
            {joined ? (
              <button type="button" className={`${s.spot} ${s.spotButton} ${s.you}`} onClick={toggle} aria-label="Leave game">
                You
              </button>
            ) : (
              <button type="button" className={`${s.spot} ${s.spotButton} ${s.open}`} onClick={toggle} aria-label="Take the open spot">
                +
              </button>
            )}
          </li>
        </ul>
      </div>
      <div className={s.cardFoot}>
        <div>
          <div className={s.cardWhen}>Tomorrow, 19:00</div>
          <div className={s.cardMeta} aria-live="polite">
            {joined ? "Court full" : "1 spot open"} · €12 each
          </div>
        </div>
        <button type="button" className={s.joinBtn} onClick={toggle} data-joined={joined || undefined}>
          {joined ? "You’re In ✓" : "Join"}
        </button>
      </div>
    </div>
  );
}
