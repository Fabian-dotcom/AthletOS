"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.proposeReschedule = proposeReschedule;
exports.conflictsOfDay = conflictsOfDay;
exports.loadWarning = loadWarning;
exports.checkConflicts = checkConflicts;
const date_1 = require("./date");
const repeats_1 = require("./repeats");
function freeGaps(day, events, wake, bed) {
    const busy = events
        .filter(e => (0, date_1.iso)((0, date_1.fromISODatetime)(e.start)) === (0, date_1.iso)(day))
        .map(e => ({ s: (0, date_1.fromISODatetime)(e.start).getTime(), e: (0, date_1.fromISODatetime)(e.end).getTime() }))
        .sort((a, b) => a.s - b.s);
    const gaps = [];
    let cursor = (0, date_1.timeOn)(day, wake).getTime();
    const limit = (0, date_1.timeOn)(day, bed).getTime();
    for (const b of busy) {
        if (b.s > cursor)
            gaps.push({ s: cursor, e: Math.min(b.s, limit) });
        cursor = Math.max(cursor, b.e);
    }
    if (cursor < limit)
        gaps.push({ s: cursor, e: limit });
    return gaps.filter(g => g.e > g.s);
}
/**
 * Findet für einen (ggf. kollidierenden) Termin neue Zeitfenster.
 * Gibt maximal `max` Vorschläge zurück, sortiert nach Qualität.
 */
function proposeReschedule(target, ctx, max = 3) {
    const need = (0, date_1.fromISODatetime)(target.end).getTime() - (0, date_1.fromISODatetime)(target.start).getTime();
    const proposals = [];
    for (let offset = 0; offset < 7 && proposals.length < max; offset++) {
        const day = (0, date_1.addDays)((0, date_1.fromISODatetime)(target.start), offset);
        // Vorkommen inkl. Wiederholungen + Stundenplan als Blocker
        const occurrences = ctx.subjects
            ? (0, repeats_1.dayOccurrences)(day, ctx.events, ctx.subjects, ctx.subjectOptions)
            : ctx.events.filter(e => (0, date_1.iso)((0, date_1.fromISODatetime)(e.start)) === (0, date_1.iso)(day));
        for (const gap of freeGaps(day, occurrences, ctx.wakeTime, ctx.bedTime)) {
            // Mobilität: Wegzeit muss VOR dem Termin liegen
            const needTotal = need + (ctx.travelMinutes ?? 0) * 60000;
            const gapMin = (gap.e - gap.s) / 60000;
            if (gap.e - gap.s >= needTotal) {
                const sameDay = offset === 0;
                const earliest = sameDay ? Math.max(gap.s, (0, date_1.fromISODatetime)(target.start).getTime()) : gap.s;
                proposals.push({
                    event: target,
                    newStart: (0, date_1.toISODatetime)(new Date(earliest)),
                    newEnd: (0, date_1.toISODatetime)(new Date(earliest + need)),
                    reason: sameDay
                        ? `Freies Zeitfenster heute (${Math.round(gapMin)} Min. verfügbar${ctx.travelMinutes ? `, inkl. ${ctx.travelMinutes} Min. Wegzeit` : ''})`
                        : `Freies Zeitfenster am ${(0, date_1.iso)(day)} (${Math.round(gapMin)} Min. verfügbar${ctx.travelMinutes ? `, inkl. ${ctx.travelMinutes} Min. Wegzeit` : ''})`,
                });
                break;
            }
        }
    }
    return proposals;
}
/** Alle flexiblen Termine eines Tages sammeln, die kollidieren. */
function conflictsOfDay(day, events) {
    return events
        .filter(e => (0, date_1.iso)((0, date_1.fromISODatetime)(e.start)) === (0, date_1.iso)(day))
        .sort((a, b) => (0, date_1.fromISODatetime)(a.start).getTime() - (0, date_1.fromISODatetime)(b.start).getTime());
}
/**
 * Belastungsindex: intensive Einheiten (RPE >= 7) an aufeinanderfolgenden Tagen.
 * Wird für Warnungen im Dashboard genutzt.
 */
function loadWarning(trainings) {
    const sorted = [...trainings].sort((a, b) => a.date.localeCompare(b.date));
    let streak = 0;
    for (const t of sorted) {
        if ((t.rpe ?? 5) >= 7) {
            streak += 1;
        }
        else {
            streak = 0;
        }
    }
    if (streak >= 3)
        return `${streak} intensive Einheiten in Folge – plane einen Regenerationstag ein.`;
    return null;
}
/**
 * Prüft geplante Events gegen den bestehenden Kalender INCLUDING
 * Wiederholungen & Stundenplan (Phase 2). Ein importierter Plan überschreibt
 * NIE bestehende Termine – Konflikte werden gemeldet und können im UI
 * einzeln entschieden werden. Optionale (`optional`) Items werden separat
 * markiert und nur auf Zustimmung übernommen.
 */
function checkConflicts(proposed, existing, subjects, subjectOptions) {
    const conflicts = [];
    const free = [];
    for (const p of proposed) {
        const ps = (0, date_1.fromISODatetime)(p.start).getTime();
        const pe = (0, date_1.fromISODatetime)(p.end).getTime();
        // Blocker: einzelne Termine + expandierte Wiederholungen + Stundenplan
        const blockers = subjects
            ? (0, repeats_1.dayOccurrences)((0, date_1.fromISODatetime)(p.start), existing, subjects, subjectOptions)
            : existing;
        const hit = blockers.find(e => {
            if (e.id === p.id)
                return false;
            const es = (0, date_1.fromISODatetime)(e.start).getTime();
            const ee = (0, date_1.fromISODatetime)(e.end).getTime();
            return ps < ee && pe > es; // Überlappung
        });
        if (hit)
            conflicts.push({ proposed: p, with: hit });
        else
            free.push(p);
    }
    return { conflicts, free };
}
