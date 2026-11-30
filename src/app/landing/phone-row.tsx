"use client";

// The three app screens. On desktop they sit side by side as in the design.
// On phones (below 640px) the row becomes a sideways swipe: one phone in the
// middle with its neighbours peeking in, snapping to each, with a dot per
// phone underneath. It opens on the middle phone, "The game".

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import s from "./landing.module.css";

export type Phone = { src: string; alt: string; title: string; body: string; tilt: string; main: boolean };

const PHONE_QUERY = "(max-width: 639.98px)";

// How far the row must scroll to centre this phone in it.
function scrollFor(row: HTMLElement, fig: HTMLElement) {
  const r = row.getBoundingClientRect();
  const f = fig.getBoundingClientRect();
  return row.scrollLeft + (f.left + f.width / 2) - (r.left + r.width / 2);
}

export default function PhoneRow({ phones }: { phones: Phone[] }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const middle = Math.floor(phones.length / 2);
  const [active, setActive] = useState(middle);

  // Start on the middle phone, and keep the dots in step with the swipe.
  useEffect(() => {
    const row = rowRef.current;
    if (!row || !window.matchMedia(PHONE_QUERY).matches) return;
    const figs = Array.from(row.children) as HTMLElement[];
    const centreOf = (el: HTMLElement) => scrollFor(row, el);
    row.scrollLeft = centreOf(figs[middle]);

    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        let best = 0;
        figs.forEach((f, i) => {
          if (Math.abs(centreOf(f) - row.scrollLeft) < Math.abs(centreOf(figs[best]) - row.scrollLeft)) best = i;
        });
        setActive(best);
      });
    };
    row.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      row.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [middle]);

  function goTo(i: number) {
    const row = rowRef.current;
    const fig = row?.children[i] as HTMLElement | undefined;
    if (!row || !fig) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollTo({ left: scrollFor(row, fig), behavior: still ? "auto" : "smooth" });
  }

  return (
    <>
      <div ref={rowRef} className={s.phones} data-swipe-row="">
        {phones.map((p, i) => (
          <figure
            key={p.src}
            className={`${s.phoneFig} ${p.main ? s.phoneFigMain : ""}`}
            aria-label={`${p.title}, ${i + 1} of ${phones.length}`}
          >
            <div className={`${s.phone} ${p.main ? s.phoneMain : ""} ${s.lift}`} style={{ "--tilt": p.tilt } as React.CSSProperties}>
              <Image src={p.src} alt={p.alt} width={1242} height={2688} sizes={`${PHONE_QUERY} 240px, ${p.main ? "290px" : "260px"}`} />
            </div>
            <figcaption>
              <div className={s.capTitle}>{p.title}</div>
              <div className={s.capBody}>{p.body}</div>
            </figcaption>
          </figure>
        ))}
      </div>
      <div className={s.dots}>
        {phones.map((p, i) => (
          <button
            key={p.src}
            type="button"
            className={s.dot}
            aria-label={`Show ${p.title}`}
            aria-current={i === active ? "true" : undefined}
            onClick={() => goTo(i)}
          />
        ))}
      </div>
    </>
  );
}
