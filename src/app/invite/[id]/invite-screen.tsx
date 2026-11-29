"use client";

// What a friend sees when they open an invite link.
//   Signed out: a short welcome, then Sign Up or Log In. The invite is
//   remembered, so they're connected with the inviter once they're in.
//   Signed in: the inviter's name and a Connect button (or "Connected").

import { useEffect, useState } from "react";
import Link from "next/link";
import Monogram from "@/components/ios/Monogram";
import { connectWithInviter, rememberInviter } from "@/lib/invite";
import { getSignedInUser } from "@/lib/session";
import { areConnected } from "@/app/connections";
import { getProfile, type Profile } from "@/app/profiles";

type State =
  | { kind: "loading" }
  | { kind: "guest" }
  | { kind: "self" }
  | { kind: "member"; me: string; inviter: Profile | null; connected: boolean };

export default function InviteScreen({ inviterId }: { inviterId: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await getSignedInUser();
      const me = data.user?.id;
      if (!active) return;
      if (!me) {
        rememberInviter(inviterId);
        setState({ kind: "guest" });
        return;
      }
      if (me === inviterId) {
        setState({ kind: "self" });
        return;
      }
      const [inviter, connected] = await Promise.all([getProfile(inviterId).catch(() => null), areConnected(me, inviterId)]);
      if (active) setState({ kind: "member", me, inviter, connected });
    })();
    return () => {
      active = false;
    };
  }, [inviterId]);

  async function handleConnect() {
    if (state.kind !== "member" || busy) return;
    setBusy(true);
    setFailed(false);
    rememberInviter(inviterId);
    await connectWithInviter(state.me);
    const connected = await areConnected(state.me, inviterId);
    setState({ ...state, connected });
    setFailed(!connected);
    setBusy(false);
  }

  const name = state.kind === "member" ? state.inviter?.name?.trim() || "Your friend" : null;

  return (
    <main className="ios ios-auth">
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "56px 32px 0" }}>
        {state.kind === "member" ? (
          <Monogram name={name ?? "P"} photoUrl={state.inviter?.avatar_url} size={88} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/icons/icon-192.png" alt="" width={88} height={88} style={{ borderRadius: 20 }} />
        )}

        {state.kind === "loading" && <div className="ios-skel" aria-hidden style={{ height: 120, width: "100%", marginTop: 24 }} />}

        {state.kind === "guest" && (
          <>
            <h1 className="ios-lt" style={{ marginTop: 20 }}>You’re Invited</h1>
            <p className="ios-bd ios-sec" style={{ marginTop: 8 }}>
              A friend wants you on Padel Loop: find games near you at your level, and join in a tap. Sign up and you’ll be
              connected straight away.
            </p>
            <div style={{ display: "flex", width: "100%", marginTop: 24 }}>
              <Link href="/signup" className="ios-wide-btn" data-tone="fill" style={{ textDecoration: "none" }}>
                Sign Up
              </Link>
            </div>
            <p className="ios-sh ios-sec" style={{ marginTop: 16 }}>
              Already on Padel Loop?{" "}
              <Link href="/login" className="ios-link ios-acc ios-sb">
                Log In
              </Link>
            </p>
          </>
        )}

        {state.kind === "self" && (
          <>
            <h1 className="ios-lt" style={{ marginTop: 20 }}>This Is Your Invite</h1>
            <p className="ios-bd ios-sec" style={{ marginTop: 8 }}>
              Send this link to friends. When they join, you’re connected automatically.
            </p>
            <div style={{ display: "flex", width: "100%", marginTop: 24 }}>
              <Link href={`/players/${inviterId}`} className="ios-wide-btn" data-tone="tint" style={{ textDecoration: "none" }}>
                Back to Your Profile
              </Link>
            </div>
          </>
        )}

        {state.kind === "member" && (
          <>
            <h1 className="ios-lt" style={{ marginTop: 20 }}>{state.connected ? `You’re Connected` : `Connect with ${name}?`}</h1>
            <p className="ios-bd ios-sec" style={{ marginTop: 8 }}>
              {state.connected
                ? `You and ${name} can see each other’s games and find each other easily.`
                : `${name} invited you. Connect to see each other’s games.`}
            </p>
            <div style={{ display: "flex", width: "100%", marginTop: 24 }}>
              {state.connected ? (
                <Link href="/discover" className="ios-wide-btn" data-tone="fill" style={{ textDecoration: "none" }}>
                  Find a Game
                </Link>
              ) : (
                <button type="button" className="ios-wide-btn" data-tone="fill" disabled={busy} aria-busy={busy || undefined} onClick={handleConnect}>
                  Connect
                </button>
              )}
            </div>
            {failed && (
              <p className="ios-fn ios-destructive" role="alert" style={{ marginTop: 10 }}>
                Couldn’t connect. Check your connection and try again.
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
