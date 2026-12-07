// Two padel players rallying over a mini court, seen from the side. Simple,
// rounded and faceless on purpose: they stand for "a game", not for anyone.
//
// Plain boxes rather than SVG, so every moving part is a CSS transform on its
// own layer and stays smooth on older phones while a page loads. All the
// motion is in modes.css; the mode recolours the kit (blue, naranja and
// pista, or chalk under the lights). With Reduce Motion they hold a still
// pose, ball in the air over the net.
//
//   play="loop"   loading and refreshing: rallies until the content arrives
//   play="twice"  empty states: two rallies, then rest
//   play={false}  still

export default function Rally({
  play = "loop",
  scale = 1,
  delay = false,
  label,
}: {
  play?: "loop" | "twice" | false;
  scale?: number;
  /** Fade in only after 300 ms, so a quick load never flashes it. */
  delay?: boolean;
  /** Said by screen readers; leave out where it's decoration. */
  label?: string;
}) {
  return (
    <div
      className="ios-rally"
      style={{ "--s": scale } as React.CSSProperties}
      data-play={play || undefined}
      data-delay={delay || undefined}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <div className="ios-rally-stage">
        <div className="ios-rally-floor" />
        <div className="ios-rally-glass" data-end="l" />
        <div className="ios-rally-glass" data-end="r" />
        <div className="ios-rally-net" />
        <Player side="a" />
        <Player side="b" />
        <div className="ios-rally-sx">
          <div className="ios-rally-shadow" />
        </div>
        <div className="ios-rally-x">
          <div className="ios-rally-ball" />
        </div>
      </div>
    </div>
  );
}

function Player({ side }: { side: "a" | "b" }) {
  return (
    <div className="ios-rally-p" data-side={side}>
      <div className="ios-rally-head" />
      <div className="ios-rally-body" />
      <div className="ios-rally-leg" />
      <div className="ios-rally-leg" />
      <div className="ios-rally-arm" />
    </div>
  );
}

/** A loading card: the card's own shape (so nothing jumps when the content
 *  lands) with the rally in it, shown only if loading passes 300 ms. */
export function LoadingRally({ height = 150, label = "Loading", style }: { height?: number; label?: string; style?: React.CSSProperties }) {
  return (
    <div className="ios-card ios-load-rally" style={{ height, ...style }} role="status" aria-label={label}>
      <Rally delay scale={0.6} />
    </div>
  );
}
