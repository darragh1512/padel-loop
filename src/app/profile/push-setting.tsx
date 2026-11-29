"use client";

// The Settings row for lock-screen notifications. Only in the iPhone app; in a
// browser it renders nothing (web players have the in-app bell).

import { useEffect, useState } from "react";
import { isNativeApp } from "@/lib/native";
import { pushPermission, turnOnPush, type PushPermission } from "@/lib/push";

export default function PushSetting() {
  const [state, setState] = useState<PushPermission>("unsupported");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isNativeApp()) pushPermission().then(setState);
  }, []);

  if (state === "unsupported") return null;

  return (
    <>
      <div className="ios-list" style={{ marginTop: 16 }}>
        <div className="ios-row" style={{ padding: "0 16px", minHeight: 52 }}>
          <span className="ios-bd ios-grow">Phone Notifications</span>
          {state === "granted" ? (
            <span className="ios-bd ios-sec">On</span>
          ) : state === "denied" ? (
            <span className="ios-bd ios-sec">Off</span>
          ) : (
            <button
              type="button"
              className="ios-pill-tint ios-press"
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={async () => {
                setBusy(true);
                setState(await turnOnPush().catch(() => "prompt" as const));
                setBusy(false);
              }}
            >
              Turn On
            </button>
          )}
        </div>
      </div>
      <p className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }}>
        {state === "denied"
          ? "To turn them on, open the iPhone’s Settings app, then Padel Loop, then Notifications."
          : "Reminders before your games, new players, chat messages and confirmed results."}
      </p>
    </>
  );
}
