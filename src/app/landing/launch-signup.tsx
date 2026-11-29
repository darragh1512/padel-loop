"use client";

// "Tell me when it's on the App Store": one email box. The address goes into
// the launch_signups table, which nobody can read from the app (see
// supabase/migrations/20261129150000_launch_signups.sql).

import { useState } from "react";
import Link from "next/link";
import { checkEmail } from "@/lib/formChecks";
import { supabase } from "@/lib/supabaseClient";

type State = "idle" | "sending" | "done" | "already";

export default function LaunchSignup() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const problem = checkEmail(email);
    if (problem) {
      setError(problem);
      return;
    }
    setState("sending");
    setError(null);
    const { error: saveError } = await supabase.from("launch_signups").insert({ email: email.trim().toLowerCase(), source: "landing" });
    if (!saveError) return setState("done");
    if (saveError.code === "23505") return setState("already");
    setState("idle");
    setError(
      saveError.code === "42P01" || saveError.code === "PGRST205"
        ? "Sign-ups aren’t open just yet. Please check back soon."
        : saveError.code === "P0001"
          ? saveError.message
          : "Couldn’t add you. Check your connection and try again.",
    );
  }

  if (state === "done" || state === "already") {
    return (
      <div className="ios-card" role="status" style={{ margin: "20px 16px 0", padding: 16 }}>
        <div className="ios-hl">{state === "done" ? "You’re on the List" : "You’re Already on the List"}</div>
        <div className="ios-sh ios-sec" style={{ marginTop: 2 }}>We’ll email you once, when Padel Loop is in the App Store.</div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate style={{ margin: "20px 16px 0" }}>
      <div className="ios-list">
        <label className="ios-row ios-form-row">
          <span className="ios-bd">Email</span>
          <input
            className="ios-input"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </label>
      </div>
      {error && (
        <div className="ios-fn ios-destructive" role="alert" style={{ padding: "8px 16px 0" }}>
          {error}
        </div>
      )}
      <div style={{ display: "flex", marginTop: 12 }}>
        <button type="submit" className="ios-wide-btn" data-tone="fill" disabled={state === "sending"} aria-busy={state === "sending" || undefined}>
          {state === "sending" ? "Adding You…" : "Tell Me When It’s Out"}
        </button>
      </div>
      <p className="ios-fn ios-sec" style={{ padding: "8px 16px 0" }}>
        One email when the app launches, nothing else. See our{" "}
        <Link href="/privacy" className="ios-link ios-acc">
          Privacy Policy
        </Link>
        .
      </p>
    </form>
  );
}
