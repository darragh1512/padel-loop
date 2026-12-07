import { ImageResponse } from "next/og";
import { OG_ANTON, OG_BODY, ogFonts } from "../../og-fonts";
import { getTournament } from "../../tournaments";

// The picture shown when a tournament's link is shared: the winners once the
// final is played (and the runners-up), otherwise the name, venue and how many
// pairs are in. Built like the social night card: the court from above in
// court blue.

export const alt = "Tournament on Padel Loop";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

const SURROUND = "#0b4a82";
const COURT = "#1262a8";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getTournament(id).catch(() => null);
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

  const t = detail.tournament;
  const name = (eid: string | null) => detail.entries.find((e) => e.id === eid)?.name ?? "";
  const ko = detail.matches.filter((m) => m.stage === "knockout");
  const lastRound = ko.length ? Math.max(...ko.map((m) => m.round)) : 0;
  const final = t.status === "finished" ? ko.find((m) => m.round === lastRound) : undefined;
  const winner = final?.winner ?? null;
  const runnerUp = final ? (final.winner === final.entry1 ? final.entry2 : final.entry1) : null;
  const pairsIn = detail.entries.filter((e) => e.status === "in").length;
  const badge =
    t.status === "entry" ? `${pairsIn} of ${t.maxPairs} pairs in` : t.status === "cancelled" ? "Cancelled" : t.status === "groups" ? "Group stage live" : "Knockout live";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: COURT, position: "relative", color: "#fff", fontFamily: OG_BODY }}>
        <svg width="1200" height="630" viewBox="0 0 200 100" preserveAspectRatio="none" style={{ position: "absolute", left: 0, top: 0 }}>
          <path d="M30.5 0V100M169.5 0V100M30.5 50H169.5" fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth=".6" />
          <path d="M100 0V100" stroke="#fff" strokeOpacity=".45" strokeWidth="1" />
        </svg>
        <div style={{ display: "flex", flexDirection: "column", padding: "56px 72px", width: "100%" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 34, fontWeight: 600, opacity: 0.9 }}>
            <span>Padel Loop</span>
            <span>{t.venueName.slice(0, 40)}</span>
          </div>
          <div style={{ display: "flex", fontFamily: OG_ANTON, fontSize: 92, fontWeight: 400, lineHeight: 1.04, textTransform: "uppercase", marginTop: 18, maxHeight: 195, overflow: "hidden" }}>
            {t.name}
          </div>
          {winner ? (
            <div style={{ display: "flex", flexDirection: "column", marginTop: 26, gap: 14 }}>
              <div style={{ display: "flex", alignItems: "center", borderRadius: 28, padding: "16px 28px", background: "#fff", color: COURT, fontSize: 50, fontWeight: 700 }}>
                <span style={{ width: 230 }}>Winners</span>
                <span style={{ flex: 1 }}>{name(winner).slice(0, 30)}</span>
              </div>
              {runnerUp && (
                <div style={{ display: "flex", alignItems: "center", borderRadius: 28, padding: "10px 28px", background: "rgba(255,255,255,0.16)", fontSize: 38, fontWeight: 700 }}>
                  <span style={{ width: 230 }}>Runners-up</span>
                  <span style={{ flex: 1 }}>{name(runnerUp).slice(0, 34)}</span>
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: "flex", marginTop: 40 }}>
              <div style={{ display: "flex", background: "#fff", color: COURT, borderRadius: 999, padding: "16px 40px", fontSize: 46, fontWeight: 700 }}>{badge}</div>
            </div>
          )}
        </div>
      </div>
    ),
    { ...size, headers, fonts: await ogFonts() },
  );
}
