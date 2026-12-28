// Leagues, ladders and tournaments moved to the Compete tab on 28 December
// 2026. Old links and bookmarks land there.
import { redirect } from "next/navigation";

export default function LeaguesPage() {
  redirect("/compete");
}
