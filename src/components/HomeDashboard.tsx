"use client";

// Home. Two questions: when is my next game, and what can I join near me?
//
// With the Social | Competitive switch at the top. Social puts friendly games
// (as tickets on the court wall) and social nights first; Competitive puts
// competitive games, tournaments and the player's leagues and ladders first,
// under the floodlights. The other world follows, quieter ("Also on").
//
// Only real data appears here. The mockup also shows drive time, which the app
// doesn't store yet, so it's left out rather than guessed. Court number and game
// length appear on games that have them.

import { useCallback, useEffect, useMemo, useState, ViewTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Court, { spotsFor } from "@/components/ios/Court";
import Icon from "@/components/ios/Icon";
import NewMenu from "@/components/NewMenu";
import JoinPill from "@/components/ios/JoinPill";
import NotificationBell from "@/components/NotificationBell";
import { openDirections } from "@/lib/directions";
import { getSignedInUser } from "@/lib/session";
import { getGame, initialsFrom, loadGames } from "@/lib/data";
import { isFull, slotsLeft, type Game } from "@/lib/types";
import { formatLevel, gameFitsLevel, reliabilityFrom } from "@/lib/level";
import ClubStrip from "@/components/ClubStrip";
import { profileLevel } from "@/lib/data";
import { gameWhen, longDate, spotsOpenText } from "@/lib/when";
import { getJoinedOrCreatedGameIds, getUpcomingGamesFor } from "@/app/games";
import { getProfile, type Profile } from "@/app/profiles";
import { getMyCompetitions, type MyCompetitions } from "@/app/leagues";
import { getActiveTournaments, getUpcomingNights, type TournamentSummary } from "@/app/world-data";
import MyTickets from "@/components/social/MyTickets";
import Tape from "@/components/social/Tape";
import { GameTicket, NightTicket, type NightSummary } from "@/components/social/Ticket";
import { WorldScope, WorldSwitch, switchWorld, useSlapWindow, useSwitchMoments, useWorld } from "@/components/world/World";
import { AlsoOn, CompetitionRow, NightRow, TournamentRow } from "@/components/world/WorldRows";
import { tapeItems, type World } from "@/lib/world";

const NEARBY_ROWS = 3;
const TICKETS = 5; // about three fill a phone screen; five keeps Home short
const NIGHTS = 3;
const NO_COMPS: MyCompetitions = { leagues: [], ladders: [] };


/* Games the player can really take a spot in: not theirs already, not full and
   not closed. Their own level comes first, and each group is soonest first. */
function pickNearby(games: Game[], excluded: Set<string>, level: number | null, count = NEARBY_ROWS): Game[] {
  return games
    .filter((g) => !excluded.has(g.id) && !isFull(g) && !g.isManuallyClosed)
    .map((game, order) => ({ game, order, rank: level != null && gameFitsLevel(game, level) ? 0 : 1 }))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .slice(0, count)
    .map((x) => x.game);
}

function place(game: Game): string {
  return game.area ? `${game.venue}, ${game.area}` : game.venue;
}

function courtLabel(game: Game): string {
  const open = slotsLeft(game);
  return `Court with ${game.players.length + game.guestCount} of ${game.maxPlayers} spots taken, ${spotsOpenText(open)}`;
}

function SectionTitle({ title, seeAllHref }: { title: string; seeAllHref?: string }) {
  return (
    <div className="ios-sect">
      <h2 className="ios-t3">{title}</h2>
      {seeAllHref && (
        <Link href={seeAllHref} className="ios-cl ios-acc ios-md ios-link">
          See All
        </Link>
      )}
    </div>
  );
}

function NextGameCard({ game }: { game: Game }) {
  const open = slotsLeft(game);
  return (
    <div className="ios-card" style={{ padding: "10px 10px 12px" }}>
      <Link
        href={`/games/${game.id}`}
        transitionTypes={["open-game"]}
        className="ios-link ios-press"
        style={{ display: "block" }}
      >
        {/* The same court as the game page's header: tapping grows one into the other. */}
        <ViewTransition name={`game-court-${game.id}`} share="court-morph" default="none">
          <div>
            <Court spots={spotsFor(game.players, game.maxPlayers, null, game.guestCount)} big radius={8.5} label={courtLabel(game)} />
          </div>
        </ViewTransition>
        <div style={{ padding: "12px 6px 0" }}>
          <div className="ios-t2">{gameWhen(game.startsAt)}</div>
          <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>
            {place(game)}
          </div>
          <div className="ios-sh" style={{ marginTop: 2 }}>
            <span className="ios-sb">You’re in</span>
            <span className="ios-sec"> · </span>
            {game.isManuallyClosed ? (
              <span className="ios-sec">Closed</span>
            ) : open > 0 ? (
              <span className="ios-sb ios-acc">{spotsOpenText(open)}</span>
            ) : (
              <span className="ios-sec">Full</span>
            )}
            {game.courtNumber && <span className="ios-sec"> · Court {game.courtNumber}</span>}
            {game.durationMins != null && <span className="ios-sec"> · {game.durationMins} min</span>}
          </div>
        </div>
      </Link>
      <div style={{ display: "flex", gap: 8, margin: "12px 6px 0" }}>
        <button
          type="button"
          className="ios-pill ios-press"
          style={{ border: 0, cursor: "pointer" }}
          onClick={() => openDirections(place(game))}
        >
          <Icon name="directions" size={22} />
          Directions
        </button>
        <Link href={`/games/${game.id}/chat`} className="ios-pill ios-press">
          <Icon name="chat" size={21} />
          Chat
        </Link>
      </div>
    </div>
  );
}

function NoGameCard() {
  return (
    <div className="ios-card" style={{ padding: "10px 10px 12px" }}>
      <Court spots={[null, null, null, null]} big radius={8.5} label="Empty court, no game booked" />
      <div style={{ padding: "12px 6px 0" }}>
        <div className="ios-t2">No Game Yet</div>
        <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>
          Join a game below, or start your own.
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, margin: "12px 6px 0" }}>
        <Link href="/create" className="ios-pill ios-press">
          <Icon name="plus" size={15} />
          New Game
        </Link>
      </div>
    </div>
  );
}

