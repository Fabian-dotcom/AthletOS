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
import { AppEvent, SchoolSubject } from './types';
import { fromISODatetime, toISODatetime, iso, addDays, timeOn } from './date';
import { dayOccurrences, SubjectOptions } from './repeats';

export interface Proposal {
  event: AppEvent;
  newStart: string;
  newEnd: string;
  reason: string;
}

export interface RescheduleContext {
  events: AppEvent[];
  subjects?: SchoolSubject[];
  subjectOptions?: Record<string, SubjectOptions>;
  bedTime: string;
  wakeTime: string;
  /** Mobilität: Hin-/Rückfahrt + Umziehen in Minuten (vom Gym-Termin abgezogen) */
  travelMinutes?: number;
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
    // Vorkommen inkl. Wiederholungen + Stundenplan als Blocker
    const occurrences = ctx.subjects
      ? dayOccurrences(day, ctx.events, ctx.subjects, ctx.subjectOptions)
      : ctx.events.filter(e => iso(fromISODatetime(e.start)) === iso(day));
    for (const gap of freeGaps(day, occurrences, ctx.wakeTime, ctx.bedTime)) {
      // Mobilität: Wegzeit muss VOR dem Termin liegen
      const needTotal = need + (ctx.travelMinutes ?? 0) * 60000;
      const gapMin = (gap.e - gap.s) / 60000;
      if (gap.e - gap.s >= needTotal) {
        const sameDay = offset === 0;
        const earliest = sameDay ? Math.max(gap.s, fromISODatetime(target.start).getTime()) : gap.s;
        proposals.push({
          event: target,
          newStart: toISODatetime(new Date(earliest)),
          newEnd: toISODatetime(new Date(earliest + need)),
          reason: sameDay
            ? `Freies Zeitfenster heute (${Math.round(gapMin)} Min. verfügbar${ctx.travelMinutes ? `, inkl. ${ctx.travelMinutes} Min. Wegzeit` : ''})`
            : `Freies Zeitfenster am ${iso(day)} (${Math.round(gapMin)} Min. verfügbar${ctx.travelMinutes ? `, inkl. ${ctx.travelMinutes} Min. Wegzeit` : ''})`,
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
 * Prüft geplante Events gegen den bestehenden Kalender INCLUDING
 * Wiederholungen & Stundenplan (Phase 2). Ein importierter Plan überschreibt
 * NIE bestehende Termine – Konflikte werden gemeldet und können im UI
 * einzeln entschieden werden. Optionale (`optional`) Items werden separat
 * markiert und nur auf Zustimmung übernommen.
 */
export function checkConflicts(
  proposed: AppEvent[],
  existing: AppEvent[],
  subjects?: SchoolSubject[],
  subjectOptions?: Record<string, SubjectOptions>,
): ConflictReport {
  const conflicts: ConflictReport['conflicts'] = [];
  const free: AppEvent[] = [];
  for (const p of proposed) {
    const ps = fromISODatetime(p.start).getTime();
    const pe = fromISODatetime(p.end).getTime();
    // Blocker: einzelne Termine + expandierte Wiederholungen + Stundenplan
    const blockers = subjects
      ? dayOccurrences(fromISODatetime(p.start), existing, subjects, subjectOptions)
      : existing;
    const hit = blockers.find(e => {
      if (e.id === p.id) return false;
      const es = fromISODatetime(e.start).getTime();
      const ee = fromISODatetime(e.end).getTime();
      return ps < ee && pe > es; // Überlappung
    });
    if (hit) conflicts.push({ proposed: p, with: hit });
    else free.push(p);
  }
  return { conflicts, free };
}
