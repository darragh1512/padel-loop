"use client";

// Leagues and ladders you run or play in, and buttons to start one.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import Icon from "@/components/ios/Icon";
import MessageCard, { TryAgain } from "@/components/ios/MessageCard";
import PageTitle from "@/components/ios/PageTitle";
import { getSignedInUser } from "@/lib/session";
import { NotSwitchedOn, getMyCompetitions, type MyCompetitions } from "../leagues";
import { getMyTournaments, type Tournament } from "../tournaments";

export default function LeaguesPage() {
  const [data, setData] = useState<MyCompetitions | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "off" | "error" | "signed-out">("loading");
  // Tournaments are a separate database change: if it isn't applied yet the
  // rest of this page still works.
  const [tournaments, setTournaments] = useState<Tournament[] | "off">([]);
  const load = useCallback(async () => {
    const { data: auth } = await getSignedInUser();
    if (!auth.user) return setState("signed-out");
    getMyTournaments(auth.user.id).then(setTournaments, () => setTournaments("off"));
    try {
      setData(await getMyCompetitions(auth.user.id));
      setState("ok");
    } catch (e) {
      setState(e instanceof NotSwitchedOn ? "off" : "error");
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    load();
  }, [load]);

  const empty = data && data.leagues.length === 0 && data.ladders.length === 0;
  return (
    <main className="ios">
      <PageTitle title="Leagues and Ladders" fallback="/" />
      {state === "loading" && <div className="ios-card ios-skel" style={{ height: 140, marginTop: 16 }} aria-label="Loading" />}
      {state === "signed-out" && (
        <MessageCard title="Log In to See Your Leagues" body="Leagues and ladders are kept with your account." action={<Link href="/login" className="ios-pill ios-press">Log In</Link>} />
      )}
      {state === "off" && <MessageCard title="Not Switched On Yet" body="Leagues and ladders start working once the database update is applied." />}
      {state === "error" && <MessageCard alert title="Couldn’t Load Your Leagues" body="Check your connection and try again." action={<TryAgain onClick={load} />} />}
      {state === "ok" && (
        <>
          <div style={{ display: "flex", gap: 10, padding: "14px 16px 0" }}>
            <Link href="/leagues/new" className="ios-wide-btn" style={{ textDecoration: "none" }}>
              <Icon name="plus" size={16} /> New League
            </Link>
            <Link href="/leagues/new?kind=ladder" className="ios-wide-btn" data-tone="tint" style={{ textDecoration: "none" }}>
              <Icon name="plus" size={16} /> New Ladder
            </Link>
          </div>
          <div style={{ display: "flex", padding: "10px 16px 0" }}>
            <Link href="/tournaments/new" className="ios-wide-btn" data-tone="tint" style={{ textDecoration: "none" }}>
              <Icon name="plus" size={16} /> New Tournament
            </Link>
          </div>
          {empty && (
            <MessageCard
              title="No Leagues or Ladders Yet"
              body="A league runs over a few weeks and keeps its own table from your confirmed matches. A ladder lets you climb by challenging people above you. Start one with the buttons above, or open a link a friend sends you to join theirs."
            />
          )}
          {data && data.leagues.length > 0 && (
            <Section title="Leagues">
              {data.leagues.map((l) => (
                <Row key={l.id} href={`/leagues/${l.id}`} icon="trophy" title={l.name} sub={`${l.mode === "pairs" ? "Fixed pairs" : "Individuals"}, ${l.weeks} weeks`} />
              ))}
            </Section>
          )}
          {data && data.ladders.length > 0 && (
            <Section title="Ladders">
              {data.ladders.map((l) => (
                <Row key={l.id} href={`/ladders/${l.id}`} icon="level" title={l.name} sub={l.mode === "pairs" ? "Fixed pairs" : "Individuals"} />
              ))}
            </Section>
          )}
          {Array.isArray(tournaments) && tournaments.length > 0 && (
            <Section title="Tournaments">
              {tournaments.map((t) => (
                <Row key={t.id} href={`/tournaments/${t.id}`} icon="trophy" title={t.name} sub={`${t.format === "knockout" ? "Knockout" : "Groups, then knockout"}, ${t.venueName}`} />
              ))}
            </Section>
          )}
        </>
      )}
      <div style={{ height: 24 }} />
      <BottomNav />
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginTop: 18 }}>
      <div className="ios-sect">
        <h2 className="ios-t3">{title}</h2>
      </div>
      <div className="ios-list">{children}</div>
    </section>
  );
}

function Row({ href, icon, title, sub }: { href: string; icon: "trophy" | "level"; title: string; sub: string }) {
  return (
    <Link href={href} className="ios-row ios-link" style={{ padding: "10px 16px", gap: 12 }}>
      <span className="ios-sec">
        <Icon name={icon} size={20} />
      </span>
      <div className="ios-grow" style={{ minWidth: 0 }}>
        <div className="ios-bd ios-clip">{title}</div>
        <div className="ios-fn ios-sec">{sub}</div>
      </div>
      <span className="ios-chev">
        <Icon name="chevron-right" size={13} />
      </span>
    </Link>
  );
}
