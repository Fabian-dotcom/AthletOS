"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.expandRepeats = expandRepeats;
exports.expandSubjects = expandSubjects;
exports.dayOccurrences = dayOccurrences;
exports.rangeOccurrences = rangeOccurrences;
const date_1 = require("./date");
/** Löst ein wiederkehrendes Event im Zeitraum in konkrete Vorkommen auf. */
function expandRepeats(events, range) {
    const out = [];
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
            const occurs = e.repeat === 'daily' ||
                (e.repeat === 'weekly' && cursor.getDay() === start.getDay());
            if (occurs && cursor >= rangeStart(e, range)) {
                const s = (0, date_1.timeOn)(cursor, hhmm(start));
                out.push({
                    ...e,
                    id: `${e.id}@${(0, date_1.iso)(cursor)}`,
                    start: (0, date_1.toISODatetime)(s),
                    end: (0, date_1.toISODatetime)(new Date(s.getTime() + durMin * 60000)),
                });
            }
            cursor.setDate(cursor.getDate() + 1);
        }
    }
    return out;
}
function rangeStart(e, range) {
    const d = fromISO(e.start);
    return d > range.from ? d : range.from;
}
function fromISO(s) {
    const [datePart, timePart] = s.split('T');
    const [y, m, d] = datePart.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (timePart) {
        const [h, mm] = timePart.split(':').map(Number);
        dt.setHours(h, mm || 0);
    }
    return dt;
}
function hhmm(d) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function subjectActive(sub, opt, day) {
    if (!opt)
        return true;
    const m = day.getMonth() + 1;
    if (opt.pausedMonth !== undefined && m >= opt.pausedMonth)
        return false;
    if (opt.activeFromMonth !== undefined && m < opt.activeFromMonth)
        return false;
    return true;
}
/** Stundenplan → AppEvent-Vorkommen (Kategorie 'school') im Zeitraum. */
function expandSubjects(subjects, range, options) {
    const out = [];
    for (const sub of subjects) {
        const opt = options?.[sub.id];
        for (let d = new Date(range.from); d <= range.to; d.setDate(d.getDate() + 1)) {
            if (d.getDay() !== sub.day)
                continue;
            if (!subjectActive(sub, opt, d))
                continue;
            const s = (0, date_1.timeOn)(d, sub.start);
            const [eh, em] = sub.end.split(':').map(Number);
            const e = (0, date_1.timeOn)(d, sub.end);
            out.push({
                id: `subject-${sub.id}@${(0, date_1.iso)(d)}`,
                title: sub.name,
                start: (0, date_1.toISODatetime)(s),
                end: (0, date_1.toISODatetime)(new Date(s.getTime() + ((e.getHours() * 60 + e.getMinutes()) - (s.getHours() * 60 + s.getMinutes())) * 60000)),
                category: 'school',
                priority: 'high',
                flexible: false, // Schule ist IMMER fest
                repeat: 'weekly',
                location: sub.room,
            });
        }
    }
    return out;
}
/** Bequemer Wrapper: Termine + Stundenplan für einen Tag (inkl. Wiederholungen). */
function dayOccurrences(day, events, subjects, subjectOptions) {
    const range = { from: new Date(day.getFullYear(), day.getMonth(), day.getDate()), to: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59) };
    return [
        ...expandRepeats(events, range).filter(e => (0, date_1.iso)(fromISO(e.start)) === (0, date_1.iso)(day)),
        ...expandSubjects(subjects, range, subjectOptions),
    ].sort((a, b) => a.start.localeCompare(b.start));
}
/** Wrapper für einen Zeitraum (z. B. Woche). */
function rangeOccurrences(from, to, events, subjects, subjectOptions) {
    return [
        ...expandRepeats(events, { from, to }),
        ...expandSubjects(subjects, { from, to }, subjectOptions),
    ].sort((a, b) => a.start.localeCompare(b.start));
}
