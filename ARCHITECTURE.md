# ARCHITECTURE

## Grundaufbau

```
app/
  _layout.tsx           Root-Stack (lädt Store, registriert Persistenz-Flush)
  (tabs)/               Bottom-Navigation (Expo Router Group)
    index.tsx           Dashboard (Heute)
    calendar.tsx        Kalender
    training.tsx        Training
    stats.tsx           Statistik
    profile.tsx         Profil (Einstellungen + Version)
  ai-coach.tsx          AI Bridge: Export/Import, Quick Export, Garmin, Historie
  recovery.tsx          Recovery Center
  plan-studio.tsx       Plan-Import (älter, wird von ai-coach abgelöst)
src/
  theme/tokens.ts       Design-Tokens (SaniAlarmPlaner-Layout, dunkel übersetzt)
  lib/
    types.ts            Datenmodell + DB_VERSION + DB_KEY
    store.ts            Reaktiver Store (immutable mutate, AsyncStorage, Backup, Migration)
    date.ts             Datums-/Zeithelfer
    scheduler.ts        Umplanung, Belastungswarnung, Konflikterkennung
    aiBridge.ts         athletic-os Format: Validierung, Plan→Events/Meals, Exporte
    aiStorage.ts        Persistenz für Importhistorie & Planversionen (AsyncStorage)
    recovery.ts         Erholungsscore (zentrale Formel)
    garmin.ts           Garmin-Tagesdaten-Schema + Übernahme + Cache
    version.ts          APP_VERSION (Single Source of Truth)
  components/           UI-Bibliothek (ui, saniStyle, charts, icons)
qa/                     Test-Skripte (npm run test)
```

## Store-Reaktivität (wichtig!)

`store.ts` arbeitet **immutable**: `mutate()` erzeugt einen Snapshot (Shadow-Copy
mit neuen Array-/Objekt-Referenzen), lässt die Mutation darauf laufen und ersetzt
`db`. Dadurch liefert `useDB()` (via `useSyncExternalStore`) nach jeder Änderung
eine **neue Referenz** – Re-Renders und `useMemo`-Invalidierung funktionieren
zuverlässig. Regressionstest: `qa/store-reactivity.test.mjs`.

Faustregel: **Niemals** direkt auf `db.events.push(...)` & Co. arbeiten – immer
über die Store-Funktionen (`addEvent`, `upsertSleep`, …).

## Persistenz

- Debounce 300 ms; `flushStore()` schreibt sofort
- `registerPersistence()` hängt an `AppState`: bei `background`/`inactive` wird geflusht
- Defektes JSON → Rohdaten werden unter `athleticos.db.v1.broken` gesichert, dann startet die App mit leerer DB (kein stiller Datenverlust, Backup bleibt rettbar)
- `normalize()` ergänzt fehlende Felder, inklusive `recovery`
- `migrate()` ist das Gerüst für Schema-Migrationen (v(n-1) → v(n) pro Stufe)

## Versionierung

`src/lib/version.ts` = Single Source of Truth. Pro Patch `patch +1`, zusätzlich
`version` in `app.json` und `package.json` synchron erhöhen. Anzeige: Profil
unten („ATHLETIC OS vX.Y.Z“).

## QA

```
npm run typecheck   # tsc --noEmit
npm run test        # ai-bridge Tests + Encoding-Check
node qa/store-reactivity.test.mjs   # Store-Reaktivität (immutable snapshots)
```

## Offen (bewusst nicht simuliert)

- Supabase (Auth, RLS), Google Calendar OAuth → brauchen Backend, Geheimnisse nie in die App
- Garmin-Live-Sync → offizieller Weg über Garmin-Entwicklerprogramm oder Health Connect; `fetchFromGarminConnect()` wirft absichtlich
- Benachrichtigungen (expo-notifications) → Einstellungen vorhanden, Modul fehlt
- Wiederkehrende Termine & Stundenplan in Scheduler/`freeGaps` → Voraussetzung für den Wochenplaner
