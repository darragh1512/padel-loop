// A padel venue's page (/venues/house-of-padel): where it is, its courts, its
// website, and the open games coming up there. Shareable: the link opens for
// anyone, signed in or not, with a preview card (opengraph-image.tsx).

import { EmptyCourt } from "@/components/ios/MessageCard";
import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import GameRow from "@/components/ios/GameRow";
import Icon from "@/components/ios/Icon";
import PageTitle from "@/components/ios/PageTitle";
import { getUpcomingGamesAtVenue } from "@/lib/data";
import { slotsLeft } from "@/lib/types";
import { courtsText, directionsUrl, getVenue } from "../../venues";
import ShareVenue from "./share-venue";

// Open games change by the minute.
export const dynamic = "force-dynamic";

const loadVenue = cache(getVenue);

const settingWord = { indoor: "Indoor", outdoor: "Outdoor", covered: "Covered", mixed: "Indoor and outdoor" } as const;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const venue = await loadVenue(slug);
  if (!venue) return { title: "Venue not found · Padel Loop" };
  const title = `Padel at ${venue.name}`;
  const description = `${courtsText(venue)} in ${venue.area}. See open games and join in on Padel Loop.`;
  return {
    title: `${venue.name} · Padel Loop`,
    description,
    alternates: { canonical: `/venues/${venue.slug}` },
    openGraph: { title, description, type: "website", url: `/venues/${venue.slug}`, siteName: "Padel Loop", locale: "en_IE" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function VenuePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const venue = await loadVenue(slug);
  if (!venue) notFound();
  // A failed games read still shows the venue, with a note instead of the list.
  const games = await getUpcomingGamesAtVenue(venue.id).catch(() => null);
  const open = games?.filter((g) => slotsLeft(g) > 0 && !g.isManuallyClosed) ?? null;

  return (
    <main className="ios">
      <PageTitle title={venue.name} fallback="/discover" right={<ShareVenue slug={venue.slug} name={venue.name} />} />
      <div className="ios-sh ios-sec" style={{ padding: "2px 20px 0" }}>
        {venue.area} · {courtsText(venue)}
      </div>

      {/* No photos yet: the court drawing stands in, so the page never looks broken. */}
      <div className="ios-venue-hero" role="img" aria-label={`${venue.name}: photo coming soon`}>
        <svg viewBox="0 0 200 100" aria-hidden>
          <rect width="200" height="100" rx="10" className="ios-venue-court" />
          <path d="M30.5 0V100M169.5 0V100M30.5 50H169.5" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1.4" />
          <path d="M100 0V100" stroke="#fff" strokeWidth="2.4" />
        </svg>
        <span className="ios-venue-hero-note ios-fn">Photo coming soon</span>
      </div>

      <div className="ios-list" style={{ marginTop: 16 }}>
        <div className="ios-row" style={{ padding: "10px 16px", alignItems: "flex-start" }}>
          <span className="ios-sec" style={{ paddingTop: 2 }}>
            <Icon name="pin" size={18} />
          </span>
          <div className="ios-grow">
            <div className="ios-bd">{venue.address}</div>
            <a href={directionsUrl(venue)} target="_blank" rel="noopener noreferrer" className="ios-sh ios-acc ios-md ios-link">
              Directions
            </a>
          </div>
        </div>
        <div className="ios-row" style={{ padding: "10px 16px" }}>
          <span className="ios-sec">
            <Icon name="court" size={18} />
          </span>
          <div className="ios-grow">
            <div className="ios-bd">{venue.courts} {venue.courts === 1 ? "Court" : "Courts"}</div>
            <div className="ios-fn ios-sec">
              {settingWord[venue.setting]}
              {venue.membersOnly ? " · Members only: check with the club before you book" : ""}
            </div>
          </div>
        </div>
        {venue.website && (
          <a href={venue.website} target="_blank" rel="noopener noreferrer" className="ios-row ios-link" style={{ padding: "10px 16px" }}>
            <span className="ios-sec">
              <Icon name="info" size={18} />
            </span>
            <div className="ios-grow">
              <div className="ios-bd">Website and Booking</div>
              <div className="ios-fn ios-sec ios-clip">{venue.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</div>
            </div>
            <span className="ios-chev">
              <Icon name="chevron-right" size={13} />
            </span>
          </a>
        )}
      </div>

      <section style={{ marginTop: 18 }}>
        <div className="ios-sect">
          <h2 className="ios-t3">Open Games Here</h2>
          {open && open.length > 0 && <div className="ios-fn ios-sec">{open.length}</div>}
        </div>
        {open == null ? (
          <div className="ios-card ios-sh ios-sec" style={{ padding: 16 }} role="alert">
            Couldn’t load the games here. Check your connection and try again.
          </div>
        ) : open.length > 0 ? (
          <div className="ios-list">
            {open.map((game) => (
              <GameRow key={game.id} game={game} />
            ))}
          </div>
        ) : (
          <div className="ios-card" style={{ padding: 16 }}>
            <EmptyCourt />
            <div className="ios-hl">No Open Games Yet</div>
            <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>
              Post one here and players nearby will see it on Discover.
            </div>
            <div style={{ display: "flex", marginTop: 12 }}>
              <Link href="/create" className="ios-pill ios-press">
                <Icon name="plus" size={15} />
                New Game
              </Link>
            </div>
          </div>
        )}
      </section>

      <p className="ios-fn ios-sec" style={{ padding: "14px 32px 24px" }}>
        Details come from public listings. Something wrong?{" "}
        <Link href="/support" className="ios-acc ios-link">
          Let us know
        </Link>
        .
      </p>
      <BottomNav />
    </main>
  );
}
