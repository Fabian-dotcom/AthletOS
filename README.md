# ATHLETIC OS

Persönliches Athleten- & Life-Planner-Betriebssystem – Sport, Schule, Ernährung,
Schlaf und Projekte in einer offline-fähigen Android/iOS-App.

React Native + Expo + TypeScript + Expo Router. Vollständig deutsch.
Aktuelle Version: siehe `src/lib/version.ts` (wird in den Einstellungen angezeigt;
pro Patch die Patch-Nummer erhöhen).

## Struktur

```
app/
  _layout.tsx           Root-Stack (lädt den Store)
  (tabs)/               Bottom-Navigation: Heute, Kalender, Training, Statistik, Profil
  ai-coach.tsx          AI Bridge: Export/Import, Quick Export, Garmin, Historie
  recovery.tsx          Recovery Center (Check-in, Erholungsscore)
  plan-studio.tsx       Älteres Plan Studio (Import/Export)
qa/
  ai-bridge.test.mjs    Logik-Tests (node qa/ai-bridge.test.mjs)
```

## Versionsnummer

`src/lib/version.ts` ist die Single Source of Truth. Mit jedem Patch `patch +1`
(und bei Bedarf major/minor). Zusätzlich `version` in `app.json` und
`package.json` gleich mitziehen. Anzeige: Profil → unten „ATHLETIC OS vX.Y.Z“.

## Schnellstart

```bash
npm install
npx expo start
```

Dann mit **Expo Go** auf dem Smartphone den QR-Code scannen (Android) oder
`npx expo start --android` bei angeschlossenem Gerät/Emulator.

### Eigene APK bauen (Phase 3)

```bash
npm install -g eas-cli
eas login
eas build --profile preview --platform android   # erzeugt installierbare APK
```

---

# AI COACH & DATA EXCHANGE

Der AI Coach (Profil → „🤖 AI Coach“) ist die Schnittstelle zwischen
ATHLETIC OS und externen KI-Assistenten (z. B. ChatGPT).

## Austauschformat athletic-os v1

Jeder Export ist ein JSON-Objekt mit:

```json
{
  "format": "athletic-os",
  "version": 1,
  "export_type": "training_history",
  "exported_at": "2026-12-15T20:00:00.000Z",
  "data": { }
}
```

### Export-Typen (App → KI)

| export_type | Inhalt |
|---|---|
| `athlete_profile` | Name, Schlafzeiten, Ziele (Training/Projekte/Schlaf) |
| `training_history` | Letzte 60 Einheiten (Art, Dauer, Distanz, RPE, Kennzahlen) + 5-km-PB |
| `recovery_history` | Check-ins der letzten 30 Tage inkl. berechnetem Score |
| `nutrition_history` | Mahlzeiten der letzten 14 Tage |
| `calendar_events` | Termine der nächsten 14 Tage (mit flexible-Flag) |
| `weekly_overview` | Wochenbelastung, Aufgaben, Recovery heute, Warnungen |
| `complete_profile` | Alle oben genannten (nur auf explizite Auswahl) |

Jeder Export wird im AI Coach einzeln ausgewählt – nichts wird ungefragt
gesendet. Der Share-Sheet-Export erfolgt erst nach Bestätigung.

### Quick Export: „Kontext für ChatGPT“

`export_type: "quick_context"` – datensparsame Zusammenfassung:

- Aktuelle Ziele
- Trainingssumme (14 Tage, Anzahl/Minuten/harte Einheiten, 5-km-PB)
- Wochenbelastung vs. Ziel
- Recovery (Score heute, Ø Schlaf 7 Tage)
- Verfügbare Trainingszeiten pro Wochentag (freie Stunden, grob geschätzt)
- Feste Verpflichtungen (nur Titel + Tag)

Bewusst **keine** Trainingsnotizen, Orte oder Beschreibungen.

### Import-Typen (KI → App)

| type | Struktur |
|---|---|
| `training_plan` | `sessions[]`: `day` (monday–sunday, deutsch oder ISO-Datum), `type` (running/strength/rowing/sprint), `title` (Pflicht), `duration_minutes`, `intensity`, `start_time`, `description` |
| `meal_plan` | `meals[]`: `day`, `slot` (breakfast/lunch/dinner/snack), `title` (Pflicht), `notes` |
| `weekly_schedule` | `items[]`: `day`, `start_time`, `duration_minutes`, `title` (Pflicht), `category`, `flexible`, `optional` |

