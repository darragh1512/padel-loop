"use client";

// The tab bar: a floating glass capsule with Home · Discover ·
// Compete · Chats · Profile.
// Tabs only navigate. Creating a game lives in the toolbar at the top of the
// screen, because a tab shouldn't perform an action.

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "@/components/ios/Icon";
import { recordPath } from "@/lib/navMemory";
import { getSignedInUser } from "@/lib/session";

function Tab({
  href,
  label,
  icon,
  active,
  prefetchAll = false,
}: {
  href: string;
  label: string;
  icon: IconName;
  active: boolean;
  // For a page the server builds on each visit: fetch all of it ahead, so the
  // tap doesn't wait for the server. The others are ready-made already.
  prefetchAll?: boolean;
}) {
  return (
    <Link href={href} prefetch={prefetchAll ? true : undefined} className="ios-tab" aria-current={active ? "page" : undefined}>
      <span className="ios-tab-i">
        <Icon name={icon} size={icon === "house" ? 28 : icon === "trophy" ? 24 : 25} />
      </span>
      <span className="ios-tab-l">{label}</span>
    </Link>
  );
}

export default function BottomNav() {
  const pathname = usePathname();
  useEffect(() => recordPath(pathname), [pathname]);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getSignedInUser().then(({ data }) => {
      if (active) setUserId(data.user?.id ?? null);
    });
    return () => {
      active = false;
    };
  }, []);

  const inProfile =
    pathname === "/profile" ||
    pathname.startsWith("/connections") ||
    (userId != null && pathname === `/players/${userId}`);
  const inCompete = ["/compete", "/leagues", "/ladders", "/tournaments", "/events", "/leaderboard"].some((p) => pathname.startsWith(p));
  const inChats = pathname.startsWith("/chat") || pathname.startsWith("/groups");
  const inDiscover =
    !inProfile &&
    (pathname.startsWith("/discover") || pathname.startsWith("/games") || pathname.startsWith("/players") || pathname.startsWith("/search"));

  return (
    <>
      <div className="ios-edge" aria-hidden />
      <nav className="ios-tabbar ios-glass" aria-label="Main">
        <Tab href="/" label="Home" icon="house" active={pathname === "/"} />
        <Tab href="/discover" label="Discover" icon="search" active={inDiscover} />
        <Tab href="/compete" label="Compete" icon="trophy" active={inCompete} />
        <Tab href="/chat" label="Chats" icon="chat" active={inChats} />
        <Tab
          href={userId ? `/players/${userId}` : "/profile"}
          label="Profile"
          icon="person"
          active={inProfile}
          prefetchAll={userId != null}
        />
      </nav>
    </>
  );
}
