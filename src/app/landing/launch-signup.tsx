"use client";

// "Tell me when it's on the App Store": one email box. The address goes into
// the launch_signups table, which nobody can read from the app (see
// supabase/migrations/20261129150000_launch_signups.sql).

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { checkEmail } from "@/lib/formChecks";
import { supabase } from "@/lib/supabaseClient";
import s from "./landing.module.css";

type State = "idle" | "sending" | "done" | "already";

export default function LaunchSignup() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const problem = checkEmail(email);
    if (problem) {
      setError(problem);
      inputRef.current?.focus();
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
      <div className={s.done} role="status">
        <div className={s.doneTitle}>{state === "done" ? "You’re on the list." : "You’re already on the list."}</div>
        <div className={s.doneBody}>We’ll email you once, when Padel Loop is in the App Store.</div>
      </div>
    );
  }

  return (
    <form className={s.form} onSubmit={handleSubmit} noValidate>
      <div className={s.formRow}>
        <label htmlFor={inputId} className={s.visuallyHidden}>
          Email address
        </label>
        <input
          id={inputId}
          ref={inputRef}
          className={s.input}
          type="email"
          name="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@email.com"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <button type="submit" className={s.submit} disabled={state === "sending"} aria-busy={state === "sending" || undefined}>
          {state === "sending" ? "Adding you…" : "Notify me"}
        </button>
      </div>
      {error && (
        <p id={errorId} className={s.formError} role="alert">
          {error}
        </p>
      )}
      <p className={s.formNote}>
        We only use it for that email. See our <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </form>
  );
}
