// A social night's page (/events/12): the courts this round, score entry, the
// live leaderboard and, once it's over, the results card. Shareable: anyone
// with the link can watch the scores, signed in or not, and the link shows a
// preview card (opengraph-image.tsx).

import type { Metadata } from "next";
import { corporateLine } from "@/lib/formats/corporate";
import { FORMAT_NAME, getEvent } from "../../events";
import EventScreen from "./event-screen";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const detail = await getEvent(id).catch(() => null);
  if (!detail) return { title: "Social night · Padel Loop" };
  const { event, players } = detail;
  const title = event.status === "finished" ? `${event.title}: results` : event.title;
  const description = event.company
    ? `${corporateLine(event.company.name)}. ${FORMAT_NAME[event.format]} at ${event.venueName}, ${players.length} players.`
    : `${FORMAT_NAME[event.format]} at ${event.venueName}, ${players.length} players. Live scores on Padel Loop.`;
  return {
    title: `${event.title} · Padel Loop`,
    description,
    openGraph: { title, description, type: "website", url: `/events/${event.id}`, siteName: "Padel Loop", locale: "en_IE" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EventScreen id={id} />;
}
