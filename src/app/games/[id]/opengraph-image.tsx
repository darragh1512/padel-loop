import { ImageResponse } from "next/og";
import { FloodlitPoster, PlainPoster, PosterCourt, ogCacheHeaders } from "../../og-floodlit";
import { ogFonts } from "../../og-fonts";
import { getGameOrThrow } from "@/lib/data";
import { shareStateOf, shareWhen, spotsPhrase } from "./share-copy";
import { levelRangeLabel } from "@/lib/level";

// The picture shown when a game's link is shared, drawn per game.
//
// It has to read as a thumbnail: WhatsApp shows it around 300–400px wide, about a
// third of full size. So there are only the venue, the time and the spots, sized so
// the smallest text still clears about 12px once shrunk. The court shows how full
// the game is, the same way it does in the app.
//
// The look is shared with every other link (og-floodlit.tsx).

export const alt = "Padel Loop game";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Spots left is live data, so this must never be prerendered at build time.
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await getGameOrThrow(id).catch(() => undefined);

  // The game was deleted, or the read failed. A scraper that gets an error shows no
  // image at all, which looks like a broken site, so it always gets a real card, and
  // a failed read doesn't claim the game has gone.
  if (!game) {
    return new ImageResponse(<PlainPoster note={game === null ? "This game is no longer listed" : undefined} />, {
      ...size,
      headers: ogCacheHeaders,
      fonts: await ogFonts(),
    });
  }

  const state = shareStateOf(game);
  return new ImageResponse(
    (
      <FloodlitPoster
        kicker={`${game.isCompetitive ? "Competitive" : "Friendly"} game · ${levelRangeLabel(game.levelMin, game.levelMax)}`}
        title={game.venue}
        when={shareWhen(game)}
        pill={spotsPhrase(game)}
        tone={state === "open" ? "ball" : state === "cancelled" ? "destructive" : "quiet"}
        court={<PosterCourt taken={game.players.length + game.guestCount} places={game.maxPlayers === 2 ? 2 : 4} />}
      />
    ),
    // Spots left changes as people join and leave, so the cache is short. It
    // governs our own servers, not a preview a chat app has already saved.
    { ...size, headers: ogCacheHeaders, fonts: await ogFonts() },
  );
}
