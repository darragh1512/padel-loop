"use client";

// A player's badges, laid out on their profile as medals: every one they've
// earned, best first, then (on your own profile) the next one in each family
// with how far along you are. Tapping one says what it took. Nothing to open.

import { useState } from "react";
import Icon, { type IconName } from "@/components/ios/Icon";
import type { Badge, BadgeFamily, BadgeProgress } from "@/app/badges";

const ICON: Record<BadgeFamily, IconName> = { games: "court", organised: "calendar", connections: "people", results: "trophy" };

type Tier = "bronze" | "silver" | "gold" | "ball";
/* The metal rises through a family; the last one in each is optic yellow. */
function tierOf(family: BadgeProgress, badge: Badge): Tier {
  const at = family.earned.findIndex((b) => b.id === badge.id);
  if (!family.next && at === family.earned.length - 1) return "ball";
  return at === 0 ? "bronze" : at <= 2 ? "silver" : "gold";
}
const RANK: Record<Tier, number> = { bronze: 0, silver: 1, gold: 2, ball: 3 };

const HEX = "M32 3.5 56.5 17.6a4 4 0 0 1 2 3.5v28a4 4 0 0 1-2 3.4L34 65.5a4 4 0 0 1-4 0L7.5 52.5a4 4 0 0 1-2-3.4v-28a4 4 0 0 1 2-3.5L30 4.5a4 4 0 0 1 2-1z";

function Medal({ family, threshold, tier }: { family: BadgeFamily; threshold: number; tier: Tier | "next" }) {
  return (
    <span className="pf-medal" data-tier={tier} aria-hidden>
      <svg viewBox="0 0 64 70">
        <path d={HEX} />
      </svg>
      <span className="pf-medal-face">
        <Icon name={ICON[family]} size={threshold === 1 ? 26 : 17} />
        {threshold > 1 && <b>{threshold}</b>}
      </span>
    </span>
  );
}

export default function BadgeWall({ badges, showNext }: { badges: BadgeProgress[]; showNext: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const earned = badges
    .flatMap((family) => family.earned.map((badge) => ({ badge, tier: tierOf(family, badge) })))
    .sort((a, b) => RANK[b.tier] - RANK[a.tier] || b.badge.threshold - a.badge.threshold);
  const next = showNext ? badges.flatMap((family) => (family.next ? [{ badge: family.next, value: family.value }] : [])) : [];
  if (earned.length === 0 && next.length === 0) return null;
  const chosen = [...earned, ...next].find((x) => x.badge.id === open);

  const toggle = (id: string) => setOpen((now) => (now === id ? null : id));
  return (
    <section style={{ marginTop: 22 }} data-testid="badge-wall">
      <div className="ios-sect">
        <h2 className="ios-t3">Badges</h2>
        <div className="ios-fn ios-sec">{earned.length} earned</div>
      </div>
      <div className="ios-card pf-badges">
        <ul>
          {earned.map(({ badge, tier }) => (
            <li key={badge.id}>
              <button type="button" className="ios-press" aria-pressed={open === badge.id} onClick={() => toggle(badge.id)}>
                <Medal family={badge.family} threshold={badge.threshold} tier={tier} />
                <span className="pf-badge-name">{badge.title}</span>
              </button>
            </li>
          ))}
          {next.map(({ badge, value }) => (
            <li key={badge.id}>
              <button type="button" className="ios-press" aria-pressed={open === badge.id} onClick={() => toggle(badge.id)}>
                <Medal family={badge.family} threshold={badge.threshold} tier="next" />
                <span
                  className="pf-badge-bar"
                  role="progressbar"
                  aria-label={`${badge.title}: ${value} of ${badge.threshold}`}
                  aria-valuenow={value}
                  aria-valuemax={badge.threshold}
                >
                  <i style={{ width: `${Math.min(100, (value / badge.threshold) * 100)}%` }} />
                </span>
                <span className="pf-badge-name ios-sec">
                  {value} of {badge.threshold}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="ios-fn ios-sec" role="status" hidden={!chosen}>
          {chosen && ("tier" in chosen ? chosen.badge.blurb : `Next: ${chosen.badge.title}. You’re at ${chosen.value} of ${chosen.badge.threshold}.`)}
        </p>
      </div>
    </section>
  );
}
