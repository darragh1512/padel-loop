"use client";

// Start a social night: the format, where and when, courts and scoring, then
// who's playing (connections, a group's members, or guests typed by name).

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import Icon from "@/components/ios/Icon";
import MessageCard from "@/components/ios/MessageCard";
import PageTitle from "@/components/ios/PageTitle";
import { SheetToggle } from "@/components/ios/Sheet";
import { getSignedInUser } from "@/lib/session";
import { readLevel } from "@/lib/level";
import { dublinToUtc, dublinDateKey } from "@/lib/time";
import { getConnections } from "../../connections";
import { getGroup, getGroupMembers, getUserGroupIds } from "../../groups";
import { getProfile } from "../../profiles";
import { getVenues, type Venue } from "../../venues";
import { createEvent, shortName, type EventFormat, type NewEventPlayer } from "../../events";

type Person = { userId: string | null; name: string; level: number | null; key: string };
type GroupOption = { id: string; name: string; members: Person[] };

const POINTS = [16, 21, 24, 32] as const;

function Seg<T extends string | number>({ label, options, value, onPick, text, width }: { label: string; options: readonly T[]; value: T; onPick: (v: T) => void; text?: (v: T) => string; width?: number }) {
  return (
    <div className="ios-seg" role="group" aria-label={label} style={{ width }}>
      {options.map((o) => (
        <button key={String(o)} type="button" aria-pressed={value === o} onClick={() => onPick(o)}>
          {text ? text(o) : String(o)}
        </button>
      ))}
    </div>
  );
}

