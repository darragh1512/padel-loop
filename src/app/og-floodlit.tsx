// The picture a shared link shows (WhatsApp, iMessage): a game, a social
// night, a tournament or a venue, all in the app's own floodlit look. One
// design, so every link from Padel Loop is recognisable.
//
// Read at thumbnail size (WhatsApp shows it about a third of full size): the
// title, the time and the yellow pill are big; everything else is quiet.
// Colours are copied from ios.css, since a picture can't read them.

import type { ReactNode } from "react";
import { OG_ANTON, OG_BODY } from "./og-fonts";

export const OG = {
  night: "#070b12",
  pane: "#121a28",
  edge: "#2a3850",
  label: "#eef2f7",
  secondary: "#a3afc2",
  ball: "#ddff3d",
  court: "#1b4694",
  destructive: "#ff7a72",
} as const;

export const ogCacheHeaders = { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" };

/** The court from above, with taken spots filled and open ones as rings. */
export function PosterCourt({ taken = 0, places = 4, empty = false }: { taken?: number; places?: number; empty?: boolean }) {
  const spots: [number, number][] = places === 2 ? [[62, 50], [138, 50]] : [[62, 27], [62, 73], [138, 27], [138, 73]];
  return (
    <svg width="280" height="140" viewBox="0 0 200 100">
      <rect width="200" height="100" rx="9" fill={OG.court} />
      <path d="M30.5 0V100M169.5 0V100M30.5 50H169.5" fill="none" stroke="#fff" strokeOpacity=".78" strokeWidth="1.5" />
      <path d="M100 0V100" stroke="#fff" strokeWidth="2.6" />
      {!empty &&
        spots.map(([x, y], i) =>
          i < taken ? <circle key={i} cx={x} cy={y} r="13" fill="#fff" /> : <circle key={i} cx={x} cy={y} r="11.6" fill="none" stroke="#fff" strokeWidth="2.6" />,
        )}
    </svg>
  );
}

/** Night sky and two lamps, behind everything. */
function Night({ children }: { children: ReactNode }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: OG.night, color: OG.label, fontFamily: OG_BODY }}>
      <svg width="1200" height="630" viewBox="0 0 1200 630" style={{ position: "absolute", left: 0, top: 0 }}>
        <defs>
          <linearGradient id="l" x1="0" y1="0" x2="0.7" y2="1">
            <stop offset="0" stopColor="#7ba4e6" stopOpacity=".5" />
            <stop offset="1" stopColor="#7ba4e6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="r" x1="1" y1="0" x2="0.3" y2="1">
            <stop offset="0" stopColor="#7ba4e6" stopOpacity=".42" />
            <stop offset="1" stopColor="#7ba4e6" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 0L560 630L120 630Z" fill="url(#l)" />
        <path d="M1200 0L640 630L1080 630Z" fill="url(#r)" />
      </svg>
      {children}
    </div>
  );
}

/** No such game, or it couldn't be read: still a real picture, never an error. */
export function PlainPoster({ note }: { note?: string }) {
  return (
    <Night>
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", fontFamily: OG_ANTON, fontSize: 120 }}>Padel Loop</div>
        {note && <div style={{ display: "flex", fontSize: 50, marginTop: 18, color: OG.secondary }}>{note}</div>}
      </div>
    </Night>
  );
}

export function FloodlitPoster({
  kicker,
  title,
  when,
  sub,
  pill,
  tone = "ball",
  court,
  top,
  children,
}: {
  kicker: string; // "Competitive game"
  title: string;
  when?: string; // "Tonight 19:30"
  sub?: string;
  pill?: string; // "1 spot open"
  tone?: "ball" | "quiet" | "destructive";
  court?: ReactNode;
  top?: ReactNode; // above the title (a company line)
  children?: ReactNode; // in place of the pill (results)
}) {
  return (
    <Night>
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: children ? "40px 64px 40px" : "52px 64px 56px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontFamily: OG_ANTON, fontSize: 44 }}>Padel Loop</div>
            <div style={{ display: "flex", fontSize: 34, color: OG.secondary, marginTop: 4 }}>{kicker}</div>
          </div>
          {court}
        </div>
        {top}
        <div style={{ display: "flex", fontFamily: OG_ANTON, flexShrink: 0, fontSize: children ? 72 : title.length > 22 ? 84 : 104, lineHeight: 1.12, marginTop: children ? 8 : court ? 10 : 22, maxHeight: children ? 84 : title.length > 22 ? 190 : 118, overflow: "hidden" }}>{title}</div>
        {(when || sub) && (
          <div style={{ display: "flex", flexShrink: 0, fontSize: children ? 34 : 42, marginTop: children ? 2 : 10, gap: 18 }}>
            {when && <span>{when}</span>}
            {sub && <span style={{ color: OG.secondary }}>{sub}</span>}
          </div>
        )}
        {children ??
          (pill && (
            <div style={{ display: "flex", marginTop: "auto" }}>
              <div
                style={{
                  display: "flex",
                  background: tone === "ball" ? OG.ball : OG.pane,
                  color: tone === "ball" ? OG.night : tone === "destructive" ? OG.destructive : OG.label,
                  borderRadius: 999,
                  padding: "14px 40px",
                  fontSize: 46,
                }}
              >
                {pill}
              </div>
            </div>
          ))}
      </div>
    </Night>
  );
}

/** One line of a podium: the winner in yellow, the rest on glass. */
export function PosterRow({ first, lead, name, value }: { first: boolean; lead: string; name: string; value?: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        borderRadius: 24,
        padding: first ? "6px 28px" : "2px 28px",
        background: first ? OG.ball : OG.pane,
        color: first ? OG.night : OG.label,
        fontSize: first ? 44 : 36,
      }}
    >
      <span style={{ display: "flex", marginRight: 26 }}>{lead}</span>
      <span style={{ display: "flex", flex: 1 }}>{name}</span>
      {value && <span style={{ display: "flex", fontFamily: OG_ANTON }}>{value}</span>}
    </div>
  );
}
