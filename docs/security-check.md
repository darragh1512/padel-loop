# Security check: who can read and change what

_Checked 29 November 2026. Report only: nothing was changed._

Every table in Padel Loop's database should have **access rules** (Supabase calls
them "row level security"). They decide, row by row, what a signed-in player, or
someone not signed in, can read and change. Without them, anyone holding the
app's public key could read or edit the whole table.

## How this was checked

The repo holds the database changes made since June. Those show the rules for
most tables. Six tables were made by hand in the Supabase dashboard before that,
so their rules aren't in the repo and can only be confirmed by looking at the
live database. `docs/security-check-readonly.sql` does that: it's read-only,
and running it in the SQL editor lists every table's rules.

## Tables whose rules are in the repo

| Table | Rules on? | Who can read | Who can change | Verdict |
|---|---|---|---|---|
| match_results | Yes | Any signed-in player | Only through the database's own scoring functions | ✅ Good |
| match_result_participants | Yes | Any signed-in player | Only through the scoring functions | ✅ Good. The early loophole letting a player change their own team was closed in June |
| match_result_sets | Yes | Any signed-in player | Only through the scoring functions | ✅ Good |
| match_result_entries | Yes | Only that match's players | Only through the scoring functions | ✅ Good |
| match_result_absences | Yes | Only that match's players | Only through the scoring functions | ✅ Good |
| groups | Yes | Members and the creator | Any signed-in player can create one | ✅ Good |
| group_members | Yes | Members of that group | Creator or a member can add; you can remove yourself | ✅ Good |
| game_waitlist | Yes | Any signed-in player | Join or leave as yourself only | ✅ Good |
| game_removals | Yes | The organiser and the removed player | Only through the organiser's remove function | ✅ Good |
| blocks | Yes | Only your own blocks | Block or unblock as yourself only | ✅ Good. The blocked person can never see it |
| reports | Yes | Your own reports; admins see all | File as yourself; only admins change status | ✅ Good. The reported person can never see it |
| chat_pins | Yes | Your own | Pin chats you're in; unpin your own | ✅ Good |
| chat_archives | Yes | Your own | Archive chats you're in; unarchive your own | ✅ Good |
| terms_acceptances | Yes | Your own; admins see all | Add your own; nobody can edit or delete | ✅ Good |
| app_meta | Yes | Nobody | Nobody (database only) | ✅ Good |
| avatar_cleanup | Yes | Nobody | Nobody (database only) | ✅ Good |
| suspensions *(pending change)* | Yes | Admins, and your own | Only admin functions | ✅ Good |

## Tables made in the dashboard: confirm with the read-only check

| Table | What the repo shows | What to confirm |
|---|---|---|
| profiles | Players can create and edit their own row. Since 10 November players can't make themselves admin or set their own rating. Names, photos, levels and clubs are readable by signed-in players, not by signed-out visitors | That signed-out visitors (`anon`) have **no** read rule, and that the change rule is limited to your own row (`id = auth.uid()`) |
| games | Signed-out visitors can read every game (on purpose, so shared links work). Organisers edit their game from the app | That only the organiser can change or delete a game (`created_by = auth.uid()`), and that the change rule has the same test for new rows, so an organiser can't hand a game to someone else by editing `created_by` |
| game_players | Signed-out visitors can see who's in each game as anonymous ids, not names (on purpose, for the "spots left" count). Players can leave a game themselves | That adding a row is only allowed for yourself (`user_id = auth.uid()`) |
| messages | Group chat rules are in the repo: members only | That game chat messages can only be read by that game's players and organiser, and sent only as yourself |
| connections | Connecting is instant, with no approval step | That you can only add a connection with yourself as the requester, and only delete rows you're part of |
| notifications | The app only reads them; the database creates them | That players can only read their own, and that there's **no** rule letting a player add a notification for someone else |
| Photo storage (avatars) | Photos are public, so anyone with the link can see them | That a player can only upload or delete files in their own folder (`<their id>/…`) |

## Things worth knowing (no action needed now)

1. **Results, ratings and reliability are visible to every signed-in player.** This
   is deliberate: profiles and the Leaderboard need them. It's stated in the
   Privacy Policy draft.
2. **Signed-out visitors can list every upcoming game,** not just one from a
   link, and see anonymous player ids. No names or photos. This is the accepted
   trade-off for shared links working without an account.
3. **Photos are public files.** Anyone who has a photo's web address can open it,
   even signed out. That's normal for profile photos, but worth knowing.
4. **The database functions that run with full access each check who's calling**
   (organiser, participant or admin) in every file in the repo. Query 4 in the
   read-only check lists every such function on the live database, so nothing
   made by hand is missed.

## Recommendation

Run `docs/security-check-readonly.sql` and send the results to Claude. If any
dashboard-made table turns out to be missing a test above, the fix is a small
database change, written for your approval in the usual way.
