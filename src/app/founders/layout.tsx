import type { Metadata } from "next";

// The founders' area is private: keep it out of search engines and link
// previews. (Its data is protected by the database, not by this.)
export const metadata: Metadata = {
  title: "Founders · Padel Loop",
  robots: { index: false, follow: false, nocache: true },
};

export default function FoundersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
