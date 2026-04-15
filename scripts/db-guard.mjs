/**
 * Safety guard for destructive Drizzle commands (push, migrate).
 * Blocks execution against the production DATABASE_URL unless explicitly overridden.
 *
 * Usage:  node scripts/db-guard.mjs && drizzle-kit push
 * Override: ALLOW_DB_PUSH=true npm run db:push
 */

import "dotenv/config";

const url = process.env.DATABASE_URL;

if (!url) {
  console.error("\x1b[31m✗ DATABASE_URL is not set. Aborting.\x1b[0m");
  process.exit(1);
}

// Extract host for display (hide password)
let host;
try {
  const parsed = new URL(url);
  host = parsed.host;
} catch {
  host = "(unparseable)";
}

// Known production hosts — add yours here
const PRODUCTION_HOSTS = [
  "gondola.proxy.rlwy.net",       // Railway production
  // Add future prod hosts here
];

const isProd = PRODUCTION_HOSTS.some((h) => host.includes(h));

console.log("");
console.log(`  Target database: \x1b[36m${host}\x1b[0m`);
console.log(`  Environment:     ${isProd ? "\x1b[31mPRODUCTION\x1b[0m" : "\x1b[32mDEVELOPMENT\x1b[0m"}`);
console.log("");

if (isProd && process.env.ALLOW_DB_PUSH !== "true") {
  console.error("\x1b[31m✗ BLOCKED: You are about to run a destructive DB command against PRODUCTION.\x1b[0m");
  console.error("\x1b[31m  If you really mean it, run with:  ALLOW_DB_PUSH=true npm run db:push\x1b[0m");
  console.error("");
  process.exit(1);
}

if (isProd) {
  console.warn("\x1b[33m⚠ WARNING: Running against PRODUCTION with ALLOW_DB_PUSH=true\x1b[0m");
  console.warn("");
}
