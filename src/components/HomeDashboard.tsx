"use client";

// Home. Two questions: when is my next game, and what can I join near me?
//
// One list of games near you, each tagged Friendly or Competitive, then your
// leagues and ladders, tournaments and social nights. The full set of
// competitions is a tab of its own (Compete).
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
import { getActiveTournaments, getUpcomingNights, type NightSummary, type TournamentSummary } from "@/app/world-data";
import { CompetitionRow, NightRow, TournamentRow } from "@/components/CompetitionRows";
import PlayTag from "@/components/PlayTag";

const NEARBY_ROWS = 5;
const NIGHTS = 2;
const COMPS = 4;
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
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 5 }}>
              <PlayTag competitive={game.isCompetitive} />
              <span className="ios-fn ios-sb ios-acc" aria-live="polite" style={{ whiteSpace: "nowrap" }}>
                {open > 0 ? spotsOpenText(open).replace(" spots", "").replace(" spot", "") : "Full"}
              </span>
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
  nights: NightSummary[];
  tournaments: TournamentSummary[];
  comps: MyCompetitions;
  today: string;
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
          nights,
          tournaments,
          comps,
          // Set after mounting, so the date is always the viewer's current
          // day and never one left over from when the page was built.
          today: longDate(),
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
  const myLevel = profileLevel(profile);
  const ownSet = new Set(own);
  const level = profileLevel(profile);
  const viewerInitials = initialsFrom(profile?.name);
  const refreshNext = () => {
    // The game they just joined may now be their next game.
    if (userId) loadNextGame(userId).then(setNextGame, () => {});
  };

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

  const nearby = pickNearby(games, ownSet, level);
  const myComps = [
    ...comps.leagues.filter((l) => l.status === "active").map((l) => ({ kind: "league" as const, id: l.id, name: l.name, sub: `${l.playType === "friendly" ? "Friendly league" : "League"} · ${l.weeks} weeks` })),
    ...comps.ladders.map((l) => ({ kind: "ladder" as const, id: l.id, name: l.name, sub: l.playType === "friendly" ? "Friendly ladder" : "Ladder · challenge up to 3 places" })),
  ].slice(0, COMPS);
  return (
    <>
      {header}
      {levelLink}
      {nextSection}
      <section style={{ marginTop: 22 }}>
        <SectionTitle title="Games Near You" seeAllHref="/discover" />
        {nearby.length > 0 ? rows(nearby) : noGames("No Open Games Right Now", "New games appear here as soon as they’re posted.")}
      </section>
      {(myComps.length > 0 || tournaments.length > 0) && (
        <section style={{ marginTop: 22 }}>
          <SectionTitle title="Leagues and Tournaments" seeAllHref="/compete" />
          <div className="ios-list">
            {myComps.map((c) => (
              <CompetitionRow key={`${c.kind}${c.id}`} {...c} />
            ))}
            {tournaments.slice(0, 2).map((t) => (
              <TournamentRow key={t.id} t={t} />
            ))}
          </div>
        </section>
      )}
      {nights.length > 0 && (
        <section style={{ marginTop: 22 }}>
          <SectionTitle title="Social Nights" seeAllHref="/compete" />
          <div className="ios-list">
            {nights.slice(0, NIGHTS).map((n) => (
              <NightRow key={n.id} night={n} />
            ))}
          </div>
        </section>
      )}
      <ClubStrip openByVenue={openByVenue} />
    </>
  );
}
