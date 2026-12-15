/**
 * Repeat-Engine – wiederkehrende Termine & Stundenplan-Expansion.
 *
 * `repeat: 'daily' | 'weekly'`-Events werden für einen Zeitraum in
 * konkrete Vorkommen aufgelöst. Der Stundenplan (subjects) wird als
 * wöchentliche Wiederholung behandelt; Einzeltermine (repeat: 'none')
 * bleiben unberührt.
 *
 * Sonderregel Rudern: `activeFrom`/`pausedFrom` pro Subject – z. B.
 * "Dienstag-Rudern pausiert ab März" (pausedMonth: 3).
 */
import { AppEvent, SchoolSubject } from './types';
import { iso, parseISO, addDays, timeOn, toISODatetime } from './date';

export interface ExpansionRange {
  from: Date;
  to: Date;
}

/** Löst ein wiederkehrendes Event im Zeitraum in konkrete Vorkommen auf. */
export function expandRepeats(events: AppEvent[], range: ExpansionRange): AppEvent[] {
  const out: AppEvent[] = [];
  for (const e of events) {
    if (e.repeat === 'none' || !e.repeat) {
      out.push(e);
      continue;
    }
    const start = fromISO(e.start);
    const durMin = Math.max(1, Math.round((fromISO(e.end).getTime() - start.getTime()) / 60000));
    const cursor = new Date(Math.max(start.getTime(), range.from.getTime()));
    // Auf Tagesgrenze normalisieren
    cursor.setHours(0, 0, 0, 0);
    while (cursor <= range.to) {
      const occurs =
        e.repeat === 'daily' ||
        (e.repeat === 'weekly' && cursor.getDay() === start.getDay());
      if (occurs && cursor >= rangeStart(e, range)) {
        const s = timeOn(cursor, hhmm(start));
        out.push({
          ...e,
          id: `${e.id}@${iso(cursor)}`,
          start: toISODatetime(s),
          end: toISODatetime(new Date(s.getTime() + durMin * 60000)),
        });
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  return out;
}

function rangeStart(e: AppEvent, range: ExpansionRange): Date {
  const d = fromISO(e.start);
  return d > range.from ? d : range.from;
}

function fromISO(s: string): Date {
  const [datePart, timePart] = s.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (timePart) {
    const [h, mm] = timePart.split(':').map(Number);
    dt.setHours(h, mm || 0);
  }
  return dt;
}

function hhmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/* ---------- Stundenplan als Wiederholungen ---------- */

export interface SubjectOptions {
  /** Monat (1–12), ab dem das Fach pausiert (z. B. Rudern ab März = 3) */
  pausedMonth?: number;
  /** Monat (1–12), ab dem das Fach (wieder) aktiv ist */
  activeFromMonth?: number;
}

function subjectActive(sub: SchoolSubject, opt: SubjectOptions | undefined, day: Date): boolean {
  if (!opt) return true;
  const m = day.getMonth() + 1;
  if (opt.pausedMonth !== undefined && m >= opt.pausedMonth) return false;
  if (opt.activeFromMonth !== undefined && m < opt.activeFromMonth) return false;
  return true;
}

/** Stundenplan → AppEvent-Vorkommen (Kategorie 'school') im Zeitraum. */
export function expandSubjects(
  subjects: SchoolSubject[],
  range: ExpansionRange,
  options?: Record<string, SubjectOptions>,   // keyed by subject.id
): AppEvent[] {
  const out: AppEvent[] = [];
  for (const sub of subjects) {
    const opt = options?.[sub.id];
    for (let d = new Date(range.from); d <= range.to; d.setDate(d.getDate() + 1)) {
      if (d.getDay() !== sub.day) continue;
      if (!subjectActive(sub, opt, d)) continue;
      const s = timeOn(d, sub.start);
      const [eh, em] = sub.end.split(':').map(Number);
      const e = timeOn(d, sub.end);
      out.push({
        id: `subject-${sub.id}@${iso(d)}`,
        title: sub.name,
        start: toISODatetime(s),
        end: toISODatetime(new Date(s.getTime() + ((e.getHours() * 60 + e.getMinutes()) - (s.getHours() * 60 + s.getMinutes())) * 60000)),
        category: 'school',
        priority: 'high',
        flexible: false,   // Schule ist IMMER fest
        repeat: 'weekly',
        location: sub.room,
      });
    }
  }
  return out;
}

/** Bequemer Wrapper: Termine + Stundenplan für einen Tag (inkl. Wiederholungen). */
export function dayOccurrences(
  day: Date,
  events: AppEvent[],
  subjects: SchoolSubject[],
  subjectOptions?: Record<string, SubjectOptions>,
): AppEvent[] {
  const range = { from: new Date(day.getFullYear(), day.getMonth(), day.getDate()), to: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59) };
  return [
    ...expandRepeats(events, range).filter(e => iso(fromISO(e.start)) === iso(day)),
    ...expandSubjects(subjects, range, subjectOptions),
  ].sort((a, b) => a.start.localeCompare(b.start));
}

/** Wrapper für einen Zeitraum (z. B. Woche). */
export function rangeOccurrences(
  from: Date,
  to: Date,
  events: AppEvent[],
  subjects: SchoolSubject[],
  subjectOptions?: Record<string, SubjectOptions>,
): AppEvent[] {
  return [
    ...expandRepeats(events, { from, to }),
    ...expandSubjects(subjects, { from, to }, subjectOptions),
  ].sort((a, b) => a.start.localeCompare(b.start));
}
