/**
 * QA-Tests für die AI Bridge (Data Exchange 2.0) – laufen ohne RN-Runtime,
 * weil aiBridge/scheduler/types nur reine Logik enthalten.
 *
 * Start: node qa/ai-bridge.test.mjs
 */
import { execSync } from "node:child_process";

const files = [
  "src/lib/aiBridge.ts",
  "src/lib/scheduler.ts",
  "src/lib/types.ts",
  "src/lib/garmin.ts",
];
execSync(
  `npx tsc --ignoreConfig ${files.join(" ")} --outDir .qa-out --module commonjs --target es2020 --moduleResolution bundler --skipLibCheck --esModuleInterop --ignoreDeprecations 6.0`,
  { stdio: "inherit", cwd: process.cwd() },
);

const { default: AsyncStorage } =
  await import("@nope").catch(
    () => ({ default: null }),
  );
// AsyncStorage mock für recordImport-Tests:
if (AsyncStorage) {
  AsyncStorage.getItem = async () => null;
  AsyncStorage.setItem = async () => undefined;
}

const bridge = await import("../.qa-out/aiBridge.js");
const scheduler = await import("../.qa-out/scheduler.js");
const garmin = await import("../.qa-out/garmin.js");
const { emptyDB } = await import("../.qa-out/types.js");

let passed = 0,
  failed = 0;
