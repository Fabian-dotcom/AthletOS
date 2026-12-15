// Prüft, ob noch Mojibake-Sequenzen (Ã..\u0080-\u00BF bzw. â\u20ac..) im Code stecken.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = [
  "src/lib/aiBridge.ts", "src/lib/scheduler.ts", "src/lib/recovery.ts",
  "src/lib/garmin.ts", "src/lib/date.ts", "src/lib/store.ts", "src/lib/types.ts",
  "src/components/saniStyle.tsx", "src/components/ui.tsx", "src/components/charts.tsx",
  "app/_layout.tsx", "app/ai-coach.tsx", "app/recovery.tsx", "app/plan-studio.tsx",
  "app/(tabs)/index.tsx", "app/(tabs)/profile.tsx", "app/(tabs)/calendar.tsx",
  "app/(tabs)/training.tsx", "app/(tabs)/stats.tsx", "README.md",
];

const BAD = /[\u00C3][\u0080-\u00BF\u0152\u0153\u0178\u2013\u2014\u2018\u2019\u201A\u201C\u201D\u201E\u2026]|[\u00E2][\u20AC\u201A]/;
let hits = 0;
for (const f of files) {
  let src;
  try { src = readFileSync(join(root, f), "utf8"); } catch { continue; }
  const idx = src.search(BAD);
  if (idx >= 0) {
    hits++;
    console.log("MOJIBAKE:", f, JSON.stringify(src.slice(Math.max(0, idx - 25), idx + 35)));
  }
}
console.log(hits === 0 ? "OK: keine Mojibake-Sequenzen" : hits + " Dateien betroffen");
process.exit(hits ? 1 : 0);