function NearbyRow({
  game,
  userId,
  viewerInitials,
  priced,
  onJoined,
}: {
  game: Game;
  userId: string | null;
  viewerInitials: string;
  priced: boolean;
  onJoined: () => void;
}) {
  const [joined, setJoined] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const players = useMemo(
    () => (joined && userId ? [...game.players, { id: userId, initials: viewerInitials }] : game.players),
    [joined, game.players, userId, viewerInitials],
  );
  const open = game.maxPlayers - players.length - game.guestCount;
  const when = gameWhen(game.startsAt);
  return (
    <div className="ios-row" style={{ "--ios-inset": "112px" } as React.CSSProperties}>
      <Link
        href={`/games/${game.id}`}
        className="ios-link ios-grow ios-press"
        style={{ display: "flex", alignItems: "center", gap: 12 }}
      >
        <div style={{ width: 84, flex: "none" }}>
          <Court
            spots={spotsFor(players, game.maxPlayers, null, game.guestCount)}
            label={`Court with ${players.length + game.guestCount} of ${game.maxPlayers} spots taken, ${spotsOpenText(open)}`}
          />
        </div>
        <div className="ios-grow">
          <div className="ios-hl ios-clip">{when}</div>
          <div className="ios-fn ios-sec">{place(game)}</div>
          {failed ? (
            <div className="ios-fn ios-sec" role="status">
              {failed}
            </div>
          ) : (
            <div className="ios-fn ios-sb ios-acc" aria-live="polite">
              {open > 0 ? spotsOpenText(open) : "Full"}
            </div>
          )}
        </div>
      </Link>
      <JoinPill
        gameId={game.id}
        gameLabel={`${when} at ${game.venue}`}
        userId={userId}
        priced={priced}
        onFailed={(message) => {
          if (message) setJoined(false); // the database said no: give the spot back
          setFailed(message);
        }}
        onJoined={() => {
          setFailed(null);
          setJoined(true);
        }}
        onConfirmed={onJoined}
      />
    </div>
  );
}

