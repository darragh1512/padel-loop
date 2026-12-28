"use client";

// Compete: a tab of its own for everything beyond a single game. Four tiles
// jump to (or start) tournaments, leagues, ladders and social nights, then
// what's open to enter and what you're in. Before 28 December 2026 these were
// reached through Profile, then Settings.
//
// Each part is a separate database change, so each copes on its own with not
// being switched on yet, or failing to load, without taking the page with it.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import { CompetitionRow, NightRow, TournamentRow } from "@/components/CompetitionRows";
import Icon, { type IconName } from "@/components/ios/Icon";
import MessageCard, { TryAgain } from "@/components/ios/MessageCard";
import NewMenu from "@/components/NewMenu";
import { getSignedInUser } from "@/lib/session";
import { NotSwitchedOn, getMyCompetitions, type MyCompetitions } from "../leagues";
import { getMyTournaments, type Tournament } from "../tournaments";
import { getActiveTournaments, getUpcomingNights, type NightSummary, type TournamentSummary } from "../world-data";

type CompeteData = {
  userId: string | null;
  comps: MyCompetitions | "off" | "error";
  open: TournamentSummary[];
  mine: Tournament[]; // mine that aren't in the open list: finished ones
  nights: NightSummary[];
};
let last: CompeteData | null = null; // shown at once on coming back, then refreshed

function Tile({ href, icon, label, count }: { href: string; icon: IconName; label: string; count: string }) {
  return (
    <a href={href} className="ios-tile ios-link ios-press">
      <span className="ios-row-badge">
        <Icon name={icon} size={20} />
      </span>
      <span className="ios-hl">{label}</span>
      <span className="ios-fn ios-sec">{count}</span>
    </a>
  );
}

