"use client";

// Discover: every upcoming game, by day, with filters for your level, the date,
// the area and the time of day. Your own games are listed too, as others see
// them, with "Your Game" or "Joined" where the Join button would be.
//
// Real data only. Distance, "Within 10 km" and "Nearest First" appear once the
// player shares their location (asked only when they tap, never on arrival)
// and the game is at a listed venue. Without either, the Area filter does the
// job, as it did before venues existed.

import { LoadingRally } from "@/components/ios/Rally";
import PullToRefresh from "@/components/ios/PullToRefresh";
import { EmptyCourt } from "@/components/ios/MessageCard";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Court, { spotsFor } from "@/components/ios/Court";
import Icon from "@/components/ios/Icon";
import JoinPill from "@/components/ios/JoinPill";
import { getSignedInUser } from "@/lib/session";
import { initialsFrom, loadGames } from "@/lib/data";
import { dublinDateKey } from "@/lib/time";
import { formatPrice, isFull, type Game } from "@/lib/types";
import { BAND_RANGES, gameFitsLevel, levelRangeLabel, type LevelBand } from "@/lib/level";
import { profileLevel } from "@/lib/data";
import PlayerRow from "@/components/ios/PlayerRow";
import { usePlayerSearch } from "@/lib/usePlayerSearch";
import { clockTime, dayHeading, dublinHour, shortDate, spotsOpenText } from "@/lib/when";
import { getConnections } from "@/app/connections";
import { getMyGameIds } from "@/app/games";
import { getProfile, type ProfileSearchResult } from "@/app/profiles";
import { getVenues, type Venue } from "@/app/venues";
import { distanceKm, driveMinutes, formatDistance, formatDrive, isNear, NEAR_KM } from "@/lib/distance";
import { useLocation, type LocationState } from "@/lib/useLocation";
import { getActiveTournaments, getUpcomingNights, type TournamentSummary } from "@/app/world-data";
import { GameTicket, NightTicket, type NightSummary } from "@/components/social/Ticket";
import MyTickets from "@/components/social/MyTickets";
import { WorldScope, WorldSwitch, switchWorld, useSlapWindow, useSwitchMoments, useWorld } from "@/components/world/World";
import { AlsoOn, NightRow, TournamentRow } from "@/components/world/WorldRows";
import { worldOf, type World } from "@/lib/world";

const DAY_MS = 86_400_000;
const MY_LEVEL = "Around My Level";
const BANDS: LevelBand[] = ["Beginner", "Intermediate", "Advanced"];

// The Level filter: around your own level (within half a level of the game's
// range), or a band, which any game whose range overlaps it matches.
function matchesLevel(game: Game, choice: string | null, mine: number | null): boolean {
  if (choice == null) return true;
  if (choice === MY_LEVEL) return gameFitsLevel(game, mine);
  const range = BAND_RANGES[choice as LevelBand];
  if (!range) return true;
  return game.levelMin < range[1] && game.levelMax > range[0];
}
const DATES = ["Today", "Tomorrow", "Next 7 Days", "All Dates"];
const DEFAULT_DATES = "Next 7 Days";
const TIMES = ["Morning", "Afternoon", "Evening"];

type View = {
  query: string;
  level: string | null;
  dates: string;
  area: string | null;
  time: string | null;
  connectionsOnly: boolean;
  near?: boolean; // Within 10 km (only once the location is known)
  nearest?: boolean; // Nearest First instead of by day
};

const CLEAR: View = { query: "", level: null, dates: "All Dates", area: null, time: null, connectionsOnly: false, near: false, nearest: false };
const STORE_KEY = "discover-view";

// The filters and scroll position are kept for this visit, so backing out of a
// game returns you to the same place in the list, as a native tab would.
function readStored(): (View & { y: number }) | null {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeStored(value: View & { y: number }) {
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(value));
  } catch {
    // Private browsing can refuse this. The screen works without it.
  }
}

function matchesDates(game: Game, dates: string, now: number): boolean {
  const start = new Date(game.startsAt);
  if (dates === "All Dates" || Number.isNaN(start.getTime())) return true;
  if (dates === "Today") return dublinDateKey(start) === dublinDateKey(new Date(now));
  if (dates === "Tomorrow") return dublinDateKey(start) === dublinDateKey(new Date(now + DAY_MS));
  return start.getTime() <= now + 7 * DAY_MS;
}

