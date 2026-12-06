"use client";
// A player's profile, at /players/[id]. Anyone can view it. The player themselves
// also gets settings, editing, their QR code and My Games; everyone else can
// connect, block or report.
//
// Real data only. Each result's rating change isn't stored, so result rows don't
// show one. The Rating figure rolls from the number you last saw to the new one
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
  RELIABILITY_MIN_GAMES,
  type PlayerMatchStats,
  type RecentResult,
} from "../../match-results";
import { getProfile, setStartingLevel, type Profile } from "../../profiles";
import { shareInvite } from "@/lib/invite";

const UPCOMING_ROWS = 2;
const RECENT_ROWS = 2;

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

function Stat({ value, label, extra }: { value: React.ReactNode; label: string; extra?: React.ReactNode }) {
  return (
    <div style={{ flex: 1, textAlign: "center" }}>
      <div className="ios-t2">{value}</div>
      <div className="ios-fn ios-sec">
        {label}
        {extra}
      </div>
    </div>
  );
}

function ListRow({
  icon,
  label,
  value,
  sub,
  href,
  onPress,
}: {
  icon: IconName;
  label: string;
  value?: string;
  sub?: string;
  href?: string;
  onPress?: () => void;
}) {
  const inner = (
    <>
      <span className="ios-rico">
        <Icon name={icon} size={22} />
      </span>
      <span className="ios-grow" style={{ textAlign: "left" }}>
        <span className="ios-bd" style={{ display: "block" }}>{label}</span>
        {sub && <span className="ios-fn ios-sec" style={{ display: "block" }}>{sub}</span>}
      </span>
      {value && <span className="ios-bd ios-sec">{value}</span>}
      {(href || onPress) && (
        <span className="ios-chev">
          <Icon name="chevron-right" size={13} />
        </span>
      )}
    </>
  );
  const style = { minHeight: 48, padding: sub ? "9px 16px" : "0 16px", "--ios-inset": "52px" } as React.CSSProperties;
  if (href) {
    return (
      <Link href={href} className="ios-row ios-link" style={style}>
        {inner}
      </Link>
    );
  }
  if (onPress) {
    return (
      <button type="button" className="ios-row ios-toggle-row" style={style} onClick={onPress}>
        {inner}
      </button>
    );
  }
  return (
    <div className="ios-row" style={style}>
      {inner}
    </div>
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

/* A page pushed from the profile: Badges or My Code. */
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

function BadgesPage({ badges, onBack }: { badges: BadgeProgress[]; onBack: () => void }) {
  return (
    <SubPage title="Badges" onBack={onBack}>
      {badges.map((family) => (
        <section key={family.family} style={{ marginTop: 10 }}>
          <div className="ios-sect">
            <h2 className="ios-t3">{family.label}</h2>
            <div className="ios-fn ios-sec">{family.value}</div>
          </div>
          <div className="ios-list">
            {family.earned.map((badge) => (
              <div key={badge.id} className="ios-row" style={{ padding: "9px 16px" }}>
                <div className="ios-grow">
                  <div className="ios-bd">{badge.title}</div>
                  <div className="ios-fn ios-sec">{badge.blurb}</div>
                </div>
                <span className="ios-acc" aria-label="Earned">
                  <Icon name="check" size={16} />
                </span>
              </div>
            ))}
            {family.next && (
              <div className="ios-row" style={{ padding: "9px 16px" }}>
                <div className="ios-grow">
                  <div className="ios-bd">{family.next.title}</div>
                  <div
                    className="ios-progress"
                    role="progressbar"
                    aria-valuenow={family.value}
                    aria-valuemax={family.next.threshold}
                    aria-label={`${family.value} of ${family.next.threshold}`}
                  >
                    <i style={{ width: `${Math.min(100, (family.value / family.next.threshold) * 100)}%` }} />
                  </div>
                </div>
                <div className="ios-fn ios-sec" style={{ whiteSpace: "nowrap" }}>
                  {family.value} of {family.next.threshold}
                </div>
              </div>
            )}
          </div>
        </section>
      ))}
    </SubPage>
  );
}

function CodePage({ playerId, name, onBack }: { playerId: string; name: string; onBack: () => void }) {
  const router = useRouter();
  const [panel, setPanel] = useState<"code" | "scan">("code");
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanKey, setScanKey] = useState(0); // bumped to restart the camera after a bad scan

  function handleScan(text: string) {
    const id = extractPlayerId(text);
    if (id) router.push(`/players/${id}`);
    else setScanError("That doesn’t look like a Padel Loop player code.");
  }

  return (
    <SubPage title={panel === "code" ? "My Code" : "Scan a Code"} onBack={onBack}>
      <div className="ios-card" style={{ padding: 20, marginTop: 6, textAlign: "center" }}>
        {panel === "code" ? (
          <>
            <PlayerQRCode url={`${window.location.origin}/players/${playerId}`} />
            <div className="ios-fn ios-sec" style={{ marginTop: 10 }}>
              Scan to add {name}
            </div>
          </>
        ) : (
          <>
            <QRScanner key={scanKey} onScan={handleScan} />
            {scanError && (
              <div style={{ marginTop: 10 }} role="alert">
                <div className="ios-fn ios-destructive">{scanError}</div>
                <button
                  type="button"
                  className="ios-cl ios-acc ios-md"
                  style={{ border: 0, padding: 0, background: "none", cursor: "pointer", marginTop: 2 }}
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
        )}
      </div>
      <div style={{ display: "flex", gap: 8, margin: "12px 16px 0" }}>
        <button
          type="button"
          className="ios-pill ios-press"
          style={{ border: 0, cursor: "pointer" }}
          onClick={() => {
            setPanel(panel === "code" ? "scan" : "code");
            setScanError(null);
          }}
        >
          {panel === "code" ? "Scan a Code" : "My Code"}
        </button>
        <Link href="/search" className="ios-pill ios-press">
          Find by Name
        </Link>
      </div>
    </SubPage>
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
  const [page, setPage] = useState<"profile" | "badges" | "code" | "level">("profile");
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

  // Badges and My Code start at their top; coming back returns to the same place.
  useLayoutEffect(() => {
    window.scrollTo(0, page === "profile" ? profileScroll.current : 0);
  }, [page]);

  function openPage(next: "badges" | "code" | "level") {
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
  const earnedBadges = badges.reduce((n, family) => n + family.earned.length, 0);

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
          <div className="ios-skel" style={{ width: 84, height: 84, borderRadius: "50%", margin: "0 auto" }} />
          <div className="ios-skel" style={{ height: 76, margin: "60px 16px 0" }} />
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

  if (page === "badges") return <BadgesPage badges={badges} onBack={() => setPage("profile")} />;
  if (page === "code" && isOwner) return <CodePage playerId={playerId} name={name} onBack={() => setPage("profile")} />;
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
  const subtitle = [level != null ? `Level ${formatLevel(level)}` : "Level not set", club].filter(Boolean).join(" · ");
  const change = ratingFrom != null && level != null ? Math.round((level - ratingFrom) * 100) / 100 : 0;

  // Spelled out whenever there is no number, so a blank never reads as a bad
  // score: attendance is only recorded on results confirmed since it was added.
  const reliability = matchStats.reliability;
  const reliabilityNote =
    reliability.percent != null
      ? `Turned up to ${reliability.attended} of ${reliability.recorded} recorded games.`
      : reliability.recorded === 0
        ? "Starts counting when a match result is confirmed."
        : `Shows after ${RELIABILITY_MIN_GAMES} recorded games. ${reliability.recorded} so far.`;

  return (
    <PageShell>
      <div className="ios-profile-tools">
        {isOwner ? (
          <>
            <Link href="/profile" aria-label="Settings" className="ios-gcap-i ios-glass ios-press">
              <Icon name="gear" size={24} />
            </Link>
            <button type="button" className="ios-sheet-btn ios-glass ios-press" onClick={() => setEditing(true)}>
              Edit
            </button>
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

      <header className="ios-profile-head">
        <Monogram name={name} photoUrl={profile.avatar_url} size={84} />
        <h1 className="ios-t1" style={{ marginTop: 8 }}>{name}</h1>
        <div className="ios-sh ios-sec">{subtitle}</div>
        {profile.bio && (
          <p className="ios-sh" style={{ margin: "6px 20px 0", whiteSpace: "pre-line" }}>
            {profile.bio}
          </p>
        )}
      </header>

      <div className="ios-card" style={{ marginTop: 14, padding: "12px 0", display: "flex" }}>
        <Stat
          value={level != null ? <RollingNumber from={ratingFrom} to={level} format={formatLevel} /> : "—"}
          label="Level"
          extra={
            change !== 0 && (
              <span className={change > 0 ? "ios-rating-change ios-acc ios-sb" : "ios-rating-change ios-sb"}>
                {" "}
                {change > 0 ? `+${change.toFixed(2)}` : `−${Math.abs(change).toFixed(2)}`}
              </span>
            )
          }
        />
        <div style={{ width: 0.5, background: "var(--ios-sep)", margin: "6px 0" }} />
        <Stat value={matchStats.played.toLocaleString("en-IE")} label="Played" />
        <div style={{ width: 0.5, background: "var(--ios-sep)", margin: "6px 0" }} />
        <Stat value={matchStats.won.toLocaleString("en-IE")} label="Won" />
      </div>

      {level != null ? (
        <div className="ios-card" style={{ marginTop: 10, padding: "12px 16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
            <span className="ios-sh">Level Reliability</span>
            <span className="ios-sh ios-sb">{levelReliability}%</span>
          </div>
          <div
            className="ios-level-meter"
            role="progressbar"
            aria-label="Level reliability"
            aria-valuenow={levelReliability}
            aria-valuemin={0}
            aria-valuemax={100}
            style={{ marginTop: 6 }}
          >
            <i style={{ width: `${levelReliability}%` }} />
          </div>
          <div className="ios-fn ios-sec" style={{ marginTop: 6 }}>
            {levelMatches === 0
              ? "Rises with every confirmed match. New levels move quickly, then settle."
              : `From ${levelMatches} confirmed ${levelMatches === 1 ? "match" : "matches"}. The higher it is, the less one result moves the level.`}
          </div>
          {canSetLevel && (
            <button type="button" className="ios-text-btn ios-cl ios-acc ios-md" style={{ marginTop: 6, padding: 0 }} onClick={() => openPage("level")}>
              Redo the Level Questions
            </button>
          )}
        </div>
      ) : canSetLevel ? (
        <div className="ios-card" style={{ marginTop: 10, padding: "14px 16px" }}>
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
      ) : null}

      {!isOwner && (
        <div style={{ display: "flex", margin: "12px 16px 0" }}>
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

      <section style={{ marginTop: 18 }}>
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

      <section style={{ marginTop: 18 }}>
        <div className="ios-sect">
          <h2 className="ios-t3">Recent Results</h2>
        </div>
        {results.length > 0 ? (
          <div className="ios-list">
            {results.map((result) => {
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

      <div className="ios-list" style={{ marginTop: 12 }}>
        <ListRow icon="people" label="Connections" value={String(connCount)} href={isOwner ? "/connections" : undefined} />
        <ListRow icon="trophy" label="Leaderboard" href="/leaderboard" />
      </div>

      <div className="ios-list" style={{ marginTop: 12 }}>
        <ListRow icon="medal" label="Badges" value={String(earnedBadges)} onPress={() => openPage("badges")} />
        {isOwner && <ListRow icon="qr" label="My Code" onPress={() => openPage("code")} />}
        {isOwner && (
          <ListRow
            icon="share"
            label="Invite Friends"
            sub="Friends who join from your link are connected with you."
            onPress={async () => {
              const result = await shareInvite(playerId);
              if (result === "copied") setMessage("Invite link copied. Paste it to a friend.");
              else if (typeof result === "object") setMessage(`Your invite link: ${result.url}`);
            }}
          />
        )}
        <ListRow
          icon="check-circle"
          label="Turns Up"
          value={reliability.percent != null ? `${reliability.percent}%` : undefined}
          sub={reliabilityNote}
        />
      </div>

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
