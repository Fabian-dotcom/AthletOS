// Encoding-Fix: ersetzt double-encoded UTF-8 Sequenzen (regex-basiert).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  'src/lib/aiBridge.ts', 'src/lib/scheduler.ts', 'src/lib/recovery.ts',
  'src/lib/garmin.ts', 'src/lib/date.ts', 'src/lib/store.ts', 'src/lib/types.ts',
  'src/lib/repeats.ts', 'src/lib/mobility.ts', 'src/lib/sleepCoach.ts',
  'src/lib/notifications.ts', 'src/lib/aiStorage.ts', 'src/lib/version.ts',
  'src/components/saniStyle.tsx', 'src/components/ui.tsx', 'src/components/charts.tsx',
  'app/_layout.tsx', 'app/ai-coach.tsx', 'app/recovery.tsx', 'app/plan-studio.tsx',
  'app/progress.tsx', 'app/strength.tsx', 'app/nutrition.tsx', 'app/timetable.tsx',
  'app/(tabs)/index.tsx', 'app/(tabs)/profile.tsx',
  'app/(tabs)/calendar.tsx', 'app/(tabs)/training.tsx', 'app/(tabs)/stats.tsx',
];

const REPL = [
  [/Ã¼/g, 'ü'], [/Ãœ/g, 'Ü'], [/Ã¶/g, 'ö'], [/Ã–/g, 'Ö'],
  [/Ã¤/g, 'ä'], [/Ã„/g, 'Ä'], [/ÃŸ/g, 'ß'],
  [/â€“/g, '–'], [/â€ž/g, '„'], [/â€œ/g, '“'], [/â€”/g, '—'],
  [/â€™/g, '’'], [/â€˜/g, '‘'], [/â€¦/g, '…'], [/â‚¬/g, '€'],
  [/â†’/g, '→'],
];

for (const f of files) {
  const p = join(root, f);
  let src;
  try { src = readFileSync(p, 'utf8'); } catch { console.log('MISSING:', f); continue; }
  let out = src;
  for (const [re, rep] of REPL) out = out.replace(re, rep);
  if (out !== src) {
    writeFileSync(p, out, 'utf8');
    console.log('FIXED:', f);
  } else {
    console.log('ok:   ', f);
  }
}
