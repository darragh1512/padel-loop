"use client";

// First run: three short steps, then straight into playing.
//   1. Your game: a starting level (six questions, or a Playtomic level) and
//      where you play.
//   2. Your photo: optional, so other players recognise you at the club.
//   3. Ready to play: find a game, or create one.
//
// WHAT IT ASKS, AND WHAT IT DOESN'T
// Every extra field is a place to leave, so steps 1 and 2 can be skipped and
// nothing is required. Setup counts as done once they reach step 3 (or skip),
// so this screen never comes back.
//
// WHERE IT SITS IN THE ROUTING, which is how the shared-link case is handled:
// only the HOME screen sends anyone here. A person arriving on /games/[id] from a
// WhatsApp link goes sign-up → back to that game → join, and never passes through
// this screen at all, because nothing on that path redirects.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Icon from "@/components/ios/Icon";
import Monogram from "@/components/ios/Monogram";
import LevelSetup, { type LevelChoice } from "@/components/LevelSetup";
import { capture } from "@/lib/analytics";
import { publishAvatarChange } from "@/lib/avatarBus";
import { loadGames } from "@/lib/data";
import { supabase } from "@/lib/supabaseClient";
import { getSignedInUser } from "@/lib/session";
import { getProfile, markOnboarded, setStartingLevel, updateProfile, uploadAvatar } from "../profiles";

type Step = 1 | 2 | 3;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

