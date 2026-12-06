"use client";

// Start a tournament for pairs: knockout, or groups then knockout. Pairs enter
// themselves from the tournament's page (or the organiser shares the link).

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import MessageCard from "@/components/ios/MessageCard";
import PageTitle from "@/components/ios/PageTitle";
import { Seg, Stepper } from "@/components/FormBits";
import { getSignedInUser } from "@/lib/session";
import { dublinToUtc, dublinDateKey } from "@/lib/time";
import { getVenues, type Venue } from "../../venues";
import { createTournament, type TFormat } from "../../tournaments";
import type { PlayType } from "../../events";

export default function NewTournamentPage() {
  const router = useRouter();
  const [uid, setUid] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [format, setFormat] = useState<TFormat>("knockout");
  const [name, setName] = useState("");
  const [venueName, setVenueName] = useState("");
  const [date, setDate] = useState(() => dublinDateKey(new Date(Date.now() + 7 * 864e5)));
  const [time, setTime] = useState("10:00");
  const [maxPairs, setMaxPairs] = useState(8);
  const [groups, setGroups] = useState(2);
  const [playType, setPlayType] = useState<PlayType>("friendly");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getSignedInUser().then(({ data }) => (data.user ? setUid(data.user.id) : setSignedOut(true)));
    getVenues().then(setVenues);
  }, []);

  async function save() {
    setProblem(null);
    if (!uid) return;
    if (!venueName.trim()) return setProblem("Add the venue.");
    if (format === "groups" && groups * 2 > maxPairs) return setProblem("Each group needs at least 2 pairs: add pairs or use fewer groups.");
    setSaving(true);
    const r = await createTournament(uid, {
      name: name.trim() || "Padel Cup",
      venueName,
      startsAt: dublinToUtc(date, time),
      format,
      maxPairs,
      groupCount: format === "groups" ? groups : null,
      playType,
    });
    setSaving(false);
    if ("error" in r) return setProblem(r.error);
    router.push(`/tournaments/${r.ok}`);
  }

  if (signedOut) {
    return (
      <main className="ios">
        <PageTitle title="New Tournament" fallback="/leagues" />
        <MessageCard title="Log In First" body="Log in to run a tournament." />
        <BottomNav />
      </main>
    );
  }

  return (
    <main className="ios">
      <PageTitle title="New Tournament" fallback="/leagues" />
      <div style={{ padding: "12px 16px 0" }}>
        <Seg label="Format" options={["knockout", "groups"] as const} value={format} onPick={setFormat} text={(f) => (f === "knockout" ? "Knockout" : "Groups, Then Knockout")} />
        <p className="ios-fn ios-sec" style={{ padding: "8px 4px 0" }}>
          {format === "knockout"
            ? "Pairs are seeded by level; lose once and you’re out. Top seeds get byes if the bracket isn’t full."
            : "Pairs play everyone in their group, then the top two of each group go into a knockout."}
        </p>
      </div>

      <div className="ios-list" style={{ marginTop: 12 }}>
        <label className="ios-row ios-form-row">
          <span className="ios-bd" style={{ width: 96 }}>Name</span>
          <input className="ios-input" placeholder="Padel Cup" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="ios-row ios-form-row">
          <span className="ios-bd" style={{ width: 96 }}>Venue</span>
          <input className="ios-input" list="t-venues" placeholder="Required" value={venueName} maxLength={120} onChange={(e) => setVenueName(e.target.value)} />
          <datalist id="t-venues">
            {venues.map((v) => (
              <option key={v.id} value={v.name}>{v.area}</option>
            ))}
          </datalist>
        </label>
        <label className="ios-row ios-form-row">
          <span className="ios-bd" style={{ width: 96 }}>Date</span>
          <input className="ios-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="ios-row ios-form-row">
          <span className="ios-bd" style={{ width: 96 }}>Time</span>
          <input className="ios-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>

      <div className="ios-list">
        <Stepper label="Most pairs" value={maxPairs} min={4} max={32} onChange={setMaxPairs} />
        {format === "groups" && <Stepper label="Groups" value={groups} min={2} max={8} onChange={setGroups} />}
      </div>
      <p className="ios-fn ios-sec" style={{ padding: "6px 32px 0" }}>
        Past {maxPairs} pairs, entries go on a waiting list and move up if a pair withdraws. Entry fee: pay at venue.
      </p>

      <div className="ios-list" style={{ marginTop: 16 }}>
        <div className="ios-row" style={{ minHeight: 52, padding: "0 16px", gap: 10 }}>
          <div className="ios-bd ios-grow">Type</div>
          <Seg label="Type" options={["friendly", "competitive"] as const} value={playType} onPick={setPlayType} text={(v) => (v === "friendly" ? "Friendly" : "Competitive")} width={196} />
        </div>
      </div>
      <p className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }} aria-live="polite">
        {playType === "friendly"
          ? "Levels don’t change."
          : "Each match moves levels like a normal game, once all four players confirm the same score. Pairs with a partner who isn’t on Padel Loop don’t count."}
      </p>

      {problem && (
        <div className="ios-fn ios-destructive" role="alert" style={{ padding: "12px 32px 0" }}>
          {problem}
        </div>
      )}
      <div style={{ display: "flex", padding: "16px 16px 0" }}>
        <button type="button" className="ios-wide-btn" onClick={save} disabled={saving || !uid} aria-busy={saving || undefined}>
          Create Tournament
        </button>
      </div>
      <div style={{ height: 24 }} />
      <BottomNav />
    </main>
  );
}
