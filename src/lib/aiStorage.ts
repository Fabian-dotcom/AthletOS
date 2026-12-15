/**
 * aiStorage – Persistenz für Importhistorie & Planversionen.
 * Aus aiBridge.ts ausgelagert, damit aiBridge rein logikbasiert bleibt
 * (ohne AsyncStorage-Import) und die QA-Tests ohne RN-Mocks laufen.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface ImportRecord {
  id: string;
  /** ISO datetime */
  imported_at: string;
  plan_type: 'training_plan' | 'meal_plan' | 'weekly_schedule';
  plan_name: string;
  items_imported: number;
  conflicts_detected: number;
  status: 'imported' | 'partial' | 'discarded';
  /** Roh-JSON des Plans (für Re-Import/Anzeige) */
  raw?: string;
}

export interface PlanVersion {
  id: string;
  plan_type: ImportRecord['plan_type'];
  name: string;
  /** ISO datetime */
  created_at: string;
  raw: string;
}

const HISTORY_KEY = 'athleticos.ai.imports.v1';
const VERSIONS_KEY = 'athleticos.ai.planversions.v1';

async function readList<T>(key: string): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch { return []; }
}

async function writeList<T>(key: string, list: T[]): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(list));
}

export const getImportHistory = () => readList<ImportRecord>(HISTORY_KEY);
export const getPlanVersions = () => readList<PlanVersion>(VERSIONS_KEY);

/**
 * Speichert einen Import (Historie) und versioniert den Plan.
 * Dedup: identischer Plan-Hash innerhalb 24 h → Status "discarded".
 */
export async function recordImport(rec: Omit<ImportRecord, 'id' | 'imported_at'>, rawPlan: string): Promise<ImportRecord> {
  const history = await getImportHistory();
  const now = Date.now();
  const hash = rawPlan.replace(/\s/g, '');
  const dup = history.find(h =>
    (h.raw ?? '').replace(/\s/g, '') === hash && now - new Date(h.imported_at).getTime() < 864e5);
  const record: ImportRecord = {
    ...rec,
    id: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    imported_at: new Date().toISOString(),
    status: dup ? 'discarded' : rec.status,
  };
  await writeList(HISTORY_KEY, [record, ...history].slice(0, 100));

  // Versionierung: alte Pläne bleiben erhalten
  if (!dup) {
    const versions = await getPlanVersions();
    versions.unshift({
      id: record.id,
      plan_type: rec.plan_type,
      name: rec.plan_name,
      created_at: record.imported_at,
      raw: rawPlan,
    });
    await writeList(VERSIONS_KEY, versions.slice(0, 50));
  }
  return record;
}
