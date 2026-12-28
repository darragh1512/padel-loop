// The flows the screen tests click through. Each test starts from an empty
// stand-in database, sets up exactly what it needs, then uses the app like a
// player would.

const DAY = 24 * 60 * 60 * 1000;

// A made-up company logo, drawn in the browser, as PNG bytes.
async function makeLogo(page) {
  const data = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 240;
    c.height = 240;
    const g = c.getContext("2d");
    g.fillStyle = "#e4002b";
    g.beginPath();
    g.arc(120, 120, 110, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.font = "bold 120px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("A", 120, 128);
    return c.toDataURL("image/png").split(",")[1];
  });
  return Buffer.from(data, "base64");
}

export const PASSWORD = "password123";

// ── setting up ──────────────────────────────────────────────────────────────
let counter = 0;
export function person(name, extra = {}) {
  counter += 1;
  const id = `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`;
  const email = `${name.toLowerCase().replace(/[^a-z]/g, "")}${counter}@example.test`;
  return {
    id,
    email,
    name,
    user: { id, email, password: PASSWORD },
    profile: { id, name, skill_level: "Intermediate", rating: 1000, level: 3.5, level_matches: 0, level_source: "converted", home_club: "Westwood Leopardstown", home_area: "Leopardstown", onboarded_at: new Date().toISOString(), ...extra },
  };
}
export async function seed(fake, { people = [], ...tables }) {
  await fake("/__seed", {
    users: people.map((p) => p.user),
    profiles: people.map((p) => p.profile),
    ...tables,
  });
}
export function game(id, organiser, extra = {}) {
  return {
    id,
    venue: "Westwood Leopardstown",
    location: "Leopardstown",
    game_time: new Date(Date.now() + 2 * DAY).toISOString(),
    skill_level: "Intermediate",
    max_players: 4,
    created_by: organiser.id,
    status: "active",
    guest_count: 0,
    price_per_player: 12,
    duration_mins: 90,
    ...extra,
  };
}
export const players = (gameId, ...people) => people.map((p) => ({ game_id: gameId, user_id: p.id }));

