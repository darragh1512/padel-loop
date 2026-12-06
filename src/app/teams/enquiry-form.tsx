"use client";

// The corporate enquiry form. Saves to corporate_enquiries (nobody can read
// them back from the app; the founders see them on their dashboard). Sends no
// email.

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { getVenues, type Venue } from "../venues";

type Pkg = { id: string; name: string };

export default function EnquiryForm({ packages }: { packages: Pkg[] }) {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [f, setF] = useState({ company: "", contact: "", email: "", phone: "", size: "", dates: "", venue: "", pkg: "not_sure", message: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    getVenues().then(setVenues);
  }, []);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((cur) => ({ ...cur, [k]: e.target.value }));

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setProblem(null);
    if (f.website) return setState("sent"); // a bot filled the hidden field
    const size = Number(f.size);
    if (!f.company.trim() || !f.contact.trim()) return setProblem("Add your company and your name.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) return setProblem("That email address doesn’t look right.");
    if (!Number.isInteger(size) || size < 2 || size > 1000) return setProblem("Add roughly how many people (2 or more).");
    setState("sending");
    const { error } = await supabase.from("corporate_enquiries").insert({
      company: f.company.trim(),
      contact_name: f.contact.trim(),
      email: f.email.trim().toLowerCase(),
      phone: f.phone.trim() || null,
      team_size: size,
      preferred_dates: f.dates.trim() || null,
      venue_preference: f.venue.trim() || null,
      package: f.pkg,
      message: f.message.trim() || null,
    });
    if (error) {
      setState("idle");
      if (error.code === "42P01" || error.code === "PGRST205") return setProblem("Enquiries aren’t switched on yet. Email hello@padelloop.ie instead.");
      return setProblem(error.code === "23514" ? error.message : "Couldn’t send that. Check your connection and try again.");
    }
    setState("sent");
  }

  if (state === "sent") {
    return (
      <div className="ios-card" role="status" style={{ marginTop: 14, padding: 20 }}>
        <div className="ios-t3">Thanks, {f.contact.trim().split(/\s+/)[0] || "we’ve got it"}</div>
        <div className="ios-sh ios-sec" style={{ marginTop: 4 }}>
          We’ve got your enquiry and will reply to {f.email.trim() || "you"} by email.
        </div>
      </div>
    );
  }

  const row = (label: string, input: React.ReactNode) => (
    <label className="ios-row ios-form-row">
      <span className="ios-bd" style={{ width: 112, flex: "none" }}>{label}</span>
      {input}
    </label>
  );
  return (
    <form onSubmit={send} noValidate style={{ marginTop: 14 }}>
      <div className="ios-list" style={{ margin: 0 }}>
        {row("Company", <input className="ios-input" autoComplete="organization" value={f.company} maxLength={120} onChange={set("company")} placeholder="Required" />)}
        {row("Your name", <input className="ios-input" autoComplete="name" value={f.contact} maxLength={120} onChange={set("contact")} placeholder="Required" />)}
        {row("Email", <input className="ios-input" type="email" autoComplete="email" value={f.email} maxLength={254} onChange={set("email")} placeholder="Required" />)}
        {row("Phone", <input className="ios-input" type="tel" autoComplete="tel" value={f.phone} maxLength={40} onChange={set("phone")} placeholder="Optional" />)}
        {row("Team size", <input className="ios-input" inputMode="numeric" value={f.size} maxLength={4} onChange={(e) => setF((c) => ({ ...c, size: e.target.value.replace(/\D/g, "") }))} placeholder="About how many people" />)}
        {row("Dates", <input className="ios-input" value={f.dates} maxLength={200} onChange={set("dates")} placeholder="e.g. a Thursday evening in January" />)}
        {row(
          "Venue",
          <>
            <input className="ios-input" list="teams-venues" value={f.venue} maxLength={200} onChange={set("venue")} placeholder="Any, or an area" />
            <datalist id="teams-venues">
              {venues.map((v) => (
                <option key={v.id} value={v.name}>{v.area}</option>
              ))}
            </datalist>
          </>,
        )}
        {row(
          "Package",
          <select className="ios-input" aria-label="Package" value={f.pkg} onChange={set("pkg")}>
            {packages.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
            <option value="not_sure">Not sure yet</option>
          </select>,
        )}
        <label className="ios-row" style={{ padding: "10px 16px", alignItems: "flex-start" }}>
          <span className="ios-sr">Anything else</span>
          <textarea className="ios-textarea" rows={3} value={f.message} maxLength={2000} onChange={set("message")} placeholder="Anything else we should know (optional)" style={{ width: "100%" }} />
        </label>
        {/* Hidden from people; bots fill it in. */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} aria-hidden style={{ position: "absolute", left: -9999, width: 1, height: 1, opacity: 0 }} />
      </div>
      {problem && (
        <div className="ios-fn ios-destructive" role="alert" style={{ padding: "10px 16px 0" }}>
          {problem}
        </div>
      )}
      <div style={{ display: "flex", paddingTop: 14 }}>
        <button type="submit" className="ios-wide-btn" disabled={state === "sending"} aria-busy={state === "sending" || undefined}>
          Send Enquiry
        </button>
      </div>
      <p className="ios-fn ios-sec" style={{ padding: "10px 4px 0" }}>
        We only use these details to reply to you.
      </p>
    </form>
  );
}
