// Builds the app for the screen tests: pointing at the stand-in database on
// this computer, with analytics and error reporting switched off. Never deploy
// this build; Vercel always makes its own from the real settings.

import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// APP_ROOT lets these tests run against another copy of the app (another branch).
const root = process.env.APP_ROOT ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..");
// Type files Next.js generated for a different branch can name pages that don't
// exist here and fail the build. They're rebuilt every time, so clear them.
for (const dir of [".next/types", ".next/dev/types"]) rmSync(join(root, dir), { recursive: true, force: true });

const result = spawnSync("npx", ["next", "build"], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3199",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-key-for-screen-tests",
    NEXT_PUBLIC_POSTHOG_KEY: "",
    NEXT_PUBLIC_SENTRY_DSN: "",
    // Keeps a copy of tracked events on the page so tests can check them.
    NEXT_PUBLIC_ANALYTICS_DEBUG: "1",
    SENTRY_AUTH_TOKEN: "",
  },
});
process.exit(result.status ?? 1);
