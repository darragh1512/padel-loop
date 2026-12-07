"use client";

// A game, or a social night, as a ticket taped to the court wall (Social).
// See social.css, "The ticket". Real data only: the number is the game's id,
// the band its Dublin day and time, the court its real spots.
//
// Joining from the ticket is the same join as everywhere (JoinPill). On the
// tap your stub tears off and flies to "My tickets"; if the database says no,
// the stub goes back and the ticket says why. Filling the last spot stamps it
// FULL.

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import Court, { spotsFor } from "@/components/ios/Court";
import Icon from "@/components/ios/Icon";
import JoinPill from "@/components/ios/JoinPill";
import RubberStamp from "@/components/social/RubberStamp";
import { tearStub, untearStub } from "@/components/social/tear";
import { formatPrice, isFull, type Game } from "@/lib/types";
import { levelRangeLabel } from "@/lib/level";
import { spotsOpenText } from "@/lib/when";
import { ticketBand, ticketNo, ticketStamp, type StampWord } from "@/lib/world";

function Band({ startsAt, now }: { startsAt: string; now: Date }) {
  const [day, time, date] = ticketBand(startsAt, now);
  return (
    <div className="sx-band" aria-hidden>
      <b>
        {day} {time}
      </b>
      <span>{date}</span>
    </div>
  );
}

function TapeStrips({ index }: { index: number }) {
  // Not every ticket gets both strips: like real tape, it varies.
  const at = (["l r", "r", "l", "r l"] as const)[index % 4].split(" ");
  return (
    <>
      {at.map((a) => (
        <span key={a} className="sx-tape-strip" data-at={a} aria-hidden />
      ))}
    </>
  );
}