Import-Regeln:

1. **Vorschau-Pflicht** – vor dem Übernehmen werden alle Termine angezeigt,
   inkl. Konflikten, fehlenden Pflichtfeldern, unbekannten Kategorien,
   ungültigen Datumsangaben (`buildPlanPreview` in aiBridge.ts).
2. **Keine Überschreibung** – bestehende Termine bleiben unberührt; Konflikte
   werden einzeln angezeigt und nur mit Zustimmung übernommen.
3. **Einzelbearbeitung** – jeder Termin ist in der Vorschau antippbar
   (Titel, Startzeit, Dauer).
4. **Importhistorie** – jeder Import wird mit Datum, Typ, Name, Anzahl,
   Konflikten und Status gespeichert; identischer Plan innerhalb 24 h wird
   als Duplikat verworfen (`status: "discarded"`).
5. **Planversionierung** – jeder Import erzeugt eine Version („Laufplan
   Januar/Februar/…“); alte Versionen werden nie automatisch gelöscht und
   können per Tipp erneut in den Import geladen werden.

## Garmin-Import

`src/lib/garmin.ts` – Schema für Tagesdaten (Schritte, Ruhepuls, Schlaf):

```json
{
  "format": "athletic-os",
  "version": 1,
  "type": "garmin_daily",
  "daily": [
    { "date": "2026-12-14", "steps": 12400, "restingHeartRate": 52,
      "sleep_hours": 7.6, "sleep_score": 82 }
  ]
}
```

- Auch Garmin-Originalfelder werden akzeptiert (`calendarDate`,
  `resting_hr`, `sleepingSeconds`).
- `sleep_score` (0–100) wird auf Schlafqualität 1–5 gemappt.
- Übernahme ist additiv: existierende Einträge werden nicht überschrieben.
- Letzter Import wird gecacht (30 Tage) und beim Öffnen des AI Coach
  angezeigt – funktioniert offline.
- Echter Live-Sync (`fetchFromGarminConnect`) benötigt Garmin-OAuth auf
  einem Backend (Supabase Edge Function); die Schnittstelle ist vorbereitet.

## QA

```bash
node qa/ai-bridge.test.mjs
```

Testet: alle 7 Exportformate (Envelope-Struktur), Quick-Context-
Datensparsamkeit, Importvalidierung (Pflichtfelder, Tage, Zeiten),
buildPlanPreview, Konflikt-/Überschneidungserkennung, Garmin-Payload-
Validierung und Übernahme. Stand: 24/24 bestanden.

## Architektur

```
app/                    Expo Router Screens (5 Bottom-Tabs, deutsch)
  _layout.tsx           Tab-Navigation (Heute, Kalender, Training, Statistik, Profil)
  index.tsx             Dashboard mit Tagesfortschritt + „Tag neu planen“
  calendar.tsx          Terminverwaltung, Tag-/Wochenansicht, fest vs. flexibel
  training.tsx          Laufen, Kraft, Rudern, Sprinten + Historie + PBs
  stats.tsx             Diagramme (SVG): Trainingsminuten, Wochen, 5-km-Verlauf, Schlaf
  profile.tsx           Schlaf, Ernährung, Aufgaben, Ziele & Einstellungen
  plan-studio.tsx       AI Bridge: Plan-Import (JSON prüfen → Vorschau → übernehmen) + Exporte
  recovery.tsx          Tägliches Check-in mit Erholungsscore und 7-Tage-Verlauf
src/
  theme/tokens.ts       Design-System: Farben (Strava-Orange auf OLED-Schwarz), Typo, Radien
  lib/types.ts          Datenmodell (versionierte DB, Kategorien, Sportarten, Recovery)
  lib/store.ts          Offline-First Persistenz (AsyncStorage) + CRUD + Bulk-Import + useDB()
  lib/date.ts           Datums-/Zeithelfer
  lib/scheduler.ts      Umplanung, Belastungswarnung, Konfliktprüfung (checkConflicts)
  lib/aiBridge.ts       ATHLETIC OS Austauschformat v1: Validierung, Plan→Events/Meals, Exporte
  lib/recovery.ts       Erholungsscore (Schlaf, Müdigkeit, Muskelkater, Belastung)
  components/           UI-Bibliothek (Cards, Buttons, Pills, Charts, Icons)
  components/saniStyle.tsx  SaniAlarmPlaner-Layoutmuster: StatTile, NextCard, BlockRow (.blk), Banner, ScoreBar
```

