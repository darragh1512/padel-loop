"use client";
// Connections (/connections): the people the signed-in player has connected
// with, plus a search for finding someone new. A failed read shows a retry, never
// "no connections", which would tell someone their friends are gone.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import MessageCard, { TryAgain } from "@/components/ios/MessageCard";
import PageTitle from "@/components/ios/PageTitle";
import PlayerRow from "@/components/ios/PlayerRow";
import PlayerSearch from "@/components/PlayerSearch";
import { getSignedInUser } from "@/lib/session";
import Link from "next/link";
import Monogram from "@/components/ios/Monogram";
import { connect, getConnections, type ConnectionProfile } from "../connections";
import { getPlayedWithSuggestions, type PlayedWithSuggestion } from "../played-with";

export default function ConnectionsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [people, setPeople] = useState<ConnectionProfile[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  // People from past games who aren't connections yet. Quietly empty if the
  // read fails: they're a nice extra, not the point of this screen.
  const [suggestions, setSuggestions] = useState<PlayedWithSuggestion[]>([]);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [connectFailed, setConnectFailed] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await getSignedInUser();
      const uid = data.user?.id;
      if (!uid) return;
      const found = await getPlayedWithSuggestions(uid).catch(() => []);
      if (active) setSuggestions(found);
    })();
    return () => {
      active = false;
    };
  }, [attempt]);

  async function handleConnect(person: PlayedWithSuggestion) {
    if (!userId || connecting) return;
    setConnecting(person.id);
    setConnectFailed(null);
    const result = await connect(userId, person.id);
    if ("ok" in result) {
      setSuggestions((list) => list.filter((p) => p.id !== person.id));
      setPeople((list) => [...list, person].sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "")));
    } else {
      setConnectFailed(person.id);
    }
    setConnecting(null);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await getSignedInUser();
      const uid = data.user?.id ?? null;
      if (!uid) {
        router.replace("/login");
        return;
      }
      try {
        const connections = await getConnections(uid);
        if (!active) return;
        setPeople(connections);
        setFailed(false);
      } catch {
        if (!active) return;
        setFailed(true);
      }
      setUserId(uid);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [router, attempt]);

  return (
    <main className="ios">
      <PageTitle title="Connections" fallback={userId ? `/players/${userId}` : "/"} />

      <PlayerSearch placeholder="Find a player by name">
        {!loading && !failed && suggestions.length > 0 && (
          <section style={{ marginTop: 16 }}>
            <div className="ios-sect">
              <h2 className="ios-t3">People You’ve Played With</h2>
            </div>
            <div className="ios-list">
              {suggestions.map((person) => (
                <div key={person.id} className="ios-row" style={{ padding: "8px 16px", "--ios-inset": "68px", gap: 12 } as React.CSSProperties}>
                  <Link href={`/players/${person.id}`} className="ios-link" style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
                    <Monogram name={person.name} photoUrl={person.avatar_url} />
                    <span className="ios-grow" style={{ minWidth: 0 }}>
                      <span className="ios-bd ios-clip" style={{ display: "block" }}>{person.name || "Player"}</span>
                      <span className="ios-fn ios-sec ios-clip" style={{ display: "block" }}>
                        {connectFailed === person.id
                          ? "Couldn’t connect. Try again."
                          : `Played together ${person.gamesTogether === 1 ? "once" : `${person.gamesTogether} times`}`}
                      </span>
                    </span>
                  </Link>
                  <button
                    type="button"
                    className="ios-pill-tint ios-press"
                    disabled={connecting === person.id}
                    aria-busy={connecting === person.id || undefined}
                    aria-label={`Connect with ${person.name || "this player"}`}
                    onClick={() => handleConnect(person)}
                  >
                    Connect
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
        {loading ? (
          <div className="ios-skel" aria-hidden style={{ height: 200, margin: "16px 16px 0" }} />
        ) : failed ? (
          <MessageCard
            alert
            title="Couldn’t Load Your Connections"
            body="Your connections are safe. Check your connection and try again."
            action={
              <TryAgain
                onClick={() => {
                  setLoading(true);
                  setAttempt((n) => n + 1);
                }}
              />
            }
          />
        ) : people.length > 0 ? (
          <section style={{ marginTop: 16 }}>
            <div className="ios-sect">
              <h2 className="ios-t3">Your Connections</h2>
              <div className="ios-fn ios-sec">
                {people.length} {people.length === 1 ? "player" : "players"}
              </div>
            </div>
            <div className="ios-list">
              {people.map((person) => (
                <PlayerRow key={person.id} person={person} />
              ))}
            </div>
          </section>
        ) : (
          <MessageCard
            title="No Connections Yet"
            body="Search above for someone you know, then tap Connect on their profile. Or join a game: everyone you play with shows up here as a suggestion."
            action={
              <Link href="/discover" className="ios-pill ios-press">
                Find a Game
              </Link>
            }
          />
        )}
      </PlayerSearch>

      <div style={{ height: 16 }} />
      <BottomNav />
    </main>
  );
}