// What Home last showed. Coming back draws it straight away, then refreshes, so
// the game's court has somewhere to shrink back into.
type HomeData = {
  userId: string | null;
  profile: Profile | null;
  nextGame: Game | null;
  games: Game[];
  own: string[];
  upcomingCount: number;
  nights: NightSummary[];
  tournaments: TournamentSummary[];
  comps: MyCompetitions;
  today: string;
  now: string;
  openByVenue: Record<string, number>; // open games at each listed venue
};
let lastHome: HomeData | null = null;

export default function HomeDashboard() {
  const router = useRouter();
  const [loading, setLoading] = useState(lastHome == null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<HomeData | null>(lastHome);
  const [nextGame, setNextGame] = useState<Game | null>(lastHome?.nextGame ?? null);
  // undefined until we know who's signed in: until then, the last player's world.
  const [world, setWorld] = useWorld(data ? data.userId : undefined);
  const moments = useSwitchMoments();

  const loadNextGame = useCallback(async (uid: string) => {
    const upcoming = await getUpcomingGamesFor(uid); // soonest first
    const first = upcoming[0];
    return first ? await getGame(String(first.id)) : null;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: session } = await getSignedInUser();
      const uid = session.user?.id ?? null;
      if (!active) return;
      // Someone else signed in on this phone: never show the last person's games.
      if (lastHome && lastHome.userId !== uid) {
        lastHome = null;
        setData(null);
        setLoading(true);
      }
      try {
        const [games, upcoming, me, own, nights, tournaments, comps] = await Promise.all([
          loadGames(),
          uid ? getUpcomingGamesFor(uid) : Promise.resolve([]), // soonest first
          uid ? getProfile(uid) : Promise.resolve(null),
          uid ? getJoinedOrCreatedGameIds(uid) : Promise.resolve([] as string[]),
          // Nights, tournaments, leagues: never a reason for Home to fail.
          getUpcomingNights().catch(() => [] as NightSummary[]),
          getActiveTournaments().catch(() => [] as TournamentSummary[]),
          uid ? getMyCompetitions(uid).catch(() => NO_COMPS) : Promise.resolve(NO_COMPS),
        ]);
        // Your next game is almost always in the list just loaded, players and
        // all, so it needs no more trips. Only a group game isn't, and is read.
        const first = upcoming[0];
        const next = first
          ? (games.find((g) => g.id === String(first.id)) ?? (await getGame(String(first.id))))
          : null;
        if (!active) return;
        // First run: the one place that sends a new player to set-up. A shared
        // game link never lands here, so it can't interrupt someone joining.
        if (me && !me.onboarded_at) {
          router.replace("/welcome");
          return;
        }
        const counts: Record<string, number> = {};
        for (const g of games) if (g.venueId && slotsLeft(g) > 0 && !g.isManuallyClosed) counts[g.venueId] = (counts[g.venueId] ?? 0) + 1;
        const fresh: HomeData = {
          userId: uid,
          profile: me,
          nextGame: next,
          games,
          own,
          upcomingCount: upcoming.length,
          nights,
          tournaments,
          comps,
          // Set after mounting, so the date is always the viewer's current
          // day and never one left over from when the page was built.
          today: longDate(),
          now: new Date().toISOString(),
          openByVenue: counts,
        };
        lastHome = fresh;
        setData(fresh);
        setNextGame(next);
        setFailed(false);
      } catch {
        if (!active) return;
        setFailed(true);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [router, attempt]);

  const ready = !loading && !failed && !!data;
  const slap = useSlapWindow("home", ready, moments.slap);

  const changeWorld = (next: World) => {
    moments.played(next);
    switchWorld(next, () => setWorld(next));
  };

  const header = (
    <>
      <header className="ios-nav">
        <div>
          <div className="ios-eyebrow">{data?.today ?? ""}</div>
          <h1 className="ios-lt">Home</h1>
        </div>
        <div className="ios-gcap ios-glass">
          <NotificationBell />
          <NewMenu className="ios-gcap-i ios-press" style={{ background: "transparent", color: "inherit" }} />
        </div>
      </header>
      <WorldScope world={world} lights={moments.lights} />
      <WorldSwitch world={world} onChange={changeWorld} />
    </>
  );

  if (loading) {
    return (
      <>
        {header}
        <div aria-hidden style={{ marginTop: 13 }}>
          <div className="ios-skel" style={{ height: 340, margin: "0 16px" }} />
          <div className="ios-skel" style={{ height: 200, margin: "20px 16px 0" }} />
        </div>
      </>
    );
  }

  if (failed || !data) {
    return (
      <>
        {header}
        <div className="ios-card" style={{ marginTop: 13, padding: 20 }} role="alert">
          <div className="ios-t3">Couldn’t Load Your Games</div>
          <div className="ios-sh ios-sec" style={{ marginTop: 4 }}>
            Your games are safe. Check your connection and try again.
          </div>
          <div style={{ display: "flex", marginTop: 14 }}>
            <button
              type="button"
              className="ios-pill ios-press"
              style={{ border: 0, cursor: "pointer" }}
              onClick={() => {
                setLoading(true);
                setAttempt((n) => n + 1);
              }}
            >
              Try Again
            </button>
          </div>
        </div>
      </>
    );
  }

  const { userId, profile, games, own, nights, tournaments, comps, openByVenue } = data;
  const now = new Date(data.now);
  const myLevel = profileLevel(profile);
  const ownSet = new Set(own);
  const level = profileLevel(profile);
  const friendly = games.filter((g) => !g.isCompetitive);
  const competitive = games.filter((g) => g.isCompetitive);
  const viewerInitials = initialsFrom(profile?.name);
  const refreshNext = () => {
    // The game they just joined may now be their next game.
    if (userId) loadNextGame(userId).then(setNextGame, () => {});
  };
  const shown: World = world ?? "social";

  const levelLink = userId && (
    <Link href={`/players/${userId}`} className="ios-home-level ios-link ios-press">
      {myLevel != null ? (
        <>
          <span className="ios-home-level-num">{formatLevel(myLevel)}</span>
          <span className="ios-sh">
            Your level
            <span className="ios-sec"> · {reliabilityFrom(profile?.level_matches ?? 0)}% reliable</span>
          </span>
        </>
      ) : (
        <span className="ios-sh ios-acc ios-md">Set your level to see games that suit you</span>
      )}
      <span className="ios-chev">
        <Icon name="chevron-right" size={13} />
      </span>
    </Link>
  );

  const nextSection = (
    <section style={{ marginTop: 13 }}>
      <SectionTitle title="Your Next Game" />
      {nextGame ? <NextGameCard game={nextGame} /> : <NoGameCard />}
    </section>
  );

  const rows = (list: Game[]) => (
    <div className="ios-list">
      {list.map((game) => (
        <NearbyRow key={game.id} game={game} userId={userId} viewerInitials={viewerInitials} priced={game.pricePerPlayer != null} onJoined={refreshNext} />
      ))}
    </div>
  );

  const noGames = (title: string, body: string) => (
    <div className="ios-card" style={{ padding: 20 }}>
      <div className="ios-hl">{title}</div>
      <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>
        {body}
      </div>
    </div>
  );

  if (shown === "social") {
    const tickets = pickNearby(friendly, ownSet, level, TICKETS);
    const tape = tapeItems(
      friendly.map((g) => ({ venue: g.venue, startsAt: g.startsAt, open: slotsLeft(g), isCompetitive: false, closed: !!g.isManuallyClosed })),
      nights.map((n) => ({ title: n.title, venue: n.venueName, startsAt: n.startsAt, open: n.maxPlayers - n.playersIn, live: n.status === "live", round: n.round })),
      now,
    );
    const compGames = pickNearby(competitive, ownSet, level, 2);
    const friendlyComps = [
      ...comps.leagues.filter((l) => l.playType === "friendly" && l.status === "active").map((l) => ({ kind: "league" as const, id: l.id, name: l.name, sub: `Friendly league · ${l.weeks} weeks` })),
      ...comps.ladders.filter((l) => l.playType === "friendly").map((l) => ({ kind: "ladder" as const, id: l.id, name: l.name, sub: "Friendly ladder" })),
    ];
    return (
      <>
        {header}
        <Tape items={tape} />
        {levelLink}
        {nextSection}
        {nights.length > 0 && (
          <section style={{ marginTop: 20 }}>
            <SectionTitle title="Social Nights" />
            <div className="sx-tickets" data-slap={slap || undefined}>
              {nights.slice(0, NIGHTS).map((n, i) => (
                <NightTicket key={n.id} night={n} now={now} index={i} />
              ))}
            </div>
          </section>
        )}
        <section style={{ marginTop: 20 }}>
          <div className="ios-sect">
            <h2 className="ios-t3">Friendly Games</h2>
            {userId && <MyTickets count={data.upcomingCount} />}
          </div>
          {tickets.length > 0 ? (
            <div className="sx-tickets" data-slap={slap || undefined}>
              {tickets.map((game, i) => (
                <GameTicket key={game.id} game={game} now={now} userId={userId} viewerInitials={viewerInitials} mine={null} index={i + Math.min(nights.length, NIGHTS)} onJoined={refreshNext} />
              ))}
            </div>
          ) : (
            noGames("No Friendly Games Right Now", "New games appear here as soon as they’re posted.")
          )}
          <div style={{ textAlign: "center", marginTop: 10 }}>
            <Link href="/discover" className="ios-text-btn ios-acc ios-sh">
              See All Games
            </Link>
          </div>
        </section>
        {friendlyComps.length > 0 && (
          <section style={{ marginTop: 20 }}>
            <SectionTitle title="Your Leagues and Ladders" seeAllHref="/leagues" />
            <div className="ios-list">
              {friendlyComps.map((c) => (
                <CompetitionRow key={`${c.kind}${c.id}`} {...c} />
              ))}
            </div>
          </section>
        )}
        {(compGames.length > 0 || tournaments.length > 0) && (
          <AlsoOn world="social">
            {compGames.length > 0 && rows(compGames)}
            {tournaments.length > 0 && (
              <div className="ios-list" style={{ marginTop: compGames.length ? 10 : 0 }}>
                {tournaments.slice(0, 2).map((t) => (
                  <TournamentRow key={t.id} t={t} />
                ))}
              </div>
            )}
          </AlsoOn>
        )}
        <ClubStrip openByVenue={openByVenue} />
      </>
    );
  }

  // Competitive: under the floodlights.
  const compGames = pickNearby(competitive, ownSet, level);
  const myComps = [
    ...comps.leagues.filter((l) => l.playType === "competitive" && l.status === "active").map((l) => ({ kind: "league" as const, id: l.id, name: l.name, sub: `League · ${l.weeks} weeks` })),
    ...comps.ladders.filter((l) => l.playType === "competitive").map((l) => ({ kind: "ladder" as const, id: l.id, name: l.name, sub: "Ladder · challenge up to 3 places" })),
  ];
  const friendlyRows = pickNearby(friendly, ownSet, level, 2);
  return (
    <>
      {header}
      {levelLink}
      {nextSection}
      <section style={{ marginTop: 20 }}>
        <SectionTitle title="Competitive Games" seeAllHref="/discover" />
        {compGames.length > 0 ? rows(compGames) : noGames("No Competitive Games Right Now", "Start one: results confirmed by all four players move levels.")}
      </section>
      {tournaments.length > 0 && (
        <section style={{ marginTop: 20 }}>
          <SectionTitle title="Tournaments" />
          <div className="ios-list">
            {tournaments.slice(0, 3).map((t) => (
              <TournamentRow key={t.id} t={t} />
            ))}
          </div>
        </section>
      )}
      {myComps.length > 0 && (
        <section style={{ marginTop: 20 }}>
          <SectionTitle title="Your Leagues and Ladders" seeAllHref="/leagues" />
          <div className="ios-list">
            {myComps.map((c) => (
              <CompetitionRow key={`${c.kind}${c.id}`} {...c} />
            ))}
          </div>
        </section>
      )}
      {(friendlyRows.length > 0 || nights.length > 0) && (
        <AlsoOn world="competitive">
          {nights.length > 0 && (
            <div className="ios-list">
              {nights.slice(0, 2).map((n) => (
                <NightRow key={n.id} night={n} />
              ))}
            </div>
          )}
          {friendlyRows.length > 0 && <div style={{ marginTop: nights.length ? 10 : 0 }}>{rows(friendlyRows)}</div>}
        </AlsoOn>
      )}
      <ClubStrip openByVenue={openByVenue} />
    </>
  );
}