function Stepper({ label, value, min, max, onChange, unit }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void; unit?: string }) {
  return (
    <div className="ios-row" style={{ minHeight: 52, padding: "0 16px" }}>
      <div className="ios-bd ios-grow">{label}</div>
      <div className="ios-bd ios-sb" aria-live="polite" style={{ marginRight: 8 }}>
        {value}
        {unit ? ` ${unit}` : ""}
      </div>
      <div className="ios-stepper" role="group" aria-label={label}>
        <button type="button" aria-label={`Fewer: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
          <Icon name="minus" size={15} />
        </button>
        <i aria-hidden />
        <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
          <Icon name="plus" size={15} />
        </button>
      </div>
    </div>
  );
}

export default function NewEventPage() {
  const router = useRouter();
  const [me, setMe] = useState<Person | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [connections, setConnections] = useState<Person[]>([]);
  const [groups, setGroups] = useState<GroupOption[]>([]);

  const [format, setFormat] = useState<EventFormat>("americano");
  const [title, setTitle] = useState("");
  const [venueName, setVenueName] = useState("");
  const [venueId, setVenueId] = useState<string | null>(null);
  const [date, setDate] = useState(() => dublinDateKey(new Date()));
  const [time, setTime] = useState("19:00");
  const [courts, setCourts] = useState(2);
  const [scoring, setScoring] = useState<"points" | "time">("points");
  const [points, setPoints] = useState<number>(24);
  const [minutes, setMinutes] = useState(12);
  const [mexStart, setMexStart] = useState<"random" | "level">("random");
  const [imPlaying, setImPlaying] = useState(true);
  const [picked, setPicked] = useState<Person[]>([]);
  const [guest, setGuest] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await getSignedInUser();
      if (!data.user) return setSignedOut(true);
      const uid = data.user.id;
      const profile = await getProfile(uid).catch(() => null);
      setMe({ userId: uid, name: shortName(profile?.name), level: readLevel(profile?.level), key: uid });
      getVenues().then(setVenues);
      getConnections(uid)
        .then((cs) => setConnections(cs.map((c) => ({ userId: c.id, name: shortName(c.name), level: readLevel(c.level), key: c.id }))))
        .catch(() => setConnections([]));
      const ids = await getUserGroupIds(uid).catch(() => [] as string[]);
      const loaded = await Promise.all(
        ids.map(async (id): Promise<GroupOption | null> => {
          const [g, members] = await Promise.all([getGroup(id), getGroupMembers(id)]);
          return g ? { id, name: g.name, members: members.filter((m) => m.id !== uid).map((m) => ({ userId: m.id, name: shortName(m.name), level: null, key: m.id })) } : null;
        }),
      );
      setGroups(loaded.filter((g): g is GroupOption => g !== null));
    })();
  }, []);

  const everyone = useMemo(() => (me && imPlaying ? [me, ...picked] : picked), [me, imPlaying, picked]);
  const count = everyone.length;
  const has = (key: string) => picked.some((p) => p.key === key);
  const toggle = (p: Person) => setPicked((cur) => (cur.some((x) => x.key === p.key) ? cur.filter((x) => x.key !== p.key) : cur.length + (imPlaying ? 1 : 0) >= 32 ? cur : [...cur, p]));
  const addGroup = (g: GroupOption) =>
    setPicked((cur) => {
      const next = [...cur];
      for (const m of g.members) if (!next.some((x) => x.key === m.key) && next.length + (imPlaying ? 1 : 0) < 32) next.push(m);
      return next;
    });
  const addGuest = () => {
    const name = guest.trim().slice(0, 40);
    if (!name || count >= 32) return;
    setPicked((cur) => [...cur, { userId: null, name, level: null, key: `guest-${Date.now()}-${cur.length}` }]);
    setGuest("");
  };

  const suggestedCourts = Math.max(1, Math.min(8, Math.floor(count / 4)));
  const titlePlaceholder = `${format === "americano" ? "Americano" : "Mexicano"} Night`;

  async function save() {
    setProblem(null);
    if (!me?.userId) return;
    if (!venueName.trim()) return setProblem("Add the venue.");
    if (count < 4) return setProblem("A social night needs at least 4 players. You can add more on the night too.");
    const startsAt = dublinToUtc(date, time);
    setSaving(true);
    const players: NewEventPlayer[] = everyone.map((p) => ({ userId: p.userId, name: p.name, level: p.level }));
    const r = await createEvent(
      me.userId,
      {
        format,
        title: title.trim() || titlePlaceholder,
        venueId,
        venueName,
        startsAt,
        courts,
        maxPlayers: 32,
        scoring,
        pointsPerMatch: scoring === "points" ? points : null,
        minutesPerMatch: scoring === "time" ? minutes : null,
        mexicanoStart: format === "mexicano" ? mexStart : null,
      },
      players,
    );
    setSaving(false);
    if ("error" in r) return setProblem(r.error);
    router.push(`/events/${r.id}`);
  }

  if (signedOut) {
    return (
      <main className="ios">
        <PageTitle title="New Social Night" fallback="/events" />
        <MessageCard title="Log In First" body="Log in to run a social night." />
        <BottomNav />
      </main>
    );
  }

  return (
    <main className="ios">
      <PageTitle title="New Social Night" fallback="/events" />

      <div style={{ padding: "12px 16px 0" }}>
        <Seg label="Format" options={["americano", "mexicano"] as const} value={format} onPick={setFormat} text={(f) => (f === "americano" ? "Americano" : "Mexicano")} />
        <p className="ios-fn ios-sec" style={{ padding: "8px 4px 0" }}>
          {format === "americano"
            ? "A new partner every round, so everyone plays with as many people as possible."
            : "Round 1 is drawn, then each round puts players of similar standing together: 1st and 3rd against 2nd and 4th."}
        </p>
      </div>

      <div className="ios-list" style={{ marginTop: 12 }}>
        <label className="ios-row ios-form-row">
          <span className="ios-bd" style={{ width: 96 }}>Name</span>
          <input className="ios-input" placeholder={titlePlaceholder} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="ios-row ios-form-row">
          <span className="ios-bd" style={{ width: 96 }}>Venue</span>
          <input
            className="ios-input"
            list="event-venues"
            placeholder="Required"
            value={venueName}
            maxLength={120}
            onChange={(e) => {
              setVenueName(e.target.value);
              const v = venues.find((x) => x.name.toLowerCase() === e.target.value.trim().toLowerCase());
              setVenueId(v ? v.id : null);
              if (v) setCourts((c) => Math.min(c, v.courts, 8));
            }}
          />
          <datalist id="event-venues">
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

      <div className="ios-list" style={{ marginTop: 16 }}>
        <Stepper label="Courts" value={courts} min={1} max={8} onChange={setCourts} />
        <div className="ios-row" style={{ minHeight: 52, padding: "0 16px", gap: 10 }}>
          <div className="ios-bd ios-grow">Scoring</div>
          <Seg label="Scoring" options={["points", "time"] as const} value={scoring} onPick={setScoring} text={(s) => (s === "points" ? "Points" : "Time")} width={150} />
        </div>
        {scoring === "points" ? (
          <div className="ios-row" style={{ minHeight: 52, padding: "0 16px", gap: 10 }}>
            <div className="ios-bd ios-grow">Points a Match</div>
            <Seg label="Points per match" options={POINTS} value={points as (typeof POINTS)[number]} onPick={setPoints} width={190} />
          </div>
        ) : (
          <Stepper label="Minutes a Match" value={minutes} min={5} max={60} onChange={setMinutes} unit="min" />
        )}
        {format === "mexicano" && (
          <div className="ios-row" style={{ minHeight: 52, padding: "0 16px", gap: 10 }}>
            <div className="ios-bd ios-grow">First Round</div>
            <Seg label="First round" options={["random", "level"] as const} value={mexStart} onPick={setMexStart} text={(s) => (s === "random" ? "Random" : "By Level")} width={170} />
          </div>
        )}
        <div className="ios-row" style={{ minHeight: 52, padding: "0 16px", gap: 10 }}>
          <div className="ios-bd ios-grow">Type</div>
          <div className="ios-seg" role="group" aria-label="Type" style={{ width: 196 }}>
            <button type="button" aria-pressed>Friendly</button>
            <button type="button" disabled aria-describedby="why-friendly">Competitive</button>
          </div>
        </div>
      </div>
      <p id="why-friendly" className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }}>
        Social nights are friendly: levels only move when all four players confirm a match, and here one person enters each court’s score.
      </p>

      <div className="ios-sect" style={{ marginTop: 18 }}>
        <h2 className="ios-t3">Players</h2>
        <div className="ios-fn ios-sec" aria-live="polite">
          {count} of 32
        </div>
      </div>
      <div className="ios-list">
        <SheetToggle label="I’m Playing" on={imPlaying} onChange={() => setImPlaying((v) => !v)} />
        <form
          className="ios-row ios-form-row"
          onSubmit={(e) => {
            e.preventDefault();
            addGuest();
          }}
        >
          <input className="ios-input" placeholder="Add a guest by name" value={guest} maxLength={40} onChange={(e) => setGuest(e.target.value)} aria-label="Guest's name" />
          <button type="submit" className="ios-pill ios-pill-tint ios-press" disabled={!guest.trim() || count >= 32}>
            Add
          </button>
        </form>
      </div>

      {picked.length > 0 && (
        <div className="ios-chips" style={{ padding: "10px 16px 0", flexWrap: "wrap" }} aria-label="Added players">
          {picked.map((p) => (
            <button key={p.key} type="button" className="ios-chip" data-on aria-label={`Remove ${p.name}`} onClick={() => toggle(p)}>
              {p.name}
              {p.userId ? "" : " (guest)"} <Icon name="clear" size={13} />
            </button>
          ))}
        </div>
      )}

      {groups.length > 0 && (
        <>
          <div className="ios-sect" style={{ marginTop: 16 }}>
            <h3 className="ios-hl">From Your Groups</h3>
          </div>
          <div className="ios-chips" style={{ padding: "0 16px" }}>
            {groups.map((g) => (
              <button key={g.id} type="button" className="ios-chip" onClick={() => addGroup(g)} disabled={g.members.every((m) => has(m.key))}>
                <Icon name="people" size={14} /> {g.name} ({g.members.length})
              </button>
            ))}
          </div>
        </>
      )}

      {connections.length > 0 && (
        <>
          <div className="ios-sect" style={{ marginTop: 16 }}>
            <h3 className="ios-hl">Your Connections</h3>
          </div>
          <div className="ios-chips" style={{ padding: "0 16px", flexWrap: "wrap" }}>
            {connections.map((c) => (
              <button key={c.key} type="button" className="ios-chip" data-on={has(c.key)} aria-pressed={has(c.key)} onClick={() => toggle(c)}>
                {has(c.key) && <Icon name="check" size={13} />}
                {c.name}
              </button>
            ))}
          </div>
        </>
      )}

      {count >= 4 && courts !== suggestedCourts && (
        <p className="ios-fn ios-sec" style={{ padding: "12px 32px 0" }}>
          {count} players fill {suggestedCourts} {suggestedCourts === 1 ? "court" : "courts"}.{" "}
          {courts > suggestedCourts ? "Extra courts stay empty until more people join." : "Everyone else sits out in turn, shared fairly."}
        </p>
      )}

      {problem && (
        <div className="ios-fn ios-destructive" role="alert" style={{ padding: "12px 32px 0" }}>
          {problem}
        </div>
      )}
      <div style={{ display: "flex", padding: "16px 16px 0" }}>
        <button type="button" className="ios-wide-btn" disabled={saving || !me} aria-busy={saving || undefined} onClick={save}>
          Create Social Night
        </button>
      </div>
      <div style={{ height: 24 }} />
      <BottomNav />
    </main>
  );
}
