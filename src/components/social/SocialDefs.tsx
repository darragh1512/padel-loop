// Shared drawing pieces for the Social look, rendered once in the layout.
// The ink filter roughens a rubber stamp's edges so it prints, not renders.
// Zero-sized and hidden from screen readers.

export default function SocialDefs() {
  return (
    <svg width="0" height="0" aria-hidden focusable="false" style={{ position: "absolute" }}>
      <filter id="sx-ink" x="-10%" y="-20%" width="120%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" seed="4" />
        <feDisplacementMap in="SourceGraphic" scale="2.4" />
        <feComponentTransfer>
          <feFuncA type="discrete" tableValues="0 1 1 1 1 1 0.85 1" />
        </feComponentTransfer>
      </filter>
    </svg>
  );
}
