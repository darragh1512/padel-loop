"use client";
// A player's profile, at /players/[id]. Anyone can view it. The player themselves
// also gets settings, editing and their code; everyone else can connect, block
// or report. Everything is on the one page: photo and figures at the top, the
// level bar, badges, games and results, and the code at the foot.
//
// Real data only. Each result's rating change isn't stored, so result rows don't
// show one. The level figure rolls from the number you last saw to the new one
// after a result, with the change beside it, once.
//
// Like the rest of the app this reads the player client-side using the shared
// Supabase client, so the same auth/env setup applies everywhere.

import PlayerEvents from "@/components/PlayerEvents";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import EditProfileSheet from "@/components/EditProfileSheet";
import Alert from "@/components/ios/Alert";
import GameRow from "@/components/ios/GameRow";
import Icon, { type IconName } from "@/components/ios/Icon";
import { Floodlights } from "@/components/ios/Moments";
import BadgeWall from "@/components/BadgeWall";
import Monogram from "@/components/ios/Monogram";
import PlayerQRCode from "@/components/PlayerQRCode";
import QRScanner from "@/components/QRScanner";
import ReportDialog from "@/components/ReportDialog";
import { profileLevel, withPlayers } from "@/lib/data";
import LevelSetup, { type LevelChoice } from "@/components/LevelSetup";
import { formatLevel, reliabilityFrom } from "@/lib/level";
import { previousPath } from "@/lib/navMemory";
import { getSignedInUser } from "@/lib/session";
import type { Game as GameCardData } from "@/lib/types";
import { computeBadges, getActivityCounts, type BadgeProgress } from "../../badges";
import { blockUser, getBlockedIds, isBlocked, unblockUser } from "../../blocks";
import { areConnected, connect, disconnect, getConnectionCount } from "../../connections";
import { getUpcomingGamesFor } from "../../games";
import {
  getPlayerMatchStats,
  getRecentResults,
  type PlayerMatchStats,
  type RecentResult,
} from "../../match-results";
import { getProfile, setStartingLevel, type Profile } from "../../profiles";
import { shareInvite } from "@/lib/invite";

const UPCOMING_ROWS = 2;
const RECENT_ROWS = 5; // also the W and L run beside "Results"
const SHOWN_RESULTS = 3;

