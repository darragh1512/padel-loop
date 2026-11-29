"use client";

// Push notifications in the iPhone app. Renders nothing in a browser.
//
// It asks at a sensible moment, not on first open: only once the player has a
// game coming up, so the question makes sense ("tell me when someone joins or
// my game is about to start"). It asks with the app's own explanation first,
// and only shows iPhone's real permission question if they tap Turn On, because
// iPhone only lets an app ask that once.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@/components/ios/Alert";
import { getUpcomingGamesFor } from "@/app/games";
import { isNativeApp } from "@/lib/native";
import { alreadyAsked, pushPermission, rememberAsked, startPushListeners, turnOnPush } from "@/lib/push";
import { getSignedInUser } from "@/lib/session";

export default function PushManager() {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isNativeApp()) return;
    let active = true;
    (async () => {
      await startPushListeners((url) => router.push(url));
      const { data } = await getSignedInUser();
      const uid = data.user?.id;
      if (!uid || alreadyAsked() || (await pushPermission()) !== "prompt") return;
      const upcoming = await getUpcomingGamesFor(uid).catch(() => []);
      if (active && upcoming.length > 0) setAsking(true);
    })();
    return () => {
      active = false;
    };
  }, [router]);

  if (!asking) return null;

  return (
    <Alert
      open
      onClose={() => {
        rememberAsked();
        setAsking(false);
      }}
      title="Turn On Notifications?"
      actions={[
        {
          label: "Not Now",
          disabled: busy,
          onPress: () => {
            rememberAsked();
            setAsking(false);
          },
        },
        {
          label: "Turn On",
          bold: true,
          busy,
          onPress: async () => {
            setBusy(true);
            await turnOnPush().catch(() => null);
            setAsking(false);
          },
        },
      ]}
    >
      Get a nudge before your game starts, when someone joins your game, when your group chats, and when a result is confirmed. You can change this any time in Settings.
    </Alert>
  );
}
