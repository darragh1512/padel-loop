import { ImageResponse } from "next/og";
import { ogFonts } from "../../og-fonts";
import { LOGO_MAX_BYTES, corporateLine } from "@/lib/formats/corporate";
import { FORMAT_NAME, getEvent, leaderboard } from "../../events";
import { PENA, TicketPoster } from "../../og-ticket";
import { ticketBand, ticketNo } from "@/lib/world";

// The picture shown when a social night's link is shared, in the Social look
// (og-ticket.tsx): a ticket on the court wall with the night's name, and its
// top three once it's finished. A company night carries the company's name
// and logo on top. Readable at WhatsApp thumbnail size.

export const alt = "Social night results on Padel Loop";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

const SURROUND = "#0b4a82";

/** A company logo as a data URL for the picture, or null. Only from our own
 *  storage, only PNG or JPEG (the picture maker can't draw WebP), at most
 *  5 MB, and given up after 3 seconds: the picture is drawn without it. */
async function logoData(url: string | null): Promise<string | null> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !base || !url.startsWith(`${base.replace(/\/$/, "")}/storage/v1/object/public/event-logos/`)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!res.ok || !["image/png", "image/jpeg"].includes(type)) return null;
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength > LOGO_MAX_BYTES) return null;
    return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getEvent(id).catch(() => null);
  const headers = { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" };

  if (!detail) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: SURROUND, color: "#fff", fontSize: 88, fontWeight: 700 }}>
          Padel Loop
        </div>
      ),
      { ...size, headers },
    );
  }

  const { event } = detail;
  const names = new Map(detail.players.map((p) => [p.id, p.name]));
  const top = event.status === "finished" ? leaderboard(detail).filter((r) => r.played > 0).slice(0, 3) : [];
  const logo = event.company ? await logoData(event.company.logoUrl) : null;

  const [day, time, date] = ticketBand(event.startsAt, new Date());
  const stage = event.status === "finished" ? "RESULTS" : event.status === "live" ? `LIVE · ROUND ${event.currentRound}` : `${day} ${time}`;
  const placesLeft = event.maxPlayers - detail.players.filter((p) => p.status === "in").length;
  // A social night is always Social: the poster, with the company on top for a
  // team night and the top three once it's finished.
  return new ImageResponse(
    (
      <TicketPoster
        no={ticketNo(event.id)}
        admit={event.maxPlayers}
        stub="lima"
        band={[stage, date]}
        title={event.title}
        sub={`${FORMAT_NAME[event.format]} at ${event.venueName}${event.playType === "competitive" ? " · levels count" : ""}`.slice(0, 60)}
        chip={event.status === "live" ? "LIVE SCORES" : placesLeft > 0 ? `${placesLeft} ${placesLeft === 1 ? "PLACE" : "PLACES"} LEFT` : "FULL"}
        top={
          event.company ? (
            <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 14 }}>
              {logo && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 72, height: 72, borderRadius: 14, background: "#fff", border: `3px solid ${PENA.tinta}`, padding: 6 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
                  <img src={logo} width={58} height={58} style={{ objectFit: "contain" }} />
                </div>
              )}
              <span style={{ display: "flex", fontSize: 24, fontWeight: 700 }}>{corporateLine(event.company.name.slice(0, 40))}</span>
            </div>
          ) : undefined
        }
      >
        {top.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: "auto" }}>
            {top.map((r) => (
              <div
                key={r.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  borderRadius: 8,
                  padding: r.rank === 1 ? "8px 20px" : "4px 20px",
                  background: r.rank === 1 ? PENA.lima : "rgba(25,20,7,0.07)",
                  border: r.rank === 1 ? `4px solid ${PENA.tinta}` : "4px solid transparent",
                  fontSize: r.rank === 1 ? 40 : 32,
                  fontWeight: 700,
                }}
              >
                <span style={{ width: 56 }}>{r.rank}</span>
                <span style={{ flex: 1 }}>{(names.get(r.id) ?? "Player").slice(0, 24)}</span>
                <span>{`${r.pointsFor} PTS`}</span>
              </div>
            ))}
          </div>
        ) : undefined}
      </TicketPoster>
    ),
    { ...size, headers, fonts: await ogFonts() },
  );
}
