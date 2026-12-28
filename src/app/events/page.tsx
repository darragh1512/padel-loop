"use client";

// Social nights: the Americano and Mexicano nights you're running or played
// in, newest first, and a button to start one.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import Icon from "@/components/ios/Icon";
import MessageCard, { TryAgain } from "@/components/ios/MessageCard";
import PageTitle from "@/components/ios/PageTitle";
import { getSignedInUser } from "@/lib/session";
import { gameWhen } from "@/lib/when";
import { FORMAT_NAME, NotSwitchedOn, getEventsFor, type EventSummary } from "../events";

const STATUS: Record<EventSummary["status"], string> = { open: "Not started", live: "On now", finished: "Finished", cancelled: "Cancelled" };

export default function EventsPage() {
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "off" | "error" | "signed-out">("loading");

  const load = useCallback(async () => {
    const { data } = await getSignedInUser();
    if (!data.user) return setState("signed-out");
    try {
      setEvents(await getEventsFor(data.user.id));
      setState("ok");
    } catch (e) {
      setState(e instanceof NotSwitchedOn ? "off" : "error");
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    load();
  }, [load]);

  return (
    <main className="ios">
      <PageTitle
        title="Social Nights"
        fallback="/compete"
        right={
          state === "ok" ? (
            <Link href="/events/new" className="ios-gcap-i ios-glass ios-press" aria-label="New social night">
              <Icon name="plus" size={20} />
            </Link>
          ) : undefined
        }
      />
      <p className="ios-sh ios-sec" style={{ padding: "4px 20px 0" }}>
        Americano and Mexicano: lots of players, a new partner every round, scores live on everyone’s phone.
      </p>

      {state === "loading" && <div className="ios-card ios-skel" style={{ height: 140, marginTop: 16 }} aria-label="Loading" />}
      {state === "signed-out" && (
        <MessageCard title="Log In to See Your Nights" body="Your social nights and results are kept with your account." action={<Link href="/login" className="ios-pill ios-press">Log In</Link>} />
      )}
      {state === "off" && <MessageCard title="Not Switched On Yet" body="Social nights start working once the database update is applied." />}
      {state === "error" && <MessageCard alert title="Couldn’t Load Your Nights" body="Check your connection and try again." action={<TryAgain onClick={load} />} />}
      {state === "ok" && events && events.length === 0 && (
        <MessageCard
          court
          title="No Social Nights Yet"
          body="Book a few courts, add your group, and Padel Loop draws the partners and keeps the table."
          action={
            <Link href="/events/new" className="ios-pill ios-press">
              <Icon name="plus" size={15} /> New Social Night
            </Link>
          }
        />
      )}
      {state === "ok" && events && events.length > 0 && (
        <div className="ios-list" style={{ marginTop: 16 }}>
          {events.map((e) => (
            <Link key={e.id} href={`/events/${e.id}`} className="ios-row ios-link" style={{ padding: "10px 16px", gap: 12 }}>
              <span className="ios-sec">
                <Icon name="trophy" size={20} />
              </span>
              <div className="ios-grow" style={{ minWidth: 0 }}>
                <div className="ios-bd ios-clip">{e.title}</div>
                <div className="ios-fn ios-sec ios-clip">
                  {FORMAT_NAME[e.format]}, {gameWhen(e.startsAt)}, {e.venueName}
                </div>
              </div>
              <span className="ios-fn" style={{ color: e.status === "live" ? "var(--ios-accent)" : "var(--ios-secondary)", fontWeight: e.status === "live" ? 600 : 400 }}>
                {STATUS[e.status]}
              </span>
              <span className="ios-chev">
                <Icon name="chevron-right" size={13} />
              </span>
            </Link>
          ))}
        </div>
      )}
      <div style={{ height: 24 }} />
      <BottomNav />
    </main>
  );
}
