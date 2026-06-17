// Deterministically reproduce the *persistence* half of redwoodjs/sdk#1231.
//
// On a cold boot, @cloudflare/vite-plugin's export-types probe can prebundle
// rwsdk's use-client vendor barrel WHILE IT IS STILL THE EMPTY PLACEHOLDER
// (before the directive scan writes its real contents). Because Vite's
// getConfigHash does NOT cover the barrel's contents, that empty prebundle is
// then reused on every subsequent boot ("Hash is consistent. Skipping.") — the
// dev server keeps crashing identically until node_modules/.vite is deleted.
//
// Winning that cold-boot race on demand is timing-dependent. This script
// isolates the *durable* defect instead: it empties the ALREADY-BUILT barrel
// prebundle WITHOUT touching the optimizer metadata/hash. The next `npm run dev`
// reuses the stale (now-empty) prebundle instead of re-optimizing — exactly what
// getConfigHash failing to cover the barrel causes — and the boot crashes.
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const VITE_DIR = "node_modules/.vite";
const BARREL = "rwsdk___vendor_client_barrel.js";

if (!existsSync(VITE_DIR)) {
  console.error(
    `No ${VITE_DIR}. Run \`npm run dev\` once first (open http://localhost:5173/, then Ctrl-C) so Vite builds the prebundle.`,
  );
  process.exit(1);
}

let emptied = 0;
for (const env of readdirSync(VITE_DIR)) {
  const file = join(VITE_DIR, env, BARREL);
  if (existsSync(file)) {
    writeFileSync(file, "export default {};\n");
    console.log(`emptied ${file}`);
    emptied++;
  }
}

if (emptied === 0) {
  console.error(
    `No ${BARREL} found under ${VITE_DIR}. Run \`npm run dev\` once first (and load the page) so the barrel is prebundled.`,
  );
  process.exit(1);
}

console.log(
  `\nPoisoned ${emptied} barrel prebundle(s) (optimizer hash left untouched).\n` +
    `Now run \`npm run dev\` — it crashes with\n` +
    `  TypeError: Cannot read properties of undefined (reading 'ClientWidget')\n` +
    `instead of re-optimizing, because getConfigHash doesn't cover the barrel.`,
);
