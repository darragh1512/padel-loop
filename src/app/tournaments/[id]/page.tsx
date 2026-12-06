// A tournament's page (/tournaments/3): entries and waiting list, groups, the
// bracket and score entry. Anyone with the link can follow it.

import type { Metadata } from "next";
import { getTournament } from "../../tournaments";
import TournamentScreen from "./tournament-screen";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const d = await getTournament(id).catch(() => null);
  if (!d) return { title: "Tournament · Padel Loop" };
  const t = d.tournament;
  const description = `${t.format === "knockout" ? "Knockout" : "Groups then knockout"} for pairs at ${t.venueName}. Follow the draw and scores on Padel Loop.`;
  return {
    title: `${t.name} · Padel Loop`,
    description,
    openGraph: { title: t.name, description, type: "website", url: `/tournaments/${t.id}`, siteName: "Padel Loop", locale: "en_IE" },
  };
}

export default async function TournamentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TournamentScreen id={id} />;
}