// Pull a player id out of a scanned code. Only accepts our own profile URL
// shape (any origin — we never navigate to the scanned URL itself, just lift
// the id and route to it inside this app).
function extractPlayerId(scanned: string): string | null {
  try {
    const parsed = new URL(scanned);
    const match = parsed.pathname.match(/^\/players\/([^/]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

/* The level the player last saw, so a change only rolls once. */
function seenRatingKey(id: string) {
  return `level-seen:${id}`;
}
function readSeenRating(id: string): number | null {
  try {
    const raw = localStorage.getItem(seenRatingKey(id));
    return raw == null ? null : Number(raw);
  } catch {
    return null;
  }
}
function writeSeenRating(id: string, rating: number) {
  try {
    localStorage.setItem(seenRatingKey(id), String(rating));
  } catch {
    // Private browsing can refuse this. The change just won't be shown.
  }
}

/* Digits roll from the old number to the new one: 300 ms, easing out. */
function RollingNumber({
  from,
  to,
  format = (n: number) => n.toLocaleString("en-IE"),
}: {
  from: number | null;
  to: number;
  format?: (n: number) => string;
}) {
  const next = format(to);
  if (from == null || from === to) return <>{next}</>;
  const old = format(from).padStart(next.length, " ");
  if (old === next) return <>{next}</>;
  return (
    <span className="ios-roll" aria-label={next}>
      {[...next].map((char, i) =>
        old[i] === char ? (
          <span key={i} aria-hidden>{char}</span>
        ) : (
          <span key={i} className="ios-roll-digit" aria-hidden>
            <span>{old[i] === " " ? " " : old[i]}</span>
            <span>{char}</span>
          </span>
        ),
      )}
    </span>
  );
}

/* One figure in the header: a scoreboard number over its name. */
function Stat({ value, label, href }: { value: React.ReactNode; label: string; href?: string }) {
  const inner = (
    <>
      <span className="pf-num">{value}</span>
      <span className="ios-fn ios-sec">{label}</span>
    </>
  );
  return href ? (
    <Link href={href} className="pf-stat ios-link ios-press">
      {inner}
    </Link>
  ) : (
    <div className="pf-stat">{inner}</div>
  );
}

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="ios">
      {children}
      <BottomNav />
    </main>
  );
}

function ToolButton({ label, onPress, icon }: { label: string; onPress: () => void; icon: IconName }) {
  return (
    <button type="button" className="ios-gcap-i ios-glass ios-press" aria-label={label} onClick={onPress}>
      <Icon name={icon} size={20} />
    </button>
  );
}

/* A page pushed from the profile: setting your level. */
function SubPage({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) {
  return (
    <PageShell>
      <div className="ios-profile-tools">
        <ToolButton label="Back to profile" icon="chevron-left" onPress={onBack} />
      </div>
      <h1 className="ios-lt" style={{ padding: "calc(var(--ios-top-gap) + 52px) 20px 8px" }}>
        {title}
      </h1>
      {children}
    </PageShell>
  );
}

function LevelPage({
  onBack,
  onSaved,
}: {
  onBack: () => void;
  onSaved: (level: number, source: LevelChoice["source"]) => void;
}) {
  const [choice, setChoice] = useState<LevelChoice | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!choice || saving) return;
    setSaving(true);
    setError(null);
    const result = await setStartingLevel(choice.level, choice.source);
    setSaving(false);
    if ("error" in result) setError(result.error);
    else onSaved(result.level, choice.source);
  }

  return (
    <SubPage title="Your Level" onBack={onBack}>
      <p className="ios-sh ios-sec" style={{ margin: "4px 32px 14px" }}>
        Levels go from 0 to 7, like Playtomic. This sets where you start; after your first counted match, only results move it.
      </p>
      <LevelSetup onChange={setChoice} />
      {error && (
        <div className="ios-fn ios-destructive" role="alert" style={{ padding: "8px 32px 0" }}>
          {error}
        </div>
      )}
      <div style={{ display: "flex", margin: "16px 16px 24px" }}>
        <button type="button" className="ios-wide-btn" data-tone="fill" disabled={!choice || saving} aria-busy={saving || undefined} onClick={save}>
          {saving ? "Saving…" : "Save My Level"}
        </button>
      </div>
    </SubPage>
  );
}

/* The player's code, at the foot of their own profile: ready to be scanned,
   with nothing to open first. Scanning someone else's swaps in the camera. */
function CodeCard({ playerId, name }: { playerId: string; name: string }) {
  const router = useRouter();
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanKey, setScanKey] = useState(0); // bumped to restart the camera after a bad scan

  function handleScan(text: string) {
    const id = extractPlayerId(text);
    if (id) router.push(`/players/${id}`);
    else setScanError("That doesn’t look like a Padel Loop player code.");
  }

  return (
    <section style={{ marginTop: 22 }} data-testid="my-code">
      <div className="ios-sect">
        <h2 className="ios-t3">{scanning ? "Scan a Code" : "My Code"}</h2>
      </div>
      <div className="ios-card" style={{ padding: "20px 16px 16px", textAlign: "center" }}>
        {scanning ? (
          <>
            <QRScanner key={scanKey} onScan={handleScan} />
            {scanError && (
              <div style={{ marginTop: 10 }} role="alert">
                <div className="ios-fn ios-destructive">{scanError}</div>
                <button
                  type="button"
                  className="ios-text-btn ios-cl ios-acc ios-md"
                  onClick={() => {
                    setScanError(null);
                    setScanKey((k) => k + 1); // remounts the scanner, which restarts the camera
                  }}
                >
                  Scan Again
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="pf-qr">
              <PlayerQRCode url={`${window.location.origin}/players/${playerId}`} />
            </div>
            <div className="ios-fn ios-sec" style={{ marginTop: 12 }}>
              Scan to add {name}
            </div>
          </>
        )}
        <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
          <button
            type="button"
            className="ios-pill ios-press"
            style={{ border: 0, cursor: "pointer" }}
            onClick={() => {
              setScanning((on) => !on);
              setScanError(null);
            }}
          >
            {scanning ? "My Code" : "Scan a Code"}
          </button>
          <Link href="/search" className="ios-pill ios-press">
            Find by Name
          </Link>
        </div>
      </div>
    </section>
  );
}

// The last copy of each profile shown, kept while the app is open, so coming back
// to Profile (or a player) shows it at once and refreshes it quietly, as Home
// does. Kept per player, and only for the same person looking.
type ProfileData = {
  viewerId: string | null;
  profile: Profile | null;
  upcoming: GameCardData[];
  results: RecentResult[];
  blockedIds: string[];
  matchStats: PlayerMatchStats;
  activity: { played: number; organised: number };
  connCount: number;
  connected: boolean;
  blocked: boolean;
};
const lastProfiles = new Map<string, ProfileData>();

export default function PlayerProfilePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const playerId = params.id;

  const [cached] = useState(() => lastProfiles.get(playerId) ?? null);
  const [loading, setLoading] = useState(cached == null);
  // Separate from "player not found". A failed load rendering as a missing
  // player tells somebody their friend deleted their account.
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [profile, setProfile] = useState<Profile | null>(cached?.profile ?? null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(cached?.viewerId ?? null);
  const [upcoming, setUpcoming] = useState<GameCardData[]>(cached?.upcoming ?? []);
  const [results, setResults] = useState<RecentResult[]>(cached?.results ?? []);
  const [blockedIds, setBlockedIds] = useState<Set<string>>(() => new Set(cached?.blockedIds));
  const [matchStats, setMatchStats] = useState<PlayerMatchStats>(
    cached?.matchStats ?? {
      reliability: { recorded: 0, attended: 0, percent: null },
      played: 0,
      won: 0,
      lost: 0,
    },
  );
  // Games played and organised, for badges.
  const [activity, setActivity] = useState(cached?.activity ?? { played: 0, organised: 0 });
  const [connCount, setConnCount] = useState(cached?.connCount ?? 0);
  const [connected, setConnected] = useState(cached?.connected ?? false);
  const [connBusy, setConnBusy] = useState(false);
  const [blocked, setBlocked] = useState(cached?.blocked ?? false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [confirmingBlock, setConfirmingBlock] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [page, setPage] = useState<"profile" | "level">("profile");
  const [ratingFrom, setRatingFrom] = useState<number | null>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const profileScroll = useRef(0);

  const isOwner = currentUserId === playerId;

  useEffect(() => {
    let active = true;
    (async () => {
      // Who is looking is known on the phone, so everything else can be asked
      // for at once rather than in two rounds.
      const { data: auth } = await getSignedInUser();
      const viewerId = auth.user?.id ?? null;
      // Someone else signed in on this phone: start clean rather than show
      // what the last person saw.
      const fresh = cached == null || cached.viewerId !== viewerId;
      if (fresh && cached) {
        lastProfiles.clear();
        setLoading(true);
      }
      let loaded, cards, count, stats, hist, recent, blockedList, isConn, viewerBlocked;
      try {
        [loaded, cards, count, stats, hist, recent, blockedList, isConn, viewerBlocked] = await Promise.all([
          getProfile(playerId),
          // The rows already hold each game, so only the players are added.
          getUpcomingGamesFor(playerId).then((games) => withPlayers(games.slice(0, UPCOMING_ROWS))),
          getConnectionCount(playerId),
          getPlayerMatchStats(playerId),
          getActivityCounts(playerId),
          getRecentResults(playerId, RECENT_ROWS),
          getBlockedIds(viewerId),
          viewerId && viewerId !== playerId ? areConnected(viewerId, playerId) : Promise.resolve(false),
          viewerId && viewerId !== playerId ? isBlocked(viewerId, playerId) : Promise.resolve(false),
        ]);
      } catch {
        if (!active) return;
        // A failed quiet refresh keeps the profile already showing.
        if (fresh) setFailed(true);
        setLoading(false);
        return;
      }
      if (!active) return;

      setFailed(false);
      setProfile(loaded);
      setCurrentUserId(viewerId);
      setUpcoming(cards);
      setResults(recent);
      setBlockedIds(blockedList);
      setConnCount(count);
      setMatchStats(stats);
      setActivity(hist);
      setConnected(isConn);
      setBlocked(viewerBlocked);
      const loadedLevel = profileLevel(loaded);
      if (viewerId === playerId && loadedLevel != null) {
        const seen = readSeenRating(playerId);
        if (seen != null && seen !== loadedLevel) setRatingFrom(seen);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [playerId, attempt, cached]);

  // Keep the remembered copy in step with what's on screen, including connecting
  // and blocking done here.
  useEffect(() => {
    if (loading || failed) return;
    lastProfiles.set(playerId, {
      viewerId: currentUserId,
      profile,
      upcoming,
      results,
      blockedIds: [...blockedIds],
      matchStats,
      activity,
      connCount,
      connected,
      blocked,
    });
  }, [loading, failed, playerId, currentUserId, profile, upcoming, results, blockedIds, matchStats, activity, connCount, connected, blocked]);

  // Remember the level once it has been shown, so the same change never rolls twice.
  const shownLevel = profileLevel(profile);
  useEffect(() => {
    if (!isOwner || shownLevel == null) return;
    const timer = setTimeout(() => writeSeenRating(playerId, shownLevel), 1000);
    return () => clearTimeout(timer);
  }, [isOwner, playerId, shownLevel]);

  // Setting your level starts at its top; coming back returns to the same place.
  useLayoutEffect(() => {
    window.scrollTo(0, page === "profile" ? profileScroll.current : 0);
  }, [page]);

  function openPage(next: "level") {
    profileScroll.current = window.scrollY;
    setPage(next);
  }

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 2500);
    return () => clearTimeout(timer);
  }, [message]);

  const badges: BadgeProgress[] = useMemo(
    () =>
      computeBadges({
        games: activity.played,
        organised: activity.organised,
        connections: connCount,
        results: matchStats.played,
      }),
    [connCount, matchStats.played, activity],
  );

  async function handleToggleConnect() {
    if (!currentUserId) {
      router.push("/login");
      return;
    }
    if (connBusy) return;
    setConnBusy(true);
    if (connected) {
      const result = await disconnect(currentUserId, playerId);
      if ("ok" in result) {
        setConnected(false);
        setConnCount((c) => Math.max(0, c - 1));
      } else {
        setMessage("Couldn’t disconnect. Check your connection and try again.");
      }
    } else {
      const result = await connect(currentUserId, playerId);
      if ("ok" in result) {
        setConnected(true);
        setConnCount((c) => c + 1);
      } else {
        setMessage("Couldn’t connect. Check your connection and try again.");
      }
    }
    setConnBusy(false);
  }

  async function handleBlock() {
    if (!currentUserId || blockBusy) return;
    setBlockBusy(true);
    const result = await blockUser(currentUserId, playerId);
    if ("ok" in result) {
      setBlocked(true);
      // Blocking drops any connection between the two in the database.
      setConnected(false);
    } else {
      setMessage(result.error);
    }
    setConfirmingBlock(false);
    setBlockBusy(false);
  }

  async function handleUnblock() {
    if (!currentUserId || blockBusy) return;
    setBlockBusy(true);
    const result = await unblockUser(currentUserId, playerId);
    if ("ok" in result) setBlocked(false);
    else setMessage(result.error);
    setBlockBusy(false);
  }

  function goBack() {
    if (previousPath()) router.back();
    else router.push("/discover"); // arrived from a shared link: nothing to go back to
  }

  if (loading) {
    return (
      <PageShell>
        <div aria-hidden style={{ paddingTop: "calc(var(--ios-top-gap) + 30px)" }}>
          <div className="ios-skel" style={{ width: 86, height: 86, borderRadius: "50%", margin: "26px 20px 0" }} />
          <div className="ios-skel" style={{ height: 44, margin: "90px 16px 0" }} />
          <div className="ios-skel" style={{ height: 180, margin: "18px 16px 0" }} />
        </div>
      </PageShell>
    );
  }

  // Ordered BEFORE the not-found branch on purpose: a read that failed is not
  // evidence that the player is gone.
  if (failed) {
    return (
      <PageShell>
        <div className="ios-card" style={{ marginTop: "calc(var(--ios-top-gap) + 30px)", padding: 20 }} role="alert">
          <div className="ios-t3">Couldn’t Load This Profile</div>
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
      </PageShell>
    );
  }

  if (!profile) {
    return (
      <PageShell>
        <div className="ios-card" style={{ marginTop: "calc(var(--ios-top-gap) + 30px)", padding: 20 }}>
          <div className="ios-t3">Player Not Found</div>
          <div className="ios-sh ios-sec" style={{ marginTop: 4 }}>
            This player doesn’t have a profile yet.
          </div>
          <div style={{ display: "flex", marginTop: 14 }}>
            <Link href="/" className="ios-pill ios-press">
              Back to Home
            </Link>
          </div>
        </div>
      </PageShell>
    );
  }

  const name = profile.name || "Player";

  if (page === "level" && isOwner)
    return (
      <LevelPage
        onBack={() => setPage("profile")}
        onSaved={(level, source) => {
          setProfile((p) => (p ? { ...p, level, level_source: source } : p));
          setPage("profile");
        }}
      />
    );

  const club = [profile.home_club, profile.home_area].filter(Boolean).join(", ");
  const level = shownLevel;
  const levelMatches = profile.level_matches ?? 0;
  const levelReliability = reliabilityFrom(levelMatches);
  // The level can be set by hand only until the first counted match.
  const canSetLevel = isOwner && levelMatches === 0;
  const change = ratingFrom != null && level != null ? Math.round((level - ratingFrom) * 100) / 100 : 0;

  // Attendance shows only once there's enough of it to be fair.
  const turnsUp = matchStats.reliability.percent;
  // How far through this whole level they are: 3.6 is 60% of the way from 3 to 4.
  const floor = level == null ? 0 : Math.min(Math.floor(level), 6);
  const progress = level == null ? 0 : Math.round((level - floor) * 100);
  const run = [...results].reverse(); // oldest first, so the latest is on the right

  async function invite() {
    const result = await shareInvite(playerId);
    if (result === "copied") setMessage("Invite link copied. Friends who join from it are connected with you.");
    else if (typeof result === "object") setMessage(`Your invite link: ${result.url}`);
  }

  return (
    <PageShell>
      <div className="ios-profile-tools">
        {isOwner ? (
          <>
            <span />
            <Link href="/profile" aria-label="Settings" className="ios-gcap-i ios-glass ios-press">
              <Icon name="gear" size={24} />
            </Link>
          </>
        ) : (
          <>
            <ToolButton label="Back" icon="chevron-left" onPress={goBack} />
            {currentUserId && (
              <button
                ref={moreButton}
                type="button"
                className="ios-gcap-i ios-glass ios-press"
                aria-label="More"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <Icon name="ellipsis" size={24} />
              </button>
            )}
          </>
        )}
      </div>

      {menuOpen && (
        <>
          <button
            type="button"
            className="ios-menu-scrim"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={() => {
              setMenuOpen(false);
              moreButton.current?.focus();
            }}
          />
          <div
            className="ios-menu ios-game-menu"
            role="menu"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setMenuOpen(false);
                moreButton.current?.focus();
              }
            }}
          >
            <button
              type="button"
              role="menuitem"
              autoFocus
              className="ios-menu-item"
              style={{ paddingLeft: 14 }}
              disabled={blockBusy}
              onClick={() => {
                setMenuOpen(false);
                if (blocked) handleUnblock();
                else setConfirmingBlock(true);
              }}
            >
              {blocked ? "Unblock" : "Block"}
            </button>
            <button
              type="button"
              role="menuitem"
              className="ios-menu-item"
              style={{ paddingLeft: 14 }}
              data-destructive
              onClick={() => {
                setMenuOpen(false);
                setReporting(true);
              }}
            >
              Report
            </button>
          </div>
        </>
      )}

      <header className="pf-head">
        <Floodlights />
        <div className="pf-top">
          <div className="pf-avatar" style={{ "--pf-progress": `${progress}%` } as React.CSSProperties}>
            <Monogram name={name} photoUrl={profile.avatar_url} size={86} />
            {level != null && <span className="pf-level-pill" aria-hidden>{formatLevel(level)}</span>}
          </div>
          <div className="pf-stats">
            <Stat value={matchStats.played.toLocaleString("en-IE")} label="Played" />
            <Stat value={matchStats.won.toLocaleString("en-IE")} label="Won" />
            <Stat value={connCount.toLocaleString("en-IE")} label="Connections" href={isOwner ? "/connections" : undefined} />
          </div>
        </div>
        <h1 className="ios-t1 pf-name">{name}</h1>
        {club && <div className="ios-sh ios-sec">{club}</div>}
        {profile.bio && (
          <p className="ios-sh" style={{ margin: "4px 0 0", whiteSpace: "pre-line" }}>
            {profile.bio}
          </p>
        )}

        {isOwner ? (
          <div className="pf-actions">
            <button type="button" className="ios-pill ios-press" onClick={() => setEditing(true)}>
              Edit Profile
            </button>
            <button type="button" className="ios-pill ios-press" onClick={invite}>
              <Icon name="share" size={16} />
              Invite Friends
            </button>
          </div>
        ) : (
          <div className="pf-actions">
            <button
              type="button"
              className="ios-wide-btn"
              data-tone={connected ? "tint" : "fill"}
              disabled={connBusy || blocked}
              aria-busy={connBusy || undefined}
              onClick={handleToggleConnect}
            >
              {blocked ? "Blocked" : connected ? "Connected" : "Connect"}
              {connected && <Icon name="check" size={15} />}
            </button>
          </div>
        )}
      </header>

      {level != null ? (
        <div className="ios-card pf-level">
          <div className="pf-level-row">
            <span className="ios-sh ios-sb">Level</span>
            <span className="pf-level-num">
              <RollingNumber from={ratingFrom} to={level} format={formatLevel} />
              {change !== 0 && (
                <span className={change > 0 ? "ios-rating-change ios-fn ios-acc ios-sb" : "ios-rating-change ios-fn ios-sb"}>
                  {" "}
                  {change > 0 ? `+${change.toFixed(2)}` : `−${Math.abs(change).toFixed(2)}`}
                </span>
              )}
            </span>
          </div>
          <div className="pf-xp">
            <span aria-hidden>{floor}</span>
            <div
              className="ios-level-meter ios-grow"
              role="progressbar"
              aria-label={`Progress from level ${floor} to level ${floor + 1}`}
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <i style={{ width: `${progress}%` }} />
            </div>
            <span aria-hidden>{floor + 1}</span>
          </div>
          <div className="ios-fn ios-sec">
            {levelReliability}% reliable, from {levelMatches} confirmed {levelMatches === 1 ? "match" : "matches"}
            {turnsUp != null && ` · Turns up ${turnsUp}%`}
          </div>
          {canSetLevel && (
            <button type="button" className="ios-text-btn ios-cl ios-acc ios-md" style={{ padding: 0 }} onClick={() => openPage("level")}>
              Redo the Level Questions
            </button>
          )}
        </div>
      ) : canSetLevel ? (
        <div className="ios-card" style={{ marginTop: 14, padding: "14px 16px" }}>
          <div className="ios-hl">Set Your Level</div>
          <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>
            Six quick questions, or your Playtomic level, so you see games that suit you.
          </div>
          <div style={{ display: "flex", marginTop: 12 }}>
            <button type="button" className="ios-wide-btn" data-tone="fill" onClick={() => openPage("level")}>
              Set Your Level
            </button>
          </div>
        </div>
      ) : (
        <div className="ios-card ios-sh ios-sec" style={{ marginTop: 14, padding: "14px 16px" }}>
          Level not set
        </div>
      )}

      <BadgeWall badges={badges} showNext={isOwner} />

      <section style={{ marginTop: 22 }}>
        <div className="ios-sect">
          <h2 className="ios-t3">Upcoming</h2>
          {isOwner && (
            <Link href="/my-games" className="ios-cl ios-acc ios-md ios-link">
              See All
            </Link>
          )}
        </div>
        {upcoming.length > 0 ? (
          <div className="ios-list">
            {upcoming.map((game) => (
              <GameRow key={game.id} game={game} />
            ))}
          </div>
        ) : (
          <div className="ios-card ios-sh ios-sec" style={{ padding: 16 }}>
            {isOwner ? "Nothing coming up. Your next game is waiting on Discover." : `${name} has no games coming up.`}
          </div>
        )}
      </section>

      <section style={{ marginTop: 22 }}>
        <div className="ios-sect">
          <h2 className="ios-t3">Results</h2>
          {run.length > 1 && (
            <div className="pf-run" role="img" aria-label={`Last ${run.length} matches, latest last: ${run.map((r) => (r.won ? "won" : "lost")).join(", ")}`}>
              {run.map((r) => (
                <span key={r.id} data-won={r.won} aria-hidden>
                  {r.won ? "W" : "L"}
                </span>
              ))}
            </div>
          )}
        </div>
        {results.length > 0 ? (
          <div className="ios-list">
            {results.slice(0, SHOWN_RESULTS).map((result) => {
              const partner = result.partner && !blockedIds.has(result.partner.id) ? result.partner.name : null;
              return (
                <div key={result.id} className="ios-row" style={{ padding: "9px 16px" }}>
                  <div className="ios-grow">
                    <div className="ios-bd">
                      <span className="ios-sb">{result.won ? "Won" : "Lost"}</span> {result.score}
                    </div>
                    <div className="ios-fn ios-sec">
                      {[result.when, result.venue, partner && `with ${partner}`].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  {!result.rated ? (
                    <div className="ios-fn ios-sec">Not rated</div>
                  ) : result.friendly ? (
                    <div className="ios-fn ios-sec">Friendly</div>
                  ) : (
                    result.levelChange != null &&
                    result.levelChange !== 0 && (
                      <div className={result.won ? "ios-sh ios-md" : "ios-sh ios-md ios-sec"}>
                        {result.levelChange > 0 ? `+${result.levelChange.toFixed(2)}` : `−${Math.abs(result.levelChange).toFixed(2)}`}
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="ios-card ios-sh ios-sec" style={{ padding: 16 }}>
            No confirmed results yet.
          </div>
        )}
      </section>

      <PlayerEvents playerId={playerId} />

      {isOwner && <CodeCard playerId={playerId} name={name} />}

      <div style={{ height: 16 }} />

      {message && (
        <div className="ios-toast ios-glass ios-fn" style={{ bottom: 91 }} role="status">
          {message}
        </div>
      )}

      {editing && (
        <EditProfileSheet
          profile={profile}
          onClose={() => setEditing(false)}
          onChanged={(patch) => setProfile((p) => (p ? { ...p, ...patch } : p))}
        />
      )}

      {currentUserId && (
        <ReportDialog
          open={reporting}
          onClose={() => setReporting(false)}
          reporterId={currentUserId}
          reportedId={playerId}
          reportedName={profile.name}
          context="profile"
          alreadyBlocked={blocked}
          onBlocked={() => {
            setBlocked(true);
            setConnected(false); // blocking drops the connection
          }}
        />
      )}

      <Alert
        open={confirmingBlock}
        onClose={() => {
          if (!blockBusy) setConfirmingBlock(false);
        }}
        title={`Block ${name}?`}
        actions={[
          { label: "Cancel", bold: true, disabled: blockBusy, onPress: () => setConfirmingBlock(false) },
          { label: "Block", destructive: true, busy: blockBusy, onPress: handleBlock },
        ]}
      >
        They won’t be told. They’ll disappear from your search, connections and chats, and any connection between you is
        removed. It can’t take either of you out of a game you’ve both joined: they stay on the player list, marked as
        blocked, and you can leave if you’d rather not play.
      </Alert>
    </PageShell>
  );
}
