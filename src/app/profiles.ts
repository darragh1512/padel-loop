// This file reads and writes a player's PROFILE — their name, skill level, and
// home area — using your Supabase "profiles" table.
//
// Each row in "profiles" belongs to one logged-in person. Its id is the SAME
// id Supabase gives that person when they sign up (their "auth user id"), so a
// profile and an account are always linked together.

import { supabase } from "@/lib/supabaseClient";
import { getSignedInUser } from "@/lib/session";
import { shrinkImage } from "@/lib/shrinkImage";
import { getBlockedIds } from "./blocks";
import { DataError } from "@/lib/loadable";

// The shape of one profile — these names match the columns in your Supabase
// "profiles" table.
export type Profile = {
  id: string; // matches the person's auth user id
  name: string | null; // what they want to be called
  skill_level: string | null; // Beginner / Improver / Intermediate / Advanced / Pro
  home_area: string | null; // the area they usually play in (older field)
  home_club: string | null; // their home padel club
  bio: string | null; // a short "about me" they can write
  avatar_url: string | null; // public URL of their uploaded photo, if any
  onboarded_at?: string | null; // first-run setup shown; null = never asked
  rating?: number | null; // the OLD 800–1200 Elo rating. No longer moves or shows;
  // kept so the live app works until the 0–7 levels change is published.
  level?: number | string | null; // 0–7 level (numeric, may arrive as a string).
  // Set once by the questions or a Playtomic level, then moved only by
  // competitive results (20261206100000_levels_0_to_7.sql). Read with readLevel().
  level_matches?: number | null; // confirmed matches counted for reliability
  level_source?: string | null; // questionnaire / playtomic / converted / results
  created_at?: string; // when the profile was first created
};

// Fetch ONE person's profile by their user id. Returns the profile, or null if
// they don't have one yet (for example, right after signing up).
export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId) // "where id equals this person's id"
    .maybeSingle(); // 0 or 1 rows — don't treat "no row yet" as an error

  if (error) {
    console.error("Could not load profile:", error.message);
    return null;
  }

  return data;
}

// The details collected on the sign-up form that become the first profile.
export type NewProfile = {
  name: string;
  skill_level?: string | null; // no longer asked at sign-up: the welcome questions set a level
};

// Create a person's profile row, using their user id as the profile's id.
// We use "upsert" (update-or-insert) so that if a profile somehow already
// exists, this updates it instead of failing. Returns { ok: true } on success
// or { error } with a message if something went wrong.
export async function createProfile(
  userId: string,
  profile: NewProfile,
): Promise<{ ok: true } | { error: string }> {
  const { error } = await supabase.from("profiles").upsert({
    id: userId,
    name: profile.name,
    ...(profile.skill_level ? { skill_level: profile.skill_level } : {}),
  });

  if (error) {
    console.error("Could not create profile:", error.message);
    return { error: error.message };
  }

  return { ok: true };
}

// The fields a person can edit on their profile page. The level isn't one of
// them: it's set with setStartingLevel() and then moved only by results.
export type ProfileEdits = {
  name: string;
  home_area: string;
};

// Save changes a person made to their own profile. We use "upsert"
// (update-or-insert): if this person already has a profile row it's updated;
// if they don't have one yet, it's created. The row's id is the logged-in
// person's auth user id, so it always lines up with their account. Returns
// { ok: true } on success or { error } with a message if something went wrong.
export async function updateProfile(
  userId: string,
  edits: ProfileEdits,
): Promise<{ ok: true } | { error: string }> {
  const { error } = await supabase.from("profiles").upsert({
    id: userId, // matches their account; decides update-vs-create
    name: edits.name,
    home_area: edits.home_area,
  });

  if (error) {
    console.error("Could not save profile:", error.message);
    return { error: error.message };
  }

  return { ok: true };
}

// Sets a player's own starting level (0–7) from the questions or a Playtomic
// level. The database only allows it before their first counted match, and
// keeps the old skill_level word in step. Before the levels change is applied
// to the database this fails, with a plain message.
export async function setStartingLevel(
  level: number,
  source: "questionnaire" | "playtomic",
): Promise<{ ok: true; level: number } | { error: string; notReady?: true }> {
  const { data, error } = await supabase.rpc("set_starting_level", { p_level: level, p_source: source });
  if (error) {
    console.error("Could not set level:", error.message);
    if (error.code === "PGRST202" || /function .* does not exist/i.test(error.message)) {
      return { error: "Levels aren’t switched on yet. Try again after the next update.", notReady: true };
    }
    if (error.code === "P0001") return { error: error.message };
    return { error: "Couldn’t save your level. Check your connection and try again." };
  }
  return { ok: true, level: Number(data) };
}

// ---------------------------------------------------------------------------
// Player profile page — the fuller profile edited on /players/[id].
// ---------------------------------------------------------------------------

// The five skill levels a player can choose, in order. Used by the skill
// picker (onboarding + profile edit) and kept here so there's one source of
// truth.
export const SKILL_LEVELS = [
  "Beginner",
  "Improver",
  "Intermediate",
  "Advanced",
  "Pro",
] as const;

