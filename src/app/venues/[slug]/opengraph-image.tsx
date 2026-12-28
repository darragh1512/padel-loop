import { ImageResponse } from "next/og";
import { FloodlitPoster, PlainPoster, PosterCourt, ogCacheHeaders } from "../../og-floodlit";
import { ogFonts } from "../../og-fonts";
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

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const venue = await getVenue(slug).catch(() => null);

  if (!venue) {
    return new ImageResponse(<PlainPoster />, { ...size, headers: ogCacheHeaders, fonts: await ogFonts() });
  }

  const games = await getUpcomingGamesAtVenue(venue.id).catch(() => []);
  const open = games.filter((g) => slotsLeft(g) > 0 && !g.isManuallyClosed).length;
  const pill = open === 0 ? "Post the first game" : `${open} open game${open === 1 ? "" : "s"}`;

  return new ImageResponse(
    <FloodlitPoster kicker="Padel club" title={venue.name} sub={`${venue.area} · ${courtsText(venue)}`} pill={pill} tone={open > 0 ? "ball" : "quiet"} court={<PosterCourt empty />} />,
    { ...size, headers: ogCacheHeaders, fonts: await ogFonts() },
  );
}
