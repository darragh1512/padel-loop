import { ImageResponse } from "next/og";
import { LOGO_MAX_BYTES, corporateLine } from "@/lib/formats/corporate";
import { FORMAT_NAME, getEvent, leaderboard } from "../../events";

// The picture shown when a social night's link is shared: the results card
// once it's finished (top three and their points), otherwise the night's name
// with "Live scores". Readable at WhatsApp thumbnail size; built like the
// venue card, with the court from above in court blue.

export const alt = "Social night results on Padel Loop";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

const SURROUND = "#0b4a82";
const COURT = "#1262a8";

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

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: COURT, position: "relative", color: "#fff" }}>
        <svg width="1200" height="630" viewBox="0 0 200 100" preserveAspectRatio="none" style={{ position: "absolute", left: 0, top: 0 }}>
          <path d="M30.5 0V100M169.5 0V100M30.5 50H169.5" fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth=".6" />
          <path d="M100 0V100" stroke="#fff" strokeOpacity=".45" strokeWidth="1" />
        </svg>
        <div style={{ display: "flex", flexDirection: "column", padding: "56px 72px", width: "100%" }}>
          {event.company ? (
            <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
              {logo && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 96, height: 96, borderRadius: 22, background: "#fff", padding: 10 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
                  <img src={logo} width={76} height={76} style={{ objectFit: "contain" }} />
                </div>
              )}
              <div style={{ display: "flex", flexDirection: "column", fontSize: 34, fontWeight: 600 }}>
                <span>{corporateLine(event.company.name.slice(0, 40))}</span>
                <span style={{ fontSize: 28, opacity: 0.8 }}>{`${FORMAT_NAME[event.format]} at ${event.venueName}`.slice(0, 60)}</span>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 34, fontWeight: 600, opacity: 0.9 }}>
              <span>Padel Loop</span>
              <span>{`${FORMAT_NAME[event.format]} at ${event.venueName}`.slice(0, 48)}</span>
            </div>
          )}
          <div style={{ display: "flex", fontSize: 76, fontWeight: 700, lineHeight: 1.05, marginTop: 18, maxHeight: 165, overflow: "hidden" }}>
            {event.title}
          </div>
          {top.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", marginTop: 26, gap: 14 }}>
              {top.map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    borderRadius: 28,
                    padding: r.rank === 1 ? "16px 28px" : "10px 28px",
                    background: r.rank === 1 ? "#fff" : "rgba(255,255,255,0.16)",
                    color: r.rank === 1 ? COURT : "#fff",
                    fontSize: r.rank === 1 ? 50 : 38,
                    fontWeight: 700,
                  }}
                >
                  <span style={{ width: 70 }}>{r.rank}</span>
                  <span style={{ flex: 1 }}>{(names.get(r.id) ?? "Player").slice(0, 24)}</span>
                  <span>{`${r.pointsFor} pts`}</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ display: "flex", marginTop: 40 }}>
              <div style={{ display: "flex", background: "#fff", color: COURT, borderRadius: 999, padding: "16px 40px", fontSize: 46, fontWeight: 700 }}>
                {event.status === "live" ? `Live: round ${event.currentRound}` : `${detail.players.length} players`}
              </div>
            </div>
          )}
        </div>
      </div>
    ),
    { ...size, headers },
  );
}