## Design

- Dunkles OLED-freundliches Design (`#0A0B0D`) mit Karten auf `#141619`
- Strava-Orange (`#FC5200`) als einziger Akzent, Kategoriefarben pro Sportart/Schule/Projekt
- Große Zahlen, klare Typo-Hierarchie, abgerundete Karten, einhandbedienbar
- Bottom-Tabs mit SVG-Icons (keine externen Icon-Pakete)

## Offline-First

Alle Daten liegen lokal in AsyncStorage (versioniert, `normalize()`-Migration
wie im SaniAlarmPlaner). Die App funktioniert komplett ohne Internet.
Eine spätere Supabase-Sync-Schicht kann an `src/lib/store.ts` angedockt werden,
ohne die UI anzupassen.

## Roadmap

- [x] Phase 1: Designsystem, Navigation, Dashboard
- [x] Phase 2: Kalender, Termine (fest/flexibel), Wochenansicht
- [x] Phase 3: Trainingsmodul, Ernährung, Schlaf, Aufgaben
- [x] Diagramme & Statistiken
- [x] AI Bridge (athletic-os JSON v1) + Plan Studio (Import/Export/Validierung)
- [x] Smart Scheduler (Konfliktprüfung für Plan-Imports)
- [x] Recovery Center (Check-in, Erholungsscore, Empfehlungen)
- [x] Dashboard im SaniAlarmPlaner-Layout (Stat-Kacheln, Hero-Card, Banner, .blk-Zeilen)
- [ ] Phase 4: Supabase Auth + Cloud-Sync
- [ ] Phase 5: Google Calendar API (bidirektional, OAuth via Edge Functions)
- [ ] Phase 6: Benachrichtigungen (expo-notifications), KI-Assistent
- [ ] Android-Widgets (Nothing Phone)

## Verwandtes Projekt

`../SaniAlarmPlaner` – der alte Dienstplaner (Web/Kotlin). Strukturen, die hier
weiterleben: versionierte DB mit Legacy-Import & Migration, Kategoriefarben,
Fairness-/Belastungslogik (now `loadWarning`), Offline-First-Ansatz.

## SaniAlarmPlaner-Layout

Das Layout wurde explizit übernommen (`src/components/saniStyle.tsx`), nur in
dunkel übersetzt:

| SaniAlarmPlaner (Web) | ATHLETIC OS |
|---|---|
| `.stat` Kachel-Grid (4er) | `StatTile` im 4er-Row |
| `.next` Hero-Karte (Mein nächster Dienst) | `NextCard` (Mein nächster Termin / Recovery) |
| `.eyebrow` Versal-Zeilen | `Eyebrow` |
| `.blk` Icon-Zeilen | `BlockRow` |
| `.panic-banner` / `.alert` | `Banner` (warn/info/danger) |
| `.seg` Segmented Control | Tag/Wochen-Switch im Kalender |
| `.track`/`.fill` Fortschrittsbalken | `ScoreBar` |

## AI Bridge – Austausch mit ChatGPT

**Export (App → ChatGPT):** Plan Studio → „Profil & Ziele exportieren“ →
JSON teilen. Formate: `exportProfile`, `exportTrainingHistory`, `exportCalendar`.

**Import (ChatGPT → App):** Plan Studio → JSON einfügen → „Plan prüfen“ →
Vorschau mit Konfliktbericht → „Übernehmen“. Unterstützte Typen:

- `training_plan` (`sessions[]` mit `day`, `type`, `duration_minutes`, …)
- `meal_plan` (`meals[]` mit `day`, `slot`, `title`)
- `weekly_schedule` (`items[]` mit `day`, `start_time`, `flexible`, `optional`)

Regeln: Import ist **additiv**, validiert (`validateTrainingPlan` usw.) und
prüt Konflikte gegen den Kalender (`checkConflicts`) – bestehende Termine
werden nie ungefragt überschrieben.
