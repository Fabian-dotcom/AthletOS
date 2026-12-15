/**
 * Recovery Center – tägliche Erholungslogik.
 * Kein medizinisches Tool: praktische Belastungssteuerung aus
 * Schlaf, Müdigkeit, Muskelkater, Wohlbefinden + Trainingslast.
 */
import { RecoveryEntryLite, TrainingSession } from './types';
import { iso, addDays } from './date';

export interface RecoveryScore {
  score: number;          // 0–100
  level: 'gut' | 'ok' | 'kritisch';
  advice: string;
  hardToday: boolean;     // hartes Training heute okay?
}

const CLAMP = (v: number | undefined, fallback: number) =>
  typeof v === 'number' && isFinite(v) ? Math.min(5, Math.max(1, v)) : fallback;

export function computeRecovery(
  entry: RecoveryEntryLite | undefined,
  recent: TrainingSession[],
): RecoveryScore {
  // Grundscore 100, Abzüge für Müdigkeit/Muskelkater/schlechten Schlaf
  let score = 100;
  if (entry) {
    const fatigue = CLAMP(entry.fatigue, 2);
    const soreness = CLAMP(entry.soreness, 1);
    const quality = CLAMP(entry.sleepQuality, 3);
    const wellbeing = CLAMP(entry.wellbeing, 3);
    score -= (fatigue - 1) * 9;      // bis −36
    score -= (soreness - 1) * 6;     // bis −24
    score -= (5 - quality) * 5;      // bis −20
    score -= (5 - wellbeing) * 4;    // bis −16
  }

  // Letzte 3 Tage intensive Einheiten?
  const today = iso(new Date());
  const hardLast3 = recent.filter(t => (t.rpe ?? 0) >= 7 && t.date >= iso(addDays(new Date(), -3))).length;
  if (hardLast3 >= 2) score -= 15;
  if (hardLast3 >= 3) score -= 15;

  // Wenig Schlaf laut Check-in?
  if (entry?.sleepHours !== undefined && entry.sleepHours < 6.5) score -= 10;

  score = Math.max(0, Math.min(100, Math.round(score)));

  const level: RecoveryScore['level'] = score >= 70 ? 'gut' : score >= 45 ? 'ok' : 'kritisch';
  let advice: string;
  let hardToday: boolean;
  if (level === 'gut') {
    advice = 'Guter Erholungszustand – hartes Training ist heute okay.';
    hardToday = true;
  } else if (level === 'ok') {
    advice = 'Mittlere Belastung heute. Moderate Einheit statt Intensität, aufs Einschlafen achten.';
    hardToday = false;
  } else {
    advice = 'Erholung berücksichtigen: heute lieber ausruhen oder eine lockere Einheit. Harte Einheit verschieben.';
    hardToday = false;
  }
  return { score, level, advice, hardToday };
}

/** Zusätzlicher Kontext: Schlaf aus den Schlaf-Einträgen (falls kein Check-in). */
export function sleepHoursOf(bedTime?: string, wakeTime?: string): number | undefined {
  if (!bedTime || !wakeTime) return undefined;
  const [bh, bm] = bedTime.split(':').map(Number);
  const [wh, wm] = wakeTime.split(':').map(Number);
  let h = wh - bh;
  if (h < 0) h += 24;
  return Math.round((h + (wm - bm) / 60) * 10) / 10;
}
