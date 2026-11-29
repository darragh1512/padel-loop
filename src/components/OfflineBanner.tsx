"use client";

// A strip at the top of every screen while the phone has no internet. Without
// it, losing signal only shows up as one "Couldn't load" or "Couldn't send"
// after another, with nothing saying why. It disappears by itself when the
// connection comes back.

import { useEffect, useState } from "react";

export default function OfflineBanner() {
  // Starts as online, so the first paint matches the server and a brief
  // flicker never claims the phone is offline when it isn't.
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="ios-fn ios-sb"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 60,
        paddingTop: "calc(env(safe-area-inset-top) + 6px)",
        paddingBottom: 6,
        paddingLeft: 16,
        paddingRight: 16,
        textAlign: "center",
        background: "var(--ios-label)",
        color: "var(--ios-bg)",
      }}
    >
      You’re offline. Anything you do will need a connection.
    </div>
  );
}
