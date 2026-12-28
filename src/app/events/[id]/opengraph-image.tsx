import { ImageResponse } from "next/og";
import { FloodlitPoster, PlainPoster, PosterRow, ogCacheHeaders } from "../../og-floodlit";
import { ogFonts } from "../../og-fonts";
import { LOGO_MAX_BYTES, corporateLine } from "@/lib/formats/corporate";
import { FORMAT_NAME, getEvent, leaderboard } from "../../events";
import { shareBand } from "@/lib/share-band";

// The picture shown when a social night's link is shared (og-floodlit.tsx):
// the night's name and places left, and its top three once it's finished. A
// company night carries the company's name and logo on top.

export const alt = "Social night results on Padel Loop";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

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

/** "FRI 25 DEC" as "Fri 25 Dec". */
const words = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getEvent(id).catch(() => null);

  if (!detail) {
    return new ImageResponse(<PlainPoster />, { ...size, headers: ogCacheHeaders, fonts: await ogFonts() });
  }

  const { event } = detail;
  const names = new Map(detail.players.map((p) => [p.id, p.name]));
  const top = event.status === "finished" ? leaderboard(detail).filter((r) => r.played > 0).slice(0, 3) : [];
  const logo = event.company ? await logoData(event.company.logoUrl) : null;

  const [day, time, date] = shareBand(event.startsAt, new Date());
  const placesLeft = event.maxPlayers - detail.players.filter((p) => p.status === "in").length;
  const live = event.status === "live";
  const when = event.status === "finished" ? "Results" : live ? `Live, round ${event.currentRound}` : `${words(day)} ${time}`;
  return new ImageResponse(
    (
      <FloodlitPoster
        kicker={`${FORMAT_NAME[event.format]}${event.playType === "competitive" ? " · levels count" : ""}`}
        title={event.title}
        when={when}
        sub={`${event.venueName.slice(0, 30)}${live ? "" : `, ${words(date)}`}`}
        pill={event.status === "cancelled" ? "Cancelled" : live ? "Live scores" : placesLeft > 0 ? `${placesLeft} ${placesLeft === 1 ? "place" : "places"} left` : "Full"}
        tone={event.status === "cancelled" ? "destructive" : live || placesLeft > 0 ? "ball" : "quiet"}
        top={
          event.company ? (
            <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 16 }}>
              {logo && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 72, height: 72, borderRadius: 14, background: "#fff", padding: 6 }}>
                  {/* eslint-disable-next-line jsx-a11y/alt-text */}
                  <img src={logo} width={58} height={58} style={{ objectFit: "contain" }} />
                </div>
              )}
              <span style={{ display: "flex", fontSize: 32 }}>{corporateLine(event.company.name.slice(0, 40))}</span>
            </div>
          ) : undefined
        }
      >
        {top.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: "auto" }}>
            {top.map((r) => (
              <PosterRow key={r.id} first={r.rank === 1} lead={String(r.rank)} name={(names.get(r.id) ?? "Player").slice(0, 24)} value={`${r.pointsFor} pts`} />
            ))}
          </div>
        ) : undefined}
      </FloodlitPoster>
    ),
    { ...size, headers: ogCacheHeaders, fonts: await ogFonts() },
  );
}
