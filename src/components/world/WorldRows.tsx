"use client";

// Rows Home and Discover share for the Social | Competitive split: a
// tournament, a league or ladder, a social night in the quiet "Also on"
// section, and the section heading itself. Plain list rows, so they take on
// whichever world they're shown in through its tokens.

import Link from "next/link";
import Icon from "@/components/ios/Icon";
import type { NightSummary } from "@/components/social/Ticket";
import type { TournamentSummary } from "@/app/world-data";
import { gameWhen } from "@/lib/when";
import type { World } from "@/lib/world";

function Row({ href, icon, title, sub, testId }: { href: string; icon: "trophy" | "level" | "people"; title: string; sub: string; testId?: string }) {
  return (
    <Link href={href} className="ios-row ios-link ios-press" style={{ padding: "10px 16px", gap: 12, minHeight: 56 }} data-testid={testId}>
      <span className="ios-sec">
        <Icon name={icon} size={20} />
      </span>
      <div className="ios-grow" style={{ minWidth: 0 }}>
        <div className="ios-bd ios-clip">{title}</div>
        <div className="ios-fn ios-sec ios-clip">{sub}</div>
      </div>
      <span className="ios-chev">
        <Icon name="chevron-right" size={13} />
      </span>
    </Link>
  );
}

const STAGE: Record<string, string> = { entry: "Entries open", groups: "Groups under way", knockout: "Knockout under way" };

export function TournamentRow({ t }: { t: TournamentSummary }) {
  const places = t.status === "entry" ? ` · ${t.pairsIn} of ${t.maxPairs} pairs` : "";
  return (
    <Row
      href={`/tournaments/${t.id}`}
      icon="trophy"
      title={t.name}
      sub={`${STAGE[t.status] ?? "Tournament"}${places} · ${gameWhen(t.startsAt)}, ${t.venueName}`}
      testId="tournament-row"
    />
  );
}

export function CompetitionRow({ kind, id, name, sub }: { kind: "league" | "ladder"; id: string; name: string; sub: string }) {
  return <Row href={`/${kind === "league" ? "leagues" : "ladders"}/${id}`} icon={kind === "league" ? "trophy" : "level"} title={name} sub={sub} testId={`${kind}-row`} />;
}

export function NightRow({ night }: { night: NightSummary }) {
  const open = night.maxPlayers - night.playersIn;
  const state = night.status === "live" ? `Live, round ${night.round}` : open > 0 ? `${open} ${open === 1 ? "place" : "places"} left` : "Full";
  return (
    <Row
      href={`/events/${night.id}`}
      icon="people"
      title={night.title}
      sub={`${night.format} · ${state} · ${gameWhen(night.startsAt)}, ${night.venueName}`}
      testId="night-row"
    />
  );
}

/** The heading for the other world, further down and quieter. */
export function AlsoOn({ world, children }: { world: World; children: React.ReactNode }) {
  return (
    <section className="sx-also" data-testid="also-on">
      <div className="sx-also-head">
        <h2>{world === "social" ? "Also on: competitive" : "Also on: friendly games and social nights"}</h2>
      </div>
      {children}
    </section>
  );
}
