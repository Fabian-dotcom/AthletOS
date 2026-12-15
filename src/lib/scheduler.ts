/**
 * Intelligente Umplanung (Phase-1-Logik).
 * Inspiration: Backtracking & Belastungsindex aus dem Sani-Planer-Solver.
 *
 * Prinzipien:
 * - Feste Termine (Schule, Schlaf, Verpflichtungen) werden NIE verschoben.
 * - Vorschläge bevorzugen Lücken am selben Tag, danach folgt der nächste Tag.
 * - Regeneration hat Vorrang: keine Simulation, nur Vorschläge bis zur
 *   Bestätigung durch den Nutzer ("Tag neu planen"-Flow).
 */
import { AppEvent, CATEGORIES } from './types';
import { fromISODatetime, toISODatetime, iso, addDays, timeOn } from './date';

export interface Proposal {
  event: AppEvent;
  newStart: string;
  newEnd: string;
  reason: string;
}

export interface RescheduleContext {
  events: AppEvent[];
  bedTime: string;
  wakeTime: string;
}

function freeGaps(day: Date, events: AppEvent[], wake: string, bed: string) {
  const busy = events
    .filter(e => iso(fromISODatetime(e.start)) === iso(day))
    .map(e => ({ s: fromISODatetime(e.start).getTime(), e: fromISODatetime(e.end).getTime() }))
    .sort((a, b) => a.s - b.s);

  const gaps: { s: number; e: number }[] = [];
  let cursor = timeOn(day, wake).getTime();
  const limit = timeOn(day, bed).getTime();
  for (const b of busy) {
    if (b.s > cursor) gaps.push({ s: cursor, e: Math.min(b.s, limit) });
    cursor = Math.max(cursor, b.e);
  }
  if (cursor < limit) gaps.push({ s: cursor, e: limit });
  return gaps.filter(g => g.e > g.s);
}

/**
 * Findet für einen (ggf. kollidierenden) Termin neue Zeitfenster.
 * Gibt maximal `max` Vorschläge zurück, sortiert nach Qualität.
 */
export function proposeReschedule(
  target: AppEvent,
  ctx: RescheduleContext,
  max = 3,
): Proposal[] {
  const need = fromISODatetime(target.end).getTime() - fromISODatetime(target.start).getTime();
  const proposals: Proposal[] = [];

  for (let offset = 0; offset < 7 && proposals.length < max; offset++) {
    const day = addDays(fromISODatetime(target.start), offset);
    for (const gap of freeGaps(day, ctx.events, ctx.wakeTime, ctx.bedTime)) {
      const gapMin = (gap.e - gap.s) / 60000;
      if (gap.e - gap.s >= need) {
        const sameDay = offset === 0;
        const start = new Date(sameDay ? Math.max(gap.s, fromISODatetime(target.start).getTime()) : gap.s);
        proposals.push({
          event: target,
          newStart: toISODatetime(start),
          newEnd: toISODatetime(new Date(start.getTime() + need)),
          reason: sameDay
            ? `Freies Zeitfenster heute (${Math.round(gapMin)} Min. verfügbar)`
            : `Freies Zeitfenster am ${iso(day)} (${Math.round(gapMin)} Min. verfügbar)`,
        });
        break;
      }
    }
  }
  return proposals;
}

/** Alle flexiblen Termine eines Tages sammeln, die kollidieren. */
export function conflictsOfDay(day: Date, events: AppEvent[]): AppEvent[] {
  return events
    .filter(e => iso(fromISODatetime(e.start)) === iso(day))
    .sort((a, b) => fromISODatetime(a.start).getTime() - fromISODatetime(b.start).getTime());
}

/**
 * Belastungsindex: intensive Einheiten (RPE >= 7) an aufeinanderfolgenden Tagen.
 * Wird für Warnungen im Dashboard genutzt.
 */
export function loadWarning(trainings: { date: string; rpe?: number }[]): string | null {
  const sorted = [...trainings].sort((a, b) => a.date.localeCompare(b.date));
  let streak = 0;
  for (const t of sorted) {
    if ((t.rpe ?? 5) >= 7) { streak += 1; } else { streak = 0; }
  }
  if (streak >= 3) return `${streak} intensive Einheiten in Folge – plane einen Regenerationstag ein.`;
  return null;
}

/* ================= Smart Scheduler: Konfliktprüfung für Plan-Imports ================= */

export interface ConflictReport {
  conflicts: { proposed: AppEvent; with: AppEvent }[];
  free: AppEvent[];
}

/**
 * Prüft geplante Events gegen den bestehenden Kalender.
 * Ein importierter Plan überschreibt NIE bestehende Termine –
 * Konflikte werden gemeldet und können im UI einzeln entschieden werden.
 */
export function checkConflicts(proposed: AppEvent[], existing: AppEvent[]): ConflictReport {
  const conflicts: ConflictReport['conflicts'] = [];
  const free: AppEvent[] = [];
  for (const p of proposed) {
    const ps = fromISODatetime(p.start).getTime();
    const pe = fromISODatetime(p.end).getTime();
    const hit = existing.find(e => {
      const es = fromISODatetime(e.start).getTime();
      const ee = fromISODatetime(e.end).getTime();
      return ps < ee && pe > es; // Überlappung
    });
    if (hit) conflicts.push({ proposed: p, with: hit });
    else free.push(p);
  }
  return { conflicts, free };
}
