// Runs every migration check in tests/sql in an in-memory Postgres. Never
// touches the live database. Run: npm run test:sql
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
let failed = 0;
for (const f of readdirSync(dir).filter((f) => f.endsWith("-check.mjs")).sort()) {
  console.log(`\n── ${f}`);
  const r = spawnSync(process.execPath, [path.join(dir, f)], { stdio: "inherit" });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\n${failed} check file(s) FAILED` : "\nAll SQL checks passed");
process.exit(failed ? 1 : 0);