function matchesTime(game: Game, time: string | null): boolean {
  if (!time) return true;
  const hour = dublinHour(game.startsAt);
  if (time === "Morning") return hour < 12;
  if (time === "Afternoon") return hour >= 12 && hour < 17;
  return hour >= 17;
}

/* Voice search, where the phone's browser offers it. Where it doesn't, the
   microphone isn't shown at all. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function speechRecogniser(): any {
  if (typeof window === "undefined") return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
const noSubscribe = () => () => {};

function SearchField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const canDictate = useSyncExternalStore(noSubscribe, () => speechRecogniser() != null, () => false);
  const [listening, setListening] = useState(false);

  function dictate() {
    const Recogniser = speechRecogniser();
    if (!Recogniser || listening) return;
    const recogniser = new Recogniser();
    recogniser.lang = "en-IE";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recogniser.onresult = (e: any) => onChange(e.results?.[0]?.[0]?.transcript ?? "");
    recogniser.onend = () => setListening(false);
    recogniser.onerror = () => setListening(false);
    setListening(true);
    recogniser.start();
  }

  return (
    <div className="ios-search" role="search">
      <Icon name="search" size={20} />
      <input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Clubs, areas or players"
        aria-label="Search clubs, areas or players"
      />
      {value ? (
        <button type="button" className="ios-search-btn" aria-label="Clear search" onClick={() => onChange("")}>
          <Icon name="clear" size={18} />
        </button>
      ) : canDictate ? (
        <button type="button" className="ios-search-btn" aria-label="Search by voice" aria-pressed={listening} onClick={dictate}>
          <Icon name="mic" size={19} />
        </button>
      ) : null}
    </div>
  );
}

function FilterChip({
  label,
  value,
  allLabel,
  options,
  active,
  onChange,
}: {
  label: string; // what the chip says with nothing chosen
  value: string | null;
  allLabel?: string; // the "no filter" choice, if there is one
  options: string[];
  active: boolean;
  onChange: (v: string | null) => void;
}) {
  const [menuAt, setMenuAt] = useState<{ top: number; left: number } | null>(null);
  const chip = useRef<HTMLButtonElement>(null);

  function close() {
    setMenuAt(null);
    chip.current?.focus();
  }
  function choose(v: string | null) {
    onChange(v);
    close();
  }

  return (
    <>
      <button
        ref={chip}
        type="button"
        className="ios-chip ios-press"
        data-on={active}
        aria-haspopup="menu"
        aria-expanded={menuAt != null}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setMenuAt({ top: r.bottom + 8, left: Math.max(16, Math.min(r.left, window.innerWidth - 236)) });
        }}
      >
        {value ?? label}
        <Icon name="chevron-down" size={11} />
      </button>
      {menuAt && (
        <>
          <button type="button" className="ios-menu-scrim" aria-label="Close menu" tabIndex={-1} onClick={close} />
          <div
            className="ios-menu"
            role="menu"
            aria-label={label}
            style={{ top: menuAt.top, left: menuAt.left, maxHeight: `calc(100dvh - ${menuAt.top + 110}px)` }}
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
            }}
          >
            {[...(allLabel ? [allLabel] : []), ...options].map((option, i) => {
              const optionValue = allLabel && i === 0 ? null : option;
              const checked = value === optionValue;
              return (
                <button
                  key={option}
                  type="button"
                  role="menuitemradio"
                  aria-checked={checked}
                  autoFocus={checked}
                  className="ios-menu-item"
                  onClick={() => choose(optionValue)}
                >
                  <span className="ios-menu-tick">{checked && <Icon name="check" size={14} />}</span>
                  {option}
                </button>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

type Mine = "created" | "joined" | null;

// Where the Join button would be. Grey, not blue, so it doesn't look tappable.
function MineLabel({ mine }: { mine: "created" | "joined" }) {
  return (
    <span className="ios-mine-tag">
      {mine === "created" ? (
        "Your Game"
      ) : (
        <>
          Joined
          <Icon name="check" size={12} />
        </>
      )}
    </span>
  );
}

function GameCard({
  game,
  userId,
  viewerInitials,
  now,
  mine,
  km,
  showDay = false,
}: {
  game: Game;
  userId: string | null;
  viewerInitials: string;
  now: Date;
  mine: Mine;
  km?: number | null; // from the player, once their location is known
  showDay?: boolean; // in the Nearest First list, which isn't split by day
}) {
  const [joined, setJoined] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const players = useMemo(
    () => (joined && userId ? [...game.players, { id: userId, initials: viewerInitials }] : game.players),
    [joined, game.players, userId, viewerInitials],
  );
  const open = game.maxPlayers - players.length - game.guestCount;
  const time = clockTime(game.startsAt);
  const price = formatPrice(game.pricePerPlayer);
  // Full and closed games stay listed, because their page offers the waitlist.
  const joinable = joined || (!isFull(game) && !game.isManuallyClosed);
  const status = failed ?? (game.isManuallyClosed ? "Closed" : open > 0 ? spotsOpenText(open) : "Full");
  const statusIsOpen = !failed && !game.isManuallyClosed && open > 0;

  return (
    <article className="ios-card" style={{ margin: "0 16px 10px", padding: "14px 14px 12px 16px" }}>
      <Link
        href={`/games/${game.id}`}
        className="ios-link ios-press"
        style={{ display: "flex", justifyContent: "space-between", gap: 12 }}
      >
        <div className="ios-grow">
          <div className="ios-t3">
            {showDay && <span>{shortDate(dublinDateKey(game.startsAt))}, </span>}
            {time}
            {game.durationMins != null && (
              <span className="ios-sh ios-sec" style={{ fontWeight: 400, marginLeft: 6 }}>
                {game.durationMins} min
              </span>
            )}
          </div>
          <div className="ios-hl" style={{ marginTop: 2 }}>
            {game.venue}
          </div>
          {game.area && <div className="ios-sh ios-sec">{game.area}</div>}
          {km != null && (
            <div className="ios-fn ios-sec ios-distance">
              <Icon name="pin" size={12} />
              {formatDistance(km)} · {formatDrive(driveMinutes(km))}
            </div>
          )}
        </div>
        <div style={{ width: 112, flex: "none" }}>
          <Court
            spots={spotsFor(players, game.maxPlayers, null, game.guestCount)}
            label={`Court with ${players.length + game.guestCount} of ${game.maxPlayers} spots taken, ${status}`}
          />
        </div>
      </Link>
      <div style={{ height: 0.5, background: "var(--ios-sep)", margin: "11px 0 10px" }} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 34 }}>
        <div className="ios-sh ios-grow" aria-live="polite">
          <span className={statusIsOpen ? "ios-sb ios-acc" : "ios-sb ios-sec"}>{status}</span>
          <span className="ios-sec">
            {" · "}
            {levelRangeLabel(game.levelMin, game.levelMax)}
            {!game.isCompetitive && " · Friendly"}
            {price && ` · ${price}`}
          </span>
        </div>
        {mine ? (
          <MineLabel mine={mine} />
        ) : joinable && (
          <JoinPill
            gameId={game.id}
            gameLabel={`${dayHeading(game.startsAt, now)}, ${time} at ${game.venue}`}
            userId={userId}
            priced={game.pricePerPlayer != null}
            onFailed={(message) => {
              if (message) setJoined(false); // the database said no: give the spot back
              setFailed(message);
            }}
            onJoined={() => {
              setFailed(null);
              setJoined(true);
            }}
          />
        )}
      </div>
    </article>
  );
}

// Asks for the location politely, once, and explains why. Only shown when
// there are listed venues to measure to.
function LocationCard({ state, onAsk, onDecline }: { state: LocationState; onAsk: () => void; onDecline: () => void }) {
  if (state.status === "blocked" || state.status === "unavailable") {
    return (
      <div className="ios-card ios-location-card" role="status">
        <div className="ios-hl">{state.status === "blocked" ? "Location Is Off" : "Couldn’t Find Your Location"}</div>
        <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>
          {state.status === "blocked"
            ? "Padel Loop isn’t allowed to see your location. You can turn it on in your phone’s settings, or use the Area filter instead."
            : "Your phone couldn’t say where you are just now. Use the Area filter instead, or try again."}
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          {state.status === "unavailable" && (
            <button type="button" className="ios-pill ios-press" style={{ border: 0, cursor: "pointer" }} onClick={onAsk}>
              Try Again
            </button>
          )}
          <button type="button" className="ios-text-btn ios-sh ios-acc" onClick={onDecline}>
            OK
          </button>
        </div>
      </div>
    );
  }
  const asking = state.status === "asking";
  return (
    <div className="ios-card ios-location-card">
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <span className="ios-location-badge" aria-hidden>
          <Icon name="pin" size={18} />
        </span>
        <div className="ios-grow">
          <div className="ios-hl">See How Far Each Game Is</div>
          <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>
            Share your location to see distances, drive times and games within {NEAR_KM} km. It stays on your phone.
          </div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12 }}>
        <button
          type="button"
          className="ios-pill ios-press"
          style={{ border: 0, cursor: "pointer" }}
          disabled={asking}
          aria-busy={asking || undefined}
          onClick={onAsk}
        >
          {asking ? "Finding You…" : "Use My Location"}
        </button>
        <button type="button" className="ios-text-btn ios-sh ios-acc" disabled={asking} onClick={onDecline}>
          Not Now
        </button>
      </div>
    </div>
  );
}

function PlayerResults({
  results,
  failed,
  retry,
}: {
  results: ProfileSearchResult[];
  failed: boolean;
  retry: () => void;
}) {
  if (failed) {
    return (
      <section style={{ marginTop: 16 }}>
        <div className="ios-card" style={{ padding: 16 }} role="alert">
          <div className="ios-hl">Couldn’t Search Players</div>
          <button type="button" className="ios-cl ios-acc ios-md" style={{ border: 0, padding: 0, background: "none", cursor: "pointer", marginTop: 2 }} onClick={retry}>
            Try Again
          </button>
        </div>
      </section>
    );
  }
  if (results.length === 0) return null;
  return (
    <section style={{ marginTop: 16 }}>
      <div className="ios-sect">
        <h2 className="ios-t3">Players</h2>
      </div>
      <div className="ios-list">
        {results.map((person) => (
          <PlayerRow key={person.id} person={person} />
        ))}
      </div>
    </section>
  );
}

// The last list shown, kept while the app is open, so coming back to Discover
// shows it at once and refreshes it quietly, as Home does.
type DiscoverData = {
  userId: string | null;
  games: Game[];
  created: string[];
  joined: string[];
  removed: string[];
  connected: string[];
  viewerInitials: string;
  nights: NightSummary[];
  tournaments: TournamentSummary[];
  now: number;
  level: string | null; // the first-visit Level filter
  myLevel: number | null; // the player's own 0–7 level
};
let lastDiscover: DiscoverData | null = null;

// The other world's games, before "Show all".
const ALSO_FIRST = 4;

export default function DiscoverScreen() {
  // Read once, on arrival: the remembered list and this visit's filters.
  const [cached] = useState(() => lastDiscover);
  const [stored] = useState(readStored);
  const [loading, setLoading] = useState(cached == null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [games, setGames] = useState<Game[]>(cached?.games ?? []);
  const [created, setCreated] = useState<Set<string>>(() => new Set(cached?.created));
  const [joinedIds, setJoinedIds] = useState<Set<string>>(() => new Set(cached?.joined));
  const [removed, setRemoved] = useState<Set<string>>(() => new Set(cached?.removed));
  const [connected, setConnected] = useState<Set<string>>(() => new Set(cached?.connected));
  const [userId, setUserId] = useState<string | null>(cached?.userId ?? null);
  const [viewerInitials, setViewerInitials] = useState(cached?.viewerInitials ?? "");
  const [now, setNow] = useState(cached?.now ?? 0);
  const [myLevel, setMyLevel] = useState<number | null>(cached?.myLevel ?? null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [nights, setNights] = useState<NightSummary[]>(cached?.nights ?? []);
  const [tournaments, setTournaments] = useState<TournamentSummary[]>(cached?.tournaments ?? []);
  const [alsoAll, setAlsoAll] = useState(false);
  // undefined until we know who's signed in: until then, the last player's world.
  const [world, setWorld] = useWorld(loading && !cached ? undefined : userId);
  const moments = useSwitchMoments();
  const location = useLocation();
  const here = location.state.status === "on" ? location.state.point : null;
  const [view, setView] = useState<View>(() => {
    if (!cached) return { ...CLEAR, dates: DEFAULT_DATES };
    if (!stored) return { ...CLEAR, dates: DEFAULT_DATES, level: cached.level };
    const { y: _y, ...savedView } = stored; // eslint-disable-line @typescript-eslint/no-unused-vars
    return savedView;
  });
  // With a remembered list, the place in it is restored straight away.
  const restoreY = useRef(cached && stored ? stored.y : 0);
  const viewRef = useRef(view);
  const players = usePlayerSearch(view.query);

  const change = (patch: Partial<View>) => setView((v) => ({ ...v, ...patch }));

  // Pull to refresh: a quiet reload that keeps filters and place. `loadedFor`
  // is who the list on screen belongs to (undefined before the first load);
  // `pulled` is resolved when the reload it started has finished.
  const loadedFor = useRef<string | null | undefined>(undefined);
  const pulled = useRef<(() => void) | null>(null);
  const pullRefresh = useCallback(
    () =>
      new Promise<void>((resolve) => {
        pulled.current = resolve;
        setAttempt((n) => n + 1);
      }),
    [],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await getSignedInUser();
      const uid = data.user?.id ?? null;
      // Someone else signed in on this phone: never show the last person's list.
      const fresh = loadedFor.current === undefined ? cached == null || cached.userId !== uid : loadedFor.current !== uid;
      if (fresh && cached) setLoading(true);
      try {
        const [all, mine, me, connections, nightList, tournamentList] = await Promise.all([
          loadGames(),
          uid ? getMyGameIds(uid) : Promise.resolve({ joined: [], created: [], removed: [] }),
          uid ? getProfile(uid) : Promise.resolve(null),
          // Only one filter needs these, so a failure mustn't cost the whole list.
          uid ? getConnections(uid).catch(() => []) : Promise.resolve([]),
          // Nights and tournaments: never a reason for the list to fail.
          getUpcomingNights().catch(() => [] as NightSummary[]),
          getActiveTournaments().catch(() => [] as TournamentSummary[]),
        ]);
        if (!active) return;
        const ownLevel = profileLevel(me);
        const level = ownLevel == null ? null : MY_LEVEL;
        // Filters are only set on a first load. A quiet refresh leaves them,
        // and the place in the list, as the player left them.
        if (fresh) {
          if (stored) {
            const { y, ...savedView } = stored;
            restoreY.current = y;
            setView(savedView);
          } else {
            // A player sees their own level first, as the mockup shows.
            setView((v) => ({ ...v, level }));
          }
        }
        setGames(all);
        setNights(nightList);
        setTournaments(tournamentList);
        setCreated(new Set(mine.created));
        setJoinedIds(new Set(mine.joined));
        setRemoved(new Set(mine.removed));
        setConnected(new Set(connections.map((p) => p.id)));
        setUserId(uid);
        setViewerInitials(initialsFrom(me?.name));
        setNow(Date.now());
        setMyLevel(ownLevel);
        setFailed(false);
        loadedFor.current = uid;
        lastDiscover = {
          userId: uid,
          games: all,
          created: mine.created,
          joined: mine.joined,
          removed: mine.removed,
          connected: connections.map((p) => p.id),
          viewerInitials: initialsFrom(me?.name),
          nights: nightList,
          tournaments: tournamentList,
          now: Date.now(),
          level,
          myLevel: ownLevel,
        };
      } catch {
        if (!active) return;
        // A failed quiet refresh keeps the list already showing.
        if (fresh) setFailed(true);
      }
      setLoading(false);
      pulled.current?.();
      pulled.current = null;
    })();
    return () => {
      active = false;
    };
  }, [attempt, stored, cached]);

  // Venues come separately: before the venues migration there are none, and
  // a failure here must never cost the list.
  useEffect(() => {
    let active = true;
    getVenues().then((list) => {
      if (active) setVenues(list);
    });
    return () => {
      active = false;
    };
  }, [attempt]);

  // How far each game at a listed venue is, once the location is known.
  const distances = useMemo(() => {
    const out = new Map<string, number>();
    if (!here) return out;
    const byId = new Map(venues.map((v) => [v.id, v]));
    for (const g of games) {
      const v = g.venueId ? byId.get(g.venueId) : undefined;
      if (v) out.set(g.id, distanceKm(here, v));
    }
    return out;
  }, [here, venues, games]);
  const nearOn = here != null && view.near === true;
  const nearestOn = here != null && view.nearest === true;

  // Return to the same place in the list once it has drawn.
  useLayoutEffect(() => {
    if (loading || restoreY.current === 0) return;
    window.scrollTo(0, restoreY.current);
    restoreY.current = 0;
  }, [loading]);

  // Remember the place on the way out, before the next page resets the scroll.
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  useLayoutEffect(() => () => writeStored({ ...viewRef.current, y: window.scrollY }), []);

  const areas = useMemo(() => {
    const seen = new Set<string>();
    for (const g of games) if (g.area) seen.add(g.area);
    return [...seen].sort();
  }, [games]);

  // Everything except the date filter, so "later games" can be counted too.
  const candidates = useMemo(() => {
    const q = view.query.trim().toLowerCase();
    return games.filter(
      (g) =>
        !removed.has(g.id) && // an organiser took them out, so it isn't theirs to see

        matchesLevel(g, view.level, myLevel) &&
        (view.area == null || g.area === view.area) &&
        matchesTime(g, view.time) &&
        (!nearOn || isNear(distances.get(g.id))) &&
        (!view.connectionsOnly || (g.createdBy != null && connected.has(g.createdBy))) &&
        (q === "" || g.venue.toLowerCase().includes(q) || (g.area ?? "").toLowerCase().includes(q)),
    );
  }, [games, removed, connected, myLevel, distances, nearOn, view.query, view.level, view.area, view.time, view.connectionsOnly]);

  const shownAll = useMemo(() => candidates.filter((g) => matchesDates(g, view.dates, now)), [candidates, view.dates, now]);
  // This world's games by day; the other world's further down, quieter.
  const inWorld: World = world ?? "social";
  const shown = useMemo(() => shownAll.filter((g) => worldOf({ kind: "game", isCompetitive: g.isCompetitive }) === inWorld), [shownAll, inWorld]);
  const also = useMemo(() => shownAll.filter((g) => worldOf({ kind: "game", isCompetitive: g.isCompetitive }) !== inWorld), [shownAll, inWorld]);
  const q = view.query.trim().toLowerCase();
  const matchQ = (...texts: string[]) => q === "" || texts.some((t) => t.toLowerCase().includes(q));
  const nightsShown = nights.filter((n) => matchQ(n.title, n.venueName, n.format));
  const tournamentsShown = tournaments.filter((t) => matchQ(t.name, t.venueName));
  const later = view.dates === DEFAULT_DATES ? candidates.filter((g) => g.isCompetitive === (inWorld === "competitive")).length - shown.length : 0;

  const days = useMemo(() => {
    const groups: { heading: string; games: Game[] }[] = [];
    if (nearestOn) {
      // One list, nearest first; games with no known distance go last, by time.
      const far = Number.POSITIVE_INFINITY;
      const sorted = [...shown].sort((a, b) => (distances.get(a.id) ?? far) - (distances.get(b.id) ?? far));
      return sorted.length ? [{ heading: "Nearest First", games: sorted }] : groups;
    }
    for (const game of shown) {
      const heading = dayHeading(game.startsAt, new Date(now));
      const last = groups[groups.length - 1];
      if (last?.heading === heading) last.games.push(game);
      else groups.push({ heading, games: [game] });
    }
    return groups;
  }, [shown, now, nearestOn, distances]);

  const anyGames = games.some((g) => !removed.has(g.id));
  const ready = !loading && !failed;
  const slap = useSlapWindow("discover", ready, moments.slap);
  const changeWorld = (next: World) => {
    moments.played(next);
    setAlsoAll(false);
    switchWorld(next, () => setWorld(next));
  };
  const social = inWorld === "social";
  const nowDate = new Date(now);
  const mineOf = (game: Game) => (created.has(game.id) ? "created" : joinedIds.has(game.id) ? "joined" : null);
  const card = (game: Game) => (
    <GameCard
      key={game.id}
      game={game}
      userId={userId}
      viewerInitials={viewerInitials}
      now={nowDate}
      mine={mineOf(game)}
      km={distances.get(game.id) ?? null}
      showDay={nearestOn}
    />
  );
  // Tickets carry on tilting down the page, across the day headings.
  let ticketNo = social ? Math.min(nightsShown.length, 3) : 0;

  return (
    <PullToRefresh onRefresh={pullRefresh}>
      <header className="ios-nav">
        <h1 className="ios-lt">Discover</h1>
        <Link href="/create" aria-label="New game" className="ios-gcap-i ios-glass ios-press" style={{ color: "var(--ios-label)" }}>
          <Icon name="plus" size={21} />
        </Link>
      </header>
      <WorldScope world={world} lights={moments.lights} />
      <WorldSwitch world={world} onChange={changeWorld} />

      <SearchField value={view.query} onChange={(query) => change({ query })} />

      <div className="ios-chips">
        {here && (
          <>
            <button
              type="button"
              className="ios-chip ios-press"
              data-on={nearOn}
              aria-pressed={nearOn}
              onClick={() => change({ near: !nearOn })}
            >
              Within {NEAR_KM} km
            </button>
            <button
              type="button"
              className="ios-chip ios-press"
              data-on={nearestOn}
              aria-pressed={nearestOn}
              onClick={() => change({ nearest: !nearestOn })}
            >
              Nearest First
            </button>
          </>
        )}
        <FilterChip
          label="Level"
          allLabel="All Levels"
          value={view.level}
          options={myLevel == null ? BANDS : [MY_LEVEL, ...BANDS]}
          active={view.level != null}
          onChange={(level) => change({ level })}
        />
        <FilterChip
          label={DEFAULT_DATES}
          value={view.dates}
          options={DATES}
          active={view.dates !== DEFAULT_DATES}
          onChange={(dates) => change({ dates: dates ?? DEFAULT_DATES })}
        />
        <FilterChip
          label="Area"
          allLabel="All Areas"
          value={view.area}
          options={areas}
          active={view.area != null}
          onChange={(area) => change({ area })}
        />
        <FilterChip
          label="Any Time"
          allLabel="Any Time"
          value={view.time}
          options={TIMES}
          active={view.time != null}
          onChange={(time) => change({ time })}
        />
        <button
          type="button"
          className="ios-chip ios-press"
          data-on={view.connectionsOnly}
          aria-pressed={view.connectionsOnly}
          onClick={() => change({ connectionsOnly: !view.connectionsOnly })}
        >
          Connections Only
        </button>
      </div>

      {venues.length > 0 && !loading && !failed && (location.state.status === "idle" || location.state.status === "asking" || location.state.status === "blocked" || location.state.status === "unavailable") && (
        <LocationCard state={location.state} onAsk={location.ask} onDecline={location.decline} />
      )}

      {view.query.trim() !== "" && <PlayerResults results={players.results} failed={players.failed} retry={players.retry} />}

      {loading ? (
        <div style={{ marginTop: 16 }}>
          <LoadingRally label="Loading games" style={{ marginBottom: 10 }} />
          <div aria-hidden className="ios-skel" style={{ height: 150, margin: "0 16px 10px" }} />
          <div aria-hidden className="ios-skel" style={{ height: 150, margin: "0 16px 10px" }} />
        </div>
      ) : failed ? (
        <div className="ios-card" style={{ marginTop: 16, padding: 20 }} role="alert">
          <div className="ios-t3">Couldn’t Load Games</div>
          <div className="ios-sh ios-sec" style={{ marginTop: 4 }}>
            Check your connection and try again.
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
      ) : (
        <>
          {social && nightsShown.length > 0 && (
            <section style={{ marginTop: 16 }}>
              <div className="ios-sect">
                <h2 className="ios-t3">Social Nights</h2>
                {userId && <MyTickets count={games.filter((g) => (created.has(g.id) || joinedIds.has(g.id)) && Date.parse(g.startsAt) >= now).length} />}
              </div>
              <div className="sx-tickets" data-slap={slap || undefined}>
                {nightsShown.slice(0, 3).map((n, i) => (
                  <NightTicket key={n.id} night={n} now={nowDate} index={i} />
                ))}
              </div>
            </section>
          )}
          {!social && tournamentsShown.length > 0 && (
            <section style={{ marginTop: 16 }}>
              <div className="ios-sect">
                <h2 className="ios-t3">Tournaments</h2>
              </div>
              <div className="ios-list">
                {tournamentsShown.map((t) => (
                  <TournamentRow key={t.id} t={t} />
                ))}
              </div>
            </section>
          )}
          {days.map((day, i) => (
            <section key={day.heading} style={{ marginTop: i === 0 ? 16 : 14 }}>
              <div className="ios-sect">
                <h2 className="ios-t3">{day.heading}</h2>
                <div className="ios-fn ios-sec">
                  {day.games.length} game{day.games.length === 1 ? "" : "s"}
                </div>
              </div>
              {social ? (
                <div className="sx-tickets" data-slap={slap || undefined}>
                  {day.games.map((game) => (
                    <GameTicket key={game.id} game={game} now={nowDate} userId={userId} viewerInitials={viewerInitials} mine={mineOf(game)} index={ticketNo++} />
                  ))}
                </div>
              ) : (
                day.games.map(card)
              )}
            </section>
          ))}

          {later > 0 && (
            <div style={{ display: "flex", margin: "14px 16px 0" }}>
              <button
                type="button"
                className="ios-pill ios-press"
                style={{ border: 0, cursor: "pointer" }}
                onClick={() => change({ dates: "All Dates" })}
              >
                Show {later} Later Game{later === 1 ? "" : "s"}
              </button>
            </div>
          )}

          {(also.length > 0 || (social ? tournamentsShown.length > 0 : nightsShown.length > 0)) && (
            <AlsoOn world={inWorld}>
              {social && tournamentsShown.length > 0 && (
                <div className="ios-list" style={{ marginBottom: 10 }}>
                  {tournamentsShown.slice(0, 2).map((t) => (
                    <TournamentRow key={t.id} t={t} />
                  ))}
                </div>
              )}
              {!social && nightsShown.length > 0 && (
                <div className="ios-list" style={{ marginBottom: 10 }}>
                  {nightsShown.slice(0, 2).map((n) => (
                    <NightRow key={n.id} night={n} />
                  ))}
                </div>
              )}
              {(alsoAll ? also : also.slice(0, ALSO_FIRST)).map(card)}
              {!alsoAll && also.length > ALSO_FIRST && (
                <div style={{ display: "flex", margin: "4px 16px 0" }}>
                  <button type="button" className="ios-pill ios-press" style={{ border: 0, cursor: "pointer" }} onClick={() => setAlsoAll(true)}>
                    Show {also.length - ALSO_FIRST} More {social ? "Competitive" : "Friendly"} Game{also.length - ALSO_FIRST === 1 ? "" : "s"}
                  </button>
                </div>
              )}
            </AlsoOn>
          )}

          {shown.length === 0 && later === 0 && players.results.length === 0 && (
            <div className="ios-card" style={{ marginTop: 16, padding: 20 }}>
              <EmptyCourt />
              <div className="ios-t3">{anyGames ? (also.length > 0 ? (social ? "No Friendly Games Match" : "No Competitive Games Match") : "No Games Match") : "No Open Games Right Now"}</div>
              <div className="ios-sh ios-sec" style={{ marginTop: 4 }}>
                {anyGames
                  ? nearOn
                    ? `Nothing within ${NEAR_KM} km. Try a wider search or another date.`
                    : "Try another level, date or area."
                  : "New games appear here as soon as they’re posted."}
              </div>
              <div style={{ display: "flex", marginTop: 14 }}>
                {anyGames ? (
                  <button
                    type="button"
                    className="ios-pill ios-press"
                    style={{ border: 0, cursor: "pointer" }}
                    onClick={() => setView(CLEAR)}
                  >
                    Clear Filters
                  </button>
                ) : (
                  <Link href="/create" className="ios-pill ios-press">
                    <Icon name="plus" size={15} />
                    New Game
                  </Link>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </PullToRefresh>
  );
}
