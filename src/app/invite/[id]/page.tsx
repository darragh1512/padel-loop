import type { Metadata } from "next";
import InviteScreen from "./invite-screen";

// The card WhatsApp or iMessage shows when an invite link is pasted. It doesn't
// name the inviter: a signed-out visitor can't see profiles, and the friend
// already knows who sent it.
export const metadata: Metadata = {
  title: "Join me on Padel Loop",
  description: "Find padel games near you, at your level, and join in a tap.",
  openGraph: {
    title: "Join me on Padel Loop",
    description: "Find padel games near you, at your level, and join in a tap.",
    siteName: "Padel Loop",
    type: "website",
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "Padel Loop" }],
  },
  twitter: { card: "summary" },
};

export default async function InvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InviteScreen inviterId={id} />;
}