export function GameTicket({
  game,
  now,
  userId,
  viewerInitials,
  mine,
  index,
  onJoined,
}: {
  game: Game;
  now: Date;
  userId: string | null;
  viewerInitials: string;
  mine: "created" | "joined" | null;
  index: number;
  onJoined?: () => void;
}) {
  const stub = useRef<HTMLDivElement>(null);
  const [joined, setJoined] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const players = useMemo(
    () => (joined && userId ? [...game.players, { id: userId, initials: viewerInitials, name: "", level: null }] : game.players),
    [joined, game.players, userId, viewerInitials],
  );
  const open = game.maxPlayers - players.length - game.guestCount;
  const closed = !!game.isManuallyClosed;
  const stamp = ticketStamp({ open, closed, startsAt: game.startsAt, now });
  const price = formatPrice(game.pricePerPlayer);
  const joinable = joined || (!isFull(game) && !closed);
  const spots = failed ?? (closed ? "Closed" : open > 0 ? spotsOpenText(open) : "Full · waitlist");
  const [, time] = ticketBand(game.startsAt, now);
  const meta = [game.area, levelRangeLabel(game.levelMin, game.levelMax), price, game.isCompetitive ? "Competitive" : null].filter(Boolean).join(" · ");

  return (
    <article className="sx-ticket" data-kind="game" data-torn={joined || undefined} style={{ "--i": index } as React.CSSProperties} data-testid="ticket">
      <TapeStrips index={index} />
      <div className="sx-stub" ref={stub} aria-hidden>
        <span className="sx-admit">
          ADMIT<b>{game.maxPlayers}</b>
        </span>
        <span className="sx-no">{ticketNo(game.id)}</span>
      </div>
      <div className="sx-body">
        <Band startsAt={game.startsAt} now={now} />
        <Link href={`/games/${game.id}`} className="sx-main" aria-label={`${game.venue}, ${time}. ${spots}.`}>
          <div className="sx-what">
            <div className="sx-venue">{game.venue}</div>
            <div className="sx-meta">{meta}</div>
          </div>
          <div className="sx-court">
            <Court
              spots={spotsFor(players, game.maxPlayers, null, game.guestCount)}
              label={`Court with ${players.length + game.guestCount} of ${game.maxPlayers} spots taken, ${open > 0 ? spotsOpenText(open) : "full"}`}
            />
          </div>
        </Link>
        <div className="sx-foot">
          <span className="sx-spots" data-open={!failed && !closed && open > 0} aria-live="polite">
            {spots}
          </span>
          {stamp && <RubberStamp word={stamp} rotate={index % 2 ? 5 : -6} momentKey={joined && stamp === "FULL" ? `full:${game.id}` : null} />}
          <div className="sx-foot-r">
            {mine ? (
              <span className="ios-mine-tag">
                {mine === "created" ? "Your game" : "Joined"}
                {mine === "joined" && <Icon name="check" size={12} />}
              </span>
            ) : joinable ? (
              <JoinPill
                gameId={game.id}
                gameLabel={`${time} at ${game.venue}`}
                userId={userId}
                priced={game.pricePerPlayer != null}
                onJoined={() => {
                  setFailed(null);
                  setJoined(true);
                  tearStub(stub.current);
                }}
                onConfirmed={onJoined}
                onFailed={(message) => {
                  if (message) {
                    setJoined(false);
                    untearStub();
                  }
                  setFailed(message);
                }}
              />
            ) : (
              <Link href={`/games/${game.id}`} className="sx-see">
                Waitlist
              </Link>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

/** A social night's spots as dots on a court: filled for each player in. */
function NightCourt({ taken, max }: { taken: number; max: number }) {
  const per = Math.ceil(max / 2);
  const step = 176 / Math.max(per, 1);
  return (
    <svg className="ios-court" viewBox="0 0 200 100" role="img" aria-label={`${taken} of ${max} places taken`}>
      <rect width="200" height="100" rx="7" fill="var(--ios-court)" />
      <path d="M100 0V100M0 50H200" stroke="#fff" strokeOpacity=".78" strokeWidth="2.2" />
      {Array.from({ length: max }, (_, i) => {
        const cx = 12 + step / 2 + (i % per) * step;
        const cy = i < per ? 25 : 75;
        return i < taken ? (
          <circle key={i} cx={cx} cy={cy} r={Math.min(8, step / 2.6)} fill="#fff" />
        ) : (
          <circle key={i} cx={cx} cy={cy} r={Math.min(6.6, step / 3.1)} fill="none" stroke="#fff" strokeWidth="2.2" />
        );
      })}
    </svg>
  );
}

export type NightSummary = {
  id: string;
  title: string;
  format: string; // "Americano"
  venueName: string;
  startsAt: string;
  courts: number;
  maxPlayers: number;
  playersIn: number;
  status: "open" | "live" | "finished" | "cancelled";
  round: number;
  competitive: boolean;
  company: string | null;
};

export function NightTicket({ night, now, index }: { night: NightSummary; now: Date; index: number }) {
  const open = night.maxPlayers - night.playersIn;
  const live = night.status === "live";
  const stamp = ticketStamp({ open, startsAt: night.startsAt, now, live });
  const spots = live ? `Live · round ${night.round}` : open > 0 ? spotsOpenText(open) : "Full";
  const [, time] = ticketBand(night.startsAt, now);
  return (
    <article className="sx-ticket" data-kind="night" style={{ "--i": index } as React.CSSProperties} data-testid="night-ticket">
      <TapeStrips index={index} />
      <div className="sx-stub" aria-hidden>
        <span className="sx-admit">
          ADMIT<b>{night.maxPlayers}</b>
        </span>
        <span className="sx-no">{ticketNo(night.id)}</span>
      </div>
      <div className="sx-body">
        <Band startsAt={night.startsAt} now={now} />
        <Link href={`/events/${night.id}`} className="sx-main" aria-label={`${night.title}, ${night.format} at ${night.venueName}, ${time}. ${spots}.`}>
          <div className="sx-what">
            <div className="sx-venue">{night.company ? `${night.company} Team Social` : night.title}</div>
            <div className="sx-meta">
              {[night.format, night.venueName, `${night.courts} ${night.courts === 1 ? "court" : "courts"}`].join(" · ")}
            </div>
          </div>
          <div className="sx-court">
            <NightCourt taken={night.playersIn} max={night.maxPlayers} />
          </div>
        </Link>
        <div className="sx-foot">
          <span className="sx-spots" data-open={live || open > 0}>
            {spots}
          </span>
          {night.competitive ? <FloodlitBadge label="Levels" /> : stamp && <RubberStamp word={stamp} rotate={index % 2 ? 5 : -6} />}
          <div className="sx-foot-r">
            <Link href={`/events/${night.id}`} className="sx-see">
              {live ? "Scores" : "See night"}
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

/** A competitive social night keeps the Social look; this says levels are
 *  on the line, in the floodlit colours. */
export function FloodlitBadge({ label = "Levels count" }: { label?: string }) {
  return (
    <span className="sx-floodlit" data-testid="floodlit-badge" aria-label="Competitive: levels count" role="img">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M4 3l5 9M20 3l-5 9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="12" cy="17" r="4" fill="currentColor" />
      </svg>
      {label}
    </span>
  );
}

/** Under the court on a friendly game's own page: the ticket's stub details
 *  (ADMIT n, its number) and the one stamp that says the most. The RESULT IN
 *  stamp thumps down the first time this phone sees it. */
export function TicketStrip({ id, admit, stamp }: { id: string; admit: number; stamp: StampWord | null }) {
  return (
    <div className="sx-strip" data-testid="ticket-strip">
      <span className="sx-strip-admit">
        ADMIT <b>{admit}</b>
      </span>
      <span className="sx-strip-no">{ticketNo(id)}</span>
      {stamp && <RubberStamp word={stamp} rotate={-5} momentKey={stamp === "RESULT IN" ? `result-in:${id}` : null} />}
    </div>
  );
}