export default function WelcomePage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<Step>(1);
  const [userId, setUserId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [levelChoice, setLevelChoice] = useState<LevelChoice | null>(null);
  const [club, setClub] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // How many games there are to join, for step 3. null = unknown.
  const [openGames, setOpenGames] = useState<number | null>(null);
  const savedSetup = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await getSignedInUser();
      const uid = data.user?.id ?? null;

      if (!uid) {
        router.replace("/login");
        return;
      }

      const profile = await getProfile(uid);
      if (!active) return;

      // Already done — never show this twice. Guards a bookmark or a back button
      // as well as a stale redirect.
      if (profile?.onboarded_at) {
        router.replace("/discover");
        return;
      }

      setUserId(uid);
      setName(profile?.name ?? "");
      setClub(profile?.home_club ?? "");
      setPhoto(profile?.avatar_url ?? null);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [router]);

  // Step 1 → 2: save level and club.
  async function saveGame() {
    if (!userId || saving) return;
    if (!levelChoice) {
      setError("Answer all six questions, or type your Playtomic level. Or skip this for now.");
      return;
    }
    setSaving(true);
    setError(null);
    const set = await setStartingLevel(levelChoice.level, levelChoice.source);
    // Before the levels change reaches the database there's nowhere to save a
    // level: carry on with the club rather than stop a new player here. They
    // can set it later from their profile.
    if ("error" in set && !set.notReady) {
      setError(set.error);
      setSaving(false);
      return;
    }
    if (!("error" in set)) capture("level_set", { source: levelChoice.source });
    const result = await updateProfile(userId, { name, home_area: club.trim() });
    if ("error" in result) {
      setError("Couldn’t save that. Check your connection and try again.");
      setSaving(false);
      return;
    }
    await savePlayerClub(userId, club.trim());
    savedSetup.current = true;
    setSaving(false);
    setStep(2);
  }

  async function handlePickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !userId || uploading) return;
    if (file.type && !file.type.startsWith("image/")) {
      setError("That file isn’t a photo. Choose a picture from your photos.");
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError("That photo is too big. Choose one under 10 MB.");
      return;
    }
    setUploading(true);
    setError(null);
    const result = await uploadAvatar(userId, file);
    if ("url" in result) {
      const { error: saveError } = await supabase.from("profiles").update({ avatar_url: result.url }).eq("id", userId);
      if (saveError) setError("Couldn’t save your photo. Check your connection and try again.");
      else {
        setPhoto(result.url);
        publishAvatarChange({ userId, avatarUrl: result.url });
      }
    } else {
      setError("Couldn’t upload that photo. Check your connection and try again.");
    }
    setUploading(false);
  }

  // Into step 3: setup is finished from here, so this screen never returns.
  async function finishSetup() {
    if (!userId || saving) return;
    setSaving(true);
    setError(null);
    await markOnboarded(userId);
    // `skipped` separates people who set themselves up from people who pushed
    // past. No field VALUES are sent: not the club they typed, only whether.
    capture("onboarding_completed", {
      skipped: !savedSetup.current,
      gave_home_club: savedSetup.current && club.trim().length > 0,
    });
    // A failed read isn't an answer, so it stays unknown rather than "none".
    const games = await loadGames().catch(() => null);
    setOpenGames(games ? games.length : null);
    setSaving(false);
    setStep(3);
  }

  if (loading) {
    return (
      <main className="ios ios-auth">
        <div aria-hidden style={{ paddingTop: "calc(var(--ios-top-gap) + 40px)" }}>
          <div className="ios-skel" style={{ height: 80, margin: "0 16px" }} />
          <div className="ios-skel" style={{ height: 320, margin: "20px 16px 0" }} />
        </div>
      </main>
    );
  }

  const firstName = name.trim().split(/\s+/)[0];
  const progress = (
    <p className="ios-fn ios-sec" style={{ marginTop: 2 }} aria-label={`Step ${step} of 3`}>
      Step {step} of 3
    </p>
  );
  const errorLine = error && (
    <div className="ios-fn ios-destructive" role="alert" style={{ padding: "8px 32px 0" }}>
      {error}
    </div>
  );

  if (step === 1) {
    return (
      <main className="ios ios-auth">
        <header className="ios-welcome-head">
          <h1 className="ios-lt">{firstName ? `Welcome, ${firstName}` : "Welcome"}</h1>
          {progress}
          <p className="ios-sh ios-sec" style={{ marginTop: 6 }}>
            Tell us about your game so we can show you the right ones.
          </p>
        </header>

        <div className="ios-sect" style={{ marginTop: 18 }}>
          <h2 className="ios-t3">Your Level</h2>
        </div>
        <div className="ios-fn ios-sec" style={{ padding: "0 32px 10px" }}>
          Levels go from 0 to 7, like Playtomic. Yours starts here, then moves with your results.
        </div>
        <LevelSetup onChange={setLevelChoice} />

        <div className="ios-sect" style={{ marginTop: 18 }}>
          <h2 className="ios-t3">Where You Play</h2>
        </div>
        <div className="ios-list">
          <label className="ios-row ios-form-row" style={{ "--ios-label-w": "60px" } as React.CSSProperties}>
            <span className="ios-bd">Club</span>
            <input
              className="ios-input"
              type="text"
              value={club}
              onChange={(e) => setClub(e.target.value)}
              placeholder="Your usual club or area"
              autoComplete="off"
            />
          </label>
        </div>
        <div className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }}>
          Shown on your profile, and filled in for you when you post a game.
        </div>

        {errorLine}

        <div style={{ display: "flex", margin: "16px 16px 0" }}>
          <button type="button" className="ios-wide-btn" data-tone="fill" disabled={saving} aria-busy={saving || undefined} onClick={saveGame}>
            {saving ? "Saving…" : "Next"}
          </button>
        </div>
        <div style={{ textAlign: "center", marginTop: 8 }}>
          <button type="button" className="ios-text-btn ios-cl ios-acc ios-md" disabled={saving} onClick={finishSetup}>
            Skip for Now
          </button>
        </div>
      </main>
    );
  }

  if (step === 2) {
    return (
      <main className="ios ios-auth">
        <header className="ios-welcome-head">
          <h1 className="ios-lt">Add a Photo</h1>
          {progress}
          <p className="ios-sh ios-sec" style={{ marginTop: 6 }}>
            So the people you play with can spot you at the club.
          </p>
        </header>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, marginTop: 28 }}>
          <Monogram name={name || "Player"} photoUrl={photo} size={120} />
          <button
            type="button"
            className="ios-pill-tint ios-press"
            disabled={uploading}
            aria-busy={uploading || undefined}
            onClick={() => fileInput.current?.click()}
          >
            {uploading ? "Uploading…" : photo ? "Change Photo" : "Choose a Photo"}
          </button>
          <input ref={fileInput} type="file" accept="image/*" onChange={handlePickPhoto} hidden />
        </div>

        {errorLine}

        <div style={{ display: "flex", margin: "28px 16px 0" }}>
          <button type="button" className="ios-wide-btn" data-tone="fill" disabled={saving || uploading} aria-busy={saving || undefined} onClick={finishSetup}>
            {photo ? "Next" : "Skip for Now"}
          </button>
        </div>
      </main>
    );
  }

  // Step 3: find or create.
  return (
    <main className="ios ios-auth">
      <header className="ios-welcome-head">
        <h1 className="ios-lt">Ready to Play?</h1>
        {progress}
        <p className="ios-sh ios-sec" style={{ marginTop: 6 }}>
          {openGames === 0
            ? "There are no open games right now. Post the first one and share the link with your group."
            : openGames != null
              ? `There ${openGames === 1 ? "is 1 open game" : `are ${openGames} open games`} near you. Join one, or post your own.`
              : "Join a game near you, or post your own."}
        </p>
      </header>

      <div className="ios-list" style={{ marginTop: 18 }}>
        <Link href="/discover" className="ios-row ios-link" style={{ padding: "14px 16px", gap: 14 }}>
          <span className="ios-rico ios-acc">
            <Icon name="search" size={26} />
          </span>
          <span className="ios-grow">
            <span className="ios-hl" style={{ display: "block" }}>Find a Game</span>
            <span className="ios-fn ios-sec" style={{ display: "block" }}>See open games at your level and join in a tap.</span>
          </span>
          <span className="ios-chev">
            <Icon name="chevron-right" size={13} />
          </span>
        </Link>
        <Link href="/create" className="ios-row ios-link" style={{ padding: "14px 16px", gap: 14 }}>
          <span className="ios-rico ios-acc">
            <Icon name="plus" size={26} />
          </span>
          <span className="ios-grow">
            <span className="ios-hl" style={{ display: "block" }}>Create a Game</span>
            <span className="ios-fn ios-sec" style={{ display: "block" }}>Booked a court? Post it and fill the spots.</span>
          </span>
          <span className="ios-chev">
            <Icon name="chevron-right" size={13} />
          </span>
        </Link>
      </div>
    </main>
  );
}

/* home_club lives on the player profile rather than the older home_area field.
   Kept as a separate call so a failure to set the club never loses the level,
   which matters more. */
async function savePlayerClub(userId: string, club: string) {
  if (!club) return;
  const { error } = await supabase.from("profiles").update({ home_club: club }).eq("id", userId);
  if (error) console.error("Could not save home club:", error.message);
}
