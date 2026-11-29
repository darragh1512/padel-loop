"use client";

// In the iPhone or Android app: when a tapped Padel Loop link opens the app
// (a shared game, an invite), go to that screen. Renders nothing, and does
// nothing in a browser.

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { isNativeApp } from "@/lib/native";

export default function NativeLinks() {
  const router = useRouter();

  useEffect(() => {
    if (!isNativeApp()) return;
    let remove: (() => void) | undefined;
    (async () => {
      const { App } = await import("@capacitor/app");
      const handle = await App.addListener("appUrlOpen", ({ url }) => {
        try {
          const target = new URL(url);
          // Only our own addresses, and only the path, never an outside site.
          if (/(^|\.)padelloop\.ie$|^padel-loop-one\.vercel\.app$/.test(target.hostname)) {
            router.push(`${target.pathname}${target.search}`);
          }
        } catch {}
      });
      remove = () => handle.remove();
    })();
    return () => remove?.();
  }, [router]);

  return null;
}