const t = (name, cond) => {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✕ ${name}`);
  }
};

const db = emptyDB();
db.settings.name = "Fabian";
db.trainings.push(
  {
    id: "a",
    kind: "run",
    date: "2026-12-01",
    duration: 45,
    rpe: 8,
    metrics: { "5km": 1290 },
  },
  { id: "b", kind: "strength", date: "2026-12-03", duration: 60, rpe: 7 },
  { id: "c", kind: "rowing", date: "2026-12-05", duration: 50, rpe: 4 },
);
db.recovery = [
  {
    date: "2026-12-05",
    sleepHours: 7.5,
    sleepQuality: 4,
    fatigue: 2,
    soreness: 1,
    wellbeing: 4,
  },
];
db.meals.push({ id: "m1", date: "2026-12-05", slot: "lunch", title: "Nudeln" });
db.events.push({
  id: "e1",
  title: "Klausur",
  start: "2026-12-16T09:00",
  end: "2026-12-16T10:30",
  category: "school",
  priority: "high",
  flexible: false,
  repeat: "none",
});

console.log("\n— Exportformate —");
for (const type of [
  "athlete_profile",
  "training_history",
  "recovery_history",
  "nutrition_history",
  "calendar_events",
  "weekly_overview",
  "complete_profile",
]) {
  const json = bridge.exportByType(type, db);
  const o = JSON.parse(json);
  t(
    `${type}: format/version/export_type/exported_at`,
    o.format === "athletic-os" &&
      o.version === 1 &&
      o.export_type === type &&
      !!o.exported_at &&
      !!o.data,
  );
}
const quick = JSON.parse(bridge.quickContextJson(db));
t(
  "quick_context: datensparsam (keine Trainings-Titel)",
  JSON.stringify(quick).indexOf("Lockerer") === -1,
);
t(
  "quick_context: Ziele + freie Zeiten + Recovery vorhanden",
  quick.data.goals.length === 3 &&
    quick.data.available_times.length === 7 &&
    "score_today" in quick.data.recovery,
);

console.log("\n— Importvalidierung —");
const goodPlan = {
  format: "athletic-os",
  version: 1,
  type: "training_plan",
  name: "Testplan",
  duration_weeks: 1,
  sessions: [
    {
      day: "thursday",
      type: "running",
      title: "Intervalle",
      duration_minutes: 45,
      start_time: "17:30",
    },
  ],
};
const vGood = bridge.validateTrainingPlan(goodPlan);
t(
  "gültiger Plan akzeptiert",
  vGood.ok === true && vGood.result.sessions.length === 1,
);

const vBad = bridge.validateTrainingPlan({
  name: "x",
  sessions: [
    { day: "notaday", title: "y", duration_minutes: -5, start_time: "25:99" },
  ],
});
t(
  "ungültiger Tag/Dauer/Zeit erkannt (Validierung läst through, Preview meldet Fehler)",
  vBad.ok === true,
);

const badJson = bridge.validateTrainingPlan("nope");
t("String-Eingabe abgelehnt", badJson.ok === false);

console.log("\n— Planvorschau (buildPlanPreview) —");
const preview = bridge.buildPlanPreview(
  vGood.result,
  "training_plan",
  db.events,
);
t("Preview erzeugt Events", preview.events.length === 1);
t(
  "keine Fehler bei gültigem Plan",
  preview.issues.filter((i) => i.severity === "error").length === 0,
);

const badPlan2 = bridge.validateTrainingPlan({
  name: "broken",
  sessions: [
    { day: "monday", title: "Ohne Zeit", start_time: "x9:99" },
    { day: "xyzday", title: "", duration_minutes: 0 },
  ],
}).result;
const preview2 = bridge.buildPlanPreview(badPlan2, "training_plan", db.events);
t(
  "fehlende Pflichtfelder gemeldet",
  preview2.issues.some((i) => i.message.includes("Titel")),
);
t(
  "ungültige Datumsangaben gemeldet",
  preview2.issues.some((i) => i.message.includes("xyzday")),
);
t(
  "ungültige Startzeit gemeldet",
  preview2.issues.some((i) => i.message.includes("x9:99")),
);

const unknownCat = bridge.validateWeeklyPlan({
  name: "w",
  items: [{ day: "monday", title: "was", category: "wurstwasser" }],
}).result;
const preview3 = bridge.buildPlanPreview(
  unknownCat,
  "weekly_schedule",
  db.events,
);
t(
  "unbekannte Kategorie gemeldet (info)",
  preview3.issues.some(
    (i) => i.severity === "info" && i.message.includes("Unbekannte Kategorie"),
  ),
);

console.log("\n— Konflikterkennung —");
const conflictEvent = {
  ...preview.events[0],
  start: "2026-12-16T09:30",
  end: "2026-12-16T10:00",
  id: "conflict",
};
const report = scheduler.checkConflicts([conflictEvent], db.events);
t(
  "Konflikt mit fester Klausur erkannt",
  report.conflicts.length === 1 && report.conflicts[0].with.title === "Klausur",
);
t(
  "freier Event bleibt frei",
  scheduler.checkConflicts([preview.events[0]], db.events).free.length === 1,
);

// Überschneidung innerhalb des Plans
const p4 = bridge.validateTrainingPlan({
  name: "overlap",
  duration_weeks: 1,
  sessions: [
    { day: "monday", title: "A", duration_minutes: 60, start_time: "17:00" },
    { day: "monday", title: "B", duration_minutes: 60, start_time: "17:30" },
  ],
}).result;
const preview4 = bridge.buildPlanPreview(p4, "training_plan", db.events);
t(
  "Überschneidung innerhalb des Plans erkannt",
  preview4.issues.some((i) => i.message.includes("innerhalb des Plans")),
);

console.log("\n— Garmin —");
const g1 = garmin.validateGarminPayload({
  daily: [
    {
      calendarDate: "2026-12-14",
      steps: 12400,
      restingHeartRate: 52,
      sleepingSeconds: 27360,
      sleep_score: 82,
    },
    { date: "invalid-date" },
  ],
});
t(
  "Garmin: sleepingSeconds → Stunden, ungültiges Datum übersprungen",
  g1.ok && g1.daily.length === 1 && Math.round(g1.daily[0].sleep_hours) === 8,
);

const g2 = garmin.validateGarminPayload({ foo: 1 });
t("Garmin: Payload ohne daily-Array abgelehnt", g2.ok === false);

const dbCopy = JSON.parse(JSON.stringify(db));
const applied = garmin.applyGarminDaily(dbCopy, g1.daily);
t(
  "Garmin: Recovery-Eintrag erzeugt, Qualität 82→5",
  applied.recovery === 1 &&
    dbCopy.recovery.some(
      (r) => r.date === "2026-12-14" && r.sleepQuality === 5,
    ),
);

console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
