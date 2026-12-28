"use client";

// List rows for a tournament, a league or ladder, and a social night, shared
// by Home, Discover and Compete.

import Link from "next/link";
import Icon from "@/components/ios/Icon";
import type { NightSummary, TournamentSummary } from "@/app/world-data";
import { gameWhen } from "@/lib/when";

function Row({ href, icon, title, sub, testId }: { href: string; icon: "trophy" | "level" | "people" | "medal"; title: string; sub: string; testId?: string }) {
  return (
    <Link href={href} className="ios-row ios-link ios-press" style={{ padding: "10px 16px", gap: 12, minHeight: 60, "--ios-inset": "62px" } as React.CSSProperties} data-testid={testId}>
      <span className="ios-row-badge">
        <Icon name={icon} size={18} />
      </span>
      <div className="ios-grow" style={{ minWidth: 0 }}>
        <div className="ios-hl ios-clip">{title}</div>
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
      icon="medal"
      title={t.name}
      sub={`${STAGE[t.status] ?? "Tournament"}${places} · ${gameWhen(t.startsAt)}, ${t.venueName}`}
      testId="tournament-row"
    />
  );
}

const ICON = { league: "trophy", ladder: "level", tournament: "medal" } as const;

export function CompetitionRow({ kind, id, name, sub }: { kind: "league" | "ladder" | "tournament"; id: string; name: string; sub: string }) {
  return <Row href={`/${kind}s/${id}`} icon={ICON[kind]} title={name} sub={sub} testId={`${kind}-row`} />;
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
