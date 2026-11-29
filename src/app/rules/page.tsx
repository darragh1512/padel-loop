import type { Metadata } from "next";
import LegalPage from "../legal-page";

// A plain reference to padel's rules, reached from Settings. The words live in
// content/rules.md, so they can be changed without touching any code.
export const metadata: Metadata = {
  title: "Padel Rules · Padel Loop",
  description: "Scoring, serving, walls and faults: a quick reference for friendly padel games.",
};

export default function RulesPage() {
  return <LegalPage slug="rules" />;
}