// A plain-English line for each level — what it actually plays like, not a
// number or a rating. Shown next to the name wherever a player picks their
// own level (self-rating is a guess, not a test; these help them guess well).
export const SKILL_LEVEL_DESCRIPTIONS: Record<
  (typeof SKILL_LEVELS)[number],
  string
> = {
  Beginner:
    "New to padel, or only played a handful of times. Still learning the rules and the walls.",
  Improver:
    "You can keep a rally going, but positioning and shot choice are still coming together.",
  Intermediate:
    "Solid, consistent rallies. Comfortable at the net and starting to use lobs and smashes with control.",
  Advanced:
    "Tactical and consistent — you read the point, control the net, and rarely hand over an easy error.",
  Pro:
    "Competitive or tournament level. Fast reflexes, sharp shot selection, plays to win the point.",
};

// The fields editable on the player profile page. avatar_url is set by the
// upload step (uploadAvatar) before saving, so it's optional here.
export type PlayerProfileEdits = {
  name: string;
  home_club: string;
  home_area: string;
  bio: string;
  avatar_url?: string | null;
};

// Save changes a person made to their own player profile. Uses "upsert"
// (update-or-insert) keyed on their auth user id, so it creates the row if it
// doesn't exist yet and updates it otherwise. Only the columns we pass are
// touched. Returns
// { ok: true } on success or { error } with a message on failure.
export async function savePlayerProfile(
  userId: string,
  edits: PlayerProfileEdits,
): Promise<{ ok: true } | { error: string }> {
  // Build the row from only the fields we mean to change. avatar_url is added
  // just when it was provided, so a plain text save never wipes an existing
  // photo.
  const row: Record<string, unknown> = {
    id: userId,
    name: edits.name,
    home_club: edits.home_club,
    home_area: edits.home_area,
    bio: edits.bio,
  };
  if (edits.avatar_url !== undefined) {
    row.avatar_url = edits.avatar_url;
  }

  const { error } = await supabase.from("profiles").upsert(row);

  if (error) {
    console.error("Could not save profile:", error.message);
    return { error: error.message };
  }

  return { ok: true };
}

// Upload a new avatar photo for a person to the public "avatars" storage
// bucket. We always write to the SAME path (`<userId>/avatar`) and overwrite
// it (upsert), so a player only ever has one avatar file — uploads don't pile
// up. On success we return the file's public URL with a cache-busting suffix
// so the new photo shows immediately instead of a stale cached one.
export async function uploadAvatar(
  userId: string,
  original: File,
): Promise<{ url: string } | { error: string }> {
  const path = `${userId}/avatar`;
  // Shrunk on the phone first, so every list showing this photo loads quickly.
  const file = await shrinkImage(original);

  const { error } = await supabase.storage
    .from("avatars")
    .upload(path, file, {
      upsert: true, // overwrite the existing file instead of failing/duplicating
      contentType: file.type || "image/*",
      cacheControl: "604800", // a week: the address changes whenever the photo does
    });

  if (error) {
    console.error("Could not upload avatar:", error.message);
    return { error: error.message };
  }

  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  // The path never changes, so browsers would cache the old image. A
  // timestamp query string makes each new upload a fresh URL.
  return { url: `${data.publicUrl}?v=${Date.now()}` };
}

// Remove a person's uploaded avatar, putting them back on the generated
// initials circle (Monogram draws that from their name, so this
// restores exactly the avatar they had before they ever uploaded).
//
// ORDER MATTERS, because these are two separate systems that can fail
// independently and we must never leave a broken picture on screen:
//
//   1. Clear avatar_url in the database FIRST. If this fails we stop and
//      change nothing — their photo is still there and still works.
//   2. Only then delete the file from storage. If THIS fails, the column is
//      already null, so every screen has already fallen back to initials and
//      the person sees the right thing. The leftover file is a harmless
//      orphan: uploadAvatar always writes the same `<userId>/avatar` path
//      with upsert, so their next upload overwrites it anyway.
//
// Doing it the other way round (storage first) is what breaks avatars: the
// file would be gone while avatar_url still pointed at it, so every screen
// would try to load a dead URL.
//
// `storageOrphaned` tells the caller the row is clean but a file was left
// behind — worth logging, but not worth bothering the person about, since
// nothing they can see is wrong.
export async function removeAvatar(
  userId: string,
): Promise<{ ok: true; storageOrphaned: boolean } | { error: string }> {
  const { error: dbError } = await supabase
    .from("profiles")
    .update({ avatar_url: null })
    .eq("id", userId);

  if (dbError) {
    console.error("Could not clear avatar_url:", dbError.message);
    return { error: dbError.message };
  }

  const { error: storageError } = await supabase.storage
    .from("avatars")
    .remove([`${userId}/avatar`]);

  if (storageError) {
    // Not fatal — see the note above. The person is already back on their initials.
    console.warn(
      "Avatar cleared, but its file could not be deleted:",
      storageError.message,
    );
    return { ok: true, storageOrphaned: true };
  }

  return { ok: true, storageOrphaned: false };
}

