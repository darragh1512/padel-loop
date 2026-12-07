"use client";

// Start a friend league or a ladder: its name, fixed pairs or individuals,
// timing, and who's in (from your groups and connections). Everyone must be
// on Padel Loop, because results come from confirmed matches.

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import { Seg, Stepper } from "@/components/FormBits";
import Icon from "@/components/ios/Icon";
import MessageCard from "@/components/ios/MessageCard";
import PageTitle from "@/components/ios/PageTitle";
import { SheetToggle } from "@/components/ios/Sheet";
import { getSignedInUser } from "@/lib/session";
import { dublinDateKey } from "@/lib/time";
import { getConnections } from "../../connections";
import { getGroup, getGroupMembers, getUserGroupIds } from "../../groups";
import { getProfile } from "../../profiles";
import { shortName } from "../../events";
import { createLadder, createLeague, type Mode, type NewEntrant } from "../../leagues";
import type { PlayType } from "../../events";

type Person = { id: string; name: string };
type GroupOption = { id: string; name: string; members: Person[] };

export default function NewCompetitionPage() {
  return (
    <Suspense>
      <NewCompetition />
    </Suspense>
  );
}

function NewCompetition() {
  const router = useRouter();
  const params = useSearchParams();
  const [kind, setKind] = useState<"league" | "ladder">(params.get("kind") === "ladder" ? "ladder" : "league");
  const [me, setMe] = useState<Person | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [connections, setConnections] = useState<Person[]>([]);
  const [groups, setGroups] = useState<GroupOption[]>([]);
  const [groupId, setGroupId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [mode, setMode] = useState<Mode>("pairs");
  const [playType, setPlayType] = useState<PlayType>("friendly");
  const [startsOn, setStartsOn] = useState(() => dublinDateKey(new Date()));
  const [weeks, setWeeks] = useState(6);
  const [acceptHours, setAcceptHours] = useState<24 | 48 | 72>(72);
  const [inactiveDays, setInactiveDays] = useState<14 | 21 | 28>(21);
  const [imIn, setImIn] = useState(true);
  const [picked, setPicked] = useState<Person[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await getSignedInUser();
      if (!data.user) return setSignedOut(true);
      const uid = data.user.id;
      const profile = await getProfile(uid).catch(() => null);
      setMe({ id: uid, name: shortName(profile?.name) });
      getConnections(uid)
        .then((cs) => setConnections(cs.map((c) => ({ id: c.id, name: shortName(c.name) }))))
        .catch(() => setConnections([]));
      const ids = await getUserGroupIds(uid).catch(() => [] as string[]);
      const loaded = await Promise.all(
        ids.map(async (id): Promise<GroupOption | null> => {
          const [g, members] = await Promise.all([getGroup(id), getGroupMembers(id)]);
          return g ? { id, name: g.name, members: members.filter((m) => m.id !== uid).map((m) => ({ id: m.id, name: shortName(m.name) })) } : null;
        }),
      );
      setGroups(loaded.filter((g): g is GroupOption => g !== null));
    })();
  }, []);

  const everyone = useMemo(() => (me && imIn ? [me, ...picked] : picked), [me, imIn, picked]);
  const has = (id: string) => picked.some((p) => p.id === id);
  const toggle = (p: Person) => setPicked((cur) => (cur.some((x) => x.id === p.id) ? cur.filter((x) => x.id !== p.id) : cur.length >= 40 ? cur : [...cur, p]));
  const pickGroup = (g: GroupOption) => {
    setGroupId(g.id);
    setPicked((cur) => [...cur, ...g.members.filter((m) => !cur.some((x) => x.id === m.id))]);
  };

  // Pairs are made in the order people were picked: 1st with 2nd, and so on.
  const pairs = useMemo(() => {
    const out: [Person, Person | null][] = [];
    for (let i = 0; i < everyone.length; i += 2) out.push([everyone[i], everyone[i + 1] ?? null]);
    return out;
  }, [everyone]);

  async function save() {
    setProblem(null);
    if (!me) return;
    const label = kind === "league" ? "league" : "ladder";
    if (!name.trim()) return setProblem(`Give the ${label} a name.`);
    let entrants: NewEntrant[];
    if (mode === "pairs") {
      if (everyone.length % 2 === 1) return setProblem("Pairs need an even number of players: add or remove one.");
      entrants = pairs.map(([a, b]) => ({ userId: a.id, partnerId: b!.id, name: `${a.name} & ${b!.name}` }));
    } else {
      entrants = everyone.map((p) => ({ userId: p.id, partnerId: null, name: p.name }));
    }
    const min = kind === "ladder" ? 2 : mode === "pairs" ? 2 : 4;
    if (entrants.length < min) return setProblem(`A ${label} needs at least ${min} ${mode === "pairs" ? "pairs" : "players"}.`);
    setSaving(true);
    const r =
      kind === "league"
        ? await createLeague(me.id, { name, mode, startsOn, weeks, groupId, playType }, entrants)
        : await createLadder(me.id, { name, mode, acceptHours, inactiveDays, groupId, playType }, entrants);
    setSaving(false);
    if ("error" in r) return setProblem(r.error);
    router.push(kind === "league" ? `/leagues/${r.ok}` : `/ladders/${r.ok}`);
  }

  if (signedOut) {
    return (
      <main className="ios">
        <PageTitle title="New League" fallback="/leagues" />
        <MessageCard title="Log In First" body="Log in to start a league or ladder." />
        <BottomNav />
      </main>
    );
  }

  return (
    <main className="ios">
      <PageTitle title={kind === "league" ? "New League" : "New Ladder"} fallback="/leagues" />
      <div style={{ padding: "12px 16px 0" }}>
        <Seg label="Kind" options={["league", "ladder"] as const} value={kind} onPick={setKind} text={(k) => (k === "league" ? "League" : "Ladder")} />
        <p className="ios-fn ios-sec" style={{ padding: "8px 4px 0" }}>
          {kind === "league"
            ? "Everyone plays everyone over a few weeks. Results come from your confirmed matches, so the table keeps itself."
            : "A ranked list. Challenge anyone up to 3 places above you; win and you take their place."}
        </p>
      </div>

      <div className="ios-list" style={{ marginTop: 12 }}>
        <label className="ios-row ios-form-row">
          <span className="ios-bd" style={{ width: 96 }}>Name</span>
          <input className="ios-input" placeholder={kind === "league" ? "Winter League" : "Club Ladder"} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="ios-row" style={{ minHeight: 52, padding: "0 16px", gap: 10 }}>
          <div className="ios-bd ios-grow">Play As</div>
          <Seg label="Play as" options={["pairs", "individual"] as const} value={mode} onPick={setMode} text={(m) => (m === "pairs" ? "Fixed Pairs" : "Individuals")} width={210} />
        </div>
        <div className="ios-row" style={{ minHeight: 52, padding: "0 16px", gap: 10 }}>
          <div className="ios-bd ios-grow">Type</div>
          <Seg label="Type" options={["friendly", "competitive"] as const} value={playType} onPick={setPlayType} text={(v) => (v === "friendly" ? "Friendly" : "Competitive")} width={196} />
        </div>
        {kind === "league" ? (
          <>
            <label className="ios-row ios-form-row">
              <span className="ios-bd" style={{ width: 96 }}>Starts</span>
              <input className="ios-input" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
            </label>
            <Stepper label="Weeks" value={weeks} min={1} max={30} onChange={setWeeks} />
          </>
        ) : (
          <>
            <div className="ios-row" style={{ minHeight: 52, padding: "0 16px", gap: 10 }}>
              <div className="ios-bd ios-grow">Time to Accept</div>
              <Seg label="Time to accept a challenge" options={[24, 48, 72] as const} value={acceptHours} onPick={setAcceptHours} text={(h) => `${h}h`} width={170} />
            </div>
            <div className="ios-row" style={{ minHeight: 52, padding: "0 16px", gap: 10 }}>
              <div className="ios-bd ios-grow">Drop After</div>
              <Seg label="Drop a place after this many days without playing" options={[14, 21, 28] as const} value={inactiveDays} onPick={setInactiveDays} text={(d) => `${d} days`} width={210} />
            </div>
          </>
        )}
      </div>
      <p className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }} aria-live="polite" data-testid="play-type-note">
        {playType === "friendly"
          ? `A friendly ${kind}: for fun, in the Social look. Levels only move for matches you play as Competitive games.`
          : `A competitive ${kind}, under the floodlights. Play its matches as Competitive games and confirmed results move levels.`}
      </p>
      {kind === "ladder" && (
        <p className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }}>
          A challenge not accepted in time goes to the challenger. Anyone who hasn’t played for {inactiveDays} days drops one place.
        </p>
      )}

      <div className="ios-sect" style={{ marginTop: 18 }}>
        <h2 className="ios-t3">{mode === "pairs" ? "Pairs" : "Players"}</h2>
        <div className="ios-fn ios-sec" aria-live="polite">
          {mode === "pairs" ? `${Math.floor(everyone.length / 2)} pairs` : `${everyone.length} players`}
        </div>
      </div>
      <div className="ios-list">
        <SheetToggle label="I’m Playing" on={imIn} onChange={() => setImIn((v) => !v)} />
      </div>
      {mode === "pairs" && everyone.length > 0 && (
        <div className="ios-list" style={{ marginTop: 10 }} aria-label="Pairs">
          {pairs.map(([a, b], i) => (
            <div key={a.id} className="ios-row" style={{ padding: "10px 16px", gap: 10 }}>
              <span className="ios-fn ios-sec" style={{ width: 22 }}>{i + 1}</span>
              <span className="ios-bd ios-grow">
                {a.name} & {b ? b.name : <span className="ios-sec">pick a partner</span>}
              </span>
            </div>
          ))}
        </div>
      )}
      {mode === "pairs" && (
        <p className="ios-fn ios-sec" style={{ padding: "8px 32px 0" }}>
          Pairs are made in the order you pick people: 1st with 2nd, 3rd with 4th.
        </p>
      )}
      {mode === "individual" && picked.length > 0 && (
        <div className="ios-chips" style={{ padding: "10px 16px 0", flexWrap: "wrap" }}>
          {picked.map((p) => (
            <button key={p.id} type="button" className="ios-chip" data-on aria-label={`Remove ${p.name}`} onClick={() => toggle(p)}>
              {p.name} <Icon name="clear" size={13} />
            </button>
          ))}
        </div>
      )}

      {groups.length > 0 && (
        <>
          <div className="ios-sect" style={{ marginTop: 16 }}>
            <h3 className="ios-hl">From Your Groups</h3>
          </div>
          <div className="ios-chips" style={{ padding: "5px 16px", margin: "-5px 0" }}>
            {groups.map((g) => (
              <button key={g.id} type="button" className="ios-chip" data-on={groupId === g.id} onClick={() => pickGroup(g)}>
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
          <div className="ios-chips" style={{ padding: "5px 16px", margin: "-5px 0", flexWrap: "wrap" }}>
            {connections.map((c) => (
              <button key={c.id} type="button" className="ios-chip" data-on={has(c.id)} aria-pressed={has(c.id)} onClick={() => toggle(c)}>
                {has(c.id) && <Icon name="check" size={13} />}
                {c.name}
              </button>
            ))}
          </div>
        </>
      )}
      {connections.length === 0 && groups.length === 0 && me && (
        <p className="ios-fn ios-sec" style={{ padding: "12px 32px 0" }}>
          Connect with the people you play with first: everyone in a {kind} needs to be on Padel Loop.
        </p>
      )}

      {problem && (
        <div className="ios-fn ios-destructive" role="alert" style={{ padding: "12px 32px 0" }}>
          {problem}
        </div>
      )}
      <div style={{ display: "flex", padding: "16px 16px 0" }}>
        <button type="button" className="ios-wide-btn" disabled={saving || !me} aria-busy={saving || undefined} onClick={save}>
          {kind === "league" ? "Create League" : "Create Ladder"}
        </button>
      </div>
      <div style={{ height: 24 }} />
      <BottomNav />
    </main>
  );
}