export async function logIn(page, app, who) {
  await page.goto(`${app}/login`);
  await page.getByPlaceholder("you@example.com").fill(who.email);
  await page.getByPlaceholder("Your password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log In" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
}
async function tokenFor(fake, who) {
  return (await fake("/__login", { email: who.email })).access_token;
}
function expect(cond, message) {
  if (!cond) throw new Error(message);
}
async function see(page, text, timeout = 10000) {
  await page.getByText(text, { exact: false }).first().waitFor({ state: "visible", timeout });
}

// ── the tests ───────────────────────────────────────────────────────────────
// Answers every level question with the same option (0 = first).
async function answerLevelQuestions(page, option) {
  const groups = page.locator("fieldset [role=radiogroup]");
  const n = await groups.count();
  for (let i = 0; i < n; i++) await groups.nth(i).getByRole("radio").nth(option).click();
}

// Two listed venues: one in south Dublin, one by the airport (about 18 km apart).
const VENUES = [
  { id: 901, slug: "house-of-padel", name: "House of Padel", address: "5 Old Belgard Road, Dublin 24", area: "Tallaght", latitude: 53.2965, longitude: -6.3745, courts: 4, setting: "indoor", members_only: false, website: "https://www.houseofpadel.co/", location_checked: false, source_url: "https://playtomic.com/clubs/house-of-padel" },
  { id: 902, slug: "halpenny-padel", name: "Halpenny Padel", address: "Cloghran Road, Co. Dublin, K67 W611", area: "Dublin Airport", latitude: 53.438, longitude: -6.228, courts: 4, setting: "outdoor", members_only: false, website: null, location_checked: false, source_url: "https://openplay.ie/pages/padel-dublin" },
];
const NEAR_TALLAGHT = { latitude: 53.29, longitude: -6.36 };

export const TESTS = [
  {
    name: "signup",
    about: "Sign up, with the form explaining mistakes first",
    async run({ page, fake, app }) {
      await page.goto(`${app}/signup`);
      await page.locator("#signup-terms").check({ force: true });
      await page.getByRole("button", { name: "Sign Up" }).click();
      await see(page, "Enter your name");
      await page.getByPlaceholder("Your name").fill("Aoife Test");
      await page.getByPlaceholder("you@example.com").fill("aoife@nowhere");
      await page.getByRole("button", { name: "Sign Up" }).click();
      await see(page, "doesn’t look right");
      await page.getByPlaceholder("you@example.com").fill("aoife@example.test");
      await page.getByPlaceholder("At least 6 characters").fill("abc");
      await page.getByRole("button", { name: "Sign Up" }).click();
      await see(page, "at least 6 characters");
      await page.getByPlaceholder("At least 6 characters").fill(PASSWORD);
      await page.getByRole("button", { name: "Sign Up" }).click();
      await page.waitForURL((u) => u.pathname === "/welcome" || u.pathname === "/", { timeout: 20000 });
      const profiles = await fake("/__dump?table=profiles");
      expect(profiles.some((p) => p.name === "Aoife Test"), "no profile was created");
      const terms = await fake("/__dump?table=terms_acceptances");
      expect(terms.length === 1 && terms[0].terms_version === "2026-11-29", "terms agreement not recorded with the new version");
    },
  },
  {
    name: "signup-duplicate",
    about: "Signing up with an email that already has an account says so",
    async run({ page, fake, app }) {
      const ann = person("Ann");
      await seed(fake, { people: [ann] });
      await page.goto(`${app}/signup`);
      await page.getByPlaceholder("Your name").fill("Ann Again");
      await page.getByPlaceholder("you@example.com").fill(ann.email);
      await page.getByPlaceholder("At least 6 characters").fill(PASSWORD);
      await page.locator("#signup-terms").check({ force: true });
      await page.getByRole("button", { name: "Sign Up" }).click();
      await see(page, "already an account");
    },
  },
  {
    name: "login",
    about: "Log in, with clear messages for a missing or wrong password",
    async run({ page, fake, app }) {
      const ben = person("Ben");
      await seed(fake, { people: [ben] });
      await page.goto(`${app}/login`);
      await page.getByRole("button", { name: "Log In" }).click();
      await see(page, "Enter your email address");
      await page.getByPlaceholder("you@example.com").fill(ben.email);
      await page.getByPlaceholder("Your password").fill("wrong-password");
      await page.getByRole("button", { name: "Log In" }).click();
      await see(page, "isn’t right");
      await page.getByPlaceholder("Your password").fill(PASSWORD);
      await page.getByRole("button", { name: "Log In" }).click();
      await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
    },
  },
  {
    name: "create-game",
    about: "Create a game, with the sheet naming a missing field first",
    async run({ page, fake, app }) {
      const cara = person("Cara");
      await seed(fake, { people: [cara] });
      await logIn(page, app, cara);
      await page.goto(`${app}/create`);
      await page.getByRole("button", { name: "Post" }).click();
      await see(page, "Add the club");
      await page.getByPlaceholder("Required").first().fill("Padel Club Dublin");
      await page.getByPlaceholder("Required").nth(1).fill("Sandyford");
      await page.getByRole("button", { name: "Done" }).click();
      const when = new Date(Date.now() + 3 * DAY);
      await page.getByLabel("Date").fill(when.toISOString().slice(0, 10));
      await page.getByLabel("Time").fill("19:30");
      await page.getByRole("button", { name: "Post" }).click();
      await page.waitForURL(/\/games\/\d+/, { timeout: 20000 });
      await see(page, "Padel Club Dublin");
      const games = await fake("/__dump?table=games");
      expect(games.some((g) => g.venue === "Padel Club Dublin" && g.created_by === cara.id), "game not saved");
    },
  },
  {
    name: "join",
    about: "Find a game on Discover and join it",
    async run({ page, fake, app }) {
      const org = person("Dara"), p2 = person("Eve"), p3 = person("Finn"), me = person("Gill");
      await seed(fake, { people: [org, p2, p3, me], games: [game(501, org)], game_players: players(501, org, p2, p3) });
      await logIn(page, app, me);
      await page.goto(`${app}/discover`);
      await see(page, "Westwood Leopardstown");
      await page.goto(`${app}/games/501`);
      await page.getByRole("button", { name: /^Join/ }).first().click();
      await page.waitForFunction(async () => true);
      for (let i = 0; i < 20; i++) {
        const rows = await fake("/__dump?table=game_players");
        if (rows.some((r) => r.user_id === me.id && Number(r.game_id) === 501)) return;
        await page.waitForTimeout(250);
      }
      throw new Error("joining didn't add the player");
    },
  },
  {
    name: "full-game-waitlist",
    about: "A full game offers the waiting list instead of Join",
    async run({ page, fake, app }) {
      const a = person("Hal"), b = person("Ida"), c = person("Jo"), d = person("Kim"), me = person("Lou");
      await seed(fake, { people: [a, b, c, d, me], games: [game(502, a)], game_players: players(502, a, b, c, d) });
      await logIn(page, app, me);
      await page.goto(`${app}/games/502`);
      await see(page, "Waitlist");
    },
  },
  {
    name: "chat",
    about: "Send a message in a game's chat",
    async run({ page, fake, app }) {
      const org = person("Mia"), me = person("Ned");
      await seed(fake, {
        people: [org, me],
        games: [game(503, org)],
        game_players: players(503, org, me),
        messages: [{ game_id: 503, user_id: org.id, body: "Who's bringing balls?" }],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/games/503/chat`);
      await see(page, "Who's bringing balls?");
      await page.getByLabel("Type a message").fill("I will 🎾");
      await page.getByLabel("Send message").click();
      await see(page, "I will 🎾");
      for (let i = 0; i < 20; i++) {
        const msgs = await fake("/__dump?table=messages");
        if (msgs.some((m) => m.body === "I will 🎾" && m.user_id === me.id)) return;
        await page.waitForTimeout(250);
      }
      throw new Error("message not saved");
    },
  },
  {
    name: "record-result",
    about: "Start a match, everyone enters the score, the result is confirmed",
    async run({ page, fake, app }) {
      const me = person("Orla"), a = person("Pat"), b = person("Quin"), c = person("Rory");
      await seed(fake, {
        people: [me, a, b, c],
        games: [game(504, me, { game_time: new Date(Date.now() - 20 * 60 * 1000).toISOString() })],
        game_players: players(504, me, a, b, c),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/games/504`);
      await page.getByRole("button", { name: "Start Match" }).click();
      await page.getByRole("button", { name: "Start", exact: true }).click();
      await page.getByRole("button", { name: "Enter Scores" }).click();
      const inputs = page.locator("input[inputmode=numeric]");
      await inputs.nth(0).fill("6");
      await inputs.nth(1).fill("3");
      await page.getByRole("button", { name: "Submit" }).click();
      await see(page, "1 of 4 in");
      const results = await fake("/__dump?table=match_results");
      const parts = await fake("/__dump?table=match_result_participants");
      const myTeam = parts.find((p) => p.user_id === me.id).team;
      const sets = myTeam === 1 ? [{ team1_games: 6, team2_games: 3 }] : [{ team1_games: 6, team2_games: 3 }];
      for (const who of [a, b, c]) {
        await fake("/rest/v1/rpc/submit_result_entry", { p_game_id: 504, p_sets: sets, p_absent: [] }, await tokenFor(fake, who));
      }
      expect(results.length === 1 && results[0].counts_for_rating === true, "a normal match should count for ratings");
      await page.reload();
      await see(page, myTeam === 1 ? "You Won" : "You Lost");
      // Four equal 3.5 players: winners +0.15, losers −0.15 (new players, reliability 0).
      await see(page, myTeam === 1 ? "+0.15" : "−0.15");
      const profiles = await fake("/__dump?table=profiles");
      const mine = profiles.find((p) => p.id === me.id);
      expect(mine.level === (myTeam === 1 ? 3.65 : 3.35) && mine.level_matches === 1, `level not moved as expected: ${mine.level}`);
    },
  },
  {
    name: "guest-game-unrated",
    about: "A game with a guest records a result that isn't rated",
    async run({ page, fake, app }) {
      const me = person("Sam"), a = person("Tara"), b = person("Uma");
      await seed(fake, {
        people: [me, a, b],
        games: [game(505, me, { guest_count: 1, game_time: new Date(Date.now() - 20 * 60 * 1000).toISOString() })],
        game_players: players(505, me, a, b),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/games/505`);
      await see(page, "won’t change levels");
      await page.getByRole("button", { name: "Start Match" }).click();
      await see(page, "Guest");
      await page.getByRole("button", { name: "Start", exact: true }).click();
      await see(page, "Not rated");
      const results = await fake("/__dump?table=match_results");
      expect(results[0]?.counts_for_rating === false, "result should be unrated");
    },
  },
  {
    name: "delete-account",
    about: "Delete an account from Settings",
    async run({ page, fake, app }) {
      const me = person("Vic");
      await seed(fake, { people: [me] });
      await logIn(page, app, me);
      await page.goto(`${app}/profile`);
      await page.getByText("Delete Account", { exact: true }).first().click();
      await page.getByPlaceholder("to confirm").fill("DELETE");
      await page.getByRole("button", { name: "Delete My Account" }).click();
      for (let i = 0; i < 40; i++) {
        const users = await fake("/__dump?table=users");
        if (!users.some((u) => u.id === me.id)) return;
        await page.waitForTimeout(250);
      }
      throw new Error("account still exists");
    },
  },
  {
    name: "leaderboard-paging",
    about: "The Leaderboard counts every match, past Supabase's 1,000-row limit",
    async run({ page, fake, app }) {
      const people = [person("Wes"), person("Xan"), person("Yas"), person("Zoe")];
      const results = [], parts = [];
      for (let i = 0; i < 300; i++) {
        results.push({ id: 10000 + i, game_id: 20000 + i, status: "confirmed", winning_team: 1, confirmed_at: new Date().toISOString(), counts_for_rating: true });
        people.forEach((p, j) => parts.push({ result_id: 10000 + i, user_id: p.id, team: j < 2 ? 1 : 2 }));
      }
      // One unrated match on top, which must not count.
      results.push({ id: 19999, game_id: 29999, status: "confirmed", winning_team: 1, confirmed_at: new Date().toISOString(), counts_for_rating: false });
      people.forEach((p, j) => parts.push({ result_id: 19999, user_id: p.id, team: j < 2 ? 1 : 2 }));
      await seed(fake, { people, match_results: results, match_result_participants: parts });
      await logIn(page, app, people[0]);
      await page.goto(`${app}/leaderboard`);
      await see(page, "300");
      const body = await page.locator("body").innerText();
      expect(!/\b301\b/.test(body), "the unrated match was counted");
    },
  },
  {
    name: "discover-paging",
    about: "Discover lists more than 200 upcoming games",
    async run({ page, fake, app }) {
      const org = person("Abe");
      const games = Array.from({ length: 260 }, (_, i) =>
        game(30000 + i, org, { venue: `Club ${i + 1}`, game_time: new Date(Date.now() + DAY + i * 30 * 60 * 1000).toISOString() }),
      );
      await seed(fake, { people: [org], games });
      await page.goto(`${app}/discover`);
      await see(page, "Club 1");
      await page.getByText("Club 260", { exact: true }).first().waitFor({ state: "attached", timeout: 15000 });
    },
  },
  {
    name: "offline-banner",
    about: "Losing the connection shows the offline strip",
    async run({ page, context, app }) {
      await page.goto(`${app}/login`);
      await context.setOffline(true);
      await see(page, "You’re offline");
      await context.setOffline(false);
      await page.getByText("You’re offline").waitFor({ state: "detached", timeout: 5000 });
    },
  },
  {
    name: "admin-moderation",
    about: "An admin removes a reported message and suspends the player",
    async run({ page, fake, app }) {
      const admin = person("Admin", { is_admin: true }), bad = person("Troll");
      await seed(fake, {
        people: [admin, bad],
        games: [game(506, admin)],
        game_players: players(506, admin, bad),
        messages: [{ id: 777, game_id: 506, user_id: bad.id, body: "nasty words" }],
        reports: [{ id: 1, reporter_id: admin.id, reported_id: bad.id, context: "message", message_id: 777, message_text: "nasty words", reason: "abuse", status: "open" }],
      });
      await logIn(page, app, admin);
      await page.goto(`${app}/admin/reports`);
      await page.getByRole("button", { name: "Remove Message" }).click();
      await page.getByRole("button", { name: "Remove", exact: true }).click();
      await see(page, "Message Removed");
      await page.getByRole("button", { name: "Suspend Player" }).click();
      await page.getByRole("button", { name: "Suspend", exact: true }).click();
      await see(page, "is suspended");
      expect((await fake("/__dump?table=messages")).length === 0, "message not removed");
      expect((await fake("/__dump?table=suspensions")).length === 1, "player not suspended");
    },
  },
  {
    name: "leave-game",
    about: "A player leaves a game they joined",
    async run({ page, fake, app }) {
      const org = person("Pia"), me = person("Ray");
      await seed(fake, { people: [org, me], games: [game(508, org)], game_players: players(508, org, me) });
      await logIn(page, app, me);
      await page.goto(`${app}/games/508`);
      await page.getByLabel("More").click();
      await page.getByText("Leave Game").click();
      await page.getByRole("button", { name: "Leave", exact: true }).click();
      for (let i = 0; i < 20; i++) {
        const rows = await fake("/__dump?table=game_players");
        if (!rows.some((r) => r.user_id === me.id)) return;
        await page.waitForTimeout(250);
      }
      throw new Error("still in the game");
    },
  },
  {
    name: "join-waitlist",
    about: "A full game lets a player queue on the waiting list",
    async run({ page, fake, app }) {
      const a = person("Sid"), b = person("Tom"), c = person("Ula"), d = person("Val"), me = person("Wyn");
      await seed(fake, { people: [a, b, c, d, me], games: [game(509, a)], game_players: players(509, a, b, c, d) });
      await logIn(page, app, me);
      await page.goto(`${app}/games/509`);
      await page.getByRole("button", { name: /Waitlist/ }).first().click();
      for (let i = 0; i < 20; i++) {
        const rows = await fake("/__dump?table=game_waitlist");
        if (rows.some((r) => r.user_id === me.id)) return;
        await page.waitForTimeout(250);
      }
      throw new Error("not on the waiting list");
    },
  },
  {
    name: "reliability",
    about: "A profile shows how often a player turned up",
    async run({ page, fake, app }) {
      const me = person("Xia"), others = [person("Yan"), person("Zed"), person("Ash")];
      const results = [], parts = [];
      for (let i = 0; i < 6; i++) {
        results.push({ id: 700 + i, game_id: 800 + i, status: "confirmed", winning_team: 1, confirmed_at: new Date().toISOString(), counts_for_rating: true });
        [me, ...others].forEach((p, j) => parts.push({ result_id: 700 + i, user_id: p.id, team: j < 2 ? 1 : 2, attended: !(p === me && i === 0) }));
      }
      await seed(fake, { people: [me, ...others], match_results: results, match_result_participants: parts });
      await logIn(page, app, others[0]);
      await page.goto(`${app}/players/${me.id}`);
      await see(page, "Turns up 83%");
    },
  },
  {
    name: "share-preview",
    about: "[branch 7] A shared game link opens signed out and carries a preview card",
    async run({ page, fake, app }) {
      const org = person("Bea");
      await seed(fake, { people: [org], games: [game(510, org, { venue: "Riverside Padel" })], game_players: players(510, org) });
      const html = await (await fetch(`${app}/games/510`)).text();
      const meta = (prop) => html.match(new RegExp(`<meta[^>]+(?:property|name)="${prop}"[^>]+content="([^"]*)"`))?.[1];
      const missing = ["og:title", "og:description", "og:image", "og:url", "og:site_name", "twitter:card", "twitter:image"].filter((p) => !meta(p));
      expect(missing.length === 0, `preview card is missing ${missing.join(", ")}`);
      expect(/^https?:\/\//.test(meta("og:image")), `og:image must be a full web address, got ${meta("og:image")}`);
      expect(meta("og:title").includes("Riverside Padel"), "title should name the club");
      const imagePath = new URL(meta("og:image")).pathname;
      const img = await fetch(`${app}${imagePath}`);
      expect(img.ok && img.headers.get("content-type")?.includes("image/png"), `preview picture failed: ${img.status}`);
      await page.goto(`${app}/games/510`);
      await see(page, "Riverside Padel");
    },
  },
  {
    name: "universal-links",
    about: "[branch 7] Apple's link file is off without a team ID, and correct with one",
    async run({ app }) {
      const res = await fetch(`${app}/.well-known/apple-app-site-association`);
      if (!process.env.APPLE_TEAM_ID) {
        expect(res.status === 404, `expected 404 without a team ID, got ${res.status}`);
        return;
      }
      const body = await res.json();
      expect(body.applinks.details[0].appIDs[0] === `${process.env.APPLE_TEAM_ID}.ie.padelloop.app`, "wrong app ID");
      expect(res.headers.get("content-type").includes("application/json"), "must be JSON");
    },
  },
  {
    name: "invite-signup",
    about: "[branch 8] A friend opens an invite link, signs up, and is connected",
    async run({ page, fake, app }) {
      const host = person("Cass");
      await seed(fake, { people: [host] });
      await page.goto(`${app}/invite/${host.id}`);
      await see(page, "You’re Invited");
      await page.getByRole("link", { name: "Sign Up" }).click();
      await page.getByPlaceholder("Your name").fill("New Friend");
      await page.getByPlaceholder("you@example.com").fill("newfriend@example.test");
      await page.getByPlaceholder("At least 6 characters").fill(PASSWORD);
      await page.locator("#signup-terms").check({ force: true });
      await page.getByRole("button", { name: "Sign Up" }).click();
      await page.waitForURL((u) => !u.pathname.startsWith("/signup"), { timeout: 20000 });
      for (let i = 0; i < 20; i++) {
        const rows = await fake("/__dump?table=connections");
        if (rows.some((r) => r.addressee_id === host.id)) return;
        await page.waitForTimeout(250);
      }
      throw new Error("the new player wasn't connected with the inviter");
    },
  },
  {
    name: "invite-member",
    about: "[branch 8] A signed-in player opens an invite and connects; the inviter can share their link",
    async run({ page, fake, app }) {
      const host = person("Dee"), me = person("Eli");
      await seed(fake, { people: [host, me] });
      // Headless Chrome has a share sheet that never opens; use copying instead.
      await page.context().addInitScript(() => {
        Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true });
      });
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      await logIn(page, app, host);
      await page.goto(`${app}/players/${host.id}`);
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: /Invite Friends/ }).click();
      // Copied, or shown when the browser blocks copying: both are fine.
      await page.getByText(/Invite link copied|Your invite link/).first().waitFor({ timeout: 10000 });
      await page.evaluate(() => localStorage.clear());
      await logIn(page, app, me);
      await page.goto(`${app}/invite/${host.id}`);
      await see(page, "Connect with Dee");
      await page.getByRole("button", { name: "Connect" }).click();
      await see(page, "You’re Connected");
    },
  },
  {
    name: "welcome-steps",
    about: "[branch 9] New players set level and club, add a photo, then choose find or create",
    async run({ page, fake, app }) {
      const me = person("Fay", { onboarded_at: null, home_club: null });
      const org = person("Gus");
      await seed(fake, { people: [me, org], games: [game(511, org)], game_players: players(511, org) });
      await logIn(page, app, me);
      await page.goto(`${app}/welcome`);
      await see(page, "Step 1 of 3");
      // Next asks for a level first.
      await page.getByRole("button", { name: "Next" }).click();
      await see(page, "Answer all six questions");
      await answerLevelQuestions(page, 2);
      await see(page, "Your starting level");
      await page.getByPlaceholder("Your usual club or area").fill("Riverside Padel");
      await page.getByRole("button", { name: "Next" }).click();
      await see(page, "Add a Photo");
      // A tiny real picture, made on the spot.
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
      await page.locator("input[type=file]").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: png });
      await see(page, "Change Photo");
      await page.getByRole("button", { name: "Next" }).click();
      await see(page, "Ready to Play?");
      await see(page, "1 open game");
      const profile = (await fake("/__dump?table=profiles")).find((p) => p.id === me.id);
      expect(profile.home_club === "Riverside Padel", "club not saved");
      expect(profile.level_source === "questionnaire" && profile.level > 0.5 && profile.level < 5.5, `level not saved from the questions: ${profile.level}`);
      expect(profile.avatar_url && profile.onboarded_at, "photo or setup not saved");
      await page.getByRole("link", { name: /Create a Game/ }).click();
      await page.waitForURL(/\/create/);
    },
  },
  {
    name: "played-with",
    about: "[branch 10] Connections suggests people you've played with, and Connect works",
    async run({ page, fake, app }) {
      const me = person("Hana"), often = person("Ivo"), friend = person("Jan"), blocked = person("Kai"), future = person("Lea");
      const past = (id, days) => game(id, me, { game_time: new Date(Date.now() - days * DAY).toISOString() });
      await seed(fake, {
        people: [me, often, friend, blocked, future],
        games: [past(520, 3), past(521, 10), game(522, me), past(523, 5)],
        game_players: [
          ...players(520, me, often, friend, blocked),
          ...players(521, me, often),
          ...players(522, me, future), // hasn't happened yet: not a suggestion
        ],
        connections: [{ requester_id: friend.id, addressee_id: me.id, status: "accepted" }],
        blocks: [{ blocker_id: me.id, blocked_id: blocked.id }],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/connections`);
      await see(page, "People You’ve Played With");
      await see(page, "Played together 2 times");
      const section = await page.locator("section").first().innerText();
      expect(section.includes("Ivo") && !section.includes("Jan") && !section.includes("Kai") && !section.includes("Lea"), `wrong suggestions: ${section}`);
      await page.getByRole("button", { name: "Connect with Ivo" }).click();
      for (let i = 0; i < 20; i++) {
        const rows = await fake("/__dump?table=connections");
        if (rows.some((r) => r.requester_id === me.id && r.addressee_id === often.id)) return;
        await page.waitForTimeout(250);
      }
      throw new Error("Connect didn't save");
    },
  },
  {
    name: "activity-badges",
    about: "[branch 11] Badges count games played and organised, with no win-streak badges",
    async run({ page, fake, app }) {
      const me = person("Mo"), other = person("Ned");
      const past = (id, days, by, extra = {}) => game(id, by, { game_time: new Date(Date.now() - days * DAY).toISOString(), ...extra });
      await seed(fake, {
        people: [me, other],
        games: [past(530, 2, me), past(531, 5, other), past(532, 9, other), past(533, 12, other), past(534, 15, other), past(535, 20, other, { status: "cancelled" }), game(536, other)],
        game_players: [530, 531, 532, 533, 534, 535, 536].flatMap((g) => players(g, me, other)),
        connections: [{ requester_id: other.id, addressee_id: me.id, status: "accepted" }],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/players/${me.id}`);
      await page.waitForLoadState("networkidle");
      // On the profile itself, with nothing to open.
      await page.getByTestId("badge-wall").waitFor();
      const body = await page.locator("body").innerText();
      for (const want of ["First Game", "5 Games", "First Game Organised", "First Connection", "4 earned"]) {
        expect(body.includes(want), `missing badge "${want}"`);
      }
      await page.getByRole("button", { name: "5 Games" }).click();
      await see(page, "Played 5 games.");
      expect(!/in a row|Win streak/i.test(body), "a performance badge is still showing");
      expect(body.includes("5 of 10"), "games played should be 5 (cancelled and upcoming games don't count)");
    },
  },
  {
    name: "padel-rules",
    about: "[branch 12] Settings opens the Padel Rules reference",
    async run({ page, fake, app }) {
      const me = person("Ola");
      await seed(fake, { people: [me] });
      await logIn(page, app, me);
      await page.goto(`${app}/profile`);
      await page.getByRole("link", { name: "Padel Rules" }).click();
      await page.waitForURL(/\/rules/);
      await see(page, "golden point");
      await see(page, "Serve underarm");
    },
  },
  {
    name: "group-chat",
    about: "A group chat shows messages with avatars, sends, and can be pinned to the top of Chats",
    async run({ page, fake, app, out }) {
      const me = person("Pat"), a = person("Quinn"), b = person("Rhea");
      const now = Date.now();
      await seed(fake, {
        people: [me, a, b],
        groups: [{ id: 40, name: "Tuesday Crew", created_by: a.id }],
        group_members: [me, a, b].map((p) => ({ group_id: 40, user_id: p.id })),
        games: [game(540, a, { group_id: 40, venue: "Riverside Padel" })],
        game_players: players(540, a, b),
        messages: [
          { group_id: 40, user_id: a.id, body: "Same time next week?", created_at: new Date(now - 50 * 60000).toISOString() },
          { group_id: 40, user_id: b.id, body: "I'm in. Court 2 again?", created_at: new Date(now - 45 * 60000).toISOString() },
          { group_id: 40, user_id: a.id, body: "Booked. Posting it now.", created_at: new Date(now - 40 * 60000).toISOString() },
          { group_id: 40, user_id: a.id, body: "Bring water, it's warm in there", created_at: new Date(now - 39 * 60000).toISOString() },
        ],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/groups/40/chat`);
      await see(page, "Booked. Posting it now.");
      await see(page, "Riverside Padel");
      // [branch 13] polish, checked only when that branch is under test.
      if (process.env.BRANCH === "13") {
        await see(page, "Quinn proposed a game");
        // Quinn's two messages a minute apart form one block: one name and one
        // Report link for the block, the second revealed by tapping its bubble.
        const reports = () => page.getByRole("button", { name: /^Report this message from Quinn/ }).count();
        expect((await reports()) === 2, `expected 2 Report links for Quinn, got ${await reports()}`);
        await page.getByRole("button", { name: /Bring water.*Show time and Report/ }).click();
        expect((await reports()) === 3, "tapping the second message should reveal its Report link");
      }
      await page.getByLabel("Type a message").fill("Count me in too");
      await page.getByLabel("Send message").click();
      await see(page, "Count me in too");
      await page.getByRole("button", { name: /Pin Tuesday Crew/ }).click();
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${out}/group-chat-thread.png` });
      await page.goto(`${app}/chat`);
      await see(page, "Pinned");
      await page.screenshot({ path: `${out}/group-chat-list.png` });
      const pins = await fake("/__dump?table=chat_pins");
      expect(pins.some((p) => String(p.group_id) === "40" && p.user_id === me.id), "group not pinned");
    },
  },
  {
    name: "landing-page",
    about: "[branch 14] The landing page shows the app and collects launch emails",
    async run({ page, fake, app }) {
      await page.goto(`${app}/landing`);
      // Wording from the 30 November landing redesign.
      await see(page, "short a fourth.");
      await see(page, "COMING SOON TO IPHONE");
      await page.getByRole("button", { name: "Notify me" }).first().click();
      await see(page, "Enter your email address");
      await page.getByPlaceholder("you@email.com").first().fill("Fan@Example.test");
      await page.getByRole("button", { name: "Notify me" }).first().click();
      await see(page, "You’re on the list.");
      const rows = await fake("/__dump?table=launch_signups");
      expect(rows.length === 1 && rows[0].email === "fan@example.test", "email not saved, or not lower-cased");
      // A second sign-up with the same address says so.
      await page.reload();
      await page.getByPlaceholder("you@email.com").first().fill("fan@example.test");
      await page.getByRole("button", { name: "Notify me" }).first().click();
      await see(page, "You’re already on the list.");
      // padelloop.ie's front page is the landing page; the app's own front page isn't.
      const viaDomain = await new Promise((resolve, reject) => {
        const url = new URL(app);
        import("node:http").then(({ request }) => {
          const req = request({ host: url.hostname, port: url.port, path: "/", headers: { Host: "padelloop.ie" } }, (res) => {
            let body = "";
            res.on("data", (c) => (body += c));
            res.on("end", () => resolve(body));
          });
          req.on("error", reject);
          req.end();
        });
      });
      expect(viaDomain.includes("COMING SOON TO IPHONE"), "padelloop.ie's front page isn't the landing page");
      const appHome = await (await fetch(`${app}/`)).text();
      expect(!appHome.includes("COMING SOON TO IPHONE"), "the app's own front page changed");
    },
  },
  {
    name: "demo-account",
    about: "[branch 16] The App Review demo script builds a complete demo, and removes it",
    async run({ page, fake, app }) {
      const { execFileSync } = await import("node:child_process");
      const env = { ...process.env, SUPABASE_URL: "http://127.0.0.1:3199", SUPABASE_SERVICE_ROLE_KEY: "fake-service-key", DEMO_PASSWORD: "ReviewPass2026!" };
      const run = (...flags) => execFileSync("node", ["scripts/demo-account.mjs", "--domain", "example.test", ...flags], { env, encoding: "utf8" });
      expect(run().includes("PREVIEW ONLY"), "the preview should change nothing");
      expect((await fake("/__dump?table=users")).length === 0, "the preview created logins");
      run("--apply");
      run("--apply"); // twice is safe: it replaces the old demo
      expect((await fake("/__dump?table=users")).length === 4, "expected exactly 4 demo logins");
      // Sign in the way Apple will.
      await page.goto(`${app}/login`);
      await page.getByPlaceholder("you@example.com").fill("appreview@example.test");
      await page.getByPlaceholder("Your password").fill("ReviewPass2026!");
      await page.getByRole("button", { name: "Log In" }).click();
      await page.waitForURL((u) => !u.pathname.startsWith("/login"));
      await page.goto(`${app}/discover`);
      await see(page, "Demo Club (App Review)");
      await page.getByRole("button", { name: /^Join/ }).first().waitFor();
      const me = (await fake("/__dump?table=users")).find((u) => u.email === "appreview@example.test");
      await page.goto(`${app}/players/${me.id}`);
      await see(page, "Won 6–4, 6–3");
      const mine = (await fake("/__dump?table=games")).find((g) => g.created_by === me.id && new Date(g.game_time) > new Date());
      await page.goto(`${app}/games/${mine.id}/chat`);
      await see(page, "Court 1 booked for 8");
      await page.goto(`${app}/chat`);
      await see(page, "Demo Crew (App Review)");
      run("--remove");
      expect((await fake("/__dump?table=users")).length === 0, "--remove left logins behind");
      expect((await fake("/__dump?table=games")).length === 0, "--remove left games behind");
    },
  },
  {
    name: "android-links",
    about: "[branch 17] Android's link file is off without a fingerprint, and correct with one",
    async run({ app }) {
      const res = await fetch(`${app}/.well-known/assetlinks.json`);
      if (!process.env.ANDROID_CERT_SHA256) {
        expect(res.status === 404, `expected 404 without a fingerprint, got ${res.status}`);
        return;
      }
      const body = await res.json();
      expect(body[0].target.package_name === "ie.padelloop.app", "wrong package name");
      expect(body[0].target.sha256_cert_fingerprints[0] === process.env.ANDROID_CERT_SHA256.toUpperCase(), "wrong fingerprint");
    },
  },
  {
    name: "welcome-email",
    about: "[branch 18] A new player gets one welcome email (when email is set up), addressed to them",
    async run({ page, fake, app }) {
      if (!process.env.RESEND_API_KEY) {
        // Email not set up: sign-up still works and nothing is sent.
        const res = await fetch(`${app}/api/email/welcome`, { method: "POST" });
        const body = await res.json();
        expect(body.skipped, "without an email service the welcome email should be skipped");
        return;
      }
      await page.goto(`${app}/signup`);
      await page.getByPlaceholder("Your name").fill("Róisín <b>Test</b>");
      await page.getByPlaceholder("you@example.com").fill("roisin@example.test");
      await page.getByPlaceholder("At least 6 characters").fill(PASSWORD);
      await page.locator("#signup-terms").check({ force: true });
      await page.getByRole("button", { name: "Sign Up" }).click();
      await page.waitForURL((u) => !u.pathname.startsWith("/signup"), { timeout: 20000 });
      let sent = [];
      for (let i = 0; i < 20 && sent.length === 0; i++) {
        sent = await fake("/__dump?table=sent_emails");
        if (!sent.length) await page.waitForTimeout(250);
      }
      expect(sent.length === 1, `expected 1 welcome email, got ${sent.length}`);
      expect(sent[0].to[0] === "roisin@example.test", "sent to the wrong address");
      expect(sent[0].html.includes("Welcome, Róisín") && !sent[0].html.includes("<b>Test"), "name missing or not made safe");
      expect(sent[0].idempotencyKey?.startsWith("welcome-"), "no protection against a second copy");
      // Someone else's call without a sign-in gets nothing.
      const res = await fetch(`${app}/api/email/welcome`, { method: "POST" });
      expect(res.status === 401, `a call without a sign-in got ${res.status}`);
    },
  },
  {
    name: "launch-tracking",
    about: "[branch 19] Each step of a new player's journey is recorded, with no personal details",
    async run({ page, fake, app }) {
      const org = person("Tia"), p2 = person("Uri");
      const pastGame = game(560, org, { game_time: new Date(Date.now() - 2 * DAY).toISOString() });
      await seed(fake, { people: [org, p2], games: [game(561, org), pastGame], game_players: players(561, org, p2) });
      const log = () => page.evaluate(() => window.__analyticsLog ?? []);
      const events = [];
      const grab = async () => events.push(...(await log()));

      await page.goto(`${app}/signup`);
      await page.getByPlaceholder("Your name").fill("Vera Newcomer");
      await page.getByPlaceholder("you@example.com").fill("vera@example.test");
      await page.getByPlaceholder("At least 6 characters").fill(PASSWORD);
      await page.locator("#signup-terms").check({ force: true });
      await page.getByRole("button", { name: "Sign Up" }).click();
      // Home sends a brand-new player on to the welcome without reloading, so
      // the events so far are still on the page.
      await page.waitForURL((u) => u.pathname === "/welcome", { timeout: 20000 });
      await see(page, "Step 1 of 3");
      await page.getByRole("button", { name: "Skip for Now" }).click();
      await see(page, "Ready to Play?");
      await grab();

      // Join a game, then create one.
      await page.goto(`${app}/games/561`);
      await page.getByRole("button", { name: /^Join/ }).first().click();
      await page.waitForTimeout(1500);
      await grab();
      await page.goto(`${app}/create`);
      await page.getByRole("button", { name: /Club/ }).first().click();
      await page.getByPlaceholder("Required").first().fill("Riverside Padel");
      await page.getByPlaceholder("Required").nth(1).fill("Ringsend");
      await page.getByRole("button", { name: "Done" }).click();
      await page.getByLabel("Date").fill(new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10));
      await page.getByRole("button", { name: "Post" }).click();
      await page.waitForURL(/\/games\/\d+/);
      await grab();

      // A game they were in has now happened: noticed when the app next opens.
      const me = (await fake("/__dump?table=users")).find((u) => u.email === "vera@example.test");
      await fake("/__seed", { game_players: [{ game_id: 560, user_id: me.id }] });
      await page.goto(`${app}/`);
      await page.waitForTimeout(2000);
      await grab();
      await page.goto(`${app}/`); // opening again doesn't count it twice
      await page.waitForTimeout(2000);
      await grab();

      const names = events.map((e) => e.event);
      for (const want of ["signed_up", "onboarding_completed", "game_joined", "game_created", "game_played"]) {
        expect(names.includes(want), `"${want}" wasn't recorded (got ${[...new Set(names)].join(", ")})`);
      }
      expect(names.filter((n) => n === "game_played").length === 1, "game_played should be sent once per game");
      const sent = JSON.stringify(events);
      for (const secret of ["vera@example.test", "Vera", "Newcomer", "Riverside", "Ringsend"]) {
        expect(!sent.includes(secret), `personal detail "${secret}" was in the tracking`);
      }
    },
  },
  {
    name: "photo-shrink",
    about: "[branch 20] A big profile photo is shrunk on the phone before uploading",
    async run({ page, fake, app }) {
      const me = person("Wren");
      await seed(fake, { people: [me] });
      await logIn(page, app, me);
      // A 3000 × 2000 noisy photo, the kind of size a phone camera makes.
      const base64 = await page.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 3000;
        c.height = 2000;
        const ctx = c.getContext("2d");
        const img = ctx.createImageData(3000, 2000);
        for (let i = 0; i < img.data.length; i++) img.data[i] = (i * 7919) % 256;
        ctx.putImageData(img, 0, 0);
        return c.toDataURL("image/jpeg", 0.95).split(",")[1];
      });
      const original = Buffer.from(base64, "base64");
      await page.goto(`${app}/welcome`).catch(() => {});
      await page.goto(`${app}/players/${me.id}`);
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "Edit" }).click();
      await page.locator("input[type=file]").setInputFiles({ name: "big.jpg", mimeType: "image/jpeg", buffer: original });
      await page.getByRole("button", { name: "Save" }).click();
      let profile;
      for (let i = 0; i < 30; i++) {
        profile = (await fake("/__dump?table=profiles")).find((p) => p.id === me.id);
        if (profile?.avatar_url) break;
        await page.waitForTimeout(250);
      }
      expect(profile?.avatar_url, "photo not saved");
      const stored = Buffer.from(await (await fetch(`http://127.0.0.1:3199/storage/v1/object/public/avatars/${me.id}/avatar`)).arrayBuffer());
      const width = stored[0] === 0xff ? jpegWidth(stored) : null;
      expect(stored.length < 200 * 1024, `stored photo is ${Math.round(stored.length / 1024)} KB (original ${Math.round(original.length / 1024)} KB)`);
      expect(width === null || width <= 512, `stored photo is ${width} pixels wide`);
    },
  },
  {
    name: "founder-dashboard",
    about: "[branch 21] An admin sees every dashboard section, switches dates and downloads the launch list",
    async run({ page, fake, app, out }) {
      const admin = person("Founder", { is_admin: true });
      await seed(fake, {
        people: [admin],
        launch_signups: [
          { email: "fan1@example.test", source: "landing" },
          { email: "=sneaky@example.test", source: "landing" },
        ],
      });
      await logIn(page, app, admin);
      await page.goto(`${app}/profile`);
      await page.getByRole("link", { name: "Founder Dashboard" }).click();
      await page.waitForURL(/\/admin\/dashboard/);
      for (const heading of ["Is It Working?", "Games Filling", "Where and Who", "New Player Journey", "Word of Mouth", "Top Organisers", "Reliability", "Results", "Safety", "Launch List"]) {
        await page.getByRole("heading", { name: heading }).waitFor({ timeout: 10000 });
      }
      await see(page, "Active Players");
      // Games played this week against last week, as the real function worked them out.
      const fixture = JSON.parse(await (await import("node:fs/promises")).readFile(new URL("./fixtures/dashboard-week.json", import.meta.url), "utf8"));
      const w = fixture.working;
      if (w.this_week.games_played !== w.last_week.games_played) await see(page, `vs ${w.last_week.games_played}`);
      await page.getByText(String(w.this_week.games_played), { exact: true }).first().waitFor();
      await see(page, "Games posted");
      await page.screenshot({ path: `${out}/dashboard-week.png`, fullPage: true });
      await page.getByRole("button", { name: "4 Weeks" }).click();
      await see(page, "Short of games"); // the beginner crowd in the demo data
      await see(page, "Tomás H."); // a repeat late leaver
      await see(page, "stopped before this step");
      await page.screenshot({ path: `${out}/dashboard-4weeks.png`, fullPage: true });
      await page.getByRole("button", { name: "All Time" }).click();
      await see(page, "since launch");
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download as Spreadsheet" }).click()]);
      const csv = await (await import("node:fs/promises")).readFile(await download.path(), "utf8");
      expect(csv.startsWith('"Email","Signed up","Where"'), "spreadsheet has no header row");
      expect(csv.includes('"fan1@example.test"'), "spreadsheet is missing a sign-up");
      expect(csv.includes(`"'=sneaky@example.test"`), "a cell starting with = must be made safe for spreadsheets");
    },
  },
  {
    name: "founder-dashboard-empty",
    about: "[branch 21] On a brand-new app every dashboard section says so calmly",
    async run({ page, fake, app, out }) {
      const admin = person("Founder", { is_admin: true });
      await seed(fake, { people: [admin] });
      await fake("/__dashboard", { mode: "empty" });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await logIn(page, app, admin);
      await page.goto(`${app}/admin/dashboard`);
      for (const text of ["No games in the last 7 days yet", "No one signed up in the last 7 days", "No invites or shared links", "No one posted a game", "No games played in the last 7 days yet", "No sign-ups yet", "no comparison yet"]) {
        await see(page, text);
      }
      await page.screenshot({ path: `${out}/dashboard-empty.png`, fullPage: true });
      expect(errors.length === 0, `the page crashed: ${errors[0]}`);
    },
  },
  {
    name: "founder-dashboard-private",
    about: "[branch 21] A player who isn't an admin can't see the dashboard",
    async run({ page, fake, app }) {
      const me = person("Nosy");
      await seed(fake, { people: [me] });
      await logIn(page, app, me);
      await page.goto(`${app}/profile`);
      await page.getByText("Log Out").waitFor();
      expect((await page.getByText("Founder Dashboard").count()) === 0, "a player can see the dashboard link");
      await page.goto(`${app}/admin/dashboard`);
      await see(page, "Not Available");
      const token = (await fake("/__login", { email: me.email })).access_token;
      const res = await fetch("http://127.0.0.1:3199/rest/v1/rpc/admin_dashboard", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_range: "week" }) });
      expect(res.status >= 400, "the numbers were handed to a non-admin");
    },
  },
  {
    name: "cancel-reason",
    about: "[branch 21] An organiser can give a reason when cancelling a game",
    async run({ page, fake, app }) {
      const org = person("Oona");
      await seed(fake, { people: [org], games: [game(570, org)], game_players: players(570, org) });
      await logIn(page, app, org);
      await page.goto(`${app}/games/570`);
      await page.getByLabel("More").click();
      await page.getByText("Cancel Game").first().click();
      await page.getByLabel("Reason for cancelling (optional)").selectOption("court_unavailable");
      await page.getByRole("button", { name: "Cancel Game" }).last().click();
      for (let i = 0; i < 20; i++) {
        const g = (await fake("/__dump?table=games")).find((x) => Number(x.id) === 570);
        if (g?.status === "cancelled") {
          expect(g.cancel_reason === "court_unavailable", `reason saved as ${g.cancel_reason}`);
          return;
        }
        await page.waitForTimeout(250);
      }
      throw new Error("game wasn't cancelled");
    },
  },
  {
    name: "push-route",
    about: "[branch 4] The push-sending address refuses anyone without the secret",
    async run({ app }) {
      const res = await fetch(`${app}/api/push/send`, { method: "POST", body: JSON.stringify({ record: { id: 1 } }) });
      expect(res.status === 401, `expected 401, got ${res.status}`);
      const res2 = await fetch(`${app}/api/push/send`, { method: "POST", headers: { "x-push-secret": "guess" }, body: "{}" });
      expect(res2.status === 401, `a wrong secret got ${res2.status}`);
    },
  },
  {
    name: "join-notifies-organiser",
    about: "The organiser's bell shows when someone joins their game",
    async run({ page, fake, app }) {
      const org = person("Nora"), me = person("Owen");
      await seed(fake, { people: [org, me], games: [game(507, org)], game_players: players(507, org) });
      await logIn(page, app, me);
      await page.goto(`${app}/games/507`);
      await page.getByRole("button", { name: /^Join/ }).first().click();
      await page.waitForTimeout(1500);
      await page.context().clearCookies();
      await page.evaluate(() => localStorage.clear());
      await logIn(page, app, org);
      await page.goto(`${app}/notifications`);
      await see(page, "joined your game");
    },
  },
  {
    name: "legal-pages",
    about: "Terms and Privacy show the drafts with their blanks",
    async run({ page, app }) {
      await page.goto(`${app}/terms`);
      await see(page, "DRAFT");
      await see(page, "COMPANY NUMBER");
      await page.goto(`${app}/privacy`);
      await see(page, "Data Protection Commission");
    },
  },
  {
    name: "level-playtomic",
    about: "A player without a level sets it from their profile with a Playtomic level",
    async run({ page, fake, app }) {
      const me = person("Ola", { level: null, level_source: null });
      await seed(fake, { people: [me] });
      await logIn(page, app, me);
      await page.goto(`${app}/players/${me.id}`);
      await see(page, "Six quick questions");
      await page.getByRole("button", { name: "Set Your Level" }).click();
      await page.getByRole("button", { name: "I Have a Playtomic Level" }).click();
      const box = page.getByPlaceholder("For example 3.5");
      await box.fill("9");
      await box.blur();
      await see(page, "number from 0 to 7");
      await box.fill("4,25");
      await see(page, "Your starting level");
      await page.getByRole("button", { name: "Save My Level" }).click();
      await see(page, "% reliable");
      const p = (await fake("/__dump?table=profiles")).find((x) => x.id === me.id);
      expect(p.level === 4.25 && p.level_source === "playtomic", `Playtomic level not saved: ${p.level}`);
    },
  },
  {
    name: "level-friendly",
    about: "A friendly records the result but moves nobody's level; reliability still counts it",
    async run({ page, fake, app }) {
      const me = person("Pia"), a = person("Ron"), b = person("Sue"), c = person("Tom");
      await seed(fake, {
        people: [me, a, b, c],
        games: [game(540, me, { is_competitive: false, game_time: new Date(Date.now() - 20 * 60 * 1000).toISOString() })],
        game_players: players(540, me, a, b, c),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/games/540`);
      await see(page, "Friendly: levels don’t change");
      await page.getByRole("button", { name: "Start Match" }).click();
      await page.getByRole("button", { name: "Start", exact: true }).click();
      await see(page, "Enter Scores");
      const sets = [{ team1_games: 6, team2_games: 2 }];
      for (const who of [me, a, b, c]) {
        await fake("/rest/v1/rpc/submit_result_entry", { p_game_id: 540, p_sets: sets, p_absent: [] }, await tokenFor(fake, who));
      }
      const profiles = await fake("/__dump?table=profiles");
      for (const who of [me, a, b, c]) {
        const p = profiles.find((x) => x.id === who.id);
        expect(p.level === 3.5 && p.level_matches === 1, `friendly changed a level or missed reliability: ${p.level}, ${p.level_matches}`);
      }
      await page.goto(`${app}/players/${me.id}`);
      await see(page, "Friendly");
      await see(page, "From 1 confirmed match");
    },
  },
  {
    name: "discover-my-level",
    about: "Discover starts on Around My Level and shows each game's 0–7 range",
    async run({ page, fake, app }) {
      const me = person("Una", { level: 2.0 }), org = person("Vic");
      await seed(fake, {
        people: [me, org],
        games: [
          game(550, org, { venue: "Easy Courts", level_min: 1.0, level_max: 2.5 }),
          game(551, org, { venue: "Hard Courts", level_min: 4.5, level_max: 6.0 }),
        ],
        game_players: [...players(550, org), ...players(551, org)],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/discover`);
      await see(page, "Easy Courts");
      await see(page, "Level 1.0–2.5");
      expect(!(await page.getByText("Hard Courts").isVisible().catch(() => false)), "a game far above my level was shown on Around My Level");
      await page.getByRole("button", { name: /Around My Level/ }).click();
      await page.getByRole("menuitemradio", { name: "All Levels" }).click();
      await see(page, "Hard Courts");
      await see(page, "Level 4.5–6.0");
    },
  },
  {
    name: "create-friendly-range",
    about: "Creating a game sets a 0–7 range around your level and can be Friendly",
    async run({ page, fake, app }) {
      const me = person("Wes", { level: 3.2 });
      await seed(fake, { people: [me] });
      await logIn(page, app, me);
      await page.goto(`${app}/create`);
      await page.getByRole("button", { name: "Post" }).click();
      await see(page, "Add the club");
      await page.getByPlaceholder("Required").first().fill("Padel Club Dublin");
      await page.getByPlaceholder("Required").nth(1).fill("Sandyford");
      await page.getByRole("button", { name: "Done" }).click();
      await page.getByLabel("Date").fill(new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10));
      await page.getByLabel("Time").fill("19:30");
      await page.getByLabel("Lowest level").selectOption("2.5");
      await page.getByLabel("Highest level").selectOption("3.5");
      await page.getByRole("button", { name: "Friendly" }).click();
      await see(page, "nobody’s level changes");
      await page.getByRole("button", { name: "Post" }).click();
      await page.waitForURL(/\/games\/\d+/);
      await see(page, "Level 2.5–3.5");
      const g = (await fake("/__dump?table=games")).at(-1);
      expect(g.level_min === 2.5 && g.level_max === 3.5 && g.is_competitive === false, `range or type not saved: ${JSON.stringify(g)}`);
    },
  },
  {
    name: "near-me",
    about: "Discover asks for location only on a tap, then shows distance and Within 10 km",
    async run({ page, context, fake, app, out }) {
      const me = person("Xena"), org = person("Yuri");
      await seed(fake, {
        people: [me, org],
        venues: VENUES,
        games: [
          game(560, org, { venue_id: 901, venue: "House of Padel", location: "Tallaght", level_min: 0, level_max: 7 }),
          game(561, org, { venue_id: 902, venue: "Halpenny Padel", location: "Dublin Airport", level_min: 0, level_max: 7 }),
        ],
        game_players: [...players(560, org), ...players(561, org)],
      });
      await context.grantPermissions(["geolocation"]);
      await context.setGeolocation(NEAR_TALLAGHT);
      await logIn(page, app, me);
      await page.goto(`${app}/discover`);
      await see(page, "See How Far Each Game Is");
      expect(!(await page.getByText(/km · About/).first().isVisible().catch(() => false)), "distance shown before the player agreed");
      await page.getByRole("button", { name: "Use My Location" }).click();
      await see(page, "About 5 min drive"); // about 1 km from House of Padel
      await see(page, "About 50 min drive"); // about 18.6 km from Halpenny
      await page.getByRole("button", { name: "Within 10 km" }).click();
      await see(page, "House of Padel");
      await page.waitForTimeout(300);
      expect(!(await page.getByText("Halpenny Padel").isVisible().catch(() => false)), "a game 18 km away passed Within 10 km");
      await page.getByRole("button", { name: "Within 10 km" }).click();
      await page.getByRole("button", { name: "Nearest First" }).click();
      const names = await page.locator("article .ios-hl").allInnerTexts();
      expect(names[0] === "House of Padel" && names[1] === "Halpenny Padel", `not nearest first: ${names.join(", ")}`);
      await page.screenshot({ path: `${out}/near-me.png` });
    },
  },
  {
    name: "near-me-not-now",
    about: "Saying Not Now hides the location card for good and keeps the Area filter",
    async run({ page, fake, app }) {
      const me = person("Zak"), org = person("Abi");
      await seed(fake, { people: [me, org], venues: VENUES, games: [game(565, org, { venue_id: 901, venue: "House of Padel", location: "Tallaght", level_min: 0, level_max: 7 })], game_players: players(565, org) });
      await logIn(page, app, me);
      await page.goto(`${app}/discover`);
      await page.getByRole("button", { name: "Not Now" }).click();
      await see(page, "House of Padel");
      expect(!(await page.getByText("See How Far Each Game Is").isVisible()), "the card stayed after Not Now");
      await page.getByRole("button", { name: /^Area/ }).click();
      await page.getByRole("menuitemradio", { name: "Tallaght" }).click();
      await see(page, "House of Padel");
      await page.reload();
      await see(page, "House of Padel");
      expect(!(await page.getByText("See How Far Each Game Is").isVisible()), "the card came back after Not Now");
    },
  },
  {
    name: "venue-page",
    about: "A venue's page opens signed out with its details, open games and a preview card",
    async run({ page, fake, app }) {
      const org = person("Bea");
      await seed(fake, { people: [org], venues: VENUES, games: [game(570, org, { venue_id: 901, venue: "House of Padel", location: "Tallaght" })], game_players: players(570, org) });
      await page.goto(`${app}/venues/house-of-padel`);
      await see(page, "5 Old Belgard Road, Dublin 24");
      await see(page, "4 indoor courts");
      await see(page, "Open Games Here");
      await see(page, "3 open");
      const directions = await page.getByRole("link", { name: "Directions" }).getAttribute("href");
      expect(directions.startsWith("https://www.google.com/maps/dir/") && directions.includes("House%20of%20Padel"), `bad directions link: ${directions}`);
      const html = await (await fetch(`${app}/venues/house-of-padel`)).text();
      expect(/property="og:image"/.test(html) && /Padel at House of Padel/.test(html), "no preview card on the venue page");
      const img = await fetch(`${app}/venues/house-of-padel/opengraph-image`);
      expect(img.ok && img.headers.get("content-type") === "image/png", `preview image failed: ${img.status}`);
      await page.goto(`${app}/venues/no-such-place`);
      await see(page, "404", 10000).catch(async () => see(page, "Not Found"));
      // The game page links to its venue.
      await page.goto(`${app}/games/570`);
      await page.getByRole("link", { name: "About House of Padel" }).click();
      await page.waitForURL(/\/venues\/901/);
      await see(page, "Open Games Here");
    },
  },
  {
    name: "create-at-venue",
    about: "Creating a game can pick a listed club, which links the game to the venue",
    async run({ page, fake, app }) {
      const me = person("Cal");
      await seed(fake, { people: [me], venues: VENUES });
      await logIn(page, app, me);
      await page.goto(`${app}/create`);
      await page.getByRole("button", { name: /^Club/ }).click();
      // The player's home club starts typed in; a search replaces it.
      await page.getByPlaceholder("Required").first().fill("halp");
      await see(page, "Padel Clubs");
      await page.getByRole("button", { name: /Halpenny Padel/ }).click();
      await page.getByLabel("Date").fill(new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10));
      await page.getByLabel("Time").fill("19:30");
      await page.getByRole("button", { name: "Post" }).click();
      await page.waitForURL(/\/games\/\d+/);
      const g = (await fake("/__dump?table=games")).at(-1);
      expect(String(g.venue_id) === "902" && g.location === "Dublin Airport", `venue not linked: ${JSON.stringify(g)}`);
    },
  },
  // ── Social nights (Americano and Mexicano) ──────────────────────────────
  {
    name: "event-create",
    about: "Start an Americano night: venue, courts, points, connections and guests",
    async run({ page, fake, app }) {
      const me = person("Orla Organiser");
      const f1 = person("Fiona Friend");
      const f2 = person("Gary Friend");
      await seed(fake, {
        people: [me, f1, f2],
        venues: VENUES,
        connections: [
          { requester_id: f1.id, addressee_id: me.id, status: "accepted" },
          { requester_id: me.id, addressee_id: f2.id, status: "accepted" },
        ],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/events`);
      await see(page, "No Social Nights Yet");
      await page.getByRole("link", { name: "New Social Night" }).first().click();
      await page.waitForURL(/\/events\/new/);
      await page.getByRole("button", { name: "Create Social Night" }).click();
      await see(page, "Add the venue");
      await page.getByPlaceholder("Required").fill("House of Padel");
      await page.getByRole("button", { name: "Fiona F" }).click();
      await page.getByRole("button", { name: "Gary F" }).click();
      for (const g of ["Hugh", "Ita", "Jack"]) {
        await page.getByPlaceholder("Add a guest by name").fill(g);
        await page.getByRole("button", { name: "Add", exact: true }).click();
      }
      await see(page, "6 of 32");
      await page.getByRole("button", { name: "21" }).click();
      expect((await page.getByRole("button", { name: "Friendly" }).getAttribute("aria-pressed")) === "true", "a night should start as Friendly");
      await page.getByRole("button", { name: "Create Social Night" }).click();
      await page.waitForURL(/\/events\/\d+$/, { timeout: 15000 });
      await see(page, "Americano at House of Padel");
      await see(page, "6 players on 1 court");
      const events = await fake("/__dump?table=events");
      expect(events.length === 1 && events[0].points_per_match === 21 && events[0].venue_id === 901 && events[0].play_type === "friendly", `event saved wrong: ${JSON.stringify(events[0])}`);
      const eps = await fake("/__dump?table=event_players");
      expect(eps.length === 6 && eps.filter((p) => p.user_id).length === 3, `players saved wrong: ${eps.length}`);
      expect(eps.some((p) => p.name === "Orla O"), "organiser not added under a short name");
    },
  },
  {
    name: "event-run",
    about: "Run a night: draw rounds, quick scores, live table, drop-out and late joiner, results",
    async run({ page, fake, app }) {
      const me = person("Orla Organiser");
      await seed(fake, {
        people: [me],
        events: [{ id: 700, format: "americano", title: "Friday Americano", organiser_id: me.id, venue_name: "House of Padel", starts_at: new Date().toISOString(), courts: 2, max_players: 32, scoring: "points", points_per_match: 24, minutes_per_match: null, status: "open", current_round: 0 }],
        event_players: ["Orla O", "Ann", "Bob", "Cat", "Dan", "Eve", "Fin", "Gus", "Hal"].map((name, i) => ({ id: 800 + i, event_id: 700, name, user_id: i === 0 ? me.id : null, status: "in", joined_round: 0 })),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/events/700`);
      await page.getByRole("button", { name: "Start Round 1" }).click();
      await see(page, "Court 2");
      await see(page, "Sitting Out This Round");
      // Court 1: type 15, the other side fills in 9.
      await page.locator("section[aria-label='Court 1'] input.ios-score").first().fill("15");
      expect((await page.locator("section[aria-label='Court 1'] input.ios-score").nth(1).inputValue()) === "9", "the other score didn't fill in");
      await page.locator("section[aria-label='Court 1']").getByRole("button", { name: "Save Score" }).click();
      await see(page, "Waiting for 1 Score");
      await page.locator("section[aria-label='Court 2'] input.ios-score").first().fill("12");
      await page.locator("section[aria-label='Court 2']").getByRole("button", { name: "Save Score" }).click();
      await page.getByRole("button", { name: "Start Round 2" }).waitFor({ timeout: 10000 });
      await page.getByRole("button", { name: "Table" }).click();
      await see(page, "15");
      // Between rounds: Bob drops out, Zoe arrives.
      await page.getByRole("button", { name: /Players/ }).click();
      await page.locator(".ios-row", { hasText: "Bob" }).getByRole("button", { name: "Drop Out" }).click();
      await see(page, "Gone home");
      await page.getByPlaceholder("Their name").fill("Zoe");
      await page.getByRole("button", { name: "Add for Next Round" }).click();
      await see(page, "joined at round 2");
      await page.getByRole("button", { name: "Round 1" }).click();
      await page.getByRole("button", { name: "Start Round 2" }).click();
      await page.getByRole("button", { name: "Round 2", exact: true }).waitFor({ timeout: 10000 });
      const r2 = (await fake("/__dump?table=event_matches")).filter((m) => m.round === 2);
      const r2ids = r2.flatMap((m) => [m.team1_a, m.team1_b, m.team2_a, m.team2_b]).map(Number);
      const bob = 802;
      const zoe = (await fake("/__dump?table=event_players")).find((p) => p.name === "Zoe").id;
      expect(!r2ids.includes(bob), "a drop-out was drawn");
      const r2sit = (await fake("/__dump?table=event_rounds")).find((r) => r.round === 2)?.sitting_out;
      expect(r2ids.includes(Number(zoe)), `the late joiner was sat out first (zoe ${zoe}, playing ${r2ids}, sitting ${JSON.stringify(r2sit)})`);
      await page.getByRole("button", { name: "Finish and Show Results" }).click();
      await see(page, "Final Table");
      await page.locator(".ios-results-card").waitFor();
    },
  },
  {
    name: "event-player-scores",
    about: "A player on a court can enter its score; a player on another court can't",
    async run({ page, fake, app }) {
      const org = person("Orla Organiser");
      const me = person("Pat Player");
      await seed(fake, {
        people: [org, me],
        events: [{ id: 710, format: "mexicano", mexicano_start: "random", title: "Mexicano Monday", organiser_id: org.id, venue_name: "Elm Park", starts_at: new Date().toISOString(), courts: 2, max_players: 32, scoring: "time", points_per_match: null, minutes_per_match: 12, status: "live", current_round: 1 }],
        event_players: ["Orla O", "Pat P", "Ann", "Bob", "Cat", "Dan", "Eve", "Fin"].map((name, i) => ({ id: 810 + i, event_id: 710, name, user_id: i === 0 ? org.id : i === 1 ? me.id : null, status: "in", joined_round: 0 })),
        event_rounds: [{ event_id: 710, round: 1, sitting_out: [] }],
        event_matches: [
          { id: 900, event_id: 710, round: 1, court: 1, team1_a: 810, team1_b: 812, team2_a: 813, team2_b: 814, score1: null, score2: null },
          { id: 901, event_id: 710, round: 1, court: 2, team1_a: 811, team1_b: 815, team2_a: 816, team2_b: 817, score1: null, score2: null },
        ],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/events/710`);
      await see(page, "Mexicano at Elm Park");
      expect((await page.locator("section[aria-label='Court 1'] input.ios-score").count()) === 0, "a player could score someone else's court");
      await page.locator("section[aria-label='Court 2'] input.ios-score").first().fill("7");
      await page.locator("section[aria-label='Court 2'] input.ios-score").nth(1).fill("5");
      await page.locator("section[aria-label='Court 2']").getByRole("button", { name: "Save Score" }).click();
      await see(page, "Score in");
      expect((await page.getByRole("button", { name: /Start Round/ }).count()) === 0, "only the organiser starts rounds");
      const m = (await fake("/__dump?table=event_matches")).find((x) => x.id === 901);
      expect(m.score1 === 7 && m.score2 === 5 && m.entered_by === me.id, "score not saved by the player");
    },
  },
  {
    name: "event-results-shared",
    about: "A finished night's results open signed out, with a preview picture",
    async run({ page, fake, app }) {
      const org = person("Orla Organiser");
      await seed(fake, {
        people: [org],
        events: [{ id: 720, format: "americano", title: "Christmas Americano", organiser_id: org.id, venue_name: "House of Padel", starts_at: new Date().toISOString(), courts: 1, max_players: 32, scoring: "points", points_per_match: 16, minutes_per_match: null, status: "finished", current_round: 1 }],
        event_players: ["Orla O", "Ann B", "Bob C", "Cat D"].map((name, i) => ({ id: 820 + i, event_id: 720, name, user_id: i === 0 ? org.id : null, status: "in", joined_round: 0 })),
        event_rounds: [{ event_id: 720, round: 1, sitting_out: [] }],
        event_matches: [{ id: 920, event_id: 720, round: 1, court: 1, team1_a: 821, team1_b: 822, team2_a: 820, team2_b: 823, score1: 10, score2: 6 }],
      });
      await page.goto(`${app}/events/720`);
      await page.locator(".ios-results-card").waitFor({ timeout: 15000 });
      await see(page, "Ann B");
      await see(page, "Final Table");
      const html = await (await fetch(`${app}/events/720`)).text();
      expect(/property="og:image"/.test(html) && /Christmas Americano: results/.test(html), "no preview card on the results page");
      const img = await fetch(`${app}/events/720/opengraph-image`);
      expect(img.ok && img.headers.get("content-type") === "image/png", `preview image failed: ${img.status}`);
    },
  },
  {
    name: "event-corporate-create",
    about: "Start a company night: name, logo (images only, 5 MB), and the branding shows on the night's page",
    async run({ page, fake, app }) {
      const me = person("Orla Organiser");
      await seed(fake, { people: [me], venues: VENUES });
      await logIn(page, app, me);
      await page.goto(`${app}/events/new`);
      await page.getByPlaceholder("Required").fill("House of Padel");
      for (const g of ["Hugh", "Ita", "Jack"]) {
        await page.getByPlaceholder("Add a guest by name").fill(g);
        await page.getByRole("button", { name: "Add", exact: true }).click();
      }
      await page.getByRole("switch", { name: "Company Event" }).click();
      await see(page, "Your Company Team Social, powered by Padel Loop");
      // Without a name, it says so.
      await page.getByRole("button", { name: "Create Social Night" }).click();
      await see(page, "Add the company’s name");
      // Not a picture, then too big: both refused before uploading.
      const picker = page.getByLabel("Choose a company logo");
      await picker.setInputFiles({ name: "brochure.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
      await see(page, "Choose the logo as a PNG, JPEG or WebP picture.");
      await picker.setInputFiles({ name: "huge.png", mimeType: "image/png", buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
      await see(page, "That logo is too big. Choose one under 5 MB.");
      await picker.setInputFiles({ name: "acme.png", mimeType: "image/png", buffer: await makeLogo(page) });
      await see(page, "acme.png");
      await page.getByLabel("Company name").fill("Acme Insurance");
      await see(page, "Acme Insurance Team Social, powered by Padel Loop");
      await page.getByRole("button", { name: "Create Social Night" }).click();
      await page.waitForURL(/\/events\/\d+$/, { timeout: 15000 }).catch(async (e) => {
        const shown = await page.locator("[role=alert]").allInnerTexts();
        throw new Error(`the night wasn't created; on screen: ${shown.join(" | ") || "(nothing)"}. ${e.message.split("\n")[0]}`);
      });
      await see(page, "Acme Insurance Team Social");
      await see(page, "powered by Padel Loop");
      const loaded = await page.locator(".ios-corp-band img").evaluate((img) => img.complete && img.naturalWidth > 1);
      expect(loaded, "the logo didn't show on the night's page");
      const [ev] = await fake("/__dump?table=events");
      expect(ev.is_corporate === true && ev.company_name === "Acme Insurance" && ev.company_logo_path?.startsWith(`${me.id}/logo-`), `company saved wrong: ${JSON.stringify(ev)}`);
    },
  },
  {
    name: "event-corporate-results",
    about: "A finished company night: logo and line on the results card, the shared description and the preview picture",
    async run({ page, fake, app }) {
      const org = person("Orla Organiser");
      await page.goto(`${app}/landing`);
      const logo = await makeLogo(page);
      const logoPath = `${org.id}/logo-1-acme.png`;
      await fetch(`http://127.0.0.1:3199/storage/v1/object/event-logos/${logoPath}`, { method: "POST", headers: { "Content-Type": "image/png" }, body: logo });
      await seed(fake, {
        people: [org],
        events: [{ id: 730, format: "americano", title: "Acme Christmas Americano", organiser_id: org.id, venue_name: "House of Padel", starts_at: new Date().toISOString(), courts: 1, max_players: 32, scoring: "points", points_per_match: 16, minutes_per_match: null, status: "finished", current_round: 1, is_corporate: true, company_name: "Acme Insurance", company_logo_path: logoPath }],
        event_players: ["Orla O", "Ann B", "Bob C", "Cat D"].map((name, i) => ({ id: 830 + i, event_id: 730, name, user_id: i === 0 ? org.id : null, status: "in", joined_round: 0 })),
        event_rounds: [{ event_id: 730, round: 1, sitting_out: [] }],
        event_matches: [{ id: 930, event_id: 730, round: 1, court: 1, team1_a: 831, team1_b: 832, team2_a: 830, team2_b: 833, score1: 10, score2: 6 }],
      });
      await page.goto(`${app}/events/730`);
      await page.locator(".ios-results-card").waitFor({ timeout: 15000 });
      await see(page, "Acme Insurance Team Social, powered by Padel Loop");
      const cardLogo = await page.locator(".ios-results-card img").evaluate((img) => img.complete && img.naturalWidth > 1 && img.alt);
      expect(cardLogo === "Acme Insurance logo", `the results card logo didn't show: ${cardLogo}`);
      const html = await (await fetch(`${app}/events/730`)).text();
      expect(/Acme Insurance Team Social, powered by Padel Loop/.test(html), "the shared description doesn't name the company");
      const img = await fetch(`${app}/events/730/opengraph-image`);
      const bytes = (await img.arrayBuffer()).byteLength;
      expect(img.ok && img.headers.get("content-type") === "image/png" && bytes > 5000, `preview image failed: ${img.status}, ${bytes} bytes`);
    },
  },
  {
    name: "event-competitive-create",
    about: "Start a Competitive night: the choice is explained and saved",
    async run({ page, fake, app }) {
      const me = person("Orla Organiser");
      await seed(fake, { people: [me], venues: VENUES });
      await logIn(page, app, me);
      await page.goto(`${app}/events/new`);
      await page.getByPlaceholder("Required").fill("House of Padel");
      for (const g of ["Hugh", "Ita", "Jack"]) {
        await page.getByPlaceholder("Add a guest by name").fill(g);
        await page.getByRole("button", { name: "Add", exact: true }).click();
      }
      await page.getByRole("button", { name: "Competitive" }).click();
      await see(page, "a quarter of a normal game");
      await see(page, "and you’ve added guests");
      await page.getByRole("button", { name: "Create Social Night" }).click();
      await page.waitForURL(/\/events\/\d+$/, { timeout: 15000 });
      await see(page, "Competitive: a match moves levels");
      const [ev] = await fake("/__dump?table=events");
      expect(ev.play_type === "competitive", `saved as ${ev.play_type}`);
    },
  },
  {
    name: "event-competitive-confirm",
    about: "On a competitive court the fourth player confirms the score and sees their level change",
    async run({ page, fake, app }) {
      const org = person("Orla Organiser");
      const ppl = ["Ann Byrne", "Bob Casey", "Cat Doyle"].map((n) => person(n));
      const me = person("Pat Player");
      const four = [ppl[0], ppl[1], ppl[2], me];
      await seed(fake, {
        people: [org, ...four],
        events: [{ id: 730, format: "americano", title: "Thursday Americano", organiser_id: org.id, venue_name: "House of Padel", starts_at: new Date().toISOString(), courts: 1, max_players: 32, scoring: "points", points_per_match: 24, minutes_per_match: null, status: "live", current_round: 1, play_type: "competitive" }],
        event_players: four.map((p, i) => ({ id: 830 + i, event_id: 730, name: p.name.split(" ")[0] + " " + p.name.split(" ")[1][0], user_id: p.id, status: "in", joined_round: 0 })),
        event_rounds: [{ event_id: 730, round: 1, sitting_out: [] }],
        event_matches: [{ id: 930, event_id: 730, round: 1, court: 1, team1_a: 830, team1_b: 833, team2_a: 831, team2_b: 832, score1: 15, score2: 9, level_state: "waiting" }],
        event_score_entries: ppl.map((p) => ({ match_id: 930, user_id: p.id, score1: 15, score2: 9, level_change: null })),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/events/730`);
      await see(page, "3 of 4 confirmed");
      await page.getByRole("button", { name: "Confirm 15–9" }).click();
      await see(page, "Confirmed by all four");
      await see(page, "Your level +");
      const p = (await fake("/__dump?table=profiles")).find((x) => x.id === me.id);
      expect(p.level > 3.5 && p.level < 3.6 && p.level_short_matches === 1, `level not moved by a short match: ${p.level}, ${p.level_short_matches}`);
      expect((await page.getByRole("button", { name: "Change Score" }).count()) === 0, "a confirmed score could still be changed");
    },
  },
  {
    name: "event-competitive-dispute",
    about: "After the night, a player who saw a different score disputes it; levels don't move",
    async run({ page, fake, app }) {
      const org = person("Orla Organiser");
      const ppl = ["Ann Byrne", "Bob Casey", "Cat Doyle"].map((n) => person(n));
      const me = person("Pat Player");
      const four = [ppl[0], ppl[1], ppl[2], me];
      await seed(fake, {
        people: [org, ...four],
        events: [{ id: 740, format: "americano", title: "Thursday Americano", organiser_id: org.id, venue_name: "House of Padel", starts_at: new Date().toISOString(), courts: 1, max_players: 32, scoring: "points", points_per_match: 24, minutes_per_match: null, status: "finished", current_round: 1, play_type: "competitive" }],
        event_players: four.map((p, i) => ({ id: 840 + i, event_id: 740, name: p.name.split(" ")[0] + " " + p.name.split(" ")[1][0], user_id: p.id, status: "in", joined_round: 0 })),
        event_rounds: [{ event_id: 740, round: 1, sitting_out: [] }],
        event_matches: [{ id: 940, event_id: 740, round: 1, court: 1, team1_a: 840, team1_b: 843, team2_a: 841, team2_b: 842, score1: 15, score2: 9, level_state: "waiting" }],
        event_score_entries: ppl.map((p) => ({ match_id: 940, user_id: p.id, score1: 15, score2: 9, level_change: null })),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/events/740`);
      await see(page, "Confirm Your Scores");
      await page.getByRole("button", { name: "Not Right?" }).click();
      await page.locator("section[aria-label='Court 1'] input.ios-score").first().fill("11");
      await page.locator("section[aria-label='Court 1']").getByRole("button", { name: "Save Score" }).click();
      await page.getByText("Confirm Your Scores").waitFor({ state: "detached", timeout: 10000 });
      const m = (await fake("/__dump?table=event_matches")).find((x) => x.id === 940);
      expect(m.level_state === "disputed" && m.score1 === 15, `not disputed, or the table changed: ${JSON.stringify(m)}`);
      const p = (await fake("/__dump?table=profiles")).find((x) => x.id === me.id);
      expect(p.level === 3.5, "a disputed match moved a level");
      expect((await page.getByText("Confirm Your Scores").count()) === 0, "still asked to confirm a disputed court");
    },
  },
  // ── Leagues and ladders ─────────────────────────────────────────────────
  {
    name: "league-pairs",
    about: "Start a fixed-pairs league, draw fixtures (players notified), table fills from a confirmed match",
    async run({ page, fake, app }) {
      const me = person("Liam League");
      const [a, b, c] = [person("Aine A"), person("Bren B"), person("Cass C")];
      await seed(fake, {
        people: [me, a, b, c],
        connections: [a, b, c].map((p) => ({ requester_id: p.id, addressee_id: me.id, status: "accepted" })),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/compete`);
      await see(page, "Your Leagues");
      await page.getByRole("link", { name: "New League" }).click();
      await page.getByPlaceholder("Winter League").fill("Tuesday League");
      for (const n of ["Aine A", "Bren B", "Cass C"]) await page.getByRole("button", { name: n }).click();
      await see(page, "Liam L & Aine A");
      await see(page, "Bren B & Cass C");
      await page.getByRole("button", { name: "Create League" }).click();
      await page.waitForURL(/\/leagues\/\d+$/, { timeout: 15000 });
      await see(page, "No Fixtures Yet");
      await page.getByRole("button", { name: "Draw Fixtures" }).click();
      await see(page, "Week 1");
      await see(page, "0 of 1 played");
      const notes = (await fake("/__dump?table=notifications")).filter((n) => n.type === "league_fixture");
      expect(notes.length === 4, `expected 4 fixture notifications, got ${notes.length}`);
      // A confirmed match with exactly those teams fills in the table.
      await fake("/__seed", {
        match_results: [{ id: 5001, game_id: 4001, submitted_by: me.id, status: "confirmed", confirmed_at: new Date().toISOString() }],
        match_result_participants: [[me, 1], [a, 1], [b, 2], [c, 2]].map(([p, team]) => ({ result_id: 5001, user_id: p.id, team, confirmation: "confirmed" })),
        match_result_sets: [{ result_id: 5001, set_number: 1, team1_games: 6, team2_games: 3 }, { result_id: 5001, set_number: 2, team1_games: 6, team2_games: 4 }],
      });
      await page.reload();
      await see(page, "1 of 1 played");
      const top = await page.locator("[role=table] [role=row]").nth(1).innerText();
      expect(/Liam L & Aine A/.test(top) && /\b3\b/.test(top) && /\+5/.test(top), `table top row wrong: ${top}`);
    },
  },
  {
    name: "league-remove-player",
    about: "The organiser removes a player with a reason: played results stay, the rest become walkovers, they're told",
    async run({ page, fake, app }) {
      const ppl = ["Ada A", "Ben B", "Cal C", "Dee D", "Eve E", "Fin F", "Gus G", "Hal H"].map((n) => person(n));
      const [org] = ppl;
      const id = (i) => ppl[i].id;
      const sorted = (a) => [...a].sort();
      const fx = [
        [1, [0, 1], [2, 3]], [1, [4, 5], [6, 7]],
        [2, [0, 2], [4, 6]], [2, [1, 3], [5, 7]],
        [3, [3, 4], [0, 7]], [3, [1, 2], [5, 6]],
      ].map(([week, t1, t2], i) => ({ id: 300 + i, league_id: 30, week, team1: sorted(t1.map(id)), team2: sorted(t2.map(id)), status: "scheduled", walkover_winner: null }));
      await seed(fake, {
        people: ppl,
        leagues: [{ id: 30, name: "Tuesday League", organiser_id: org.id, mode: "individual", starts_on: new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10), weeks: 3, status: "active" }],
        league_entrants: ppl.map((p, i) => ({ id: 31 + i, league_id: 30, user_id: p.id, name: p.name, removed_at: null })),
        league_fixtures: fx,
        // Week 1, Ada & Ben beat Cal & Dee: already played.
        match_results: [{ id: 5101, game_id: 4101, submitted_by: org.id, status: "confirmed", confirmed_at: new Date().toISOString() }],
        match_result_participants: [[0, 1], [1, 1], [2, 2], [3, 2]].map(([i, team]) => ({ result_id: 5101, user_id: id(i), team, confirmation: "confirmed" })),
        match_result_sets: [{ result_id: 5101, set_number: 1, team1_games: 6, team2_games: 2 }],
      });
      await logIn(page, app, org);
      await page.goto(`${app}/leagues/30`);
      await see(page, "1 of 6 played");
      await page.getByRole("button", { name: "Remove a Player" }).click();
      await page.getByRole("radio", { name: /Dee D/ }).click();
      await see(page, "2 fixtures to play");
      await page.getByLabel("Reason for removing them").fill("Moved to Cork");
      await page.getByRole("radio", { name: /Give Walkovers/ }).click();
      await page.getByRole("button", { name: "Remove", exact: true }).click();
      await see(page, "Remove Dee D?");
      await page.locator(".ios-alert").getByRole("button", { name: "Remove" }).click();
      await see(page, "W/O");
      await see(page, "3 of 6 played");
      const rows = await page.locator("[role=table] [role=row]").allInnerTexts();
      expect(/Dee D[\s\S]*Removed/.test(rows.at(-1)), `removed player not last and marked: ${rows.at(-1)}`);
      const fxs = await fake("/__dump?table=league_fixtures");
      const st = Object.fromEntries(fxs.map((f) => [f.id, f.status]));
      expect(st[300] === "scheduled" && st[303] === "walkover" && st[304] === "walkover" && st[302] === "scheduled", `fixtures wrong: ${JSON.stringify(st)}`);
      const notes = await fake("/__dump?table=notifications");
      expect(notes.some((n) => n.user_id === id(3) && n.type === "league_removed" && /Moved to Cork/.test(n.message)), "the removed player wasn't told why");
      expect(notes.some((n) => n.user_id === id(5) && /walkover/.test(n.message)), "an opponent wasn't told about the walkover");
    },
  },
  {
    name: "ladder-remove-player",
    about: "The organiser removes a player from a ladder: everyone below moves up, their open challenge is cancelled",
    async run({ page, fake, app }) {
      const ppl = ["Ada", "Ben", "Cal", "Dee", "Eli"].map((n) => person(n));
      await seed(fake, {
        people: ppl,
        ladders: [{ id: 65, name: "Club Ladder", organiser_id: ppl[0].id, mode: "individual", accept_hours: 72, inactive_days: 21 }],
        ladder_rungs: ppl.map((p, i) => ({ id: 66 + i, ladder_id: 65, user_id: p.id, name: p.name, position: i + 1, last_active_at: new Date().toISOString() })),
        ladder_challenges: [{ id: 75, ladder_id: 65, challenger_id: 69, defender_id: 67, status: "pending", respond_by: new Date(Date.now() + 86400e3).toISOString(), challenger_won: null, score: null, created_at: new Date().toISOString() }],
      });
      await logIn(page, app, ppl[0]);
      await page.goto(`${app}/ladders/65`);
      await page.getByRole("button", { name: "Remove a Player" }).click();
      await page.getByRole("radio", { name: /Ben/ }).click();
      await page.getByLabel("Reason for removing them").fill("Left the club");
      await page.getByRole("button", { name: "Remove", exact: true }).click();
      await page.locator(".ios-alert").getByRole("button", { name: "Remove" }).click();
      await see(page, "Cancelled: a player left the ladder");
      const order = (await fake("/__dump?table=ladder_rungs")).filter((r) => !r.removed_at).sort((x, y) => x.position - y.position).map((r) => `${r.position}${r.name}`);
      expect(order.join() === "1Ada,2Cal,3Dee,4Eli", `ladder didn't close up: ${order}`);
      const notes = await fake("/__dump?table=notifications");
      expect(notes.some((n) => n.user_id === ppl[1].id && n.type === "ladder_removed"), "the removed player wasn't told");
      expect(notes.some((n) => n.user_id === ppl[3].id && /cancelled/.test(n.message)), "the challenger wasn't told");
    },
  },
  {
    name: "ladder-challenge",
    about: "On a ladder you can challenge up to 3 places above; the defender is notified",
    async run({ page, fake, app }) {
      const ppl = ["Ada", "Ben", "Cal", "Dee", "Eli"].map((n) => person(n));
      const me = ppl[4];
      await seed(fake, {
        people: ppl,
        ladders: [{ id: 60, name: "Club Ladder", organiser_id: ppl[0].id, mode: "individual", accept_hours: 72, inactive_days: 21 }],
        ladder_rungs: ppl.map((p, i) => ({ id: 61 + i, ladder_id: 60, user_id: p.id, name: p.name, position: i + 1, last_active_at: new Date().toISOString() })),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/ladders/60`);
      await see(page, "Eli (you)");
      const buttons = await page.getByRole("button", { name: "Challenge" }).count();
      expect(buttons === 3, `expected 3 people to challenge (up to 3 places above), got ${buttons}`);
      await page.locator(".ios-row", { hasText: "Ben" }).getByRole("button", { name: "Challenge" }).click();
      await see(page, "Eli challenged Ben");
      const notes = (await fake("/__dump?table=notifications")).filter((n) => n.type === "ladder_challenge" && n.user_id === ppl[1].id);
      expect(notes.length === 1, "the challenged player wasn't notified");
      expect((await page.getByRole("button", { name: "Challenge" }).count()) === 0, "could open a second challenge");
    },
  },
  {
    name: "ladder-accept-and-win",
    about: "The challenged player accepts; the challenger wins and takes the higher place",
    async run({ page, fake, app }) {
      const ppl = ["Ada", "Ben", "Cal", "Dee"].map((n) => person(n));
      const me = ppl[1];
      await seed(fake, {
        people: ppl,
        ladders: [{ id: 70, name: "Club Ladder", organiser_id: ppl[0].id, mode: "individual", accept_hours: 72, inactive_days: 21 }],
        ladder_rungs: ppl.map((p, i) => ({ id: 71 + i, ladder_id: 70, user_id: p.id, name: p.name, position: i + 1, last_active_at: new Date().toISOString() })),
        ladder_challenges: [{ id: 79, ladder_id: 70, challenger_id: 74, defender_id: 72, status: "pending", respond_by: new Date(Date.now() + 86400e3).toISOString(), challenger_won: null, score: null, created_at: new Date().toISOString() }],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/ladders/70`);
      await see(page, "Dee challenged Ben");
      await page.getByRole("button", { name: "Accept" }).click();
      await see(page, "Play the match");
      await page.getByPlaceholder("6-4 6-3 (optional)").fill("6-4 7-5");
      await page.getByRole("button", { name: "Dee Won" }).click();
      await see(page, "Dee took Ben’s place");
      const order = (await fake("/__dump?table=ladder_rungs")).sort((x, y) => x.position - y.position).map((r) => r.name);
      expect(order.join() === "Ada,Dee,Ben,Cal", `ladder order wrong: ${order}`);
    },
  },
  // ── Tournaments ─────────────────────────────────────────────────────────
  {
    name: "tournament-enter",
    about: "A player enters a tournament with a partner typed by name",
    async run({ page, fake, app }) {
      const ppl = ["Ada", "Ben", "Cal", "Dee", "Eve", "Fay"].map((n) => person(n));
      const [org, , , , me] = ppl;
      await seed(fake, {
        people: ppl,
        tournaments: [{ id: 80, name: "Winter Cup", organiser_id: org.id, venue_name: "House of Padel", starts_at: new Date(Date.now() + 7 * 864e5).toISOString(), format: "knockout", max_pairs: 4, status: "entry" }],
        tournament_entries: ppl.slice(1, 4).map((p, i) => ({ id: 81 + i, tournament_id: 80, user_id: p.id, partner_name: "Guest", name: `${p.name} & Guest`, status: "in", level: 3 })),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/tournaments/80`);
      await see(page, "3 of 4 pairs");
      await see(page, "Entry fee: pay at venue");
      await page.getByPlaceholder("A partner not on the app").fill("Gus");
      await page.getByRole("button", { name: "Enter Our Pair" }).click();
      await see(page, "4 of 4 pairs");
      const rows = await fake("/__dump?table=tournament_entries");
      const mine = rows.find((r) => r.user_id === me.id);
      expect(mine && mine.status === "in" && mine.partner_name === "Gus", `entry saved wrong: ${JSON.stringify(mine)}`);
    },
  },
  {
    name: "tournament-run",
    about: "The organiser makes the draw, scores go in, winners move on and the final crowns the champions",
    async run({ page, fake, app }) {
      const ppl = ["Ada", "Ben", "Cal", "Dee", "Eve"].map((n) => person(n));
      const org = ppl[0];
      await seed(fake, {
        people: ppl,
        tournaments: [{ id: 90, name: "Spring Cup", organiser_id: org.id, venue_name: "Elm Park", starts_at: new Date(Date.now() + 864e5).toISOString(), format: "knockout", max_pairs: 8, status: "entry" }],
        tournament_entries: ppl.slice(1).map((p, i) => ({ id: 91 + i, tournament_id: 90, user_id: p.id, partner_name: "Pal", name: `${p.name} & Pal`, status: "in", level: 5 - i })),
      });
      await logIn(page, app, org);
      await page.goto(`${app}/tournaments/90`);
      await page.getByRole("button", { name: "Make the Draw" }).click();
      await see(page, "Semi-finals");
      // Seeds: Ben 1, Cal 2, Dee 3, Eve 4 → Ben v Eve, Cal v Dee.
      for (let i = 0; i < 2; i++) {
        await page.getByRole("button", { name: "Enter Score" }).first().click();
        const boxes = page.locator("input.ios-score");
        await boxes.nth(0).fill("6");
        await boxes.nth(1).fill("3");
        await page.getByRole("button", { name: "Save Score" }).click();
        await page.waitForTimeout(500);
      }
      await see(page, "Final");
      await page.getByRole("button", { name: "Enter Score" }).first().click();
      const boxes = page.locator("input.ios-score");
      await boxes.nth(0).fill("4");
      await boxes.nth(1).fill("6");
      await page.getByRole("button", { name: "Save Score" }).click();
      await see(page, "Winners");
      const t = (await fake("/__dump?table=tournaments")).find((x) => x.id === 90);
      expect(t.status === "finished", `tournament not finished: ${t.status}`);
      expect((await page.locator(".ios-results-title").textContent()) === "Cal & Pal", "wrong champions");
      const img = await fetch(`${app}/tournaments/90/opengraph-image`);
      expect(img.ok && img.headers.get("content-type") === "image/png", `tournament preview image failed: ${img.status}`);
    },
  },
  {
    name: "tournament-competitive-confirm",
    about: "A competitive final: after it's finished, the last of the four confirms and levels move",
    async run({ page, fake, app }) {
      const ppl = ["Ada", "Ben", "Cal", "Dee", "Eve"].map((n) => person(n));
      const [org, a, b, c, me] = ppl;
      await seed(fake, {
        people: ppl,
        tournaments: [{ id: 95, name: "Autumn Cup", organiser_id: org.id, venue_name: "Elm Park", starts_at: new Date().toISOString(), format: "knockout", max_pairs: 4, status: "finished", play_type: "competitive" }],
        tournament_entries: [
          { id: 96, tournament_id: 95, user_id: a.id, partner_id: b.id, name: "Ada & Ben", status: "in", level: 3.5 },
          { id: 97, tournament_id: 95, user_id: c.id, partner_id: me.id, name: "Cal & Eve", status: "in", level: 3.5 },
        ],
        tournament_matches: [{ id: 98, tournament_id: 95, stage: "knockout", group_no: 0, round: 1, slot: 0, entry1: 96, entry2: 97, score1: 6, score2: 4, winner: 96, level_state: "waiting" }],
        tournament_score_entries: [a, b, c].map((p) => ({ match_id: 98, user_id: p.id, score1: 6, score2: 4, level_change: null })),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/tournaments/95`);
      await see(page, "Competitive: each match moves levels");
      await see(page, "3 of 4 confirmed");
      await page.getByRole("button", { name: "Confirm 6–4" }).click();
      await see(page, "Confirmed by all four");
      const p = (await fake("/__dump?table=profiles")).find((x) => x.id === me.id);
      expect(p.level < 3.5 && p.level_matches === 1, `a lost full match should lower the level and count once: ${p.level}, ${p.level_matches}`);
    },
  },
  // ── Teams page and the founders' area ───────────────────────────────────
  {
    name: "teams-enquiry",
    about: "The public team page shows three packages, each priced TBC, and every enquiry button opens an email to us (nothing is sent to any service)",
    async run({ page, fake, app }) {
      await seed(fake, { venues: VENUES });
      await page.goto(`${app}/teams`);
      await see(page, "Padel for your team");
      for (const p of ["Team Social", "Corporate Cup", "Season League"]) await see(page, p);
      const prices = await page.getByTestId("package-price").allTextContents();
      expect(prices.length === 3 && prices.every((t) => t.trim() === "TBC"), `every price should be TBC: ${prices}`);
      const asks = await page.getByRole("link", { name: /^Ask About (?!a Date)/ }).evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      expect(asks.length === 3 && asks.every((h) => h.startsWith("mailto:hello@padelloop.ie?subject=")), `package buttons should be emails: ${asks}`);
      expect(decodeURIComponent(asks[1]).includes("Package: Corporate Cup"), "the Corporate Cup email should name its package");
      const main = await page.getByTestId("enquiry-email").getAttribute("href");
      expect(main.startsWith("mailto:hello@padelloop.ie?") && decodeURIComponent(main).includes("Roughly how many people"), `the enquiry email should lay out the questions: ${main}`);
      expect((await page.locator("main form, main input, main textarea").count()) === 0, "there should be no form on the page");
    },
  },
  {
    name: "founders-private",
    about: "The founders' area shows nothing to players, signed-out visitors or admins who aren't approved",
    async run({ page, fake, app }) {
      const player = person("Pat Player");
      const admin = person("Ann Admin", { is_admin: true });
      await seed(fake, { people: [player, admin] });
      await page.goto(`${app}/founders`);
      await see(page, "Log in with an approved account");
      await logIn(page, app, player);
      await page.goto(`${app}/founders`);
      await see(page, "isn’t approved");
      expect((await page.getByText("Fill Rate").count()) === 0, "a player saw dashboard numbers");
      const res = await fetch(`${app}/api/founders/errors`);
      expect(res.status === 401, `errors route open without sign-in: ${res.status}`);
    },
  },
  {
    name: "founders-dashboard",
    about: "An approved founder sees sign-ups, fill rate, charts, venues, errors and enquiries",
    async run({ page, fake, app }) {
      const me = person("Darragh Founder", { is_admin: true });
      const p2 = person("Bo"), p3 = person("Cy"), p4 = person("Di");
      const past = (days) => new Date(Date.now() - days * 864e5).toISOString();
      await seed(fake, {
        people: [me, p2, p3, p4],
        founder_access: [{ user_id: me.id, label: "Darragh" }],
        games: [game(601, me, { created_at: past(9), game_time: past(8) }), game(602, me, { created_at: past(3), game_time: past(2), venue: "Elm Park" })],
        game_players: [...players(601, me, p2, p3, p4), ...players(602, me)],
        reports: [{ id: 1, reporter_id: p2.id, reported_id: p3.id, status: "open" }],
        corporate_enquiries: [{ id: 7, company: "Acme Ltd", contact_name: "Sam", email: "sam@acme.ie", team_size: 24, package: "team_social", status: "new", created_at: past(1) }],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/founders`);
      await see(page, "Fill Rate");
      await see(page, "50%");
      await see(page, "Sign-ups per Day");
      await see(page, "Came back the week after");
      await see(page, "Westwood Leopardstown");
      await see(page, "Sentry isn’t connected");
      await see(page, "Acme Ltd");
      await page.getByLabel("Status of Acme Ltd's enquiry").selectOption("contacted");
      await page.waitForTimeout(600);
      const e = (await fake("/__dump?table=corporate_enquiries"))[0];
      expect(e.status === "contacted", "enquiry status not saved");
    },
  },
  // ── The look and its moments ─────────────────────────────────────────────
  {
    name: "one-look",
    about: "Every screen is the one floodlit look, in a phone's light mode too: no switch, no tickets, and games tagged Friendly or Competitive",
    async run({ page, fake, app }) {
      const me = person("Pat Player");
      const org = person("Orla Organiser");
      await seed(fake, {
        people: [me, org],
        games: [game(810, org, { is_competitive: true, venue: "Serious Club" }), game(811, org, { is_competitive: false, venue: "Friendly Club" })],
        game_players: [...players(810, org), ...players(811, org)],
      });
      await logIn(page, app, me);
      const night = () => page.evaluate(() => [getComputedStyle(document.documentElement).backgroundColor, getComputedStyle(document.documentElement).colorScheme].join(" "));
      for (const path of ["/", "/discover", "/compete", "/chat", `/players/${me.id}`, "/profile", "/games/810", "/games/811"]) {
        await page.goto(`${app}${path}`);
        await page.locator(".ios-tabbar").first().waitFor();
        expect((await night()) === "rgb(7, 11, 18) dark", `${path} isn't dark: ${await night()}`);
        expect((await page.locator("[data-testid=world-switch], [data-testid=ticket], [data-mode]").count()) === 0, `${path} still has part of the old look`);
      }
      // Home lists both kinds together, each with its tag.
      await page.goto(`${app}/`);
      await see(page, "Games Near You");
      await see(page, "Serious Club");
      await see(page, "Friendly Club");
      expect((await page.getByTestId("tag-competitive").count()) === 1 && (await page.getByTestId("tag-friendly").count()) === 1, "games aren't tagged");
    },
  },
  {
    name: "night-win-and-results",
    about: "A social night: Won on my winning court, played once per phone, and the results card when it's finished",
    async run({ page, fake, app }) {
      const org = person("Orla Organiser");
      const ppl = ["Ann Byrne", "Bob Casey", "Cat Doyle"].map((n) => person(n));
      const me = person("Pat Player");
      const ev = (id, extra) => ({ id, format: "americano", title: "Thursday Americano", organiser_id: org.id, venue_name: "House of Padel", starts_at: new Date().toISOString(), courts: 1, max_players: 32, scoring: "points", points_per_match: 24, minutes_per_match: null, current_round: 1, play_type: "friendly", ...extra });
      const four = [me, ppl[0], ppl[1], ppl[2]];
      await seed(fake, {
        people: [org, ...four],
        events: [ev(740, { status: "live" }), ev(741, { status: "finished", title: "Friday Mexicano" })],
        event_players: [740, 741].flatMap((e) => four.map((p, k) => ({ id: e * 10 + k, event_id: e, name: p.name, user_id: p.id, level: 3.5, status: "in", joined_round: 0 }))),
        event_rounds: [740, 741].map((e) => ({ event_id: e, round: 1, sitting_out: [] })),
        event_matches: [740, 741].map((e) => ({ id: e + 100, event_id: e, round: 1, court: 1, team1_a: e * 10, team1_b: e * 10 + 1, team2_a: e * 10 + 2, team2_b: e * 10 + 3, score1: 15, score2: 9 })),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/events/740`);
      await see(page, "Court 1");
      await page.getByTestId("win-mark").waitFor();
      expect((await page.getByTestId("win-mark").getAttribute("data-play")) === "true", "the Won mark didn't play the first time");
      await page.reload();
      await page.getByTestId("win-mark").waitFor();
      expect((await page.getByTestId("win-mark").getAttribute("data-play")) == null, "the Won mark played twice");
      await page.goto(`${app}/events/741`);
      await page.locator(".ios-results-card").waitFor({ state: "visible" });
    },
  },
  {
    name: "moment-join-fills-court",
    about: "Joining rings the spot I take; taking the last spot also passes the light across the court",
    async run({ page, fake, app }) {
      const me = person("Pat Player");
      const org = person("Orla Organiser"), b = person("Bo"), c = person("Cy");
      await seed(fake, { people: [me, org, b, c], games: [game(820, org)], game_players: players(820, org, b, c) });
      await logIn(page, app, me);
      await page.goto(`${app}/games/820`);
      await page.getByRole("button", { name: "Join Game" }).click();
      await page.getByTestId("court-ripple").first().waitFor({ state: "attached", timeout: 5000 });
      await page.getByTestId("court-full").waitFor({ state: "attached", timeout: 5000 });
      // A fresh visit to a full game plays nothing.
      await page.reload();
      await see(page, "You’re In");
      expect((await page.getByTestId("court-ripple").count()) === 0, "the ring played on arrival");
    },
  },
  {
    name: "moment-promoted-from-waitlist",
    about: "A player moved up from the waiting list is told once, and their spot rings",
    async run({ page, fake, app }) {
      const me = person("Pat Player");
      const org = person("Orla Organiser"), b = person("Bo");
      await seed(fake, { people: [me, org, b], games: [game(830, org)], game_players: players(830, org, b, me) });
      await logIn(page, app, me);
      await page.evaluate(() => localStorage.setItem("pl-queued:830", "1"));
      await page.goto(`${app}/games/830`);
      await see(page, "A Spot Opened Up. You’re In.");
      await page.getByTestId("court-ripple").first().waitFor({ state: "attached", timeout: 5000 });
      await page.reload();
      await see(page, "You’re In");
      await page.waitForTimeout(800);
      expect((await page.getByText("A Spot Opened Up").count()) === 0, "told twice");
    },
  },
  {
    name: "moment-win-and-level-up",
    about: "A confirmed competitive win shows Won and, with my level up, strikes the card's floodlights once",
    async run({ page, fake, app }) {
      const me = person("Pat Player");
      const org = person("Orla Organiser"), b = person("Bo"), c = person("Cy");
      const past = new Date(Date.now() - 4 * 36e5).toISOString();
      await seed(fake, {
        people: [me, org, b, c],
        games: [game(840, org, { is_competitive: true, game_time: past })],
        game_players: players(840, me, org, b, c),
        match_results: [{ id: 9840, game_id: 840, submitted_by: org.id, status: "confirmed", confirmed_at: past, winning_team: 1, counts_for_rating: true }],
        match_result_participants: [[me, 1, 0.06], [b, 1, 0.05], [org, 2, -0.05], [c, 2, -0.04]].map(([p, team, ch]) => ({ result_id: 9840, user_id: p.id, team, confirmation: "confirmed", level_change: ch })),
        match_result_sets: [{ result_id: 9840, set_number: 1, team1_games: 6, team2_games: 4 }],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/games/840`);
      await see(page, "You Won");
      await page.getByTestId("win-mark").waitFor();
      expect((await page.locator('.ios-board .ios-flood[data-switch="on"]').count()) === 1, "floodlights didn't strike for the level going up");
      await see(page, "+0.06");
      await page.reload();
      await see(page, "You Won");
      await page.waitForTimeout(500);
      expect((await page.locator('.ios-board .ios-flood[data-switch="on"]').count()) === 0, "floodlights struck twice");
    },
  },
  {
    name: "rally-empty-loading-reduce-motion",
    about: "An empty Discover shows the rally (two rallies, then rest); with Reduce Motion nothing in it moves",
    async run({ page, fake, app }) {
      const me = person("Pat Player");
      await seed(fake, { people: [me] });
      await logIn(page, app, me);
      await page.goto(`${app}/discover`);
      await see(page, "No Open Games Right Now");
      expect((await page.locator('.ios-rally[data-play="twice"]').count()) === 1, "no rally in the empty state");
      expect((await page.evaluate(() => document.querySelector(".ios-empty-court .ios-rally").getAnimations({ subtree: true }).length)) > 0, "the rally doesn't move");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.reload();
      await see(page, "No Open Games Right Now");
      expect((await page.evaluate(() => document.querySelector(".ios-empty-court .ios-rally").getAnimations({ subtree: true }).length)) === 0, "the rally moves with Reduce Motion on");
      await page.emulateMedia({ reducedMotion: "no-preference" });
    },
  },
  // ── 28 December: one look, Compete, and the one-page profile ──
  {
    name: "discover-kind-filter",
    about: "Discover's Friendly and Competitive filter shows only that kind, and All Games brings both back",
    async run({ page, fake, app }) {
      const me = person("Pat Player");
      const org = person("Orla Organiser");
      await seed(fake, {
        people: [me, org],
        games: [game(950, org, { is_competitive: false, venue: "Friendly Club" }), game(951, org, { is_competitive: true, venue: "Serious Club" })],
        game_players: [...players(950, org), ...players(951, org)],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/discover`);
      await see(page, "Friendly Club");
      await see(page, "Serious Club");
      await page.getByRole("button", { name: "All Games" }).click();
      await page.getByRole("menuitemradio", { name: "Competitive" }).click();
      await page.getByText("Friendly Club").waitFor({ state: "detached" });
      await see(page, "Serious Club");
      await page.locator(".ios-chip", { hasText: "Competitive" }).click();
      await page.getByRole("menuitemradio", { name: "Friendly" }).click();
      await page.getByText("Serious Club").waitFor({ state: "detached" });
      await see(page, "Friendly Club");
      await page.locator(".ios-chip", { hasText: "Friendly" }).click();
      await page.getByRole("menuitemradio", { name: "All Games" }).click();
      await see(page, "Serious Club");
    },
  },
  {
    name: "compete-tab",
    about: "Leagues, ladders and tournaments are one tap away in the tab bar; the old /leagues address still lands there",
    async run({ page, fake, app }) {
      const me = person("Pat Player");
      const starts = new Date().toISOString().slice(0, 10);
      await seed(fake, {
        people: [me],
        leagues: [{ id: 990, name: "Tuesday League", organiser_id: me.id, mode: "pairs", starts_on: starts, weeks: 4, status: "active", play_type: "competitive" }],
        ladders: [{ id: 991, name: "Club Ladder", organiser_id: me.id, mode: "individual", play_type: "friendly" }],
        tournaments: [{ id: 992, name: "Spring Open", organiser_id: me.id, venue_name: "House of Padel", starts_at: new Date(Date.now() + 5 * DAY).toISOString(), format: "knockout", max_pairs: 8, group_count: null, status: "entry", play_type: "competitive" }],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/`);
      await page.locator(".ios-tabbar").getByText("Compete").click();
      await page.waitForURL(/\/compete$/);
      for (const want of ["Tuesday League", "Club Ladder", "Spring Open", "Leaderboard"]) await see(page, want);
      await page.getByTestId("tournament-row").click();
      await page.waitForURL(/\/tournaments\/992$/);
      expect((await page.locator('.ios-tab[aria-current="page"]').innerText()).includes("Compete"), "Compete isn't the lit tab on a tournament");
      await page.goto(`${app}/leagues`);
      await page.waitForURL(/\/compete$/);
    },
  },
  {
    name: "home-join",
    about: "Joining from Home's list fills the last spot on the tap, and the join is saved",
    async run({ page, fake, app }) {
      const me = person("Pat Player");
      const org = person("Orla Organiser");
      const a = person("Ann Byrne");
      const b = person("Bob Casey");
      await seed(fake, {
        people: [me, org, a, b],
        games: [game(960, org, { is_competitive: false, venue: "Corner Club" })],
        game_players: players(960, org, a, b),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/`);
      await see(page, "Corner Club");
      await see(page, "1 open");
      await page.getByRole("button", { name: /Join/ }).first().click();
      await page.getByText("Full", { exact: true }).waitFor();
      let joined = false;
      for (let i = 0; i < 20 && !joined; i++) {
        joined = (await fake("/__dump?table=game_players")).some((r) => String(r.game_id) === "960" && r.user_id === me.id);
        if (!joined) await page.waitForTimeout(250);
      }
      expect(joined, "the join wasn't saved");
    },
  },
  {
    name: "profile-one-page",
    about: "My profile shows badges and my code without opening anything; someone else's has their badges but no code",
    async run({ page, fake, app }) {
      const me = person("Pat Player"), other = person("Ann Byrne");
      await seed(fake, { people: [me, other], connections: [{ requester_id: other.id, addressee_id: me.id, status: "accepted" }] });
      await logIn(page, app, me);
      await page.goto(`${app}/players/${me.id}`);
      await page.getByTestId("badge-wall").getByText("First Connection").waitFor();
      await page.getByTestId("my-code").locator("canvas:not(.invisible)").waitFor();
      await see(page, "Scan to add Pat Player");
      await page.getByRole("button", { name: "Edit Profile" }).click();
      await page.locator(".ios-sheet").waitFor();
      await page.goto(`${app}/players/${other.id}`);
      await page.getByTestId("badge-wall").waitFor();
      expect((await page.getByTestId("my-code").count()) === 0, "someone else's profile shows a code");
      expect(!(await page.getByTestId("badge-wall").innerText()).includes(" of "), "someone else's progress is showing");
    },
  },
  {
    name: "confirm-window-closed",
    about: "48 hours after a game, a score that isn't confirmed can't be entered: the page says why and offers no button",
    async run({ page, fake, app }) {
      const me = person("Pat Player");
      const ppl = ["Ann Byrne", "Bob Casey", "Cat Doyle"].map((n) => person(n));
      const four = [me, ...ppl];
      await seed(fake, {
        people: four,
        games: [game(970, ppl[0], { game_time: new Date(Date.now() - 4 * DAY).toISOString() })],
        game_players: players(970, ...four),
        match_results: [{ id: 9970, game_id: 970, submitted_by: ppl[0].id, status: "pending", counts_for_rating: true }],
        match_result_participants: four.map((p, i) => ({ result_id: 9970, user_id: p.id, team: i < 2 ? 1 : 2, confirmation: "pending" })),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/games/970`);
      await page.getByTestId("confirm-closed").waitFor();
      await see(page, "Not confirmed in time");
      expect((await page.getByRole("button", { name: "Enter Scores" }).count()) === 0, "Enter Scores is still offered after 48 hours");
    },
  },
  {
    name: "confirm-window-open",
    about: "Within 48 hours a player can still enter the score, and is told the deadline",
    async run({ page, fake, app }) {
      const me = person("Pat Player");
      const ppl = ["Ann Byrne", "Bob Casey", "Cat Doyle"].map((n) => person(n));
      const four = [me, ...ppl];
      await seed(fake, {
        people: four,
        games: [game(971, ppl[0], { game_time: new Date(Date.now() - 20 * 3600 * 1000).toISOString() })],
        game_players: players(971, ...four),
        match_results: [{ id: 9971, game_id: 971, submitted_by: ppl[0].id, status: "pending", counts_for_rating: true }],
        match_result_participants: four.map((p, i) => ({ result_id: 9971, user_id: p.id, team: i < 2 ? 1 : 2, confirmation: "pending" })),
      });
      await logIn(page, app, me);
      await page.goto(`${app}/games/971`);
      await see(page, "Confirm by");
      await page.getByRole("button", { name: "Enter Scores" }).waitFor();
    },
  },
  {
    name: "league-kind-tag",
    about: "A league says whether it's Friendly or Competitive",
    async run({ page, fake, app }) {
      const me = person("Pat Player");
      await seed(fake, {
        people: [me],
        leagues: [
          { id: 980, name: "Fun League", organiser_id: me.id, mode: "pairs", starts_on: new Date().toISOString().slice(0, 10), weeks: 4, status: "active", play_type: "friendly" },
          { id: 981, name: "Serious League", organiser_id: me.id, mode: "pairs", starts_on: new Date().toISOString().slice(0, 10), weeks: 4, status: "active", play_type: "competitive" },
        ],
      });
      await logIn(page, app, me);
      await page.goto(`${app}/leagues/980`);
      await see(page, "Fun League");
      await page.getByTestId("tag-friendly").waitFor();
      await page.goto(`${app}/leagues/981`);
      await see(page, "Serious League");
      await page.getByTestId("tag-competitive").waitFor();
      await page.goto(`${app}/leagues/new`);
      await page.getByRole("button", { name: "Competitive" }).click();
      await see(page, "A competitive league. Play its matches");
    },
  },

  {
    name: "founders-demo-off",
    about: "The founders' made-up DEMO numbers never appear in a normal build, even opened on this computer",
    async run({ page, fake, app }) {
      const me = person("Pat Player");
      await seed(fake, { people: [me] });
      await page.goto(`${app}/founders`);
      await see(page, "Private Area");
      await logIn(page, app, me);
      await page.goto(`${app}/founders`);
      await see(page, "Private Area");
      expect((await page.getByTestId("founders-demo").count()) === 0, "the DEMO label showed in a normal build");
      expect(!(await page.locator("main").innerText()).includes("DEMO"), "DEMO text showed in a normal build");
    },
  },
];

// The width of a JPEG, read from its header (for the photo-shrink test).
function jpegWidth(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return buf.readUInt16BE(i + 7);
    i += 2 + len;
  }
  return null;
}
