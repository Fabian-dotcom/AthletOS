/**
 * Garmin-Import – Struktur & Schnittstelle.
 *
 * Realität: Der offizielle Garmin Connect OAuth-Flow erfordert einen Server
 * (Client-Secret darf nicht in die App). Diese Datei definiert deshalb das
 * Datenschema + einen robusten Offline-Import: Garmin-Daten können als
 * athletic-os JSON (oder Garmin Daily-Summary-Export) eingefügt werden und
 * werden in Recovery/Schlaf übernommen. Sobald ein Supabase-Backend mit
 * Garmin OAuth existiert, kann `fetchFromGarminConnect` implementiert werden,
 * ohne die UI zu ändern.
 *
 * Importiert werden: Schritte, Ruhepuls, Schlaf (Dauer/Qualität).
 * Automatischer Sync (1× pro Tag beim App-Start) greift auf den lokal
 * gecachten letzten Import zu – ohne Internet funktioniert der letzte Stand.
 */
import { AthleteDB, SleepRecord } from './types';
import { iso, addDays, parseISO } from './date';

export interface GarminDaily {
  date: string;              // ISO
  steps?: number;
  restingHeartRate?: number;
  sleep_hours?: number;
  sleep_score?: number;      // Garmin Sleep Score 0–100 → Qualität 1–5
}

export interface GarminImportPayload {
  format: string;
  version: number;
  type: 'garmin_daily';
  daily: GarminDaily[];
}

export const GARMIN_CACHE_KEY = 'athleticos.garmin.last.v1';

export function validateGarminPayload(raw: unknown): { ok: boolean; error?: string; daily?: GarminDaily[] } {
  if (typeof raw !== 'object' || raw === null) return { ok: false, error: 'Kein JSON-Objekt.' };
  const o = raw as Record<string, unknown>;
  const list = Array.isArray(o.daily) ? o.daily : Array.isArray(o) ? o : null;
  if (!list) return { ok: false, error: 'Kein "daily"-Array gefunden.' };
  const daily: GarminDaily[] = [];
  for (const d of list) {
    if (!d || typeof d !== 'object') continue;
    const dobj = d as Record<string, unknown>;
    const date = dobj.date ?? dobj.calendarDate ?? dobj.day;
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    daily.push({
      date,
      steps: typeof dobj.steps === 'number' ? dobj.steps : undefined,
      restingHeartRate: typeof dobj.restingHeartRate === 'number' ? dobj.restingHeartRate
        : typeof dobj.resting_hr === 'number' ? dobj.resting_hr : undefined,
      sleep_hours: typeof dobj.sleep_hours === 'number' ? dobj.sleep_hours
        : typeof dobj.sleepingSeconds === 'number' ? dobj.sleepingSeconds / 3600 : undefined,
      sleep_score: typeof dobj.sleep_score === 'number' ? dobj.sleep_score : undefined,
    });
  }
  if (!daily.length) return { ok: false, error: 'Keine gültigen Tageseinträge (ISO-Datum erforderlich).' };
  return { ok: true, daily };
}

function sleepScoreToQuality(score?: number): number | undefined {
  if (score === undefined) return undefined;
  // 0–100 → 1–5
  return Math.min(5, Math.max(1, Math.round(score / 20 + 0.5)));
}

/** Übernimmt Garmin-Tage in sleep + recovery. Additiv: bestehende Werte werden nur ergänzt. */
export function applyGarminDaily(db: AthleteDB, daily: GarminDaily[]): { sleep: number; recovery: number } {
  let sleepAdded = 0, recoveryAdded = 0;
  for (const g of daily) {
    const existingSleep = db.sleep.find(s => s.date === g.date);
    if (!existingSleep && g.sleep_hours) {
      const rec: SleepRecord = {
        id: `garmin-${g.date}`,
        date: g.date,
        bedTime: undefined,
        wakeTime: undefined,
        quality: sleepScoreToQuality(g.sleep_score),
      };
      db.sleep.push(rec);
      sleepAdded++;
    }
    if (g.sleep_hours || g.restingHeartRate !== undefined || g.steps !== undefined) {
      const recList = (db.recovery ??= []);
      const ex = recList.find(r => r.date === g.date);
      if (!ex) {
        recList.push({
          date: g.date,
          sleepHours: g.sleep_hours ? Math.round(g.sleep_hours * 10) / 10 : undefined,
          sleepQuality: sleepScoreToQuality(g.sleep_score),
          // Müdigkeit/Muskelkater bleiben manuell – Garmin liefert die nicht
        });
        recoveryAdded++;
      } else {
        if (g.sleep_hours && !ex.sleepHours) ex.sleepHours = Math.round(g.sleep_hours * 10) / 10;
        if (g.sleep_score !== undefined && !ex.sleepQuality) ex.sleepQuality = sleepScoreToQuality(g.sleep_score);
      }
    }
  }
  return { sleep: sleepAdded, recovery: recoveryAdded };
}

/* ---------- Cache für täglichen Auto-Sync ---------- */

export async function cacheGarmin(daily: GarminDaily[]): Promise<void> {
  const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
  await AsyncStorage.setItem(GARMIN_CACHE_KEY, JSON.stringify({
    fetched_at: new Date().toISOString(),
    daily: daily.slice(-30),
  }));
}

export async function cachedGarmin(): Promise<{ fetched_at: string; daily: GarminDaily[] } | null> {
  const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
  try {
    const raw = await AsyncStorage.getItem(GARMIN_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

/**
 * Hooks für die echte Garmin-Verbindung (Phase: Supabase Edge Functions).
 * Der OAuth-Code-Flow + Access-Token-Austausch muss serverseitig laufen.
 * Diese Funktion bleibt absichtlich unimplementiert ( Integrationsschnittstelle).
 */
export async function fetchFromGarminConnect(_token: string): Promise<GarminDaily[]> {
  throw new Error(
    'Garmin Connect OAuth benötigt ein Backend (Supabase Edge Function). ' +
    'Bis dahin: Garmin-Daten als JSON in "Garmin-Daten importieren" einfügen.',
  );
}
