// Whether a game counts: a small tag that says Friendly or Competitive in
// words, with the floodlight mark on Competitive. One component, so a game is
// labelled the same way in every list and on its own page.

export default function PlayTag({ competitive, label }: { competitive: boolean; label?: string }) {
  return (
    <span className="ios-tag" data-kind={competitive ? "competitive" : "friendly"} data-testid={competitive ? "tag-competitive" : "tag-friendly"}>
      {competitive && (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M4 3l5 9M20 3l-5 9" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="12" cy="17" r="4.4" fill="currentColor" />
        </svg>
      )}
      {label ?? (competitive ? "Competitive" : "Friendly")}
    </span>
  );
}
