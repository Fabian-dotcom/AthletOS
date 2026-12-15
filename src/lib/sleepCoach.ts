/**
 * Schlaf-Rhythmus-Coach – schrittweise Verfrühung der Schlafenszeit.
 *
 * Prinzip: Schlaf hat Vorrang vor Projektzeit. Empfohlen wird maximal
 * eine Verschiebung um 15 Min. pro 3 Tage, damit der Rhythmus hält.
 */
import { AthleteDB } from './types';
import { iso, addDays } from './date';

export interface SleepCoachAdvice {
  /** Aktueller Zielwert (bedTime in Settings) */
  currentTarget: string;
  /** Empfohlener nächster Schritt (oder null, wenn Ziel erreicht) */
  nextStep: string | null;
  /** Minuten-Differenz zum Wunschwert */
  minutesToGoal: number;
  /** Begründung für den Vorschlag */
  reason: string;
  /** Wie viele der letzten 7 Tage im Bett waren (Auswertung) */
  adherenceLast7: { onTime: number; total: number };
}

function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h * 60 + m) || 0;
}

function toHHMM(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * Empfiehlt den nächsten Schritt Richtung `goalBedTime` (aus Wunsch, nicht
 * Settings). Schrittweite: max. 15 Min. Und nur, wenn die letzten 3 Tage
 * halbwegs eingehalten wurden (sonst erst stabilisieren).
 */
export function sleepCoachAdvice(db: AthleteDB, goalBedTime: string): SleepCoachAdvice {
  const current = db.settings.bedTime;
  const cur = toMin(current);
  const goal = toMin(goalBedTime);
  // Wir verfrühen nur (früher ins Bett). Differenz negativ = früher.
  let diff = goal - cur;
  // Über Mitternacht interpretieren (z. B. 23:30 → 22:45 = -45 über 24h-Grenze)
  if (diff > 720) diff -= 1440;
  if (diff < -720) diff += 1440;

  const last7 = (db.recovery ?? []).filter(r => r.date >= iso(addDays(new Date(), -7)));
  const onTime = last7.filter(r => r.sleepHours && r.sleepHours >= db.settings.sleepGoalHours - 1).length;

  // Stabilisierung: weniger als 4 von 7 Tagen ok → kein weiterer Schritt
  const stable = last7.length === 0 || onTime >= Math.max(3, Math.ceil(last7.length / 2));

  const minutesToGoal = diff;
  let nextStep: string | null = null;
  let reason = '';

  if (diff === 0) {
    reason = 'Ziel erreicht – Schlafenszeit halten.';
  } else if (!stable && last7.length >= 3) {
    reason = `Erst stabilisieren: nur ${onTime}/${last7.length} Tage im Ziel-Schlafumfang. Schritt in 2–3 Tagen wiederholen.`;
  } else {
    const step = Math.sign(diff) * Math.min(15, Math.abs(diff));
    nextStep = toHHMM(cur + step);
    reason = `Schrittweise: ${Math.abs(Math.min(15, Math.abs(diff)))} Min. ${diff < 0 ? 'früher' : 'später'}. Schlaf hat Vorrang vor Projektzeit.`;
  }

  return {
    currentTarget: current,
    nextStep,
    minutesToGoal: diff,
    reason,
    adherenceLast7: { onTime, total: last7.length },
  };
}

/** Wendet den nächsten Schritt an (nur auf expliziten Nutzer-Tap). */
export function applySleepStep(db: AthleteDB, nextStep: string): string {
  return nextStep;
}
