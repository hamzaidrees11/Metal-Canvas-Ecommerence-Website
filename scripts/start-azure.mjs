// Generic production launcher (PostgreSQL migrations + one-time seed + Next.js server).
import { execSync } from "node:child_process";

execSync("node scripts/heroku-release.mjs", { stdio: "inherit" });
await import("./start-heroku.mjs");