// Close the first-run question, whether they filled it in or skipped it.
//
// Skipping HAS to write this too. If it did not, "skippable" would mean
// "asked again on every single login", which is the thing we were told not to
// do. What this records is that we asked — not that they answered.
export async function markOnboarded(
  userId: string,
): Promise<{ ok: true } | { error: string }> {
  const { error } = await supabase
    .from("profiles")
    .update({ onboarded_at: new Date().toISOString() })
    .eq("id", userId);

  if (error) {
    console.error("Could not mark onboarding done:", error.message);
    return { error: error.message };
  }
  return { ok: true };
}

// Delete this account, permanently.
//
// TWO stages:
//   1. Their photo files, through the Storage API, while they are still
//      signed in (afterwards nobody has permission to). Supabase forbids the
//      database deleting storage files directly, so this can't live in the
//      function. Best effort: a failure here never stops the deletion.
//   2. Everything else — reassigning their games, clearing their rows, the
//      profile and the auth user — in the delete_my_account() Postgres
//      function as a single transaction, so it can't fail halfway and strand
//      somebody with a profile but no login. It also writes any photo file
//      that survived stage 1 to avatar_cleanup, so none is forgotten.
//
// If the RPC fails they still have a working account (at worst without
// their uploaded photo, which stage 1 may already have removed).
export async function deleteMyAccount(): Promise<{ ok: true } | { error: string }> {
  await removeAllAvatarFiles();

  const { error } = await supabase.rpc("delete_my_account");

  if (error) {
    console.error("Could not delete account:", error.message);
    return { error: error.message };
  }

  // The account is gone, so this session is already dead server-side. Signing
  // out clears the local token so the app stops acting logged in. A failure
  // here is not worth surfacing — the deletion succeeded, which is what was
  // asked for, and the next request would 401 anyway.
  try {
    await supabase.auth.signOut();
  } catch {
    // Local cleanup only.
  }

  return { ok: true };
}

// Stage 1 of deleteMyAccount: every file in the signed-in player's avatars
// folder (normally just `<userId>/avatar`). Never throws; problems are only
// logged, because the database records any file left behind. Clears
// avatar_url FIRST, the same order as removeAvatar, so if the account
// deletion then fails their profile isn't left pointing at a missing photo.
async function removeAllAvatarFiles(): Promise<void> {
  try {
    const { data: userData } = await getSignedInUser();
    const userId = userData.user?.id;
    if (!userId) return;

    const { data: files, error: listError } = await supabase.storage
      .from("avatars")
      .list(userId);
    if (listError) {
      console.error("Could not list avatar files:", listError.message);
      return;
    }
    if (!files || files.length === 0) return;

    await supabase.from("profiles").update({ avatar_url: null }).eq("id", userId);

    const { error: removeError } = await supabase.storage
      .from("avatars")
      .remove(files.map((f) => `${userId}/${f.name}`));
    if (removeError) {
      console.error("Could not remove avatar files:", removeError.message);
    }
  } catch (err) {
    console.error("Avatar removal failed:", err);
  }
}

// ---------------------------------------------------------------------------
// Finding players — the search screen (/search).
// ---------------------------------------------------------------------------

// One person in the search results — just the bits the list needs to show them.
export type ProfileSearchResult = {
  id: string;
  name: string | null;
  skill_level: string | null;
  level?: number | string | null;
  home_club: string | null;
  avatar_url: string | null;
};

// Find players whose display name contains `query` (case-insensitive, partial
// match), leaving out the person doing the searching. Returns up to 30 matches
// sorted by name, or an empty list (including when the search box is empty).
export async function searchProfiles(
  query: string,
  excludeUserId: string | null,
): Promise<ProfileSearchResult[]> {
  const term = query.trim();
  if (term === "") return [];

  // Treat % and _ typed by the user as literal characters, not ilike wildcards.
  const escaped = term.replace(/[\\%_]/g, (m) => `\\${m}`);

  let request = supabase
    .from("profiles")
    .select("*") // every column, so the level shows once that change is applied
    .ilike("name", `%${escaped}%`) // case-insensitive partial match on name
    .order("name", { ascending: true })
    .limit(30);

  if (excludeUserId) {
    request = request.neq("id", excludeUserId); // never show yourself
  }

  // Blocked people are dropped AFTER the query rather than with a .not(
  // "id", "in", ...) filter: the list is small, it keeps the SQL simple,
  // and it means a failure to read blocks degrades to showing everyone
  // rather than showing nobody.
  const [{ data, error }, blocked] = await Promise.all([
    request,
    getBlockedIds(excludeUserId),
  ]);

  if (error) {
    console.error("Could not search players:", error.message);
    // Not the same as "nobody by that name" — throwing keeps the two apart
    // for the search box.
    throw new DataError("Could not search players", error.message);
  }

  return ((data ?? []) as ProfileSearchResult[]).filter(
    (person) => !blocked.has(person.id),
  );
}