function Section({ id, title, more, children }: { id: string; title: string; more?: { href: string; label: string; name?: string }; children: React.ReactNode }) {
  return (
    <section id={id} className="ios-anchor" style={{ marginTop: 22 }}>
      <div className="ios-sect">
        <h2 className="ios-t3">{title}</h2>
        {more && (
          <Link href={more.href} aria-label={more.name} className="ios-cl ios-acc ios-md ios-link">
            {more.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function StartCard({ body, href, label }: { body: string; href: string; label: string }) {
  return (
    <div className="ios-card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14 }}>
      <div className="ios-sh ios-sec ios-grow">{body}</div>
      <Link href={href} className="ios-pill-tint ios-press ios-link" style={{ display: "inline-flex", alignItems: "center" }}>
        {label}
      </Link>
    </div>
  );
}

const DONE: Partial<Record<Tournament["status"], string>> = { finished: "Finished", cancelled: "Cancelled" };

export default function CompetePage() {
  const [data, setData] = useState<CompeteData | null>(last);

  const load = useCallback(async () => {
    const { data: auth } = await getSignedInUser();
    const uid = auth.user?.id ?? null;
    if (last && last.userId !== uid) {
      last = null; // someone else signed in on this phone
      setData(null);
    }
    const [comps, open, mine, nights] = await Promise.all([
      uid
        ? getMyCompetitions(uid).catch((e): "off" | "error" => (e instanceof NotSwitchedOn ? "off" : "error"))
        : Promise.resolve<MyCompetitions>({ leagues: [], ladders: [] }),
      getActiveTournaments().catch(() => [] as TournamentSummary[]),
      uid ? getMyTournaments(uid).catch(() => [] as Tournament[]) : Promise.resolve([] as Tournament[]),
      getUpcomingNights().catch(() => [] as NightSummary[]),
    ]);
    const openIds = new Set(open.map((t) => t.id));
    last = { userId: uid, comps, open, mine: mine.filter((t) => !openIds.has(t.id)), nights };
    setData(last);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    load();
  }, [load]);

  const comps = data && typeof data.comps === "object" ? data.comps : null;
  const youreIn = (count: number) => (count === 0 ? "Start one" : `You’re in ${count}`);
  const n = (count: number, one: string, none: string) => (count === 0 ? none : `${count} ${one}`);

  return (
    <main className="ios">
      <header className="ios-nav" style={{ paddingBottom: 6 }}>
        <h1 className="ios-lt">Compete</h1>
        <NewMenu className="ios-gcap-i ios-glass ios-press" style={{ color: "var(--ios-label)" }} />
      </header>

      {!data ? (
        <div aria-hidden style={{ marginTop: 10 }}>
          <div className="ios-skel" style={{ height: 216, margin: "0 16px" }} />
          <div className="ios-skel" style={{ height: 160, margin: "22px 16px 0" }} />
        </div>
      ) : (
        <>
          <div className="ios-tiles">
            <Tile href="#tournaments" icon="medal" label="Tournaments" count={n(data.open.length, "open or on now", "None open yet")} />
            <Tile href="#leagues" icon="trophy" label="Leagues" count={youreIn(comps?.leagues.length ?? 0)} />
            <Tile href="#ladders" icon="level" label="Ladders" count={youreIn(comps?.ladders.length ?? 0)} />
            <Tile href="#nights" icon="people" label="Social Nights" count={n(data.nights.length, "coming up", "None yet")} />
          </div>

          <div className="ios-list" style={{ marginTop: 12 }}>
            <Link href="/leaderboard" className="ios-row ios-link ios-press" style={{ padding: "10px 16px", minHeight: 60 }}>
              <span className="ios-row-badge">
                <Icon name="arrow-up" size={18} />
              </span>
              <span className="ios-grow">
                <span className="ios-hl" style={{ display: "block" }}>Leaderboard</span>
                <span className="ios-fn ios-sec">Every player, by level or wins</span>
              </span>
              <span className="ios-chev">
                <Icon name="chevron-right" size={13} />
              </span>
            </Link>
          </div>

          <Section id="tournaments" title="Tournaments" more={{ href: "/tournaments/new", label: "New", name: "New Tournament" }}>
            {data.open.length + data.mine.length > 0 ? (
              <div className="ios-list">
                {data.open.map((t) => (
                  <TournamentRow key={t.id} t={t} />
                ))}
                {data.mine.slice(0, 5).map((t) => (
                  <CompetitionRow key={t.id} kind="tournament" id={t.id} name={t.name} sub={[DONE[t.status], t.venueName].filter(Boolean).join(" · ")} />
                ))}
              </div>
            ) : (
              <StartCard body="Pairs, a draw and a winner. Set one up and share the link." href="/tournaments/new" label="Start One" />
            )}
          </Section>

          {data.comps === "error" && (
            <MessageCard alert title="Couldn’t Load Your Leagues" body="Check your connection and try again." action={<TryAgain onClick={load} />} />
          )}
          {data.comps === "off" && <MessageCard title="Leagues Aren’t Switched On Yet" body="Leagues and ladders start working once the database update is applied." />}
          {comps && (
            <>
              <Section id="leagues" title="Your Leagues" more={{ href: "/leagues/new", label: "New", name: "New League" }}>
                {comps.leagues.length > 0 ? (
                  <div className="ios-list">
                    {comps.leagues.map((l) => (
                      <CompetitionRow
                        key={l.id}
                        kind="league"
                        id={l.id}
                        name={l.name}
                        sub={`${l.playType === "friendly" ? "Friendly · " : ""}${l.mode === "pairs" ? "Fixed pairs" : "Individuals"} · ${l.weeks} weeks`}
                      />
                    ))}
                  </div>
                ) : (
                  <StartCard body="A few weeks with friends. Your confirmed matches fill in the table." href="/leagues/new" label="Start One" />
                )}
              </Section>
              <Section id="ladders" title="Your Ladders" more={{ href: "/leagues/new?kind=ladder", label: "New", name: "New Ladder" }}>
                {comps.ladders.length > 0 ? (
                  <div className="ios-list">
                    {comps.ladders.map((l) => (
                      <CompetitionRow
                        key={l.id}
                        kind="ladder"
                        id={l.id}
                        name={l.name}
                        sub={`${l.playType === "friendly" ? "Friendly · " : ""}${l.mode === "pairs" ? "Fixed pairs" : "Individuals"} · challenge up to 3 places`}
                      />
                    ))}
                  </div>
                ) : (
                  <StartCard body="Climb by challenging people above you." href="/leagues/new?kind=ladder" label="Start One" />
                )}
              </Section>
            </>
          )}

          <Section id="nights" title="Social Nights" more={{ href: "/events", label: "Your Nights" }}>
            {data.nights.length > 0 ? (
              <div className="ios-list">
                {data.nights.map((night) => (
                  <NightRow key={night.id} night={night} />
                ))}
              </div>
            ) : (
              <StartCard body="Americano or Mexicano: a new partner every round, live scores." href="/events/new" label="Start One" />
            )}
          </Section>
        </>
      )}
      <div style={{ height: 24 }} />
      <BottomNav />
    </main>
  );
}
