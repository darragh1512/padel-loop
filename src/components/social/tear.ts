// Joining tears your stub off the ticket and sends it to "My tickets".
//
// A copy of the stub is laid exactly over the real one (which then hides, so
// the ticket shows its torn edge), rips down and away from the tear (110 ms,
// ease-out), then travels to the My tickets pill, shrinking (ease-in-out),
// 640 ms in all. Transform and opacity only, on its own layer; it never takes
// a tap. With Reduce Motion, or no pill on screen, nothing flies: the count
// just goes up.

const prefersReduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function tearStub(stub: HTMLElement | null): void {
  const target = document.querySelector<HTMLElement>("[data-my-tickets]");
  const land = () => window.dispatchEvent(new Event("sx:ticket-in"));
  if (!stub || !target || prefersReduced() || typeof stub.animate !== "function") {
    land();
    return;
  }
  const from = stub.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const copy = stub.cloneNode(true) as HTMLElement;
  const cs = getComputedStyle(stub);
  copy.classList.add("sx-flying");
  copy.setAttribute("aria-hidden", "true");
  Object.assign(copy.style, {
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    background: cs.backgroundColor,
    color: cs.color,
    transformOrigin: "100% 0",
    filter: "drop-shadow(3px 3px 0 #191407)",
  });
  // Inside <main>, so the Social tokens and fonts still apply.
  (stub.closest("main") ?? document.body).appendChild(copy);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const anim = copy.animate(
    [
      { transform: "translate(0, 0) rotate(0deg)", opacity: 1, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
      { transform: "translate(-6px, 10px) rotate(-11deg)", opacity: 1, offset: 0.17, easing: "cubic-bezier(0.77, 0, 0.175, 1)" },
      { transform: `translate(${dx * 0.86}px, ${dy * 0.86}px) rotate(14deg) scale(0.4)`, opacity: 0.9, offset: 0.85 },
      // It sinks into the pill rather than vanishing in one frame.
      { transform: `translate(${dx}px, ${dy}px) rotate(16deg) scale(0.32)`, opacity: 0 },
    ],
    { duration: 640, fill: "forwards" },
  );
  const done = () => {
    copy.remove();
    land();
  };
  anim.onfinish = done;
  anim.oncancel = done;
}

/** The join didn't go through: the stub goes back on the ticket. */
export function untearStub(): void {
  window.dispatchEvent(new Event("sx:ticket-back"));
}
