import { ImageResponse } from "next/og";
import { FloodlitPoster, PlainPoster, PosterRow, ogCacheHeaders } from "../../og-floodlit";
import { ogFonts } from "../../og-fonts";
import { getTournament } from "../../tournaments";

// The picture shown when a tournament's link is shared: the winners once the
// final is played (and the runners-up), otherwise the name, venue and how many
// pairs are in. The look is in og-floodlit.tsx.

export const alt = "Tournament on Padel Loop";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getTournament(id).catch(() => null);

  if (!detail) {
    return new ImageResponse(<PlainPoster />, { ...size, headers: ogCacheHeaders, fonts: await ogFonts() });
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
      <FloodlitPoster kicker="Tournament" title={t.name} sub={t.venueName.slice(0, 40)} pill={badge} tone={t.status === "cancelled" ? "destructive" : "ball"}>
        {winner ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: "auto" }}>
            <PosterRow first lead="Winners" name={name(winner).slice(0, 30)} />
            {runnerUp && <PosterRow first={false} lead="Runners-up" name={name(runnerUp).slice(0, 34)} />}
          </div>
        ) : undefined}
      </FloodlitPoster>
    ),
    { ...size, headers: ogCacheHeaders, fonts: await ogFonts() },
  );
}
