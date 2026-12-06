import { ImageResponse } from "next/og";
import { getUpcomingGamesAtVenue } from "@/lib/data";
import { slotsLeft } from "@/lib/types";
import { courtsText, getVenue } from "../../venues";

// The picture shown when a venue's link is shared. Built like the game card
// (opengraph-image.tsx under games/[id]): readable at WhatsApp thumbnail size,
// default fonts, light-mode colours from ios.css.

export const alt = "Padel venue on Padel Loop";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

const SURROUND = "#0b4a82";
const COURT = "#1262a8";
const CARD = "#ffffff";
const LABEL = "#000000";
const SECONDARY = "#60606a";
const FILL = "#e5e5ea";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const venue = await getVenue(slug).catch(() => null);

  if (!venue) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: SURROUND, color: "#fff", fontSize: 88, fontWeight: 700 }}>
          Padel Loop
        </div>
      ),
      { ...size, headers: cacheHeaders() },
    );
  }

  const games = await getUpcomingGamesAtVenue(venue.id).catch(() => []);
  const open = games.filter((g) => slotsLeft(g) > 0 && !g.isManuallyClosed).length;
  const pill = open === 0 ? "Post the first game" : `${open} open game${open === 1 ? "" : "s"}`;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: SURROUND, padding: 56 }}>
        <div style={{ width: 1000, display: "flex", flexDirection: "column", background: CARD, borderRadius: 48, padding: "48px 56px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", fontSize: 40, fontWeight: 600, color: COURT }}>Padel Loop</div>
            <svg width="240" height="120" viewBox="0 0 200 100">
              <rect width="200" height="100" rx="9" fill={COURT} />
              <path d="M30.5 0V100M169.5 0V100M30.5 50H169.5" fill="none" stroke="#fff" strokeOpacity=".78" strokeWidth="1.5" />
              <path d="M100 0V100" stroke="#fff" strokeWidth="2.6" />
            </svg>
          </div>
          <div style={{ display: "flex", fontSize: 80, lineHeight: 1.06, fontWeight: 700, color: LABEL, marginTop: 16, maxHeight: 172, overflow: "hidden" }}>
            {venue.name}
          </div>
          <div style={{ display: "flex", fontSize: 44, color: SECONDARY, marginTop: 12 }}>
            {`${venue.area} · ${courtsText(venue)}`}
          </div>
          <div style={{ display: "flex", marginTop: 28 }}>
            <div
              style={{
                display: "flex",
                background: open > 0 ? COURT : FILL,
                color: open > 0 ? "#fff" : LABEL,
                borderRadius: 999,
                padding: "14px 36px",
                fontSize: 44,
                fontWeight: 600,
              }}
            >
              {pill}
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size, headers: cacheHeaders() },
  );
}

function cacheHeaders(): Record<string, string> {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" };
}
