// Padel venues (the `venues` table, added by 20261206110000_venues.sql).
//
// Until that migration is applied the table doesn't exist: every read here
// then returns nothing, and the app carries on exactly as before (typed club
// names, the Area filter, no distances).

import { supabase } from "@/lib/supabaseClient";

export type Venue = {
  id: string;
  slug: string;
  name: string;
  address: string;
  area: string;
  latitude: number;
  longitude: number;
  locationChecked: boolean;
  courts: number;
  setting: "indoor" | "outdoor" | "covered" | "mixed";
  membersOnly: boolean;
  website: string | null;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function rowToVenue(row: any): Venue {
  return {
    id: String(row.id),
    slug: row.slug,
    name: row.name,
    address: row.address,
    area: row.area,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    locationChecked: row.location_checked === true,
    courts: Number(row.courts),
    setting: row.setting,
    membersOnly: row.members_only === true,
    website: row.website ?? null,
  };
}

// Venues barely change, so one read per visit is plenty.
let cached: Promise<Venue[]> | null = null;

/** Every venue, by name. Empty if the venues table isn't there yet or can't be read. */
export function getVenues(): Promise<Venue[]> {
  cached ??= (async () => {
    const { data, error } = await supabase.from("venues").select("*").order("name");
    if (error) {
      // 42P01 / PGRST205: the migration hasn't been applied. Anything else is
      // a connection problem; try again on the next visit.
      if (error.code !== "42P01" && error.code !== "PGRST205") cached = null;
      return [];
    }
    return (data ?? []).map(rowToVenue);
  })();
  return cached;
}

/** One venue by its page address (slug) or its id, or null. */
export async function getVenue(slugOrId: string): Promise<Venue | null> {
  const column = /^\d+$/.test(slugOrId) ? "id" : "slug";
  const { data, error } = await supabase.from("venues").select("*").eq(column, slugOrId).maybeSingle();
  if (error || !data) return null;
  return rowToVenue(data);
}

/** "4 indoor courts", "1 outdoor court". */
export function courtsText(v: Pick<Venue, "courts" | "setting">): string {
  const kind = v.setting === "mixed" ? "" : `${v.setting} `;
  return `${v.courts} ${kind}${v.courts === 1 ? "court" : "courts"}`;
}

/** A Google Maps directions link (opens the Maps app on phones). It searches
 *  by name and address rather than the stored pin, which may be approximate. */
export function directionsUrl(v: Pick<Venue, "name" | "address">): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${v.name}, ${v.address}`)}`;
}
