"use client";

// Share a venue's page: the phone's share sheet where there is one, otherwise
// copy the link and say so. Same approach as sharing a game.

import { useEffect, useState } from "react";
import Icon from "@/components/ios/Icon";
import { nativeShare } from "@/lib/native";

export default function ShareVenue({ slug, name }: { slug: string; name: string }) {
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 3000);
    return () => clearTimeout(t);
  }, [note]);

  async function share() {
    const url = `${window.location.origin}/venues/${slug}`;
    const text = `Padel at ${name}: see open games on Padel Loop`;
    if (await nativeShare({ title: name, text, url })) return;
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ title: name, text, url });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return; // backed out
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNote("Link copied");
    } catch {
      setNote(url);
    }
  }

  return (
    <>
      <button type="button" className="ios-gcap-i ios-glass ios-press" aria-label={`Share ${name}`} onClick={share}>
        <Icon name="share" size={20} />
      </button>
      {note && (
        <div className="ios-toast ios-glass ios-fn" role="status" style={{ bottom: 91 }}>
          {note}
        </div>
      )}
    </>
  );
}
