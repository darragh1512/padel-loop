// The Social look for link previews: a ticket taped to the court wall, the
// same as a ticket in the app's list. Used by a friendly game's preview and a
// social night's. Shapes and colours only, in the Peña palette (papel, lima,
// tinta, naranja, pista) and the app's two Social faces: Archivo Black for the
// title and ADMIT number, Space Mono for everything else (og-fonts.ts; pass
// ogFonts() to the ImageResponse).
//
// Read at thumbnail size (WhatsApp shows it about a third of full size): the
// title, the time and the spots are big; everything else is decoration.

import type { ReactNode } from "react";
import { OG_MONO, OG_POSTER } from "./og-fonts";

export const PENA = {
  papel: "#f3e9d2",
  lima: "#d8e24a",
  tinta: "#191407",
  naranja: "#ff5a1f",
  pista: "#1c5bbf",
  pistaDeep: "#14459a",
} as const;

export function TicketPoster({
  no,
  admit,
  stub = "naranja",
  band,
  title,
  sub,
  chip,
  court,
  top,
  children,
}: {
  no: string; // "Nº 0412"
  admit: number | string;
  stub?: "naranja" | "lima";
  band: [string, string]; // ["TONIGHT 19:30", "MON 7 DEC"]
  title: string;
  sub: string;
  chip: string; // "1 SPOT OPEN"
  court?: ReactNode;
  top?: ReactNode; // above the title (a company line)
  children?: ReactNode; // in place of the chip row (results)
}) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: PENA.pista, position: "relative", fontFamily: OG_MONO }}>
      {/* The wall: a court painted from above, lines worn into the paint. */}
      <svg width="1200" height="630" viewBox="0 0 200 105" preserveAspectRatio="none" style={{ position: "absolute", left: 0, top: 0 }}>
        <rect width="200" height="105" fill={PENA.pista} />
        <path d="M25 0V105M175 0V105M25 52.5H175M100 0V105" fill="none" stroke={PENA.papel} strokeOpacity=".22" strokeWidth=".9" />
      </svg>
      <div
        style={{
          display: "flex",
          width: 1080,
          height: 500,
          transform: "rotate(-1.2deg)",
          boxShadow: `14px 14px 0 rgba(25,20,7,0.55)`,
          borderRadius: 10,
        }}
      >
        {/* The stub */}
        <div
          style={{
            width: 170,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "30px 0 34px",
            background: stub === "lima" ? PENA.lima : PENA.naranja,
            color: PENA.tinta,
            borderRadius: "10px 0 0 10px",
            borderRight: `5px dashed ${PENA.tinta}`,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", fontSize: 26, fontWeight: 700, letterSpacing: 4 }}>
            <span>ADMIT</span>
            <span style={{ fontFamily: OG_POSTER, fontWeight: 400, fontSize: 88, lineHeight: 1, letterSpacing: 0 }}>{String(admit)}</span>
          </div>
          <div style={{ display: "flex", fontSize: 30, fontWeight: 700, transform: "rotate(-90deg)", width: 200, justifyContent: "center", marginBottom: 70 }}>{no}</div>
        </div>
        {/* The body */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", background: PENA.papel, color: PENA.tinta, borderRadius: "0 10px 10px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: PENA.tinta, color: PENA.papel, padding: "16px 36px", fontSize: 32, fontWeight: 700, letterSpacing: 1, borderRadius: "0 10px 0 0" }}>
            <span style={{ color: PENA.lima }}>{band[0]}</span>
            <span>{band[1]}</span>
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "24px 36px 30px" }}>
            {top}
            <div style={{ display: "flex", justifyContent: "space-between", gap: 24 }}>
              <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                <div style={{ display: "flex", fontFamily: OG_POSTER, fontSize: 66, lineHeight: 1.04, fontWeight: 400, textTransform: "uppercase", maxHeight: 140, overflow: "hidden", letterSpacing: -0.5 }}>{title}</div>
                <div style={{ display: "flex", fontSize: 28, marginTop: 12, color: "#564f40", letterSpacing: 0 }}>{sub}</div>
              </div>
              {court}
            </div>
            {children ?? (
              <div style={{ display: "flex", marginTop: "auto" }}>
                <div style={{ display: "flex", background: PENA.lima, color: PENA.tinta, border: `4px solid ${PENA.tinta}`, boxShadow: `6px 6px 0 ${PENA.tinta}`, borderRadius: 999, padding: "12px 34px", fontSize: 40, fontWeight: 700, letterSpacing: 0 }}>
                  {chip}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The mini court in the poster: taken spots filled, open ones as rings. */
export function PosterCourt({ taken, places }: { taken: number; places: number }) {
  const spots: [number, number][] = places === 2 ? [[62, 50], [138, 50]] : [[62, 27], [62, 73], [138, 27], [138, 73]];
  return (
    <svg width="240" height="120" viewBox="0 0 200 100">
      <rect width="200" height="100" rx="8" fill={PENA.pista} stroke={PENA.tinta} strokeWidth="4" />
      <path d="M30.5 0V100M169.5 0V100M30.5 50H169.5" fill="none" stroke="#fff" strokeOpacity=".78" strokeWidth="1.5" />
      <path d="M100 0V100" stroke="#fff" strokeWidth="2.6" />
      {spots.map(([x, y], i) => (i < taken ? <circle key={i} cx={x} cy={y} r="13" fill="#fff" /> : <circle key={i} cx={x} cy={y} r="11.6" fill="none" stroke="#fff" strokeWidth="2.6" />))}
    </svg>
  );
}
